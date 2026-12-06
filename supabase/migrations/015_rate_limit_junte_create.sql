-- 015 · Límite de creación de juntes por cuenta
--
-- `create_junte` y `duplicate_junte` no llamaban a private.check_rate_limit,
-- a diferencia de votar, unirse, encuestas, notas o gastos. Con el acceso de
-- invitados apagado el abuso exige una cuenta real, pero una sola sesión podía
-- crear juntes en bucle. Este trigger aplica a las dos rutas porque ambas
-- insertan en public.juntes.
--
-- 20 juntes por hora y por cuenta, muy por encima del uso normal (el organizador
-- típico crea uno o dos). El mensaje de error usa el prefijo RATE_LIMITED:, que
-- la app ya traduce a «Demasiados intentos. Espera unos minutos…».
--
-- Aplicada en producción el 4 dic 2026. Probado antes con
-- private.check_rate_limit('qa-probe-limit', 3, 60) cuatro veces dentro de una
-- transacción con rollback: las tres primeras pasan, la cuarta devuelve
-- RATE_LIMITED y no queda ningún contador guardado.

CREATE OR REPLACE FUNCTION public.rate_limit_junte_create()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NOT NULL THEN
    PERFORM private.check_rate_limit('junte-create:' || v_uid::text, 20, 3600);
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS rate_limit_junte_create ON public.juntes;
CREATE TRIGGER rate_limit_junte_create
  BEFORE INSERT ON public.juntes
  FOR EACH ROW
  EXECUTE FUNCTION public.rate_limit_junte_create();
