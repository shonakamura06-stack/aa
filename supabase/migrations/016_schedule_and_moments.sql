-- 016 · Horarios con zona y momentos intermedios (aditivo)
--
-- Decisiones de Sho (4 dic 2026):
--  * inicio y fin: se proponen al crear y se ajustan al confirmar;
--  * el fin es opcional y puede cruzar medianoche (22:00 → 02:00);
--  * la zona es la del lugar del junte (IANA), elegida por ciudad y corregible a mano;
--    si no se obtiene, el junte se crea igual y no se muestran equivalencias;
--  * los momentos son opcionales (título + hora + nota): cada miembro agrega los suyos
--    y el organizador puede editar todos.
--
-- Nada de esto toca datos existentes: columnas nuevas nullable y tabla nueva.
-- `time_hint` y `confirmed_time` se conservan como texto heredado para que los juntes
-- anteriores sigan funcionando. La aplicación los usa como respaldo cuando no hay
-- `starts_at`.

ALTER TABLE public.juntes
  ADD COLUMN IF NOT EXISTS starts_at time NULL,
  ADD COLUMN IF NOT EXISTS ends_at time NULL,
  ADD COLUMN IF NOT EXISTS place_timezone text NULL
    CHECK (place_timezone IS NULL OR (char_length(place_timezone) <= 64 AND place_timezone ~ '^[A-Za-z][A-Za-z0-9_+\-]*(/[A-Za-z0-9_+\-]+)*$')),
  ADD COLUMN IF NOT EXISTS place_label text NULL
    CHECK (place_label IS NULL OR char_length(place_label) <= 80);

COMMENT ON COLUMN public.juntes.starts_at IS
  'Hora de inicio en la zona de place_timezone. NULL = sin horario estructurado.';
COMMENT ON COLUMN public.juntes.ends_at IS
  'Hora de fin en la zona de place_timezone. NULL = fin abierto. Si es menor que starts_at, termina al día siguiente.';
COMMENT ON COLUMN public.juntes.place_timezone IS
  'Zona IANA del lugar (p. ej. America/La_Paz). NULL = sin zona; nunca se inventan equivalencias.';
COMMENT ON COLUMN public.juntes.place_label IS
  'Ciudad o lugar legible junto a la zona (p. ej. Santa Cruz de la Sierra).';

CREATE TABLE IF NOT EXISTS public.junte_moments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  junte_id uuid NOT NULL REFERENCES public.juntes(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  at_time time NOT NULL,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS junte_moments_junte_time_idx
  ON public.junte_moments (junte_id, at_time, created_at);

ALTER TABLE public.junte_moments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS moments_select_member ON public.junte_moments;
CREATE POLICY moments_select_member ON public.junte_moments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.junte_members m
      WHERE m.junte_id = junte_moments.junte_id AND m.user_id = auth.uid()
    )
  );

-- Sin políticas de INSERT/UPDATE/DELETE: se escribe solo por RPC SECURITY DEFINER,
-- igual que votos, lista y gastos.

