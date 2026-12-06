-- 014 · Crear un junte exige cuenta real (no sesión anónima)
--
-- Motivo: `create_junte` y `duplicate_junte` son SECURITY DEFINER y solo
-- comprobaban `auth.uid() is null`. Una sesión anónima de Supabase **tiene**
-- uid, así que con «Anonymous sign-ins» activado un invitado podía insertar en
-- public.juntes llamando al RPC directamente, sin pasar por la interfaz.
--
-- Solución mínima y de defensa en profundidad: un trigger BEFORE INSERT sobre
-- public.juntes que lee el claim `is_anonymous` del JWT. Cubre create_junte,
-- duplicate_junte y cualquier ruta futura, sin reescribir esos RPCs.
--
-- Impacto para cuentas reales: ninguno. Si el claim no existe (usuarios con
-- correo, Google o service_role), `auth.jwt() ->> 'is_anonymous'` es NULL y el
-- guardia deja pasar. Se probó el claim con `set local request.jwt.claims`
-- dentro de una transacción con rollback antes de aplicar nada.

CREATE OR REPLACE FUNCTION public.request_is_anonymous()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO ''
AS $function$
  SELECT COALESCE(NULLIF(auth.jwt() ->> 'is_anonymous', '')::boolean, false);
$function$;

CREATE OR REPLACE FUNCTION public.guard_junte_requires_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF public.request_is_anonymous() THEN
    RAISE EXCEPTION 'FORBIDDEN: Para organizar un junte necesitas una cuenta. Tu sesión de invitado sirve para votar.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS guard_junte_requires_account ON public.juntes;
CREATE TRIGGER guard_junte_requires_account
  BEFORE INSERT ON public.juntes
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_junte_requires_account();

-- Pendiente aparte (no incluido para no cambiar el producto sin medirlo):
--   * `create_junte` y `duplicate_junte` no llaman a private.check_rate_limit,
--     a diferencia de votar, unirse o crear encuestas. Con cuentas reales el
--     abuso exige registrarse; si se abre el acceso anónimo conviene añadir
--     `PERFORM private.check_rate_limit('junte-create:' || v_uid::text, 20, 3600)`.
--   * `delete_my_account` sí tiene límite.
