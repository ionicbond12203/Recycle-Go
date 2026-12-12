-- Apply after schema_setup.sql, before deploying both updated clients.
-- Lock the pickup before its transaction in both RPCs. A retry returns the
-- existing result, including when the server committed but the response was lost.
begin;

create or replace function public.submit_pickup_weight(
  p_contributor text, p_weight numeric, p_transaction uuid
) returns public.transactions
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  actor text := auth.uid()::text;
  pickup public.contributors;
  receipt public.transactions;
begin
  if actor is null or p_transaction is null or p_weight is null
      or p_weight <= 0 or p_weight >= 'Infinity'::numeric then
    raise exception 'Invalid pickup weight or session';
  end if;
  select * into pickup from public.contributors where id = p_contributor for update;
  select * into receipt from public.transactions where id = p_transaction
    and contributor_id = p_contributor and collector_id = actor;
  if found then return receipt; end if;
  if pickup.status is distinct from 'assigned' or pickup.collector_id is distinct from actor then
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

create or replace function public.resolve_pickup_weight(
  p_transaction uuid, p_action text, p_item_count integer default 0
) returns public.transactions
language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  actor text := auth.uid()::text;
  pickup public.contributors;
  receipt public.transactions;
  item_count integer;
begin
  select * into strict receipt from public.transactions where id = p_transaction;
  if actor is null or p_action is null or p_action not in ('confirm', 'reject', 'cancel')
      or actor <> (case when p_action = 'cancel' then receipt.collector_id else receipt.contributor_id end) then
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
    if item_count = 0 then item_count := greatest(1, p_item_count); end if;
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

revoke execute on function public.submit_pickup_weight(text, numeric, uuid) from public;
revoke execute on function public.resolve_pickup_weight(uuid, text, integer) from public;
grant execute on function public.submit_pickup_weight(text, numeric, uuid) to authenticated;
grant execute on function public.resolve_pickup_weight(uuid, text, integer) to authenticated;

commit;
