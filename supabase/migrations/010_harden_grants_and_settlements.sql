-- 010_harden_grants_and_settlements.sql
-- Explicit least-privilege table grants: remove TRUNCATE/write grants on
-- junte_expense_settlements (all writes go through hardened SECURITY DEFINER RPCs)
-- and explicitly document SELECT on juntes and column-scoped UPDATE on junte_profiles.

grant select on public.juntes to authenticated;
grant update (display_name, avatar_tone) on public.junte_profiles to authenticated;
revoke truncate, insert, update, delete on public.junte_expense_settlements from authenticated;
grant select on public.junte_expense_settlements to authenticated;
