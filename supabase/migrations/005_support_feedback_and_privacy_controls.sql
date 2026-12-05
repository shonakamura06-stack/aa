-- 005: Real support/ARCO/feedback intake + server-side invite_code privacy control + rich dashboard summary
-- Applied to Supabase project bwlrhifpfmknkpeyjypa as support_feedback_and_privacy_controls

CREATE TABLE IF NOT EXISTS public.junte_support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NULL REFERENCES public.junte_profiles(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('soporte', 'arco', 'bug', 'sugerencia')),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  reply_contact text NOT NULL DEFAULT '' CHECK (char_length(reply_contact) <= 140),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 2 AND 140),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 5 AND 2500),
  page_path text NOT NULL DEFAULT '/' CHECK (char_length(page_path) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_junte_support_messages_created
  ON public.junte_support_messages(created_at DESC);

ALTER TABLE public.junte_support_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.junte_support_messages FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.junte_support_messages FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_support_message(
  p_category text,
  p_name text,
  p_reply_contact text DEFAULT ''::text,
  p_subject text DEFAULT ''::text,
  p_message text DEFAULT ''::text,
  p_page_path text DEFAULT '/'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_headers jsonb;
  v_raw_ip text;
  v_bucket text;
  v_cat text := lower(btrim(COALESCE(p_category, 'soporte')));
  v_name text := private.sanitize_text(COALESCE(p_name, ''), false);
  v_contact text := private.sanitize_text(COALESCE(p_reply_contact, ''), false);
  v_subject text := private.sanitize_text(COALESCE(p_subject, ''), false);
  v_message text := private.sanitize_text(COALESCE(p_message, ''), true);
  v_path text := left(private.sanitize_text(COALESCE(p_page_path, '/'), false), 200);
  v_id uuid;
BEGIN
  IF v_uid IS NOT NULL THEN
    v_bucket := 'support:u:' || v_uid::text;
    PERFORM private.check_rate_limit(v_bucket, 10, 3600);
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
      v_bucket := 'support:ip:' || left(encode(extensions.digest(v_raw_ip, 'sha256'), 'hex'), 16);
      PERFORM private.check_rate_limit(v_bucket, 5, 3600);
    ELSE
      PERFORM private.check_rate_limit('support:anon:fallback', 15, 3600);
    END IF;
  END IF;

  IF v_cat NOT IN ('soporte', 'arco', 'bug', 'sugerencia') THEN
    RAISE EXCEPTION 'INVALID_ITEM: Categoría no válida.' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_name) < 2 OR char_length(v_name) > 80 THEN
    RAISE EXCEPTION 'INVALID_NAME: Escribe tu nombre (entre 2 y 80 caracteres).' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_contact) > 140 THEN
    RAISE EXCEPTION 'INVALID_ITEM: El medio de respuesta es demasiado largo.' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_subject) < 2 OR char_length(v_subject) > 140 THEN
    RAISE EXCEPTION 'INVALID_ITEM: Escribe un asunto breve (entre 2 y 140 caracteres).' USING ERRCODE = '22023';
  END IF;
  IF char_length(v_message) < 5 OR char_length(v_message) > 2500 THEN
    RAISE EXCEPTION 'INVALID_ITEM: Tu mensaje debe tener entre 5 y 2500 caracteres.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.junte_support_messages (
    user_id, category, name, reply_contact, subject, message, page_path
  ) VALUES (
    v_uid, v_cat, v_name, v_contact, v_subject, v_message, v_path
  )
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_support_message(text, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_support_message(text, text, text, text, text, text) TO anon, authenticated;

ALTER TABLE public.juntes
  ADD COLUMN IF NOT EXISTS allow_member_share_invite boolean NOT NULL DEFAULT true;

DROP FUNCTION IF EXISTS public.update_junte_settings(
  uuid, text, text, text, text, date, date, smallint[], boolean, boolean, boolean, boolean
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
  p_allow_member_share_invite boolean DEFAULT true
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
    allow_member_share_invite = COALESCE(p_allow_member_share_invite, true)
  WHERE id = p_junte_id
  RETURNING * INTO v_updated;

  SELECT COALESCE(display_name, 'Organizador') INTO v_owner_name
  FROM public.junte_profiles WHERE id = v_uid;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, detail)
  VALUES (p_junte_id, v_uid, v_owner_name, 'settings_updated', v_updated.title);

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_junte_invite_code(p_junte_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_junte public.juntes%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_junte_member(p_junte_id) THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_junte FROM public.juntes WHERE id = p_junte_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_junte.owner_id = v_uid OR v_junte.allow_member_share_invite THEN
    RETURN v_junte.invite_code;
  END IF;

  RETURN NULL;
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
        'confirmed_date', j.confirmed_date,
        'confirmed_time', j.confirmed_time,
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
        count(*) FILTER (WHERE v.status = 'available')::integer AS avail_cnt,
        count(*) FILTER (WHERE v.status = 'unavailable')::integer AS unavail_cnt
      FROM public.junte_votes v
      WHERE v.junte_id = j.id
        AND v.vote_date >= GREATEST(j.date_range_start, CURRENT_DATE)
        AND v.vote_date <= j.date_range_end
        AND (EXTRACT(DOW FROM v.vote_date)::smallint = ANY(j.allowed_weekdays))
      GROUP BY v.vote_date
      HAVING count(*) FILTER (WHERE v.status = 'available') > 0
      ORDER BY
        (CASE WHEN count(*) FILTER (WHERE v.status = 'unavailable') = 0 THEN 1 ELSE 0 END) DESC,
        count(*) FILTER (WHERE v.status = 'available') DESC,
        count(*) FILTER (WHERE v.status = 'unavailable') ASC,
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
  allow_member_share_invite, voting_locked, confirmed_date, confirmed_time,
  created_at, updated_at
) ON TABLE public.juntes TO authenticated;

REVOKE ALL ON FUNCTION public.update_junte_settings(
  uuid, text, text, text, text, date, date, smallint[], boolean, boolean, boolean, boolean, boolean
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_junte_settings(
  uuid, text, text, text, text, date, date, smallint[], boolean, boolean, boolean, boolean, boolean
) TO authenticated;

REVOKE ALL ON FUNCTION public.get_junte_invite_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_junte_invite_code(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.list_my_juntes_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_juntes_summary() TO authenticated;
