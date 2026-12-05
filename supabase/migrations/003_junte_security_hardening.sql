-- 003: Security hardening (least-privilege grants, RPC-only writes, bring-check cleanup,
-- IP-scoped anon preview rate limit + pruning, consistent voting_locked delete guard,
-- concurrent-safe bring sort_order, and audited update_junte_settings RPC).
-- Applied to Supabase project bwlrhifpfmknkpeyjypa as harden_rls_grants_rpcs_and_cleanup.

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
BEGIN
  IF random() < 0.05 THEN
    DELETE FROM private.rate_limits
    WHERE window_start < (v_now - interval '24 hours');
  END IF;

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
  RETURNING hits INTO v_hits;

  IF v_hits > p_max_hits THEN
    RAISE EXCEPTION 'RATE_LIMITED: Demasiados intentos. Espera unos minutos antes de reintentar.'
      USING ERRCODE = 'P0001';
  END IF;
END;
$$;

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
      NULLIF(btrim(split_part(COALESCE(v_headers ->> 'x-forwarded-for', ''), ',', 1)), ''),
      NULLIF(btrim(COALESCE(v_headers ->> 'cf-connecting-ip', '')), ''),
      NULLIF(btrim(COALESCE(v_headers ->> 'x-real-ip', '')), '')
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

CREATE OR REPLACE FUNCTION public.guard_junte_vote_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_locked boolean;
BEGIN
  IF current_setting('app.allow_locked_vote_cleanup', true) = '1' THEN
    RETURN OLD;
  END IF;

  SELECT voting_locked INTO v_locked FROM public.juntes WHERE id = OLD.junte_id;
  IF COALESCE(v_locked, false) THEN
    RAISE EXCEPTION 'LOCKED: La votación está cerrada por el organizador.' USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public.kick_junte_member(p_junte_id uuid, p_target_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner_name text;
  v_target_name text;
  v_deleted integer := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.is_junte_owner(p_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo el dueño puede gestionar miembros.' USING ERRCODE = '42501';
  END IF;

  IF p_target_user_id = v_uid THEN
    RAISE EXCEPTION 'INVALID_ACTION: El dueño no puede expulsarse a sí mismo.' USING ERRCODE = '22023';
  END IF;

  PERFORM private.check_rate_limit('kick_member:' || v_uid::text, 40, 300);

  SELECT COALESCE(display_name, 'Participante') INTO v_target_name
  FROM public.junte_profiles WHERE id = p_target_user_id;

  PERFORM set_config('app.allow_locked_vote_cleanup', '1', true);
  DELETE FROM public.junte_votes WHERE junte_id = p_junte_id AND user_id = p_target_user_id;
  DELETE FROM public.junte_bring_checks WHERE junte_id = p_junte_id AND user_id = p_target_user_id;
  DELETE FROM public.junte_members WHERE junte_id = p_junte_id AND user_id = p_target_user_id AND role <> 'owner';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted > 0 THEN
    SELECT COALESCE(display_name, 'Organizador') INTO v_owner_name
    FROM public.junte_profiles WHERE id = v_uid;
    INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, detail)
    VALUES (p_junte_id, v_uid, v_owner_name, 'member_removed', v_target_name);
  END IF;

  RETURN v_deleted > 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_junte(p_junte_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión primero.' USING ERRCODE = '42501';
  END IF;

  SELECT role INTO v_role FROM public.junte_members WHERE junte_id = p_junte_id AND user_id = v_uid;
  IF v_role IS NULL THEN
    RETURN false;
  END IF;
  IF v_role = 'owner' THEN
    RAISE EXCEPTION 'FORBIDDEN: El dueño no puede abandonar su propio junte (puedes eliminarlo en ajustes).' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(display_name, 'Participante') INTO v_name
  FROM public.junte_profiles WHERE id = v_uid;

  PERFORM set_config('app.allow_locked_vote_cleanup', '1', true);
  DELETE FROM public.junte_votes WHERE junte_id = p_junte_id AND user_id = v_uid;
  DELETE FROM public.junte_bring_checks WHERE junte_id = p_junte_id AND user_id = v_uid;
  DELETE FROM public.junte_members WHERE junte_id = p_junte_id AND user_id = v_uid;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, detail)
  VALUES (p_junte_id, v_uid, v_name, 'member_removed', v_name || ' salió del junte');

  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_bring_item(
  p_junte_id uuid,
  p_label text,
  p_note text DEFAULT ''::text
)
RETURNS public.junte_bring_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_next_order integer;
  v_item public.junte_bring_items%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para editar la lista.' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_junte_owner(p_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo el creador del junte puede agregar cosas para llevar.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('bring_edit:' || v_uid::text, 80, 300);

  PERFORM 1 FROM public.juntes WHERE id = p_junte_id FOR UPDATE;

  SELECT COALESCE(MAX(sort_order) + 1, 0) INTO v_next_order
  FROM public.junte_bring_items
  WHERE junte_id = p_junte_id;

  INSERT INTO public.junte_bring_items (junte_id, label, note, sort_order, created_by)
  VALUES (p_junte_id, p_label, COALESCE(p_note, ''), v_next_order, v_uid)
  RETURNING * INTO v_item;

  RETURN v_item;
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

  IF v_existing.confirmed_date IS NOT NULL AND (
    v_existing.confirmed_date < p_date_range_start OR v_existing.confirmed_date > p_date_range_end
  ) THEN
    RAISE EXCEPTION 'INVALID_DATE: La fecha confirmada (%) queda fuera del nuevo rango. Quita la confirmación primero o amplía el rango.',
      to_char(v_existing.confirmed_date, 'DD/MM/YYYY')
      USING ERRCODE = '22023';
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

DROP POLICY IF EXISTS votes_insert_own_member ON public.junte_votes;
DROP POLICY IF EXISTS votes_update_own_member ON public.junte_votes;
DROP POLICY IF EXISTS votes_delete_own_member ON public.junte_votes;
DROP POLICY IF EXISTS members_delete_self_or_owner ON public.junte_members;
DROP POLICY IF EXISTS bring_checks_insert_self ON public.junte_bring_checks;
DROP POLICY IF EXISTS bring_checks_delete_self ON public.junte_bring_checks;
DROP POLICY IF EXISTS bring_items_insert_owner ON public.junte_bring_items;
DROP POLICY IF EXISTS bring_items_update_owner ON public.junte_bring_items;
DROP POLICY IF EXISTS bring_items_delete_owner ON public.junte_bring_items;
DROP POLICY IF EXISTS juntes_update_owner ON public.juntes;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.juntes,
  public.junte_members,
  public.junte_votes,
  public.junte_activity,
  public.junte_bring_items,
  public.junte_bring_checks,
  public.junte_profiles
TO authenticated;

GRANT DELETE ON TABLE public.juntes TO authenticated;
GRANT UPDATE (display_name, avatar_tone) ON TABLE public.junte_profiles TO authenticated;

GRANT EXECUTE ON FUNCTION public.get_junte_preview_by_code(text) TO anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_junte_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_junte_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_junte_with(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_junte(text, text, text, text, date, date, smallint[], boolean, boolean, boolean, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_junte_by_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_junte_vote(uuid, date, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_junte_vote(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_junte_settings(uuid, text, text, text, text, date, date, smallint[], boolean, boolean, boolean, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_confirmed_date(uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rotate_invite_code(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kick_junte_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_junte(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_bring_item(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_bring_item(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_bring_item(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_bring_check(uuid) TO authenticated;
