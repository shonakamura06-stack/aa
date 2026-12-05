-- 006: Guest auth profile flags, 'maybe' vote status, optional time slots,
-- quorum rules, VIP required members, voting deadline, bulk vote RPC, and confirm-date notes.
-- Applied to Supabase project bwlrhifpfmknkpeyjypa as guest_auth_and_calendar_pro

ALTER TABLE public.junte_profiles
  ADD COLUMN IF NOT EXISTS is_guest boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.handle_new_junte_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_raw_name text;
  v_clean_name text;
  v_tones text[] := ARRAY['olive', 'terracotta', 'ochre', 'slate', 'plum', 'pine'];
  v_tone text;
  v_is_guest boolean := COALESCE(NEW.is_anonymous, false);
BEGIN
  v_raw_name := COALESCE(
    NEW.raw_user_meta_data->>'display_name',
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(COALESCE(NEW.email, 'invitado'), '@', 1)
  );
  v_clean_name := private.sanitize_text(v_raw_name, false);
  IF char_length(v_clean_name) < 2 THEN
    v_clean_name := 'Invitado';
  ELSIF char_length(v_clean_name) > 48 THEN
    v_clean_name := left(v_clean_name, 48);
  END IF;

  v_tone := v_tones[1 + (abs(hashtext(NEW.id::text)) % array_length(v_tones, 1))];

  INSERT INTO public.junte_profiles (id, display_name, avatar_tone, is_guest)
  VALUES (NEW.id, v_clean_name, v_tone, v_is_guest)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_junte_user_upgrade()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF COALESCE(OLD.is_anonymous, false) = true AND COALESCE(NEW.is_anonymous, false) = false THEN
    UPDATE public.junte_profiles
    SET is_guest = false, updated_at = now()
    WHERE id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_junte_upgrade ON auth.users;
CREATE TRIGGER on_auth_user_junte_upgrade
  AFTER UPDATE OF is_anonymous, email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_junte_user_upgrade();

ALTER TABLE public.juntes
  ADD COLUMN IF NOT EXISTS time_mode text NOT NULL DEFAULT 'full_day'
    CHECK (time_mode IN ('full_day', 'slots')),
  ADD COLUMN IF NOT EXISTS quorum_mode text NOT NULL DEFAULT 'strict'
    CHECK (quorum_mode IN ('strict', 'percentage', 'min_count')),
  ADD COLUMN IF NOT EXISTS quorum_value integer NOT NULL DEFAULT 1
    CHECK (quorum_value BETWEEN 1 AND 100),
  ADD COLUMN IF NOT EXISTS voting_deadline timestamptz NULL,
  ADD COLUMN IF NOT EXISTS confirmed_note text NOT NULL DEFAULT ''
    CHECK (char_length(confirmed_note) <= 300);

ALTER TABLE public.junte_members
  ADD COLUMN IF NOT EXISTS is_required boolean NOT NULL DEFAULT false;

ALTER TABLE public.junte_votes
  ADD COLUMN IF NOT EXISTS time_slot text NOT NULL DEFAULT 'full_day'
    CHECK (time_slot IN ('full_day', 'morning', 'afternoon', 'night'));

ALTER TABLE public.junte_votes
  DROP CONSTRAINT IF EXISTS junte_votes_status_check;

ALTER TABLE public.junte_votes
  ADD CONSTRAINT junte_votes_status_check
  CHECK (status IN ('available', 'maybe', 'unavailable', 'note'));

ALTER TABLE public.junte_votes
  DROP CONSTRAINT IF EXISTS junte_votes_junte_id_user_id_vote_date_key;

ALTER TABLE public.junte_votes
  DROP CONSTRAINT IF EXISTS junte_votes_unique_slot;

ALTER TABLE public.junte_votes
  ADD CONSTRAINT junte_votes_unique_slot
  UNIQUE (junte_id, user_id, vote_date, time_slot);

