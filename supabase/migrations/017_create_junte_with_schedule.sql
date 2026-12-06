-- 017 · Crear junte con horario en una sola transacción
--
-- `create_junte` ya no se toca (20 argumentos, en uso). Este envoltorio lo
-- llama y aplica `set_junte_schedule` dentro de la misma transacción: si algo
-- falla, no queda un junte a medias ni hay que reintentar y arriesgar duplicados.

CREATE OR REPLACE FUNCTION public.create_junte_with_schedule(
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
  p_bring_items jsonb,
  p_time_mode text,
  p_quorum_mode text,
  p_quorum_value integer,
  p_voting_deadline timestamptz,
  p_location_address text,
  p_location_url text,
  p_confirmed_date date,
  p_confirmed_time text,
  p_bring_title text,
  p_bring_everyone_title text,
  p_starts_at time,
  p_ends_at time,
  p_place_timezone text,
  p_place_label text
)
RETURNS public.juntes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_row public.juntes%ROWTYPE;
BEGIN
  v_row := public.create_junte(
    p_title, p_description, p_time_hint, p_location_hint,
    p_date_range_start, p_date_range_end, p_allowed_weekdays,
    p_red_on_any_unavailable, p_require_reason_on_unavailable, p_allow_double_click_reason,
    p_bring_items, p_time_mode, p_quorum_mode, p_quorum_value, p_voting_deadline,
    p_location_address, p_location_url, p_confirmed_date, p_confirmed_time,
    p_bring_title, p_bring_everyone_title
  );

  PERFORM public.set_junte_schedule(
    v_row.id, p_starts_at, p_ends_at, p_place_timezone, p_place_label
  );

  SELECT * INTO v_row FROM public.juntes WHERE id = v_row.id;
  RETURN v_row;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_junte_with_schedule(
  text, text, text, text, date, date, smallint[], boolean, boolean, boolean,
  jsonb, text, text, integer, timestamptz, text, text, date, text, text, text,
  time, time, text, text
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_junte_with_schedule(
  text, text, text, text, date, date, smallint[], boolean, boolean, boolean,
  jsonb, text, text, integer, timestamptz, text, text, date, text, text, text,
  time, time, text, text
) TO authenticated;
