-- 002: Checklist de cosas recomendadas para llevar por el creador del junte
-- Applied to Supabase project bwlrhifpfmknkpeyjypa

CREATE TABLE IF NOT EXISTS public.junte_bring_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  junte_id uuid NOT NULL REFERENCES public.juntes(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 120),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 180),
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid NULL REFERENCES public.junte_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, junte_id)
);

CREATE INDEX IF NOT EXISTS idx_junte_bring_items_junte_order
  ON public.junte_bring_items(junte_id, sort_order, created_at);

CREATE TABLE IF NOT EXISTS public.junte_bring_checks (
  item_id uuid NOT NULL,
  junte_id uuid NOT NULL REFERENCES public.juntes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.junte_profiles(id) ON DELETE CASCADE,
  checked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_id, user_id),
  FOREIGN KEY (item_id, junte_id)
    REFERENCES public.junte_bring_items(id, junte_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_junte_bring_checks_junte
  ON public.junte_bring_checks(junte_id, item_id);

CREATE OR REPLACE FUNCTION public.guard_bring_item_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  NEW.label := private.sanitize_text(NEW.label, false);
  NEW.note := private.sanitize_text(COALESCE(NEW.note, ''), false);

  IF char_length(NEW.label) < 1 OR char_length(NEW.label) > 120 THEN
    RAISE EXCEPTION 'INVALID_ITEM: Cada cosa para llevar debe tener entre 1 y 120 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.junte_id IS DISTINCT FROM OLD.junte_id THEN
      RAISE EXCEPTION 'FORBIDDEN: No puedes mover un ítem a otro junte.'
        USING ERRCODE = '42501';
    END IF;
    NEW.updated_at := now();
  ELSE
    SELECT count(*) INTO v_count
    FROM public.junte_bring_items
    WHERE junte_id = NEW.junte_id;

    IF v_count >= 60 THEN
      RAISE EXCEPTION 'LIMIT_REACHED: Máximo 60 cosas recomendadas por junte.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_bring_item_write ON public.junte_bring_items;
CREATE TRIGGER trg_guard_bring_item_write
  BEFORE INSERT OR UPDATE ON public.junte_bring_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_bring_item_write();

ALTER TABLE public.junte_bring_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.junte_bring_items FORCE ROW LEVEL SECURITY;

ALTER TABLE public.junte_bring_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.junte_bring_checks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bring_items_select_member ON public.junte_bring_items;
CREATE POLICY bring_items_select_member
  ON public.junte_bring_items
  FOR SELECT TO authenticated
  USING (public.is_junte_member(junte_id));

DROP POLICY IF EXISTS bring_items_insert_owner ON public.junte_bring_items;
CREATE POLICY bring_items_insert_owner
  ON public.junte_bring_items
  FOR INSERT TO authenticated
  WITH CHECK (public.is_junte_owner(junte_id));

DROP POLICY IF EXISTS bring_items_update_owner ON public.junte_bring_items;
CREATE POLICY bring_items_update_owner
  ON public.junte_bring_items
  FOR UPDATE TO authenticated
  USING (public.is_junte_owner(junte_id))
  WITH CHECK (public.is_junte_owner(junte_id));

DROP POLICY IF EXISTS bring_items_delete_owner ON public.junte_bring_items;
CREATE POLICY bring_items_delete_owner
  ON public.junte_bring_items
  FOR DELETE TO authenticated
  USING (public.is_junte_owner(junte_id));

DROP POLICY IF EXISTS bring_checks_select_member ON public.junte_bring_checks;
CREATE POLICY bring_checks_select_member
  ON public.junte_bring_checks
  FOR SELECT TO authenticated
  USING (public.is_junte_member(junte_id));

DROP POLICY IF EXISTS bring_checks_insert_self ON public.junte_bring_checks;
CREATE POLICY bring_checks_insert_self
  ON public.junte_bring_checks
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.is_junte_member(junte_id));

DROP POLICY IF EXISTS bring_checks_delete_self ON public.junte_bring_checks;
CREATE POLICY bring_checks_delete_self
  ON public.junte_bring_checks
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id AND public.is_junte_member(junte_id));

DROP FUNCTION IF EXISTS public.create_junte(
  text, text, text, text, date, date, smallint[], boolean, boolean, boolean
);

