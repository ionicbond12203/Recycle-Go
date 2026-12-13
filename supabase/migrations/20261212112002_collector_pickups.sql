-- Run after schema_setup.sql, with both updated clients. Apply as one transaction.
begin;
set local lock_timeout = '5s';

create schema if not exists pickup_private;
revoke all on schema pickup_private from public, anon, authenticated;
grant usage on schema pickup_private to authenticated;

-- A profile used to be client-writable. Never trust it for admin access.
create or replace function pickup_private.actor_role() returns text
language sql stable security definer set search_path = '' as $$
  select case when auth.jwt()->'app_metadata'->>'role' = 'admin' then 'admin'
              when role in ('collector','contributor') then role end
  from public.profiles where id = auth.uid()
$$;

-- Only return contact fields for the caller's own assignment. A collector
-- browsing open pickups gets display information, without phone numbers.
create or replace function pickup_private.contacts(p_ids text[])
returns table(id uuid, full_name text, avatar_url text, contact_number text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.avatar_url,
    case when c.status = 'assigned' then p.contact_number end
  from public.contributors c join public.profiles p on p.id::text =
    case when c.id = auth.uid()::text then c.collector_id else c.id end
  where auth.uid() is not null and p.id::text = any(p_ids) and (
    (c.status = 'assigned' and auth.uid()::text in (c.id, c.collector_id))
    or (c.status = 'active' and c.collector_id is null and c.id <> auth.uid()::text
        and (select pickup_private.actor_role()) = 'collector')
  )
$$;

create or replace function public.pickup_contacts(p_ids text[])
returns table(id uuid, full_name text, avatar_url text, contact_number text)
language sql stable security invoker set search_path = '' as $$
  select * from pickup_private.contacts(p_ids)
$$;

-- A collector can claim an active row but cannot rewrite its owner or coordinates.
create or replace function pickup_private.guard_claim() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if current_user = 'authenticated' and
    (old.id is distinct from new.id or
      (old.id <> auth.uid()::text and
        (old.latitude,old.longitude) is distinct from (new.latitude,new.longitude))) then
    raise exception 'Invalid pickup change';
  end if;
  return new;
end;
$$;
create or replace trigger guard_claim before update on public.contributors
for each row execute function pickup_private.guard_claim();

-- Realtime sends the readable row. Keep the wallet private and project only
-- the most recent location, with no location history or client write access.
create table if not exists public.pickup_locations (
  id text primary key references public.collectors(id) on delete cascade,
  latitude double precision,
  longitude double precision
);
alter table public.pickup_locations enable row level security;
create or replace function pickup_private.sync_location() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid()::text = new.id then
    insert into public.pickup_locations(id,latitude,longitude)
      values (new.id,new.latitude,new.longitude)
      on conflict(id) do update set latitude = excluded.latitude, longitude = excluded.longitude;
  end if;
  return new;
end;
$$;
create or replace trigger sync_pickup_location after insert or update of latitude,longitude
on public.collectors for each row execute function pickup_private.sync_location();
insert into public.pickup_locations(id,latitude,longitude)
  select id,latitude,longitude from public.collectors where latitude is not null and longitude is not null
  on conflict do nothing;

-- The client can never write a receipt, balance or reward directly.
-- Lock pickup before receipt in both operations. Only the verified parties
-- can enter these narrow privileged operations through the invoker wrappers.
create or replace function pickup_private.submit_pickup_weight(
  p_contributor text, p_weight numeric, p_transaction uuid
) returns public.transactions
language plpgsql security definer set search_path = '' as $$
declare
  actor text := auth.uid()::text;
  pickup public.contributors;
  receipt public.transactions;
begin
  if actor is null or actor = p_contributor or p_transaction is null or p_weight is null
      or p_weight <= 0 or p_weight >= 'Infinity'::numeric then
    raise exception 'Invalid pickup weight or session';
  end if;
  select * into pickup from public.contributors where id = p_contributor for update;
  select * into receipt from public.transactions where id = p_transaction
    and contributor_id = p_contributor and collector_id = actor;
  if found then return receipt; end if;
  if pickup_private.actor_role() is distinct from 'collector'
      or pickup.status is distinct from 'assigned' or pickup.collector_id is distinct from actor then
    raise exception 'Pickup is no longer assigned to this collector';
  end if;
  select * into receipt from public.transactions
    where contributor_id = p_contributor and collector_id = actor and status = 'pending'
    order by created_at desc, id desc limit 1 for update;
  if found then return receipt; end if;

  insert into public.transactions (id, collector_id, contributor_id, weight_kg, status)
    values (p_transaction, actor, p_contributor, p_weight, 'pending')
    returning * into receipt;
  return receipt;
end;
$$;

create or replace function pickup_private.resolve_pickup_weight(
  p_transaction uuid, p_action text, p_item_count integer default 0
) returns public.transactions
language plpgsql security definer set search_path = '' as $$
declare
  actor text := auth.uid()::text;
  pickup public.contributors;
  receipt public.transactions;
  item_count integer;
begin
  select * into receipt from public.transactions where id = p_transaction
    and collector_id <> contributor_id
    and ((p_action = 'cancel' and collector_id = actor)
      or (p_action in ('confirm','reject') and contributor_id = actor));
  if not found then
    raise exception 'Invalid pickup action or session';
  end if;
  select * into pickup from public.contributors where id = receipt.contributor_id for update;
  select * into strict receipt from public.transactions where id = p_transaction for update;
  if receipt.status <> 'pending' then return receipt; end if;

  if p_action = 'confirm' then
    if pickup.status is distinct from 'assigned' or pickup.collector_id is distinct from receipt.collector_id
        or receipt.weight_kg <= 0 or receipt.weight_kg >= 'Infinity'::numeric then
      raise exception 'Pickup is no longer available for confirmation';
    end if;
    -- Mirror constants/GameMechanics.ts. Only the first pending -> confirmed
    -- transition credits the wallet and profile.
    update public.transactions set status = 'confirmed', commission_amount = weight_kg * 0.50
      where id = p_transaction returning * into receipt;
    update public.collectors set wallet_balance = coalesce(wallet_balance, 0) + receipt.commission_amount,
      total_weight = coalesce(total_weight, 0) + receipt.weight_kg
      where id = receipt.collector_id;
    if not found then raise exception 'Collector wallet is missing'; end if;
    update public.scanned_items set transaction_id = p_transaction
      where contributor_id = actor and transaction_id is null;
    get diagnostics item_count = row_count;
    -- Keep p_item_count in the API for compatibility, never trust a client counter.
    item_count := greatest(1, item_count);
    update public.profiles set points = coalesce(points, 0) + round(receipt.weight_kg * 10),
      total_co2_saved = coalesce(total_co2_saved, 0) + receipt.weight_kg * 0.5,
      recycled_items = coalesce(recycled_items, 0) + item_count
      where id = auth.uid();
    if not found then raise exception 'Contributor profile is missing'; end if;
    update public.contributors set status = 'completed' where id = actor;
  else
    -- Existing clients and CHECK constraints already understand rejected.
    update public.transactions set status = 'rejected'
      where id = p_transaction returning * into receipt;
  end if;

  -- Retire older duplicates left behind by previous app versions.
  update public.transactions set status = 'rejected'
    where contributor_id = receipt.contributor_id and collector_id = receipt.collector_id
      and status = 'pending' and (created_at, id) < (receipt.created_at, receipt.id);
  return receipt;
end;
$$;

create or replace function public.submit_pickup_weight(
  p_contributor text, p_weight numeric, p_transaction uuid
) returns public.transactions
language sql security invoker set search_path = '' as $$
  select * from pickup_private.submit_pickup_weight(p_contributor, p_weight, p_transaction)
$$;

create or replace function public.resolve_pickup_weight(
  p_transaction uuid, p_action text, p_item_count integer default 0
) returns public.transactions
language sql security invoker set search_path = '' as $$
  select * from pickup_private.resolve_pickup_weight(p_transaction, p_action, p_item_count)
$$;

revoke execute on all functions in schema pickup_private from public, anon, authenticated;
revoke execute on function public.submit_pickup_weight(text,numeric,uuid),
  public.resolve_pickup_weight(uuid,text,integer), public.pickup_contacts(text[])
  from public, anon;
grant execute on function pickup_private.actor_role(), pickup_private.contacts(text[]),
  pickup_private.submit_pickup_weight(text,numeric,uuid), pickup_private.resolve_pickup_weight(uuid,text,integer),
  public.submit_pickup_weight(text,numeric,uuid), public.resolve_pickup_weight(uuid,text,integer),
  public.pickup_contacts(text[]) to authenticated;

alter table public.profiles enable row level security;
alter table public.collectors enable row level security;
alter table public.contributors enable row level security;
alter table public.messages enable row level security;
alter table public.transactions enable row level security;
alter table public.scanned_items enable row level security;
drop policy if exists "Enable all for everyone on scanned_items" on public.scanned_items;
drop policy if exists "Enable insert for everyone" on public.transactions;
drop policy if exists "Enable read for everyone" on public.transactions;
drop policy if exists "Enable update for everyone" on public.transactions;

revoke all on public.profiles, public.collectors, public.contributors, public.messages,
  public.scanned_items, public.transactions, public.pickup_locations from public, anon, authenticated;
grant select on public.profiles, public.collectors, public.contributors, public.messages,
  public.scanned_items, public.transactions, public.pickup_locations to authenticated;
grant insert(id,email,full_name,avatar_url,role,contact_number,updated_at,push_token),
  update(email,full_name,avatar_url,role,contact_number,updated_at,push_token) on public.profiles to authenticated;
grant insert(id,latitude,longitude,updated_at), update(id,latitude,longitude,updated_at)
  on public.collectors to authenticated;
grant insert(id,latitude,longitude,status,collector_id), update(id,latitude,longitude,status,collector_id)
  on public.contributors to authenticated;
grant insert(sender_id,receiver_id,content) on public.messages to authenticated;
grant insert(contributor_id,name,material,points,image_uri,co2_saved), update(transaction_id)
  on public.scanned_items to authenticated;

-- Only server-provisioned administrators can maintain accounts.
do $$
declare tbl text;
begin
  foreach tbl in array array['profiles','collectors','contributors','messages','scanned_items','transactions'] loop
    execute format('grant delete on public.%I to authenticated',tbl);
    execute format('drop policy if exists admin_delete on public.%I',tbl);
    execute format('create policy admin_delete on public.%I for delete to authenticated
      using ((select pickup_private.actor_role()) = ''admin'')',tbl);
  end loop;
end;
$$;
drop policy if exists admin_unlink on public.scanned_items;
create policy admin_unlink on public.scanned_items for update to authenticated
  using ((select pickup_private.actor_role()) = 'admin')
  with check ((select pickup_private.actor_role()) = 'admin' and transaction_id is null);

drop policy if exists profile_read on public.profiles;
create policy profile_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select pickup_private.actor_role()) = 'admin');
drop policy if exists profile_create on public.profiles;
create policy profile_create on public.profiles for insert to authenticated
  with check (id = (select auth.uid()) and role in ('collector','contributor'));