ALTER TABLE public.junte_activity
  DROP CONSTRAINT IF EXISTS junte_activity_action_check;

ALTER TABLE public.junte_activity
  ADD CONSTRAINT junte_activity_action_check
  CHECK (action IN (
    'created', 'joined', 'vote_available', 'vote_maybe', 'vote_unavailable',
    'vote_note', 'vote_removed', 'vote_bulk', 'confirmed_date',
    'cleared_confirmed_date', 'settings_updated', 'invite_rotated', 'member_removed'
  ));

CREATE OR REPLACE FUNCTION public.guard_junte_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'FORBIDDEN: No se puede transferir la propiedad directamente.' USING ERRCODE = '42501';
  END IF;
  IF NEW.invite_code IS DISTINCT FROM OLD.invite_code AND current_setting('app.allow_invite_rotate', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'FORBIDDEN: Usa rotate_invite_code() para regenerar el enlace.' USING ERRCODE = '42501';
  END IF;
  NEW.title := private.sanitize_text(NEW.title, false);
  NEW.description := private.sanitize_text(NEW.description, true);
  NEW.time_hint := private.sanitize_text(NEW.time_hint, false);
  NEW.location_hint := private.sanitize_text(NEW.location_hint, false);
  NEW.confirmed_note := private.sanitize_text(COALESCE(NEW.confirmed_note, ''), true);
  IF NEW.confirmed_time IS NOT NULL THEN
    NEW.confirmed_time := private.sanitize_text(NEW.confirmed_time, false);
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_junte_vote()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_junte public.juntes%ROWTYPE;
  v_dow smallint;
BEGIN
  SELECT * INTO v_junte FROM public.juntes WHERE id = NEW.junte_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: El junte no existe.' USING ERRCODE = 'P0002';
  END IF;

  IF v_junte.voting_locked THEN
    RAISE EXCEPTION 'LOCKED: La votación de este junte está cerrada por el organizador.' USING ERRCODE = '42501';
  END IF;

  IF v_junte.voting_deadline IS NOT NULL AND now() > v_junte.voting_deadline THEN
    RAISE EXCEPTION 'LOCKED: El plazo para votar ya venció.' USING ERRCODE = '42501';
  END IF;

  IF NEW.vote_date < v_junte.date_range_start OR NEW.vote_date > v_junte.date_range_end THEN
    RAISE EXCEPTION 'INVALID_DATE: La fecha está fuera del rango habilitado.' USING ERRCODE = '22023';
  END IF;

  IF NEW.vote_date < (CURRENT_DATE - 1) THEN
    RAISE EXCEPTION 'PAST_DATE: No se pueden marcar días pasados.' USING ERRCODE = '22023';
  END IF;

  v_dow := EXTRACT(DOW FROM NEW.vote_date)::smallint;
  IF NOT (v_dow = ANY(v_junte.allowed_weekdays)) THEN
    RAISE EXCEPTION 'WEEKDAY_DISABLED: Ese día de la semana no está habilitado para este junte.' USING ERRCODE = '22023';
  END IF;

  IF v_junte.time_mode = 'full_day' AND NEW.time_slot <> 'full_day' THEN
    RAISE EXCEPTION 'INVALID_ITEM: Este junte usa votos por día completo.' USING ERRCODE = '22023';
  END IF;

  IF v_junte.time_mode = 'slots' AND NEW.time_slot NOT IN ('morning', 'afternoon', 'night', 'full_day') THEN
    RAISE EXCEPTION 'INVALID_ITEM: Franja horaria no válida.' USING ERRCODE = '22023';
  END IF;

  NEW.reason := private.sanitize_text(NEW.reason, false);

  IF NEW.status = 'unavailable' AND v_junte.require_reason_on_unavailable AND char_length(NEW.reason) < 2 THEN
    RAISE EXCEPTION 'REASON_REQUIRED: El organizador requiere escribir el motivo cuando no puedes asistir.' USING ERRCODE = '22023';
  END IF;

  IF NEW.status = 'note' AND char_length(NEW.reason) < 2 THEN
    RAISE EXCEPTION 'REASON_REQUIRED: Escribe un motivo o aviso para guardar una nota en este día.' USING ERRCODE = '22023';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_junte_vote_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_locked boolean;
  v_deadline timestamptz;
BEGIN
  IF current_setting('app.allow_locked_vote_cleanup', true) = '1' THEN
    RETURN OLD;
  END IF;

  SELECT voting_locked, voting_deadline INTO v_locked, v_deadline
  FROM public.juntes WHERE id = OLD.junte_id;

  IF COALESCE(v_locked, false) THEN
    RAISE EXCEPTION 'LOCKED: La votación está cerrada por el organizador.' USING ERRCODE = '42501';
  END IF;

  IF v_deadline IS NOT NULL AND now() > v_deadline THEN
    RAISE EXCEPTION 'LOCKED: El plazo para votar ya venció.' USING ERRCODE = '42501';
  END IF;

  RETURN OLD;
END;
$$;

DROP FUNCTION IF EXISTS public.upsert_junte_vote(uuid, date, text, text);
CREATE OR REPLACE FUNCTION public.upsert_junte_vote(
  p_junte_id uuid,
  p_vote_date date,
  p_status text,
  p_reason text DEFAULT ''::text,
  p_time_slot text DEFAULT 'full_day'::text
)
RETURNS public.junte_votes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_slot text := COALESCE(NULLIF(btrim(p_time_slot), ''), 'full_day');
  v_vote public.junte_votes%ROWTYPE;
  v_actor_name text;
  v_action text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para votar.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_junte_member(p_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: No eres integrante de este junte.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('vote:' || v_uid::text, 160, 60);

  INSERT INTO public.junte_votes (junte_id, user_id, vote_date, time_slot, status, reason)
  VALUES (p_junte_id, v_uid, p_vote_date, v_slot, p_status, COALESCE(p_reason, ''))
  ON CONFLICT (junte_id, user_id, vote_date, time_slot)
  DO UPDATE SET
    status = EXCLUDED.status,
    reason = EXCLUDED.reason,
    updated_at = now()
  RETURNING * INTO v_vote;

  SELECT COALESCE(display_name, 'Integrante') INTO v_actor_name
  FROM public.junte_profiles WHERE id = v_uid;

  v_action := CASE v_vote.status
    WHEN 'available' THEN 'vote_available'
    WHEN 'maybe' THEN 'vote_maybe'
    WHEN 'unavailable' THEN 'vote_unavailable'
    ELSE 'vote_note'
  END;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, target_date, detail)
  VALUES (p_junte_id, v_uid, v_actor_name, v_action, p_vote_date, left(v_vote.reason, 220));

  RETURN v_vote;
END;
$$;

DROP FUNCTION IF EXISTS public.remove_junte_vote(uuid, date);
CREATE OR REPLACE FUNCTION public.remove_junte_vote(
  p_junte_id uuid,
  p_vote_date date,
  p_time_slot text DEFAULT 'full_day'::text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_slot text := COALESCE(NULLIF(btrim(p_time_slot), ''), 'full_day');
  v_deleted integer := 0;
  v_actor_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para modificar tu voto.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_junte_member(p_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: No eres integrante de este junte.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('vote:' || v_uid::text, 160, 60);

  DELETE FROM public.junte_votes
  WHERE junte_id = p_junte_id
    AND user_id = v_uid
    AND vote_date = p_vote_date
    AND time_slot = v_slot;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted > 0 THEN
    SELECT COALESCE(display_name, 'Integrante') INTO v_actor_name
    FROM public.junte_profiles WHERE id = v_uid;

    INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, target_date, detail)
    VALUES (p_junte_id, v_uid, v_actor_name, 'vote_removed', p_vote_date, '');
  END IF;

  RETURN v_deleted > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.bulk_upsert_junte_votes(
  p_junte_id uuid,
  p_dates date[],
  p_status text,
  p_reason text DEFAULT ''::text,
  p_time_slot text DEFAULT 'full_day'::text
)
RETURNS SETOF public.junte_votes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_slot text := COALESCE(NULLIF(btrim(p_time_slot), ''), 'full_day');
  v_d date;
  v_cnt integer := 0;
  v_actor_name text;
  v_clean_dates date[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para votar.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_junte_member(p_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: No eres integrante de este junte.' USING ERRCODE = '42501';
  END IF;

  IF p_dates IS NULL OR array_length(p_dates, 1) IS NULL THEN
    RETURN;
  END IF;

  SELECT ARRAY(SELECT DISTINCT unnest(p_dates) ORDER BY 1) INTO v_clean_dates;

  IF array_length(v_clean_dates, 1) > 62 THEN
    RAISE EXCEPTION 'LIMIT_REACHED: Máximo 62 fechas por acción masiva.' USING ERRCODE = '22023';
  END IF;

  IF p_status NOT IN ('available', 'maybe', 'unavailable', 'clear') THEN
    RAISE EXCEPTION 'INVALID_ACTION: Estado de voto no válido.' USING ERRCODE = '22023';
  END IF;

  PERFORM private.check_rate_limit('bulk_vote:' || v_uid::text, 30, 60);

  IF p_status = 'clear' THEN
    DELETE FROM public.junte_votes
    WHERE junte_id = p_junte_id
      AND user_id = v_uid
      AND time_slot = v_slot
      AND vote_date = ANY(v_clean_dates);
    GET DIAGNOSTICS v_cnt = ROW_COUNT;
  ELSE
    FOREACH v_d IN ARRAY v_clean_dates LOOP
      INSERT INTO public.junte_votes (junte_id, user_id, vote_date, time_slot, status, reason)
      VALUES (p_junte_id, v_uid, v_d, v_slot, p_status, COALESCE(p_reason, ''))
      ON CONFLICT (junte_id, user_id, vote_date, time_slot)
      DO UPDATE SET
        status = EXCLUDED.status,
        reason = EXCLUDED.reason,
        updated_at = now();
      v_cnt := v_cnt + 1;
    END LOOP;
  END IF;

  IF v_cnt > 0 THEN
    SELECT COALESCE(display_name, 'Integrante') INTO v_actor_name
    FROM public.junte_profiles WHERE id = v_uid;

    INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, detail)
    VALUES (
      p_junte_id,
      v_uid,
      v_actor_name,
      'vote_bulk',
      format('%s días (%s)', v_cnt, p_status)
    );
  END IF;

  RETURN QUERY
  SELECT * FROM public.junte_votes
  WHERE junte_id = p_junte_id
    AND user_id = v_uid
    AND time_slot = v_slot
    AND vote_date = ANY(v_clean_dates);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_member_required(
  p_junte_id uuid,
  p_target_user_id uuid,
  p_is_required boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_updated integer := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.is_junte_owner(p_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo el organizador puede marcar asistentes imprescindibles.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('settings_update:' || v_uid::text, 60, 300);

  UPDATE public.junte_members
  SET is_required = COALESCE(p_is_required, false)
  WHERE junte_id = p_junte_id
    AND user_id = p_target_user_id;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

DROP FUNCTION IF EXISTS public.create_junte(
  text, text, text, text, date, date, smallint[], boolean, boolean, boolean, jsonb
);
CREATE OR REPLACE FUNCTION public.create_junte(
  p_title text,
  p_description text DEFAULT ''::text,
  p_time_hint text DEFAULT ''::text,
  p_location_hint text DEFAULT ''::text,
  p_date_range_start date DEFAULT CURRENT_DATE,
  p_date_range_end date DEFAULT (CURRENT_DATE + 30),
  p_allowed_weekdays smallint[] DEFAULT ARRAY[0,1,2,3,4,5,6]::smallint[],
  p_red_on_any_unavailable boolean DEFAULT true,
  p_require_reason_on_unavailable boolean DEFAULT false,
  p_allow_double_click_reason boolean DEFAULT true,
  p_bring_items jsonb DEFAULT '[]'::jsonb,
  p_time_mode text DEFAULT 'full_day'::text,
  p_quorum_mode text DEFAULT 'strict'::text,
  p_quorum_value integer DEFAULT 1,
  p_voting_deadline timestamptz DEFAULT NULL
)
RETURNS public.juntes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_junte public.juntes%ROWTYPE;
  v_owner_name text;
  v_code text;
  v_item jsonb;
  v_label text;
  v_note text;
  v_idx integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para crear un junte.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('create_junte:' || v_uid::text, 20, 3600);

  v_code := encode(extensions.gen_random_bytes(12), 'hex');

  INSERT INTO public.juntes (
    owner_id, title, description, time_hint, location_hint, invite_code,
    date_range_start, date_range_end, allowed_weekdays,
    red_on_any_unavailable, require_reason_on_unavailable, allow_double_click_reason,
    time_mode, quorum_mode, quorum_value, voting_deadline
  ) VALUES (
    v_uid,
    private.sanitize_text(p_title, false),
    private.sanitize_text(COALESCE(p_description, ''), true),
    private.sanitize_text(COALESCE(p_time_hint, ''), false),
    private.sanitize_text(COALESCE(p_location_hint, ''), false),
    v_code,
    p_date_range_start,
    p_date_range_end,
    p_allowed_weekdays,
    COALESCE(p_red_on_any_unavailable, true),
    COALESCE(p_require_reason_on_unavailable, false),
    COALESCE(p_allow_double_click_reason, true),
    COALESCE(NULLIF(btrim(p_time_mode), ''), 'full_day'),
    COALESCE(NULLIF(btrim(p_quorum_mode), ''), 'strict'),
    GREATEST(1, LEAST(100, COALESCE(p_quorum_value, 1))),
    p_voting_deadline
  )
  RETURNING * INTO v_junte;

  INSERT INTO public.junte_members (junte_id, user_id, role)
  VALUES (v_junte.id, v_uid, 'owner');

  IF p_bring_items IS NOT NULL AND jsonb_typeof(p_bring_items) = 'array' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_bring_items) LIMIT 60 LOOP
      v_label := private.sanitize_text(COALESCE(v_item->>'label', ''), false);
      v_note := private.sanitize_text(COALESCE(v_item->>'note', ''), false);
      IF char_length(v_label) >= 1 THEN
        INSERT INTO public.junte_bring_items (junte_id, label, note, sort_order, created_by)
        VALUES (v_junte.id, left(v_label, 90), left(v_note, 140), v_idx, v_uid);
        v_idx := v_idx + 1;
      END IF;
    END LOOP;
  END IF;

  SELECT COALESCE(display_name, 'Organizador') INTO v_owner_name
  FROM public.junte_profiles WHERE id = v_uid;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, detail)
  VALUES (v_junte.id, v_uid, v_owner_name, 'created', v_junte.title);

  RETURN v_junte;
END;
$$;

DROP FUNCTION IF EXISTS public.update_junte_settings(
  uuid, text, text, text, text, date, date, smallint[], boolean, boolean, boolean, boolean, boolean
);
CREATE OR REPLACE FUNCTION public.update_junte_settings(
  p_junte_id uuid,
  p_title text,
  p_description text,
  p_time_hint text,
  p_location_hint text,
  p_date_range_start date,
  p_date_range_end date,
  p_allowed_weekdays smallint[],
  p_red_on_any_unavailable boolean,
  p_require_reason_on_unavailable boolean,
  p_allow_double_click_reason boolean,
  p_voting_locked boolean,
  p_allow_member_share_invite boolean DEFAULT true,
  p_time_mode text DEFAULT 'full_day'::text,
  p_quorum_mode text DEFAULT 'strict'::text,
  p_quorum_value integer DEFAULT 1,
  p_voting_deadline timestamptz DEFAULT NULL
)
RETURNS public.juntes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing public.juntes%ROWTYPE;
  v_updated public.juntes%ROWTYPE;
  v_owner_name text;
  v_confirmed_dow smallint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para editar ajustes.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing FROM public.juntes WHERE id = p_junte_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: No se encontró este junte.' USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.owner_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo el organizador puede editar los ajustes.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('settings_update:' || v_uid::text, 60, 300);

  IF p_date_range_end < p_date_range_start OR (p_date_range_end - p_date_range_start) > 366 THEN
    RAISE EXCEPTION 'INVALID_DATE: El rango de fechas debe ser válido y no superar 1 año.'
      USING ERRCODE = '22023';
  END IF;

  IF v_existing.confirmed_date IS NOT NULL THEN
    IF v_existing.confirmed_date < p_date_range_start OR v_existing.confirmed_date > p_date_range_end THEN
      RAISE EXCEPTION 'INVALID_DATE: La fecha confirmada (%) queda fuera del nuevo rango. Quita la confirmación primero o amplía el rango.',
        to_char(v_existing.confirmed_date, 'DD/MM/YYYY')
        USING ERRCODE = '22023';
    END IF;

    v_confirmed_dow := EXTRACT(DOW FROM v_existing.confirmed_date)::smallint;
    IF NOT (v_confirmed_dow = ANY(p_allowed_weekdays)) THEN
      RAISE EXCEPTION 'WEEKDAY_DISABLED: La fecha confirmada (%) cae en un día de la semana que intentas deshabilitar. Quita la confirmación primero o mantén ese día activo.',
        to_char(v_existing.confirmed_date, 'DD/MM/YYYY')
        USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.juntes
  SET
    title = p_title,
    description = COALESCE(p_description, ''),
    time_hint = COALESCE(p_time_hint, ''),
    location_hint = COALESCE(p_location_hint, ''),
    date_range_start = p_date_range_start,
    date_range_end = p_date_range_end,
    allowed_weekdays = p_allowed_weekdays,
    red_on_any_unavailable = COALESCE(p_red_on_any_unavailable, true),
    require_reason_on_unavailable = COALESCE(p_require_reason_on_unavailable, false),
    allow_double_click_reason = COALESCE(p_allow_double_click_reason, true),
    voting_locked = COALESCE(p_voting_locked, false),
    allow_member_share_invite = COALESCE(p_allow_member_share_invite, true),
    time_mode = COALESCE(NULLIF(btrim(p_time_mode), ''), 'full_day'),
    quorum_mode = COALESCE(NULLIF(btrim(p_quorum_mode), ''), 'strict'),
    quorum_value = GREATEST(1, LEAST(100, COALESCE(p_quorum_value, 1))),
    voting_deadline = p_voting_deadline
  WHERE id = p_junte_id
  RETURNING * INTO v_updated;

  SELECT COALESCE(display_name, 'Organizador') INTO v_owner_name
  FROM public.junte_profiles WHERE id = v_uid;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, detail)
  VALUES (p_junte_id, v_uid, v_owner_name, 'settings_updated', v_updated.title);

  RETURN v_updated;
END;
$$;

DROP FUNCTION IF EXISTS public.set_confirmed_date(uuid, date, text);
CREATE OR REPLACE FUNCTION public.set_confirmed_date(
  p_junte_id uuid,
  p_confirmed_date date,
  p_confirmed_time text DEFAULT NULL,
  p_location_hint text DEFAULT NULL,
  p_confirmed_note text DEFAULT ''::text
)
RETURNS public.juntes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing public.juntes%ROWTYPE;
  v_updated public.juntes%ROWTYPE;
  v_owner_name text;
  v_dow smallint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para confirmar una fecha.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing FROM public.juntes WHERE id = p_junte_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: No se encontró este junte.' USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.owner_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo el organizador puede confirmar la fecha.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('confirm:' || v_uid::text, 30, 300);

  IF p_confirmed_date IS NOT NULL THEN
    IF p_confirmed_date < v_existing.date_range_start OR p_confirmed_date > v_existing.date_range_end THEN
      RAISE EXCEPTION 'INVALID_DATE: La fecha elegida está fuera del rango del junte.' USING ERRCODE = '22023';
    END IF;
    v_dow := EXTRACT(DOW FROM p_confirmed_date)::smallint;
    IF NOT (v_dow = ANY(v_existing.allowed_weekdays)) THEN
      RAISE EXCEPTION 'WEEKDAY_DISABLED: Ese día de la semana está deshabilitado en los ajustes.' USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.juntes
  SET
    confirmed_date = p_confirmed_date,
    confirmed_time = CASE WHEN p_confirmed_date IS NULL THEN NULL ELSE NULLIF(private.sanitize_text(COALESCE(p_confirmed_time, ''), false), '') END,
    location_hint = CASE WHEN p_location_hint IS NULL THEN location_hint ELSE private.sanitize_text(p_location_hint, false) END,
    confirmed_note = CASE WHEN p_confirmed_date IS NULL THEN '' ELSE private.sanitize_text(COALESCE(p_confirmed_note, ''), true) END
  WHERE id = p_junte_id
  RETURNING * INTO v_updated;

  SELECT COALESCE(display_name, 'Organizador') INTO v_owner_name
  FROM public.junte_profiles WHERE id = v_uid;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, target_date, detail)
  VALUES (
    p_junte_id,
    v_uid,
    v_owner_name,
    CASE WHEN p_confirmed_date IS NULL THEN 'cleared_confirmed_date' ELSE 'confirmed_date' END,
    p_confirmed_date,
    COALESCE(v_updated.confirmed_time, '')
  );

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_my_juntes_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_result jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para ver tus juntes.' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(row_obj ORDER BY updated_at DESC),
    '[]'::jsonb
  ) INTO v_result
  FROM (
    SELECT
      j.updated_at,
      jsonb_build_object(
        'id', j.id,
        'owner_id', j.owner_id,
        'title', j.title,
        'description', j.description,
        'time_hint', j.time_hint,
        'location_hint', j.location_hint,
        'invite_code', CASE WHEN j.owner_id = v_uid OR j.allow_member_share_invite THEN j.invite_code ELSE NULL END,
        'allow_member_share_invite', j.allow_member_share_invite,
        'date_range_start', j.date_range_start,
        'date_range_end', j.date_range_end,
        'allowed_weekdays', j.allowed_weekdays,
        'red_on_any_unavailable', j.red_on_any_unavailable,
        'require_reason_on_unavailable', j.require_reason_on_unavailable,
        'allow_double_click_reason', j.allow_double_click_reason,
        'voting_locked', j.voting_locked,
        'time_mode', j.time_mode,
        'quorum_mode', j.quorum_mode,
        'quorum_value', j.quorum_value,
        'voting_deadline', j.voting_deadline,
        'confirmed_date', j.confirmed_date,
        'confirmed_time', j.confirmed_time,
        'confirmed_note', j.confirmed_note,
        'created_at', j.created_at,
        'updated_at', j.updated_at,
        'my_role', my_m.role,
        'owner_name', COALESCE(owner_p.display_name, 'Organizador'),
        'member_count', (SELECT count(*)::integer FROM public.junte_members m WHERE m.junte_id = j.id),
        'voted_member_count', (
          SELECT count(DISTINCT v.user_id)::integer
          FROM public.junte_votes v
          WHERE v.junte_id = j.id
            AND v.vote_date >= GREATEST(j.date_range_start, CURRENT_DATE - 1)
            AND v.vote_date <= j.date_range_end
        ),
        'top_date', top_pick.vote_date,
        'top_date_available', COALESCE(top_pick.avail_cnt, 0),
        'top_date_unavailable', COALESCE(top_pick.unavail_cnt, 0)
      ) AS row_obj
    FROM public.junte_members my_m
    JOIN public.juntes j ON j.id = my_m.junte_id
    LEFT JOIN public.junte_profiles owner_p ON owner_p.id = j.owner_id
    LEFT JOIN LATERAL (
      SELECT
        v.vote_date,
        count(DISTINCT v.user_id) FILTER (WHERE v.status = 'available')::integer AS avail_cnt,
        count(DISTINCT v.user_id) FILTER (WHERE v.status = 'unavailable')::integer AS unavail_cnt
      FROM public.junte_votes v
      WHERE v.junte_id = j.id
        AND v.vote_date >= GREATEST(j.date_range_start, CURRENT_DATE)
        AND v.vote_date <= j.date_range_end
        AND (EXTRACT(DOW FROM v.vote_date)::smallint = ANY(j.allowed_weekdays))
      GROUP BY v.vote_date
      HAVING count(DISTINCT v.user_id) FILTER (WHERE v.status = 'available') > 0
      ORDER BY
        (CASE WHEN count(DISTINCT v.user_id) FILTER (WHERE v.status = 'unavailable') = 0 THEN 1 ELSE 0 END) DESC,
        count(DISTINCT v.user_id) FILTER (WHERE v.status = 'available') DESC,
        count(DISTINCT v.user_id) FILTER (WHERE v.status = 'unavailable') ASC,
        v.vote_date ASC
      LIMIT 1
    ) top_pick ON true
    WHERE my_m.user_id = v_uid
  ) sub;

  RETURN v_result;
