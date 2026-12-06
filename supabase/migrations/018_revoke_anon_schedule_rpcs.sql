-- 018 · Cierra el acceso anónimo a los RPC que exigen cuenta.
-- `create_junte` ya era solo para `authenticated`; las funciones nuevas heredaron
-- el EXECUTE por defecto de `anon`, que solo las rechazaba dentro del cuerpo.
-- Se revoca el permiso para que la negativa ocurra antes de ejecutar nada.
REVOKE EXECUTE ON FUNCTION public.create_junte_with_schedule(
  text, text, text, text, date, date, smallint[], boolean, boolean, boolean,
  jsonb, text, text, integer, timestamp with time zone, text, text, date, text,
  text, text, time, time, text, text
) FROM anon;

REVOKE EXECUTE ON FUNCTION public.set_junte_schedule(uuid, time, time, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.upsert_junte_moment(uuid, uuid, text, time, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.delete_junte_moment(uuid, uuid) FROM anon;

-- El único RPC pensado para visitantes sigue abierto: devuelve solo horario y
-- momentos de un junte con invitación válida.
GRANT EXECUTE ON FUNCTION public.get_junte_public_schedule(text) TO anon, authenticated;
