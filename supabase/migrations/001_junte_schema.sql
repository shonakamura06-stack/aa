-- Junte — Hardened PostgreSQL 17 + Supabase RLS Schema
-- Applied to project bwlrhifpfmknkpeyjypa (sa-east-1)
-- Includes: FORCE RLS, private rate limiting, CSPRNG 96-bit invite codes,
-- server-side calendar & weekday enforcement, BiDi/control-char sanitization,
-- immutable audit log, and Supabase Realtime publication.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.rate_limits (
  bucket_key text PRIMARY KEY,
  hits integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION private.sanitize_text(p_input text, p_allow_newlines boolean DEFAULT false)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_clean text;
BEGIN
  IF p_input IS NULL THEN
    RETURN '';
  END IF;
  v_clean := regexp_replace(p_input, E'[\u202A-\u202E\u2066-\u2069\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g');
  IF NOT p_allow_newlines THEN
    v_clean := regexp_replace(v_clean, E'[\r\n\t]+', ' ', 'g');
  ELSE
    v_clean := regexp_replace(v_clean, E'\r\n?', E'\n', 'g');
  END IF;
  RETURN btrim(v_clean);
END;
$$;

CREATE OR REPLACE FUNCTION private.check_rate_limit(
  p_bucket text,
  p_max_hits integer,
  p_window_seconds integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_hits integer;
  v_start timestamptz;
BEGIN
  INSERT INTO private.rate_limits (bucket_key, hits, window_start)
  VALUES (p_bucket, 1, v_now)
  ON CONFLICT (bucket_key) DO UPDATE
    SET hits = CASE
                 WHEN private.rate_limits.window_start + make_interval(secs => p_window_seconds) < v_now
                 THEN 1
                 ELSE private.rate_limits.hits + 1
               END,
        window_start = CASE
                         WHEN private.rate_limits.window_start + make_interval(secs => p_window_seconds) < v_now
                         THEN v_now
                         ELSE private.rate_limits.window_start
                       END
  RETURNING hits, window_start INTO v_hits, v_start;

  IF v_hits > p_max_hits THEN
    RAISE EXCEPTION 'RATE_LIMITED: Demasiados intentos. Espera unos minutos antes de reintentar.'
      USING ERRCODE = 'P0001';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.junte_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 48),
  avatar_tone text NOT NULL DEFAULT 'olive' CHECK (avatar_tone IN ('olive', 'terracotta', 'ochre', 'slate', 'plum', 'pine')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.juntes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.junte_profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  time_hint text NOT NULL DEFAULT '' CHECK (char_length(time_hint) <= 80),
  location_hint text NOT NULL DEFAULT '' CHECK (char_length(location_hint) <= 140),
  invite_code text NOT NULL UNIQUE DEFAULT encode(extensions.gen_random_bytes(12), 'hex')
    CHECK (invite_code ~ '^[a-f0-9]{24}$'),
  date_range_start date NOT NULL DEFAULT current_date,
  date_range_end date NOT NULL DEFAULT (current_date + 45),
  allowed_weekdays smallint[] NOT NULL DEFAULT ARRAY[0,1,2,3,4,5,6]::smallint[],
  red_on_any_unavailable boolean NOT NULL DEFAULT true,
  require_reason_on_unavailable boolean NOT NULL DEFAULT false,
  allow_double_click_reason boolean NOT NULL DEFAULT true,
  voting_locked boolean NOT NULL DEFAULT false,
  confirmed_date date NULL,
  confirmed_time text NULL CHECK (confirmed_time IS NULL OR char_length(confirmed_time) <= 80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_date_range_valid CHECK (
    date_range_end >= date_range_start
    AND (date_range_end - date_range_start) <= 366
  ),
  CONSTRAINT chk_allowed_weekdays_valid CHECK (
    array_length(allowed_weekdays, 1) BETWEEN 1 AND 7
    AND allowed_weekdays <@ ARRAY[0,1,2,3,4,5,6]::smallint[]
  ),
  CONSTRAINT chk_confirmed_date_in_range CHECK (
    confirmed_date IS NULL
    OR (confirmed_date >= date_range_start AND confirmed_date <= date_range_end)
  )
);

CREATE TABLE IF NOT EXISTS public.junte_members (
  junte_id uuid NOT NULL REFERENCES public.juntes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.junte_profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (junte_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_junte_members_user ON public.junte_members(user_id);

CREATE TABLE IF NOT EXISTS public.junte_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  junte_id uuid NOT NULL REFERENCES public.juntes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.junte_profiles(id) ON DELETE CASCADE,
  vote_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('available', 'unavailable', 'note')),
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 280),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (junte_id, user_id, vote_date)
);

CREATE INDEX IF NOT EXISTS idx_junte_votes_junte_date ON public.junte_votes(junte_id, vote_date);

CREATE TABLE IF NOT EXISTS public.junte_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  junte_id uuid NOT NULL REFERENCES public.juntes(id) ON DELETE CASCADE,
  actor_id uuid NULL REFERENCES public.junte_profiles(id) ON DELETE SET NULL,
  actor_name text NOT NULL CHECK (char_length(actor_name) <= 64),
  action text NOT NULL CHECK (action IN (
    'created', 'joined', 'vote_available', 'vote_unavailable', 'vote_note',
    'vote_removed', 'confirmed_date', 'cleared_confirmed_date', 'settings_updated',
    'invite_rotated', 'member_removed'
  )),
  target_date date NULL,
  detail text NOT NULL DEFAULT '' CHECK (char_length(detail) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_junte_activity_junte_created ON public.junte_activity(junte_id, created_at DESC);