CREATE OR REPLACE FUNCTION public.set_junte_schedule(
  p_junte_id uuid,
  p_starts_at time,
  p_ends_at time,
  p_place_timezone text,
  p_place_label text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_timezone text;
  v_label text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN: Inicia sesión para cambiar el horario.' USING ERRCODE = '42501';
  END IF;

  SELECT owner_id INTO v_owner FROM public.juntes WHERE id = p_junte_id;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Ese junte ya no existe.' USING ERRCODE = 'P0002';
  END IF;
  IF v_owner <> v_uid THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo quien organiza puede cambiar el horario.' USING ERRCODE = '42501';
  END IF;

  IF p_starts_at IS NOT NULL AND p_ends_at IS NOT NULL AND p_starts_at = p_ends_at THEN
    RAISE EXCEPTION 'INVALID_TIME: La hora de fin no puede ser igual a la de inicio.' USING ERRCODE = '22023';
  END IF;

  IF p_place_timezone IS NOT NULL AND btrim(p_place_timezone) <> '' THEN
    v_timezone := btrim(p_place_timezone);
    IF char_length(v_timezone) > 64
       OR v_timezone !~ '^[A-Za-z][A-Za-z0-9_+\-]*(/[A-Za-z0-9_+\-]+)*$' THEN
      RAISE EXCEPTION 'INVALID_TIMEZONE: Esa zona horaria no es válida.' USING ERRCODE = '22023';
    END IF;
  END IF;

  v_label := NULLIF(btrim(COALESCE(p_place_label, '')), '');
  IF v_label IS NOT NULL THEN
    v_label := left(private.sanitize_text(v_label, false), 80);
  END IF;

  PERFORM private.check_rate_limit('junte-schedule:' || v_uid::text, 120, 3600);

  UPDATE public.juntes
     SET starts_at = p_starts_at,
         ends_at = p_ends_at,
         place_timezone = v_timezone,
         place_label = v_label,
         updated_at = now()
   WHERE id = p_junte_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_junte_schedule(uuid, time, time, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_junte_schedule(uuid, time, time, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.upsert_junte_moment(
  p_junte_id uuid,
  p_moment_id uuid,
  p_title text,
  p_at_time time,
  p_note text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_is_member boolean := false;
  v_created_by uuid;
  v_count integer;
  v_title text;
  v_note text;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN: Inicia sesión para agregar momentos.' USING ERRCODE = '42501';
  END IF;

  SELECT owner_id INTO v_owner FROM public.juntes WHERE id = p_junte_id;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Ese junte ya no existe.' USING ERRCODE = 'P0002';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.junte_members WHERE junte_id = p_junte_id AND user_id = v_uid
  ) INTO v_is_member;
  IF v_owner <> v_uid AND NOT v_is_member THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo quienes participan en el junte pueden agregar momentos.' USING ERRCODE = '42501';
  END IF;

  IF p_at_time IS NULL THEN
    RAISE EXCEPTION 'INVALID_TIME: Elige una hora para el momento.' USING ERRCODE = '22023';
  END IF;

  v_title := btrim(COALESCE(p_title, ''));
  IF char_length(v_title) < 1 THEN
    RAISE EXCEPTION 'INVALID_TITLE: Escribe un título para el momento.' USING ERRCODE = '22023';
  END IF;
  v_title := left(private.sanitize_text(v_title, false), 80);
  v_note := left(private.sanitize_text(COALESCE(p_note, ''), true), 200);

  PERFORM private.check_rate_limit('junte-moment:' || v_uid::text, 60, 3600);

  IF p_moment_id IS NULL THEN
    SELECT count(*)::integer INTO v_count FROM public.junte_moments WHERE junte_id = p_junte_id;
    IF v_count >= 30 THEN
      RAISE EXCEPTION 'LIMIT_REACHED: Este junte ya tiene 30 momentos. Borra alguno para agregar otro.' USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO public.junte_moments (junte_id, created_by, title, at_time, note)
    VALUES (p_junte_id, v_uid, v_title, p_at_time, v_note)
    RETURNING id INTO v_id;
  ELSE
    SELECT created_by INTO v_created_by
      FROM public.junte_moments
     WHERE id = p_moment_id AND junte_id = p_junte_id;
    IF v_created_by IS NULL THEN
      RAISE EXCEPTION 'NOT_FOUND: Ese momento ya no existe.' USING ERRCODE = 'P0002';
    END IF;
    IF v_created_by <> v_uid AND v_owner <> v_uid THEN
      RAISE EXCEPTION 'FORBIDDEN: Solo quien lo creó o el organizador puede editarlo.' USING ERRCODE = '42501';
    END IF;

    UPDATE public.junte_moments
       SET title = v_title,
           at_time = p_at_time,
           note = v_note,
           updated_at = now()
     WHERE id = p_moment_id
    RETURNING id INTO v_id;
  END IF;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.upsert_junte_moment(uuid, uuid, text, time, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_junte_moment(uuid, uuid, text, time, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_junte_moment(p_junte_id uuid, p_moment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_created_by uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN: Inicia sesión.' USING ERRCODE = '42501';
  END IF;

  SELECT owner_id INTO v_owner FROM public.juntes WHERE id = p_junte_id;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'NOT_FOUND: Ese junte ya no existe.' USING ERRCODE = 'P0002';
  END IF;

  SELECT created_by INTO v_created_by
    FROM public.junte_moments
   WHERE id = p_moment_id AND junte_id = p_junte_id;
  IF v_created_by IS NULL THEN
    RETURN;
  END IF;
  IF v_created_by <> v_uid AND v_owner <> v_uid THEN
    RAISE EXCEPTION 'FORBIDDEN: Solo quien lo creó o el organizador puede borrarlo.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.junte_moments WHERE id = p_moment_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_junte_moment(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_junte_moment(uuid, uuid) TO authenticated;

-- Horario y momentos para la portada de invitación, sin datos privados.
CREATE OR REPLACE FUNCTION public.get_junte_public_schedule(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_code text := lower(btrim(COALESCE(p_code, '')));
  v_uid uuid := auth.uid();
  v_junte public.juntes%ROWTYPE;
  v_moments jsonb;
BEGIN
  IF v_uid IS NOT NULL THEN
    PERFORM private.check_rate_limit('schedule:u:' || v_uid::text, 40, 300);
  ELSE
    PERFORM private.check_rate_limit('schedule:anon', 60, 300);
  END IF;

  IF v_code !~ '^[a-f0-9]{24}$' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_CODE');
  END IF;

  SELECT * INTO v_junte FROM public.juntes WHERE invite_code = v_code;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', m.id,
           'title', m.title,
           'at_time', to_char(m.at_time, 'HH24:MI'),
           'note', m.note,
           'created_by', m.created_by
         ) ORDER BY m.at_time, m.created_at), '[]'::jsonb)
    INTO v_moments
    FROM public.junte_moments m
   WHERE m.junte_id = v_junte.id;

  RETURN jsonb_build_object(
    'ok', true,
    'starts_at', CASE WHEN v_junte.starts_at IS NULL THEN NULL ELSE to_char(v_junte.starts_at, 'HH24:MI') END,
    'ends_at', CASE WHEN v_junte.ends_at IS NULL THEN NULL ELSE to_char(v_junte.ends_at, 'HH24:MI') END,
    'place_timezone', v_junte.place_timezone,
    'place_label', v_junte.place_label,
    'moments', v_moments
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_junte_public_schedule(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_junte_public_schedule(text) TO anon, authenticated;