END;
$$;

REVOKE SELECT ON TABLE public.juntes FROM authenticated;
GRANT SELECT (
  id, owner_id, title, description, time_hint, location_hint,
  date_range_start, date_range_end, allowed_weekdays,
  red_on_any_unavailable, require_reason_on_unavailable, allow_double_click_reason,
  allow_member_share_invite, voting_locked,
  time_mode, quorum_mode, quorum_value, voting_deadline,
  confirmed_date, confirmed_time, confirmed_note,
  created_at, updated_at
) ON TABLE public.juntes TO authenticated;

REVOKE ALL ON FUNCTION public.upsert_junte_vote(uuid, date, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_junte_vote(uuid, date, text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.remove_junte_vote(uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_junte_vote(uuid, date, text) TO authenticated;

REVOKE ALL ON FUNCTION public.bulk_upsert_junte_votes(uuid, date[], text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bulk_upsert_junte_votes(uuid, date[], text, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.set_member_required(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_member_required(uuid, uuid, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.create_junte(
  text, text, text, text, date, date, smallint[], boolean, boolean, boolean, jsonb, text, text, integer, timestamptz
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_junte(
  text, text, text, text, date, date, smallint[], boolean, boolean, boolean, jsonb, text, text, integer, timestamptz
) TO authenticated;

REVOKE ALL ON FUNCTION public.update_junte_settings(
  uuid, text, text, text, text, date, date, smallint[], boolean, boolean, boolean, boolean, boolean, text, text, integer, timestamptz
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_junte_settings(
  uuid, text, text, text, text, date, date, smallint[], boolean, boolean, boolean, boolean, boolean, text, text, integer, timestamptz
) TO authenticated;

REVOKE ALL ON FUNCTION public.set_confirmed_date(uuid, date, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_confirmed_date(uuid, date, text, text, text) TO authenticated;