drop policy if exists profile_edit on public.profiles;
create policy profile_edit on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and
    (role in ('collector','contributor') or (select pickup_private.actor_role()) = 'admin'));

drop policy if exists wallet_read on public.collectors;
create policy wallet_read on public.collectors for select to authenticated
  using (id = (select auth.uid())::text or (select pickup_private.actor_role()) = 'admin');
drop policy if exists wallet_create on public.collectors;
create policy wallet_create on public.collectors for insert to authenticated
  with check (id = (select auth.uid())::text and (select pickup_private.actor_role()) = 'collector');
drop policy if exists location_write on public.collectors;
create policy location_write on public.collectors for update to authenticated
  using (id = (select auth.uid())::text)
  with check (id = (select auth.uid())::text and (select pickup_private.actor_role()) = 'collector');

drop policy if exists pickup_read on public.contributors;
create policy pickup_read on public.contributors for select to authenticated using (
  id = (select auth.uid())::text or (select pickup_private.actor_role()) = 'admin'
  or (status = 'assigned' and collector_id = (select auth.uid())::text)
  or (status = 'active' and collector_id is null and (select pickup_private.actor_role()) = 'collector')
);
drop policy if exists pickup_create on public.contributors;
create policy pickup_create on public.contributors for insert to authenticated
  with check (id = (select auth.uid())::text and status = 'active' and collector_id is null
    and (select pickup_private.actor_role()) = 'contributor');
