-- 008: Two-column Qué llevar (everyone vs shared with max_claims + estimated cost + editable headings),
-- full location address (street/house/references), fixed-date creation mode, and Vaquita settlements (Paid check).
-- Applied live to Supabase project bwlrhifpfmknkpeyjypa as bring_v2_location_address_and_settlements

ALTER TABLE public.juntes
  ADD COLUMN IF NOT EXISTS location_address text NOT NULL DEFAULT ''
    CHECK (char_length(location_address) <= 240),
  ADD COLUMN IF NOT EXISTS bring_title text NOT NULL DEFAULT ''
    CHECK (char_length(bring_title) <= 120),
  ADD COLUMN IF NOT EXISTS bring_everyone_title text NOT NULL DEFAULT ''
    CHECK (char_length(bring_everyone_title) <= 120);

ALTER TABLE public.junte_bring_items
  ADD COLUMN IF NOT EXISTS item_type text NOT NULL DEFAULT 'shared'
    CHECK (item_type IN ('everyone', 'shared')),
  ADD COLUMN IF NOT EXISTS max_claims integer NOT NULL DEFAULT 1
    CHECK (max_claims >= 1 AND max_claims <= 50),
  ADD COLUMN IF NOT EXISTS estimated_cents integer
    CHECK (estimated_cents IS NULL OR (estimated_cents >= 0 AND estimated_cents <= 100000000)),
  ADD COLUMN IF NOT EXISTS estimated_currency text NOT NULL DEFAULT 'BOB'
    CHECK (estimated_currency IN ('BOB','USD','ARS','CLP','PEN','MXN','EUR'));

CREATE TABLE IF NOT EXISTS public.junte_expense_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  junte_id uuid NOT NULL REFERENCES public.juntes(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  to_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK (amount_cents > 0 AND amount_cents <= 100000000),
  currency text NOT NULL DEFAULT 'BOB' CHECK (currency IN ('BOB','USD','ARS','CLP','PEN','MXN','EUR')),
  paid_by_actor uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_user_id <> to_user_id)
);
