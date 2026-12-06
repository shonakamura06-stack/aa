-- 013 · Borrado de un junte: política que ya está en producción, escrita en el repo
--
-- Estado comprobado en la base de producción (solo lectura, 4 dic 2026):
--   * public.juntes tiene RLS habilitado y FORZADO.
--   * Política «juntes_delete_owner»: FOR DELETE TO authenticated USING (owner_id = auth.uid()).
--   * Política «juntes_select_member»: FOR SELECT TO authenticated
--       USING (owner_id = auth.uid() OR public.is_junte_member(id)).
--   * «anon» no tiene ningún privilegio sobre public.juntes.
--   * Las 13 tablas hijas (junte_votes, junte_members, junte_activity,
--     junte_bring_items, junte_bring_checks, junte_polls, junte_poll_options,
--     junte_poll_votes, junte_expenses, junte_expense_settlements,
--     junte_tasks, junte_notes, junte_rsvps) tienen ON DELETE CASCADE.
--
-- Este archivo NO cambia permisos ni crea funciones: solo deja por escrito, de
-- forma idempotente, la misma política que ya protege el borrado en producción.
-- No se revoca DELETE ni se añade RPC; el cliente sigue borrando por id y la
-- base decide si el usuario es el propietario.

ALTER TABLE public.juntes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.juntes FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS juntes_select_member ON public.juntes;
CREATE POLICY juntes_select_member
  ON public.juntes
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.is_junte_member(id));

DROP POLICY IF EXISTS juntes_delete_owner ON public.juntes;
CREATE POLICY juntes_delete_owner
  ON public.juntes
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

-- Sin GRANT nuevo: «authenticated» ya conserva DELETE y «anon» sigue sin acceso.
