-- 012 · Estadística pública mínima
-- Único dato agregado y anónimo que la app expone: cuántos juntes se crearon.
-- No devuelve nada más (ni nombres, ni fechas, ni integrantes).
create or replace function public.public_junte_count()
returns bigint
language sql
security definer
set search_path = public
stable
as $$
  select count(*)::bigint from public.juntes;
$$;

revoke all on function public.public_junte_count() from public;
grant execute on function public.public_junte_count() to anon, authenticated;
