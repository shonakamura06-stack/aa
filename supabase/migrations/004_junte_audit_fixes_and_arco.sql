-- 004: Second-audit fixes + ARCO self-service account deletion
-- Applied to Supabase project bwlrhifpfmknkpeyjypa as audit_fixes_ip_weekdays_realtime_and_account_delete

CREATE OR REPLACE FUNCTION public.get_junte_preview_by_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_code text := lower(btrim(COALESCE(p_code, '')));
  v_uid uuid := auth.uid();
  v_headers jsonb;
  v_raw_ip text;
  v_bucket text;
  v_junte public.juntes%ROWTYPE;
  v_owner_name text;
  v_member_count integer;
  v_is_member boolean := false;
BEGIN
  IF v_uid IS NOT NULL THEN
    v_bucket := 'preview:u:' || v_uid::text;
    PERFORM private.check_rate_limit(v_bucket, 40, 300);
  ELSE
    BEGIN
      v_headers := NULLIF(current_setting('request.headers', true), '')::jsonb;
    EXCEPTION WHEN OTHERS THEN
      v_headers := NULL;
    END;

    v_raw_ip := COALESCE(
      NULLIF(btrim(COALESCE(v_headers ->> 'cf-connecting-ip', '')), ''),
      NULLIF(btrim(COALESCE(v_headers ->> 'x-real-ip', '')), ''),
      NULLIF(btrim(split_part(COALESCE(v_headers ->> 'x-forwarded-for', ''), ',', 1)), '')
    );

    IF v_raw_ip IS NOT NULL THEN
      v_bucket := 'preview:ip:' || left(encode(extensions.digest(v_raw_ip, 'sha256'), 'hex'), 16);
      PERFORM private.check_rate_limit(v_bucket, 30, 300);
    ELSE
      v_bucket := 'preview:anon:fallback';
      PERFORM private.check_rate_limit(v_bucket, 60, 300);
    END IF;
  END IF;

  IF v_code !~ '^[a-f0-9]{24}$' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_CODE',
      'error', 'El código de invitación no tiene un formato válido.'
    );
  END IF;

  SELECT * INTO v_junte FROM public.juntes WHERE invite_code = v_code;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'error', 'No existe ningún junte con ese enlace o fue revocado.'
    );
  END IF;

  SELECT display_name INTO v_owner_name FROM public.junte_profiles WHERE id = v_junte.owner_id;
  SELECT count(*)::integer INTO v_member_count FROM public.junte_members WHERE junte_id = v_junte.id;

  IF v_uid IS NOT NULL THEN
    SELECT EXISTS(
      SELECT 1 FROM public.junte_members WHERE junte_id = v_junte.id AND user_id = v_uid
    ) INTO v_is_member;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'junte', jsonb_build_object(
      'id', v_junte.id,
      'title', v_junte.title,
      'description', v_junte.description,
      'time_hint', v_junte.time_hint,
      'location_hint', v_junte.location_hint,
      'owner_name', COALESCE(v_owner_name, 'Organizador'),
      'member_count', v_member_count,
      'already_member', v_is_member,
      'voting_locked', v_junte.voting_locked,
      'confirmed_date', v_junte.confirmed_date,
      'confirmed_time', v_junte.confirmed_time,
      'date_range_start', v_junte.date_range_start,
      'date_range_end', v_junte.date_range_end
    )
  );
END;
$$;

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
  p_voting_locked boolean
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
    voting_locked = COALESCE(p_voting_locked, false)
  WHERE id = p_junte_id
  RETURNING * INTO v_updated;

  SELECT COALESCE(display_name, 'Organizador') INTO v_owner_name
  FROM public.junte_profiles WHERE id = v_uid;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, detail)
  VALUES (p_junte_id, v_uid, v_owner_name, 'settings_updated', v_updated.title);

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_confirmed_date(
  p_junte_id uuid,
  p_confirmed_date date,
  p_confirmed_time text DEFAULT NULL::text
)
RETURNS public.juntes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_existing public.juntes%ROWTYPE;
  v_junte public.juntes%ROWTYPE;
  v_name text;
  v_clean_time text;
  v_dow smallint;
BEGIN
  IF v_uid IS NULL OR NOT public.is_junte_owner(p_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo el dueño puede fijar la fecha final.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('confirm_date:' || v_uid::text, 40, 300);

  SELECT * INTO v_existing FROM public.juntes WHERE id = p_junte_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: No se encontró este junte.' USING ERRCODE = 'P0002';
  END IF;

  IF p_confirmed_date IS NOT NULL THEN
    IF p_confirmed_date < (CURRENT_DATE - 1) THEN
      RAISE EXCEPTION 'PAST_DATE: No puedes fijar una fecha que ya pasó.' USING ERRCODE = '22023';
    END IF;
    IF p_confirmed_date < v_existing.date_range_start OR p_confirmed_date > v_existing.date_range_end THEN
      RAISE EXCEPTION 'INVALID_DATE: La fecha elegida está fuera del rango del junte.' USING ERRCODE = '22023';
    END IF;
    v_dow := EXTRACT(DOW FROM p_confirmed_date)::smallint;
    IF NOT (v_dow = ANY(v_existing.allowed_weekdays)) THEN
      RAISE EXCEPTION 'WEEKDAY_DISABLED: Ese día de la semana no está habilitado en los ajustes del junte.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  v_clean_time := CASE
    WHEN p_confirmed_time IS NULL OR btrim(p_confirmed_time) = '' THEN NULL
    ELSE private.sanitize_text(p_confirmed_time, false)
  END;

  UPDATE public.juntes
  SET confirmed_date = p_confirmed_date,
      confirmed_time = v_clean_time,
      updated_at = now()
  WHERE id = p_junte_id AND owner_id = v_uid
  RETURNING * INTO v_junte;

  SELECT COALESCE(display_name, 'Organizador') INTO v_name
  FROM public.junte_profiles WHERE id = v_uid;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, target_date, detail)
  VALUES (
    p_junte_id,
    v_uid,
    v_name,
    CASE WHEN p_confirmed_date IS NULL THEN 'cleared_confirmed_date' ELSE 'confirmed_date' END,
    p_confirmed_date,
    COALESCE(v_clean_time, '')
  );

  RETURN v_junte;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'junte_profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.junte_profiles;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para eliminar tu cuenta.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('delete_account:' || v_uid::text, 5, 3600);
  PERFORM set_config('app.allow_locked_vote_cleanup', '1', true);

  DELETE FROM public.junte_votes WHERE user_id = v_uid;
  DELETE FROM public.junte_bring_checks WHERE user_id = v_uid;
  DELETE FROM public.juntes WHERE owner_id = v_uid;
  DELETE FROM public.junte_members WHERE user_id = v_uid;
  DELETE FROM public.junte_profiles WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
