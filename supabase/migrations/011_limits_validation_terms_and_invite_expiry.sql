-- ============================================================================
-- 011 · Límites duros, validación de datos, aceptación de términos y
--       expiración opcional de invitaciones
-- ----------------------------------------------------------------------------
-- Objetivo: que los topes y validaciones vivan en la base de datos, no solo en
-- la interfaz. Aunque alguien llame a PostgREST directamente (bypass del SPA),
-- estas reglas se aplican igual.
--
-- Nota sobre CHECKs: se añaden como NOT VALID para no romper filas históricas;
-- Postgres los aplica a todo INSERT/UPDATE nuevo. Se puede validar más adelante
-- con ALTER TABLE ... VALIDATE CONSTRAINT.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Aceptación de Términos y Privacidad (con fecha y versión)
-- ---------------------------------------------------------------------------
ALTER TABLE public.junte_profiles
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS terms_version text;

CREATE OR REPLACE FUNCTION public.accept_terms(p_version text)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_version text := btrim(COALESCE(p_version, ''));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para aceptar los términos.' USING ERRCODE = '42501';
  END IF;

  IF v_version = '' OR char_length(v_version) > 32 THEN
    RAISE EXCEPTION 'INVALID_VERSION: Versión de términos inválida.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.junte_profiles
     SET terms_accepted_at = COALESCE(terms_accepted_at, v_now),
         terms_version = v_version,
         updated_at = v_now
   WHERE id = v_uid;

  IF NOT FOUND THEN
    INSERT INTO public.junte_profiles (id, display_name, terms_accepted_at, terms_version)
    VALUES (v_uid, 'Amigo', v_now, v_version)
    ON CONFLICT (id) DO UPDATE
      SET terms_accepted_at = COALESCE(public.junte_profiles.terms_accepted_at, v_now),
          terms_version = EXCLUDED.terms_version;
  END IF;

  RETURN v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_terms(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_terms(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2) Validación de enlaces (solo https; mapas con dominio permitido)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.assert_safe_link(p_url text, p_label text, p_allowlist text[] DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v text := btrim(COALESCE(p_url, ''));
  v_host text;
BEGIN
  IF v = '' THEN
    RETURN;
  END IF;

  IF char_length(v) > 500 THEN
    RAISE EXCEPTION 'INVALID_LINK: El enlace de % es demasiado largo (máx. 500 caracteres).', p_label
      USING ERRCODE = '22023';
  END IF;

  IF v !~* '^https://[a-z0-9]' THEN
    RAISE EXCEPTION 'INVALID_LINK: El enlace de % debe empezar por https://', p_label
      USING ERRCODE = '22023';
  END IF;

  -- host = primera parte tras el esquema, sin userinfo ni puerto ni punto final
  v_host := lower(split_part(split_part(v, '://', 2), '/', 1));
  v_host := regexp_replace(v_host, '^.*@', '');
  v_host := split_part(v_host, ':', 1);
  v_host := rtrim(v_host, '.');

  IF v_host = '' OR v_host !~ '^[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'INVALID_LINK: El enlace de % no tiene un dominio válido.', p_label
      USING ERRCODE = '22023';
  END IF;

  IF p_allowlist IS NOT NULL AND NOT (v_host = ANY (p_allowlist)) THEN
    RAISE EXCEPTION 'INVALID_LINK: El enlace de % debe apuntar a un mapa conocido (Google Maps, Waze, OpenStreetMap o Apple Maps).', p_label
      USING ERRCODE = '22023';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION private.assert_safe_link(text, text, text[]) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Topes por usuario / por junte y validación en inserción directa
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_plan_limits()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
  v_maps text[] := ARRAY[
    'maps.google.com', 'www.google.com', 'google.com', 'maps.google.com.bo',
    'maps.app.goo.gl', 'goo.gl', 'maps.apple.com', 'geo.apple.com',
    'waze.com', 'www.waze.com', 'ul.waze.com',
    'openstreetmap.org', 'www.openstreetmap.org', 'osm.org', 'www.osm.org'
  ];
BEGIN
  IF TG_TABLE_NAME = 'juntes' THEN
    IF TG_OP = 'INSERT' THEN
      SELECT count(*) INTO v_count FROM public.juntes WHERE owner_id = NEW.owner_id;
      IF v_count >= 60 THEN
        RAISE EXCEPTION 'LIMIT_REACHED: Llegaste al máximo de 60 juntes. Elimina alguno antiguo para crear otro.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;

    IF TG_OP = 'INSERT' OR NEW.location_url IS DISTINCT FROM OLD.location_url THEN
      PERFORM private.assert_safe_link(NEW.location_url, 'lugar', v_maps);
    END IF;

    IF TG_OP = 'INSERT' OR NEW.photos_url IS DISTINCT FROM OLD.photos_url THEN
      PERFORM private.assert_safe_link(NEW.photos_url, 'álbum de fotos', NULL);
    END IF;

  ELSIF TG_TABLE_NAME = 'junte_members' THEN
    SELECT count(*) INTO v_count FROM public.junte_members WHERE junte_id = NEW.junte_id;
    IF v_count >= 100 THEN
      RAISE EXCEPTION 'LIMIT_REACHED: Un junte admite hasta 100 personas.' USING ERRCODE = 'P0001';
    END IF;

  ELSIF TG_TABLE_NAME = 'junte_bring_items' THEN
    SELECT count(*) INTO v_count FROM public.junte_bring_items WHERE junte_id = NEW.junte_id;
    IF v_count >= 80 THEN
      RAISE EXCEPTION 'LIMIT_REACHED: La lista "Qué llevar" admite hasta 80 ítems.' USING ERRCODE = 'P0001';
    END IF;

  ELSIF TG_TABLE_NAME = 'junte_votes' THEN
    PERFORM private.check_rate_limit('vote:' || NEW.user_id::text, 600, 3600);

  ELSIF TG_TABLE_NAME = 'junte_support_messages' THEN
    PERFORM private.check_rate_limit('support:' || COALESCE(auth.uid(), NEW.user_id)::text, 10, 3600);
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_plan_limits() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_plan_limits ON public.juntes;
CREATE TRIGGER trg_enforce_plan_limits
  BEFORE INSERT OR UPDATE OF location_url, photos_url ON public.juntes
  FOR EACH ROW EXECUTE FUNCTION private.enforce_plan_limits();

DROP TRIGGER IF EXISTS trg_enforce_plan_limits ON public.junte_members;
CREATE TRIGGER trg_enforce_plan_limits
  BEFORE INSERT ON public.junte_members
  FOR EACH ROW EXECUTE FUNCTION private.enforce_plan_limits();

DROP TRIGGER IF EXISTS trg_enforce_plan_limits ON public.junte_bring_items;
CREATE TRIGGER trg_enforce_plan_limits
  BEFORE INSERT ON public.junte_bring_items
  FOR EACH ROW EXECUTE FUNCTION private.enforce_plan_limits();

DROP TRIGGER IF EXISTS trg_enforce_plan_limits ON public.junte_votes;
CREATE TRIGGER trg_enforce_plan_limits
  BEFORE INSERT ON public.junte_votes
  FOR EACH ROW EXECUTE FUNCTION private.enforce_plan_limits();

DROP TRIGGER IF EXISTS trg_enforce_plan_limits ON public.junte_support_messages;
CREATE TRIGGER trg_enforce_plan_limits
  BEFORE INSERT ON public.junte_support_messages
  FOR EACH ROW EXECUTE FUNCTION private.enforce_plan_limits();

-- ---------------------------------------------------------------------------
-- 4) CHECKs de longitud (NOT VALID: aplican a filas nuevas/actualizadas)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT * FROM (VALUES
      ('juntes', 'juntes_title_len', 'char_length(btrim(title)) BETWEEN 3 AND 120'),
      ('juntes', 'juntes_description_len', 'char_length(COALESCE(description, '''')) <= 2000'),
      ('juntes', 'juntes_time_hint_len', 'char_length(COALESCE(time_hint, '''')) <= 40'),
      ('juntes', 'juntes_location_hint_len', 'char_length(COALESCE(location_hint, '''')) <= 160'),
      ('juntes', 'juntes_location_address_len', 'char_length(COALESCE(location_address, '''')) <= 240'),
      ('juntes', 'juntes_location_url_len', 'char_length(COALESCE(location_url, '''')) <= 500'),
      ('juntes', 'juntes_photos_url_len', 'char_length(COALESCE(photos_url, '''')) <= 500'),
      ('juntes', 'juntes_confirmed_note_len', 'char_length(COALESCE(confirmed_note, '''')) <= 280'),
      ('juntes', 'juntes_bring_titles_len', 'char_length(COALESCE(bring_title, '''')) <= 60 AND char_length(COALESCE(bring_everyone_title, '''')) <= 60'),
      ('junte_votes', 'junte_votes_reason_len', 'char_length(COALESCE(reason, '''')) <= 280'),
      ('junte_votes', 'junte_votes_emoji_len', 'char_length(COALESCE(emoji, '''')) <= 8'),
      ('junte_bring_items', 'bring_items_label_len', 'char_length(btrim(label)) BETWEEN 1 AND 80'),
      ('junte_bring_items', 'bring_items_note_len', 'char_length(COALESCE(note, '''')) <= 160'),
      ('junte_bring_items', 'bring_items_quantity_len', 'char_length(COALESCE(quantity, '''')) <= 40'),
      ('junte_notes', 'junte_notes_body_len', 'char_length(btrim(body)) BETWEEN 1 AND 2000'),
      ('junte_tasks', 'junte_tasks_title_len', 'char_length(btrim(title)) BETWEEN 1 AND 160'),
      ('junte_polls', 'junte_polls_question_len', 'char_length(btrim(question)) BETWEEN 1 AND 160'),
      ('junte_poll_options', 'junte_poll_options_label_len', 'char_length(btrim(label)) BETWEEN 1 AND 80'),
      ('junte_expenses', 'junte_expenses_title_len', 'char_length(btrim(title)) BETWEEN 1 AND 120'),
      ('junte_profiles', 'junte_profiles_display_name_len', 'char_length(btrim(display_name)) BETWEEN 1 AND 50'),
      ('junte_support_messages', 'support_name_len', 'char_length(COALESCE(name, '''')) <= 80'),
      ('junte_support_messages', 'support_contact_len', 'char_length(COALESCE(reply_contact, '''')) <= 160'),
      ('junte_support_messages', 'support_subject_len', 'char_length(COALESCE(subject, '''')) <= 120'),
      ('junte_support_messages', 'support_message_len', 'char_length(btrim(message)) BETWEEN 1 AND 2000'),
      ('junte_support_messages', 'support_page_path_len', 'char_length(COALESCE(page_path, '''')) <= 200')
    ) AS t(tbl, con, expr)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = c.con AND conrelid = ('public.' || c.tbl)::regclass
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s) NOT VALID',
        c.tbl, c.con, c.expr
      );
    END IF;
  END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5) Expiración opcional de invitaciones
-- ---------------------------------------------------------------------------
ALTER TABLE public.juntes
  ADD COLUMN IF NOT EXISTS invite_code_expires_at timestamptz;

CREATE OR REPLACE FUNCTION public.set_invite_expiry(p_junte_id uuid, p_days integer)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_expires timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.juntes WHERE id = p_junte_id AND owner_id = v_uid
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: Sólo quien organiza el junte puede cambiar la expiración.'
      USING ERRCODE = '42501';
  END IF;

  IF p_days IS NOT NULL AND (p_days < 0 OR p_days > 365) THEN
    RAISE EXCEPTION 'INVALID_DAYS: La expiración debe estar entre 1 y 365 días (o vacío para no expirar).'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.check_rate_limit('invite_expiry:' || v_uid::text, 30, 3600);

  v_expires := CASE WHEN p_days IS NULL OR p_days = 0 THEN NULL ELSE now() + make_interval(days => p_days) END;

  UPDATE public.juntes
     SET invite_code_expires_at = v_expires,
         updated_at = now()
   WHERE id = p_junte_id;

  RETURN v_expires;
END;
$$;

REVOKE ALL ON FUNCTION public.set_invite_expiry(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_invite_expiry(uuid, integer) TO authenticated;

-- Unirse respetando la expiración (misma forma de retorno que antes)
CREATE OR REPLACE FUNCTION public.join_junte_by_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := lower(btrim(COALESCE(p_code, '')));
  v_junte_id uuid;
  v_expires timestamptz;
  v_name text;
  v_row_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED: Inicia sesión para unirte al junte.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.check_rate_limit('join:' || v_uid::text, 20, 300);

  IF v_code !~ '^[a-f0-9]{24}$' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_CODE',
      'error', 'El enlace o código de invitación no tiene formato válido.'
    );
  END IF;

  SELECT id, invite_code_expires_at INTO v_junte_id, v_expires
    FROM public.juntes WHERE invite_code = v_code;

  IF v_junte_id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'error', 'Este enlace ya no es válido o fue revocado por el dueño.'
    );
  END IF;

  IF v_expires IS NOT NULL AND v_expires < now() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'EXPIRED',
      'error', 'Este enlace de invitación expiró. Pídele al organizador uno nuevo.'
    );
  END IF;

  SELECT display_name INTO v_name FROM public.junte_profiles WHERE id = v_uid;
  IF v_name IS NULL THEN
    INSERT INTO public.junte_profiles (id, display_name)
    VALUES (v_uid, 'Amigo')
    ON CONFLICT (id) DO NOTHING;
    v_name := 'Amigo';
  END IF;

  INSERT INTO public.junte_members (junte_id, user_id, role)
  VALUES (v_junte_id, v_uid, 'member')
  ON CONFLICT (junte_id, user_id) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count > 0 THEN
    INSERT INTO public.junte_activity (junte_id, actor_id, actor_name, action)
    VALUES (v_junte_id, v_uid, v_name, 'joined');
  END IF;

  RETURN jsonb_build_object('ok', true, 'junte_id', v_junte_id);
END;
$$;

REVOKE ALL ON FUNCTION public.join_junte_by_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_junte_by_code(text) TO authenticated;

-- Al rotar el código, la expiración vuelve a quedar sin fecha
CREATE OR REPLACE FUNCTION private.clear_invite_expiry_on_rotate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.invite_code IS DISTINCT FROM OLD.invite_code THEN
    NEW.invite_code_expires_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.clear_invite_expiry_on_rotate() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_clear_invite_expiry ON public.juntes;
CREATE TRIGGER trg_clear_invite_expiry
  BEFORE UPDATE OF invite_code ON public.juntes
  FOR EACH ROW EXECUTE FUNCTION private.clear_invite_expiry_on_rotate();

COMMENT ON COLUMN public.juntes.invite_code_expires_at IS
  'Fecha opcional de expiración del enlace de invitación. NULL = sin expiración.';
COMMENT ON COLUMN public.junte_profiles.terms_accepted_at IS
  'Fecha en que la persona aceptó Términos y Política de Privacidad.';