CREATE OR REPLACE FUNCTION public.create_junte(
  p_title text,
  p_description text DEFAULT ''::text,
  p_time_hint text DEFAULT ''::text,
  p_location_hint text DEFAULT ''::text,
  p_date_range_start date DEFAULT CURRENT_DATE,
  p_date_range_end date DEFAULT (CURRENT_DATE + 45),
  p_allowed_weekdays smallint[] DEFAULT ARRAY[0,1,2,3,4,5,6]::smallint[],
  p_red_on_any_unavailable boolean DEFAULT true,
  p_require_reason_on_unavailable boolean DEFAULT false,
  p_allow_double_click_reason boolean DEFAULT true,
  p_bring_items jsonb DEFAULT '[]'::jsonb
)
RETURNS public.juntes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text;
  v_junte public.juntes%ROWTYPE;
  v_elem jsonb;
  v_idx integer := 0;
  v_label text;
  v_note text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para crear un junte.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('create_junte:' || v_uid::text, 20, 3600);

  SELECT display_name INTO v_name FROM public.junte_profiles WHERE id = v_uid;
  IF v_name IS NULL THEN
    INSERT INTO public.junte_profiles (id, display_name)
    VALUES (v_uid, 'Organizador')
    ON CONFLICT (id) DO NOTHING;
    v_name := 'Organizador';
  END IF;

  INSERT INTO public.juntes (
    owner_id, title, description, time_hint, location_hint,
    date_range_start, date_range_end, allowed_weekdays,
    red_on_any_unavailable, require_reason_on_unavailable, allow_double_click_reason
  ) VALUES (
    v_uid,
    private.sanitize_text(p_title, false),
    private.sanitize_text(p_description, true),
    private.sanitize_text(p_time_hint, false),
    private.sanitize_text(p_location_hint, false),
    COALESCE(p_date_range_start, current_date),
    COALESCE(p_date_range_end, current_date + 45),
    COALESCE(p_allowed_weekdays, ARRAY[0,1,2,3,4,5,6]::smallint[]),
    COALESCE(p_red_on_any_unavailable, true),
    COALESCE(p_require_reason_on_unavailable, false),
    COALESCE(p_allow_double_click_reason, true)
  )
  RETURNING * INTO v_junte;

  INSERT INTO public.junte_members (junte_id, user_id, role)
  VALUES (v_junte.id, v_uid, 'owner');

  IF p_bring_items IS NOT NULL AND jsonb_typeof(p_bring_items) = 'array' THEN
    FOR v_elem IN SELECT value FROM jsonb_array_elements(p_bring_items)
    LOOP
      EXIT WHEN v_idx >= 60;
      IF jsonb_typeof(v_elem) = 'string' THEN
        v_label := private.sanitize_text(v_elem #>> '{}', false);
        v_note := '';
      ELSIF jsonb_typeof(v_elem) = 'object' THEN
        v_label := private.sanitize_text(COALESCE(v_elem ->> 'label', ''), false);
        v_note := private.sanitize_text(COALESCE(v_elem ->> 'note', ''), false);
      ELSE
        CONTINUE;
      END IF;

      IF char_length(v_label) >= 1 THEN
        INSERT INTO public.junte_bring_items (junte_id, label, note, sort_order, created_by)
        VALUES (v_junte.id, left(v_label, 120), left(v_note, 180), v_idx, v_uid);
        v_idx := v_idx + 1;
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action, detail)
  VALUES (v_junte.id, v_uid, v_name, 'created', v_junte.title);

  RETURN v_junte;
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

  SELECT COALESCE(MAX(sort_order) + 1, 0) INTO v_next_order
  FROM public.junte_bring_items
  WHERE junte_id = p_junte_id;

  INSERT INTO public.junte_bring_items (junte_id, label, note, sort_order, created_by)
  VALUES (p_junte_id, p_label, COALESCE(p_note, ''), v_next_order, v_uid)
  RETURNING * INTO v_item;

  RETURN v_item;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_bring_item(
  p_item_id uuid,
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
  v_junte_id uuid;
  v_item public.junte_bring_items%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para editar la lista.' USING ERRCODE = '42501';
  END IF;

  SELECT junte_id INTO v_junte_id
  FROM public.junte_bring_items
  WHERE id = p_item_id;

  IF v_junte_id IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: No se encontró ese elemento en la lista.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_junte_owner(v_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo el creador del junte puede editar esta lista.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('bring_edit:' || v_uid::text, 80, 300);

  UPDATE public.junte_bring_items
  SET label = p_label,
      note = COALESCE(p_note, '')
  WHERE id = p_item_id
  RETURNING * INTO v_item;

  RETURN v_item;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_bring_item(p_item_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_junte_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para editar la lista.' USING ERRCODE = '42501';
  END IF;

  SELECT junte_id INTO v_junte_id
  FROM public.junte_bring_items
  WHERE id = p_item_id;

  IF v_junte_id IS NULL THEN
    RETURN false;
  END IF;

  IF NOT public.is_junte_owner(v_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo el creador del junte puede quitar elementos.'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.junte_bring_items WHERE id = p_item_id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_bring_check(p_item_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_junte_id uuid;
  v_existed boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para marcar la lista.' USING ERRCODE = '42501';
  END IF;

  SELECT junte_id INTO v_junte_id
  FROM public.junte_bring_items
  WHERE id = p_item_id;

  IF v_junte_id IS NULL OR NOT public.is_junte_member(v_junte_id) THEN
    RAISE EXCEPTION 'FORBIDDEN: No tienes acceso a este junte.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('bring_check:' || v_uid::text, 160, 60);

  DELETE FROM public.junte_bring_checks
  WHERE item_id = p_item_id AND user_id = v_uid;

  v_existed := FOUND;

  IF NOT v_existed THEN
    INSERT INTO public.junte_bring_checks (item_id, junte_id, user_id)
    VALUES (p_item_id, v_junte_id, v_uid)
    ON CONFLICT (item_id, user_id) DO NOTHING;

    RETURN jsonb_build_object(
      'item_id', p_item_id,
      'junte_id', v_junte_id,
      'user_id', v_uid,
      'checked', true
    );
  END IF;

  RETURN jsonb_build_object(
    'item_id', p_item_id,
    'junte_id', v_junte_id,
    'user_id', v_uid,
    'checked', false
  );
END;
$$;

REVOKE ALL ON TABLE public.junte_bring_items FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.junte_bring_checks FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.junte_bring_items TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.junte_bring_checks TO authenticated;

REVOKE ALL ON FUNCTION public.create_junte(text, text, text, text, date, date, smallint[], boolean, boolean, boolean, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_junte(text, text, text, text, date, date, smallint[], boolean, boolean, boolean, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.add_bring_item(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_bring_item(uuid, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.update_bring_item(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_bring_item(uuid, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_bring_item(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_bring_item(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.toggle_bring_check(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_bring_check(uuid) TO authenticated;
