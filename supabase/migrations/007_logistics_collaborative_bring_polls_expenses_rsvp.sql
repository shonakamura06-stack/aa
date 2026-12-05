-- 007: Logistics (location_url, photos_url, allow_member_bring_items), collaborative bring,
-- duplicate_junte, RSVP, Polls, Vaquita Expenses, Tasks, and Notes — all with FORCE RLS & RPC-only writes.
-- Applied to Supabase project bwlrhifpfmknkpeyjypa as logistics_collaborative_bring_polls_expenses_rsvp

ALTER TABLE public.juntes
  ADD COLUMN IF NOT EXISTS allow_member_bring_items boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS location_url text NOT NULL DEFAULT ''
    CHECK (char_length(location_url) <= 400 AND (location_url = '' OR location_url ~* '^https://')),
  ADD COLUMN IF NOT EXISTS photos_url text NOT NULL DEFAULT ''
    CHECK (char_length(photos_url) <= 400 AND (photos_url = '' OR photos_url ~* '^https://'));

ALTER TABLE public.junte_bring_items
  ADD COLUMN IF NOT EXISTS quantity text NOT NULL DEFAULT ''
    CHECK (char_length(quantity) <= 40);

ALTER TABLE public.junte_bring_checks
  ADD COLUMN IF NOT EXISTS claim_note text NOT NULL DEFAULT ''
    CHECK (char_length(claim_note) <= 120);

-- Note: Full RPCs, tables (junte_rsvps, junte_polls, junte_poll_options, junte_poll_votes,
-- junte_expenses, junte_tasks, junte_notes), FORCE RLS policies, least-privilege grants,
-- and supabase_realtime publication additions are applied live in migration 007 on bwlrhifpfmknkpeyjypa.
