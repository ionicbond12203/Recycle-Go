-- ============================================================
-- Recycle-Go: Full Schema Setup Script
-- ============================================================
-- PURPOSE: Run this ONCE in a brand-new Supabase project via
--          the SQL Editor (supabase.com > SQL Editor > New Query)
-- ORDER:   Run the entire script top-to-bottom in one go.
-- ============================================================

-- 1. Enable pgcrypto for UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ============================================================
-- 2. CORE TABLES
-- ============================================================

-- Profiles (linked to Supabase Auth users)
CREATE TABLE public.profiles (
  id uuid NOT NULL,
  updated_at timestamp with time zone,
  email text,
  full_name text,
  avatar_url text,
  role text CHECK (
    role = ANY (
      ARRAY[
        'contributor'::text,
        'collector'::text,
        'admin'::text
      ]
    )
  ),
  contact_number text,
  points integer DEFAULT 0,
  total_co2_saved numeric DEFAULT 0,
  recycled_items integer DEFAULT 0,
  push_token text,
  CONSTRAINT profiles_pkey PRIMARY KEY (id),
  CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id)
);

-- Contributors (people who submit recyclables)
CREATE TABLE public.contributors (
  id text NOT NULL DEFAULT gen_random_uuid()::text,
  name text,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  address text,
  created_at timestamp with time zone DEFAULT now(),
  status text DEFAULT 'active'::text CHECK (
    status = ANY (
      ARRAY[
        'active'::text,
        'assigned'::text,
        'completed'::text
      ]
    )
  ),
  collector_id text,
  CONSTRAINT contributors_pkey PRIMARY KEY (id)
);

-- Collectors (people who collect recyclables)
CREATE TABLE public.collectors (
  id text NOT NULL,
  name text,
  email text UNIQUE,
  current_lat double precision,
  current_lng double precision,
  last_search_at timestamp with time zone DEFAULT now(),
  created_at timestamp with time zone DEFAULT now(),
  latitude double precision,
  longitude double precision,
  updated_at timestamp with time zone DEFAULT now(),
  wallet_balance numeric DEFAULT 0,
  total_weight numeric DEFAULT 0,
  CONSTRAINT collectors_pkey PRIMARY KEY (id)
);

-- Messages (chat between contributors and collectors)
CREATE TABLE public.messages (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  sender_id text NOT NULL,
  receiver_id text NOT NULL,
  content text NOT NULL,
  CONSTRAINT messages_pkey PRIMARY KEY (id)
);

-- Transactions (verification of recycling handover)
CREATE TABLE public.transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  collector_id text NOT NULL,
  contributor_id text NOT NULL,
  weight_kg numeric NOT NULL,
  status text NOT NULL CHECK (
    status = ANY (
      ARRAY[
        'pending'::text,
        'confirmed'::text,
        'rejected'::text
      ]
    )
  ),
  created_at timestamp with time zone DEFAULT now(),
  commission_amount numeric DEFAULT 0,
  CONSTRAINT transactions_pkey PRIMARY KEY (id)
);

-- Scanned Items (items scanned during a recycling session)
CREATE TABLE public.scanned_items (
  id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  contributor_id text NOT NULL,
  name text,
  material text,
  points integer,
  image_uri text,
  co2_saved numeric DEFAULT 0,
  transaction_id uuid,
  CONSTRAINT scanned_items_pkey PRIMARY KEY (id),
  CONSTRAINT scanned_items_transaction_id_fkey
    FOREIGN KEY (transaction_id)
    REFERENCES public.transactions(id)
);


-- ============================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scanned_items ENABLE ROW LEVEL SECURITY;

-- Transactions: open policies (collector is not authenticated in this version)
CREATE POLICY "Enable insert for everyone"
  ON public.transactions FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable read for everyone"
  ON public.transactions FOR SELECT USING (true);

CREATE POLICY "Enable update for everyone"
  ON public.transactions FOR UPDATE USING (true);

-- Scanned Items: open policies
CREATE POLICY "Enable all for everyone on scanned_items"
  ON public.scanned_items FOR ALL USING (true);


-- ============================================================
-- 4. REALTIME
-- ============================================================

-- Enable realtime on transactions table (ignore if already added)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
  END IF;
END
$$;


-- ============================================================
-- 5. STORAGE
-- ============================================================

-- Create public bucket for scanned item images
INSERT INTO storage.buckets (id, name, public)
VALUES ('scanned_images', 'scanned_images', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Public Access"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'scanned_images');

CREATE POLICY "Public Insert"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'scanned_images');


-- ============================================================
-- Done! Your Recycle-Go database is ready.
-- ============================================================