drop policy if exists pickup_change on public.contributors;
create policy pickup_change on public.contributors for update to authenticated
  using ((id = (select auth.uid())::text and status <> 'assigned')
    or (status = 'active' and collector_id is null and (select pickup_private.actor_role()) = 'collector'))
  with check (
    (id = (select auth.uid())::text and status = 'active' and collector_id is null
      and (select pickup_private.actor_role()) = 'contributor')
    or (id <> (select auth.uid())::text and status = 'assigned'
      and collector_id = (select auth.uid())::text and (select pickup_private.actor_role()) = 'collector')
  );

drop policy if exists assigned_location on public.pickup_locations;
create policy assigned_location on public.pickup_locations for select to authenticated using (
  exists (select 1 from public.contributors c where c.id = (select auth.uid())::text
    and c.status = 'assigned' and c.collector_id = pickup_locations.id)
);
drop policy if exists receipt_read on public.transactions;
create policy receipt_read on public.transactions for select to authenticated using (
  (select auth.uid())::text in (collector_id,contributor_id) or (select pickup_private.actor_role()) = 'admin'
);
drop policy if exists item_read on public.scanned_items;
create policy item_read on public.scanned_items for select to authenticated using (
  contributor_id = (select auth.uid())::text or (select pickup_private.actor_role()) = 'admin'
  or (transaction_id is null and exists (select 1 from public.contributors c
    where c.id = scanned_items.contributor_id and c.status in ('active','assigned')))
  or exists (select 1 from public.transactions t where t.id = scanned_items.transaction_id
    and t.collector_id = (select auth.uid())::text)
);
drop policy if exists item_create on public.scanned_items;
create policy item_create on public.scanned_items for insert to authenticated
  with check (contributor_id = (select auth.uid())::text and transaction_id is null);
drop policy if exists chat_read on public.messages;
create policy chat_read on public.messages for select to authenticated
  using ((select auth.uid())::text in (sender_id,receiver_id) or (select pickup_private.actor_role()) = 'admin');
drop policy if exists chat_send on public.messages;
create policy chat_send on public.messages for insert to authenticated with check (
  sender_id = (select auth.uid())::text and exists (
    select 1 from public.contributors c where c.status = 'assigned' and
      ((c.id = sender_id and c.collector_id = receiver_id) or (c.id = receiver_id and c.collector_id = sender_id))
  )
);

do $$
declare tbl text;
begin
  foreach tbl in array array['transactions','contributors','collectors','pickup_locations','messages'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = tbl) then
      execute format('alter publication supabase_realtime add table public.%I',tbl);
    end if;
  end loop;
end;
$$;
notify pgrst, 'reload schema';
commit;
