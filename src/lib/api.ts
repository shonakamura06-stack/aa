import type { RealtimeChannel, RealtimePostgresChangesPayload, Session } from '@supabase/supabase-js';
import { ensureJunteDeleted } from './deleteJunte';
import { getSiteOrigin, sanitizeText, validateLocationUrl } from './security';
import { supabase } from './supabase';
import type {
  AvatarTone,
  BringItemDraft,
  BringItemType,
  ExpenseCurrency,
  Fechaya,
  JunteActivity,
  JunteBringCheck,
  JunteBringItem,
  JunteExpense,
  JunteExpenseSettlement,
  JunteListItem,
  JunteMember,
  JunteMoment,
  JunteNote,
  JuntePoll,
  JuntePollOption,
  JuntePollVote,
  JuntePreview,
  JuntePublicSchedule,
  JunteRsvp,
  JunteTask,
  JunteVote,
  OnlineMember,
  Profile,
  QuorumMode,
  RsvpStatus,
  SupportCategory,
  TimeMode,
  TimeSlot,
  VoteStatus,
} from '../types';

const JUNTE_PUBLIC_COLUMNS =
  'id, owner_id, title, description, time_hint, location_hint, location_address, location_url, photos_url, bring_title, bring_everyone_title, allow_member_share_invite, allow_member_bring_items, date_range_start, date_range_end, allowed_weekdays, red_on_any_unavailable, require_reason_on_unavailable, allow_double_click_reason, voting_locked, time_mode, quorum_mode, quorum_value, voting_deadline, confirmed_date, confirmed_time, confirmed_note, starts_at, ends_at, place_timezone, place_label, created_at, updated_at';

export { IS_GOOGLE_AUTH_ENABLED } from './features';

export interface CreateJunteInput {
  title: string;
  description: string;
  time_hint: string;
  location_hint: string;
  location_address?: string;
  location_url?: string;
  date_range_start: string;
  date_range_end: string;
  allowed_weekdays: number[];
  red_on_any_unavailable: boolean;
  require_reason_on_unavailable: boolean;
  allow_double_click_reason: boolean;
  bring_items: BringItemDraft[];
  time_mode?: TimeMode;
  quorum_mode?: QuorumMode;
  quorum_value?: number;
  voting_deadline?: string | null;
  confirmed_date?: string | null;
  confirmed_time?: string | null;
  bring_title?: string;
  bring_everyone_title?: string;
  starts_at?: string | null;
  ends_at?: string | null;
  place_timezone?: string | null;
  place_label?: string | null;
}

export interface UpdateJunteSettingsInput {
  title: string;
  description: string;
  time_hint: string;
  location_hint: string;
  location_address?: string;
  date_range_start: string;
  date_range_end: string;
  allowed_weekdays: number[];
  red_on_any_unavailable: boolean;
  require_reason_on_unavailable: boolean;
  allow_double_click_reason: boolean;
  voting_locked: boolean;
  allow_member_share_invite: boolean;
  allow_member_bring_items?: boolean;
  location_url?: string;
  photos_url?: string;
  time_mode?: TimeMode;
  quorum_mode?: QuorumMode;
  quorum_value?: number;
  voting_deadline?: string | null;
  bring_title?: string;
  bring_everyone_title?: string;
}

export interface JunteWorkspaceData {
  junte: Fechaya;
  moments: JunteMoment[];
  members: JunteMember[];
  votes: JunteVote[];
  activity: JunteActivity[];
  bringItems: JunteBringItem[];
  bringChecks: JunteBringCheck[];
  rsvps: JunteRsvp[];
  polls: JuntePoll[];
  pollOptions: JuntePollOption[];
  pollVotes: JuntePollVote[];
  expenses: JunteExpense[];
  expenseSettlements: JunteExpenseSettlement[];
  tasks: JunteTask[];
  notes: JunteNote[];
}

export async function getCurrentSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string,
  captchaToken?: string | null,
): Promise<Session | null> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: {
        display_name: displayName.trim(),
      },
      ...(captchaToken ? { captchaToken } : {}),
    },
  });
  if (error) throw error;
  return data.session;
}

export async function signInWithEmail(
  email: string,
  password: string,
  captchaToken?: string | null,
): Promise<Session | null> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
    ...(captchaToken ? { options: { captchaToken } } : {}),
  });
  if (error) throw error;
  return data.session;
}

export async function signInAsGuest(
  displayName: string,
  captchaToken?: string | null,
): Promise<Session | null> {
  const { data, error } = await supabase.auth.signInAnonymously({
    options: {
      data: {
        display_name: displayName.trim(),
        is_guest: true,
      },
      ...(captchaToken ? { captchaToken } : {}),
    },
  });
  if (error) throw error;
  return data.session;
}

export async function upgradeGuestAccount(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw error;
}

export async function signInWithGoogle(redirectPath = '/'): Promise<void> {
  // La interfaz solo muestra el botón cuando Supabase responde que Google está
  // activo (ver `authProviders.ts`), así que aquí no se bloquea por variable de
  // entorno: si el proveedor no estuviera habilitado, Supabase devuelve el error.
  const safePath = redirectPath.startsWith('/') ? redirectPath : '/';
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${getSiteOrigin()}${safePath}`,
    },
  });
  if (error) throw error;
}

/**
 * Vincula Google a la sesión de invitado actual (misma cuenta, mismo uid).
 *
 * Requiere que el proyecto tenga "Manual linking" activado; si no, Supabase
 * responde `manual_linking_disabled` y aquí no se hace nada más. El resultado
 * normal es una redirección a Google, así que el código que sigue no siempre se
 * ejecuta: al volver, el SDK canjea la sesión y `refreshSession()` confirma el
 * cambio de `is_anonymous` / `identities`.
 *
 * Nunca se usa `signInWithOAuth` en este camino: eso iniciaría sesión en otra
 * cuenta y dejaría los votos de invitado atrás.
 */
const GOOGLE_LINK_PENDING_KEY = 'fechaya:google-link-pending';

/**
 * Tras volver de Google hay que refrescar la sesión para que el token deje de
 * decir `is_anonymous: true`; si no, el trigger de la ronda 14 sigue bloqueando
 * crear juntes. La marca en sessionStorage evita refrescar en cada carga.
 * Devuelve `true` solo si había una vinculación pendiente y el refresco salió bien.
 */
export async function refreshSessionAfterGoogleLink(): Promise<boolean> {
  try {
    if (typeof sessionStorage === 'undefined') return false;
    if (sessionStorage.getItem(GOOGLE_LINK_PENDING_KEY) !== '1') return false;
    sessionStorage.removeItem(GOOGLE_LINK_PENDING_KEY);
  } catch {
    return false;
  }
  const { error } = await supabase.auth.refreshSession();
  return !error;
}

export async function linkGoogleToGuest(redirectPath = '/'): Promise<void> {
  const safePath = redirectPath.startsWith('/') ? redirectPath : '/';
  try {
    sessionStorage.setItem(GOOGLE_LINK_PENDING_KEY, '1');
  } catch {
    /* sin sessionStorage el refresco se hará igual al recargar */
  }
  const { error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: {
      redirectTo: `${getSiteOrigin()}${safePath}`,
    },
  });
  if (error) throw error;
  // Sin este refresco el token seguiría diciendo is_anonymous: true y el
  // trigger guard_junte_requires_account bloquearía crear juntes.
  await supabase.auth.refreshSession();
}

const TERMS_PENDING_KEY = 'fechaya:terms-pending';

/**
 * El consentimiento se marca antes de salir a Google y se registra a la
 * vuelta, cuando ya hay sesión. Así una cuenta creada con Google no queda sin
 * `terms_accepted_at`, y no se registra nada si la persona no marcó la casilla
 * o si canceló en Google.
 */
export function markTermsAcceptancePending(): void {
  try {
    sessionStorage.setItem(TERMS_PENDING_KEY, '1');
  } catch {
    /* sin sessionStorage no se registra, pero el acceso sigue funcionando */
  }
}

export async function consumePendingTermsAcceptance(version: string): Promise<boolean> {
  try {
    if (typeof sessionStorage === 'undefined') return false;
    if (sessionStorage.getItem(TERMS_PENDING_KEY) !== '1') return false;
  } catch {
    return false;
  }
  try {
    await acceptTerms(version);
    sessionStorage.removeItem(TERMS_PENDING_KEY);
    return true;
  } catch {
    // Se deja la marca: el próximo arranque con sesión lo reintenta.
    return false;
  }
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function sendPasswordResetEmail(
  email: string,
  captchaToken?: string | null,
): Promise<void> {
  const redirectTo = `${getSiteOrigin()}/`;
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo,
    ...(captchaToken ? { captchaToken } : {}),
  });
  if (error) throw error;
}

export async function updateMyPassword(newPassword: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

export async function sendMagicLink(
  email: string,
  displayName?: string,
  redirectPath = '/',
  captchaToken?: string | null,
): Promise<void> {
  const safePath = redirectPath.startsWith('/') ? redirectPath : '/';
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: {
      emailRedirectTo: `${getSiteOrigin()}${safePath}`,
      data: displayName && displayName.trim().length >= 2 ? { display_name: displayName.trim() } : undefined,
      ...(captchaToken ? { captchaToken } : {}),
    },
  });
  if (error) throw error;
}

export async function fetchMyProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('junte_profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export async function updateMyProfile(
  userId: string,
  displayName: string,
  avatarTone: AvatarTone,
): Promise<Profile> {
  const { data, error } = await supabase
    .from('junte_profiles')
    .update({ display_name: displayName.trim(), avatar_tone: avatarTone })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data as Profile;
}

export async function exportMyData(userId: string): Promise<Record<string, unknown>> {
  const [profileRes, membershipsRes, votesRes, checksRes] = await Promise.all([
    supabase.from('junte_profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('junte_members').select('junte_id, role, is_required, joined_at').eq('user_id', userId),
    supabase
      .from('junte_votes')
      .select('junte_id, vote_date, time_slot, status, reason, created_at, updated_at')
      .eq('user_id', userId),
    supabase
      .from('junte_bring_checks')
      .select('junte_id, item_id, checked_at')
      .eq('user_id', userId),
  ]);

  if (profileRes.error) throw profileRes.error;
  if (membershipsRes.error) throw membershipsRes.error;
  if (votesRes.error) throw votesRes.error;
  if (checksRes.error) throw checksRes.error;

  const junteIds = (membershipsRes.data ?? []).map((m) => m.junte_id);
  const { data: juntesData, error: jErr } =
    junteIds.length > 0
      ? await supabase
          .from('juntes')
          .select(
            'id, title, description, time_hint, location_hint, date_range_start, date_range_end, confirmed_date, confirmed_time, confirmed_note, created_at',
          )
          .in('id', junteIds)
      : { data: [], error: null };
  if (jErr) throw jErr;

  return {
    exported_at: new Date().toISOString(),
    service: 'Fechaya · Calendario grupal (Sho Nakamura)',
    profile: profileRes.data,
    memberships: membershipsRes.data ?? [],
    juntes: juntesData ?? [],
    votes: votesRes.data ?? [],
    bring_checks: checksRes.data ?? [],
  };
}

export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}

export async function submitSupportMessage(input: {
  category: SupportCategory;
  name: string;
  replyContact?: string;
  subject: string;
  message: string;
  pagePath?: string;
}): Promise<{ ok: boolean; id: string }> {
  const { data, error } = await supabase.rpc('submit_support_message', {
    p_category: input.category,
    p_name: input.name,
    p_reply_contact: input.replyContact ?? '',
    p_subject: input.subject,
    p_message: input.message,
    p_page_path: input.pagePath ?? (typeof window !== 'undefined' ? window.location.pathname : '/'),
  });
  if (error) throw error;
  return data as { ok: boolean; id: string };
}

/**
 * Registra la aceptación de Términos + Privacidad en el servidor (fecha + versión).
 * La fecha la pone Postgres (`now()`), no el navegador.
 */
export async function acceptTerms(version: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('accept_terms', { p_version: version });
  if (error) throw error;
  return (data as string | null) ?? null;
}

/** Expiración opcional del enlace de invitación (días). 0 o null = sin expiración. */
export async function setInviteExpiry(junteId: string, days: number | null): Promise<string | null> {
  const { data, error } = await supabase.rpc('set_invite_expiry', {
    p_junte_id: junteId,
    p_days: days,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function fetchMyJuntes(): Promise<JunteListItem[]> {
  const { data, error } = await supabase.rpc('list_my_juntes_summary');
  if (error) throw error;
  return (Array.isArray(data) ? data : []) as JunteListItem[];
}

export async function createJunte(input: CreateJunteInput): Promise<Fechaya> {
  const title = sanitizeText(input.title, false);
  if (title.length < 3 || title.length > 120) {
    throw new Error('INVALID_NAME: El título debe tener entre 3 y 120 caracteres.');
  }
  const locationUrlError = validateLocationUrl(input.location_url ?? '');
  if (locationUrlError) {
    throw new Error(`INVALID_LINK: ${locationUrlError}`);
  }

  const hasSchedule = Boolean(
    input.starts_at || input.ends_at || input.place_timezone || input.place_label,
  );
  const rpcName = hasSchedule ? 'create_junte_with_schedule' : 'create_junte';
  const { data, error } = await supabase.rpc(rpcName, {
    p_title: input.title,
    p_description: input.description,
    p_time_hint: input.time_hint,
    p_location_hint: input.location_hint,
    p_date_range_start: input.date_range_start,
    p_date_range_end: input.date_range_end,
    p_allowed_weekdays: input.allowed_weekdays,
    p_red_on_any_unavailable: input.red_on_any_unavailable,
    p_require_reason_on_unavailable: input.require_reason_on_unavailable,
    p_allow_double_click_reason: input.allow_double_click_reason,
    p_bring_items: input.bring_items ?? [],
    p_time_mode: input.time_mode ?? 'full_day',
    p_quorum_mode: input.quorum_mode ?? 'strict',
    p_quorum_value: input.quorum_value ?? 1,
    p_voting_deadline: input.voting_deadline ?? null,
    p_location_address: input.location_address ?? '',
    p_location_url: input.location_url ?? '',
    p_confirmed_date: input.confirmed_date ?? null,
    p_confirmed_time: input.confirmed_time ?? null,
    p_bring_title: input.bring_title ?? '',
    p_bring_everyone_title: input.bring_everyone_title ?? '',
    ...(hasSchedule
      ? {
          p_starts_at: input.starts_at ?? null,
          p_ends_at: input.ends_at ?? null,
          p_place_timezone: input.place_timezone ?? null,
          p_place_label: input.place_label ?? null,
        }
      : {}),
  });
  if (error) throw error;
  return data as Fechaya;
}

export interface JunteScheduleInput {
  starts_at: string | null;
  ends_at: string | null;
  place_timezone: string | null;
  place_label: string | null;
}

/** Cambia el horario; solo el organizador (lo valida el RPC). */
export async function setJunteSchedule(
  junteId: string,
  schedule: JunteScheduleInput,
): Promise<void> {
  const { error } = await supabase.rpc('set_junte_schedule', {
    p_junte_id: junteId,
    p_starts_at: schedule.starts_at,
    p_ends_at: schedule.ends_at,
    p_place_timezone: schedule.place_timezone,
    p_place_label: schedule.place_label,
  });
  if (error) throw error;
}

/** Crea o edita un momento. `momentId` null = nuevo. */
export async function upsertJunteMoment(input: {
  junteId: string;
  momentId?: string | null;
  title: string;
  atTime: string;
  note?: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc('upsert_junte_moment', {
    p_junte_id: input.junteId,
    p_moment_id: input.momentId ?? null,
    p_title: input.title,
    p_at_time: input.atTime,
    p_note: input.note ?? '',
  });
  if (error) throw error;
  return String(data);
}

export async function deleteJunteMoment(junteId: string, momentId: string): Promise<void> {
  const { error } = await supabase.rpc('delete_junte_moment', {
    p_junte_id: junteId,
    p_moment_id: momentId,
  });
  if (error) throw error;
}

/** Horario y momentos públicos de una invitación (sin datos privados). */
export async function getJuntePublicSchedule(code: string): Promise<JuntePublicSchedule | null> {
  const { data, error } = await supabase.rpc('get_junte_public_schedule', { p_code: code });
  if (error) throw error;
  const payload = data as ({ ok: boolean } & JuntePublicSchedule) | null;
  if (!payload || !payload.ok) return null;
  return {
    starts_at: payload.starts_at ?? null,
    ends_at: payload.ends_at ?? null,
    place_timezone: payload.place_timezone ?? null,
    place_label: payload.place_label ?? null,
    moments: payload.moments ?? [],
  };
}

export async function getJuntePreviewByCode(code: string): Promise<JuntePreview> {
  const { data, error } = await supabase.rpc('get_junte_preview_by_code', {
    p_code: code,
  });
  if (error) throw error;
  const payload = data as { ok: boolean; junte?: JuntePreview; error?: string };
  if (!payload || !payload.ok || !payload.junte) {
    throw new Error(payload?.error || 'NOT_FOUND: No se encontró este junte.');
  }
  return payload.junte;
}

export async function joinJunteByCode(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_junte_by_code', {
    p_code: code,
  });
  if (error) throw error;
  const payload = data as { ok: boolean; junte_id?: string; error?: string };
  if (!payload || !payload.ok || !payload.junte_id) {
    throw new Error(payload?.error || 'NOT_FOUND: Enlace inválido o revocado.');
  }
  return payload.junte_id;
}

export async function fetchJunteWorkspace(junteId: string): Promise<JunteWorkspaceData> {
  const [
    junteRes,
    inviteCodeRes,
    momentsRes,
    membersRes,
    votesRes,
    activityRes,
    bringItemsRes,
    bringChecksRes,
    rsvpsRes,
    pollsRes,
    pollOptionsRes,
    pollVotesRes,
    expensesRes,
    settlementsRes,
    tasksRes,
    notesRes,
  ] = await Promise.all([
    supabase.from('juntes').select(JUNTE_PUBLIC_COLUMNS).eq('id', junteId).single(),
    supabase.rpc('get_junte_invite_code', { p_junte_id: junteId }),
    supabase
      .from('junte_moments')
      .select('*')
      .eq('junte_id', junteId)
      .order('at_time', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('junte_members')
      .select(
        'junte_id, user_id, role, is_required, joined_at, profile:junte_profiles(id, display_name, avatar_tone)',
      )
      .eq('junte_id', junteId)
      .order('joined_at', { ascending: true }),
    supabase
      .from('junte_votes')
      .select('*')
      .eq('junte_id', junteId)
      .order('vote_date', { ascending: true }),
    supabase
      .from('junte_activity')
      .select('*')
      .eq('junte_id', junteId)
      .order('created_at', { ascending: false })
      .limit(35),
    supabase
      .from('junte_bring_items')
      .select('*')
      .eq('junte_id', junteId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase.from('junte_bring_checks').select('*').eq('junte_id', junteId),
    supabase.from('junte_rsvps').select('*').eq('junte_id', junteId),
    supabase
      .from('junte_polls')
      .select('*')
      .eq('junte_id', junteId)
      .order('created_at', { ascending: false }),
    supabase
      .from('junte_poll_options')
      .select('*')
      .eq('junte_id', junteId)
      .order('sort_order', { ascending: true }),
    supabase.from('junte_poll_votes').select('*').eq('junte_id', junteId),
    supabase
      .from('junte_expenses')
      .select('*')
      .eq('junte_id', junteId)
      .order('created_at', { ascending: false }),
    supabase
      .from('junte_expense_settlements')
      .select('*')
      .eq('junte_id', junteId)
      .order('created_at', { ascending: false }),
    supabase
      .from('junte_tasks')
      .select('*')
      .eq('junte_id', junteId)
      .order('created_at', { ascending: true }),
    supabase
      .from('junte_notes')
      .select('*')
      .eq('junte_id', junteId)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  if (junteRes.error) throw junteRes.error;
  if (membersRes.error) throw membersRes.error;
  if (votesRes.error) throw votesRes.error;
  if (activityRes.error) throw activityRes.error;
  if (bringItemsRes.error) throw bringItemsRes.error;
  if (bringChecksRes.error) throw bringChecksRes.error;
  if (momentsRes.error) throw momentsRes.error;

  const normalizedMembers: JunteMember[] = (membersRes.data ?? []).map((row) => {
    const rawProfile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
    return {
      junte_id: row.junte_id,
      user_id: row.user_id,
      role: row.role as 'owner' | 'member',
      is_required: Boolean(row.is_required),
      joined_at: row.joined_at,
      profile: rawProfile ?? {
        id: row.user_id,
        display_name: 'Participante',
        avatar_tone: 'olive',
      },
    };
  });

  const junteWithCode: Fechaya = {
    ...(junteRes.data as Omit<Fechaya, 'invite_code'>),
    invite_code: inviteCodeRes.error ? null : ((inviteCodeRes.data as string | null) ?? null),
  };

  return {
    junte: junteWithCode,
    moments: (momentsRes.data ?? []) as JunteMoment[],
    members: normalizedMembers,
    votes: (votesRes.data ?? []) as JunteVote[],
    activity: (activityRes.data ?? []) as JunteActivity[],
    bringItems: (bringItemsRes.data ?? []) as JunteBringItem[],
    bringChecks: (bringChecksRes.data ?? []) as JunteBringCheck[],
    rsvps: (rsvpsRes.data ?? []) as JunteRsvp[],
    polls: (pollsRes.data ?? []) as JuntePoll[],
    pollOptions: (pollOptionsRes.data ?? []) as JuntePollOption[],
    pollVotes: (pollVotesRes.data ?? []) as JuntePollVote[],
    expenses: (expensesRes.data ?? []) as JunteExpense[],
    expenseSettlements: (settlementsRes.data ?? []) as JunteExpenseSettlement[],
    tasks: (tasksRes.data ?? []) as JunteTask[],
    notes: (notesRes.data ?? []) as JunteNote[],
  };
}

export async function addBringItem(
  junteId: string,
  label: string,
  note = '',
  quantity = '',
  itemType: BringItemType = 'shared',
  maxClaims = 1,
  estimatedCents: number | null = null,
  estimatedCurrency: ExpenseCurrency = 'BOB',
): Promise<JunteBringItem> {
  const { data, error } = await supabase.rpc('add_bring_item', {
    p_junte_id: junteId,
    p_label: label,
    p_note: note,
    p_quantity: quantity,
    p_item_type: itemType,
    p_max_claims: maxClaims,
    p_estimated_cents: estimatedCents,
    p_estimated_currency: estimatedCurrency,
  });
  if (error) throw error;
  return data as JunteBringItem;
}

export async function addBringItemsBulk(
  junteId: string,
  items: BringItemDraft[],
): Promise<JunteBringItem[]> {
  const { data, error } = await supabase.rpc('add_bring_items_bulk', {
    p_junte_id: junteId,
    p_items: items,
  });
  if (error) throw error;
  return (Array.isArray(data) ? data : []) as JunteBringItem[];
}

export async function updateBringItem(
  itemId: string,
  label: string,
  note = '',
  quantity = '',
  options?: {
    itemType?: BringItemType;
    maxClaims?: number;
    estimatedCents?: number | null;
    estimatedCurrency?: ExpenseCurrency;
    clearEstimated?: boolean;
  },
): Promise<JunteBringItem> {
  const { data, error } = await supabase.rpc('update_bring_item', {
    p_item_id: itemId,
    p_label: label,
    p_note: note,
    p_quantity: quantity,
    p_item_type: options?.itemType ?? null,
    p_max_claims: options?.maxClaims ?? null,
    p_estimated_cents: options?.estimatedCents ?? null,
    p_estimated_currency: options?.estimatedCurrency ?? null,
    p_clear_estimated: options?.clearEstimated ?? false,
  });
  if (error) throw error;
  return data as JunteBringItem;
}

export async function updateJunteBringTitles(
  junteId: string,
  bringTitle: string,
  bringEveryoneTitle: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc('update_junte_bring_titles', {
    p_junte_id: junteId,
    p_bring_title: bringTitle,
    p_bring_everyone_title: bringEveryoneTitle,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function releaseBringClaim(itemId: string, targetUserId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('release_bring_claim', {
    p_item_id: itemId,
    p_target_user_id: targetUserId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function updateBringClaimNote(itemId: string, claimNote: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('update_bring_claim_note', {
    p_item_id: itemId,
    p_claim_note: claimNote,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function markVaquitaSettlement(input: {
  junteId: string;
  fromUserId: string;
  toUserId: string;
  amountCents: number;
  currency: ExpenseCurrency;
}): Promise<JunteExpenseSettlement> {
  const { data, error } = await supabase.rpc('mark_vaquita_settlement', {
    p_junte_id: input.junteId,
    p_from_user_id: input.fromUserId,
    p_to_user_id: input.toUserId,
    p_amount_cents: input.amountCents,
    p_currency: input.currency,
  });
  if (error) throw error;
  return data as JunteExpenseSettlement;
}

export async function deleteVaquitaSettlement(settlementId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('delete_vaquita_settlement', {
    p_settlement_id: settlementId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function deleteBringItem(itemId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('delete_bring_item', {
    p_item_id: itemId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function toggleBringCheck(
  itemId: string,
  claimNote = '',
): Promise<{ item_id: string; junte_id: string; user_id: string; checked: boolean }> {
  const { data, error } = await supabase.rpc('toggle_bring_check', {
    p_item_id: itemId,
    p_claim_note: claimNote,
  });
  if (error) throw error;
  return data as { item_id: string; junte_id: string; user_id: string; checked: boolean };
}

export async function duplicateJunte(junteId: string, newTitle?: string): Promise<Fechaya> {
  const { data, error } = await supabase.rpc('duplicate_junte', {
    p_junte_id: junteId,
    p_new_title: newTitle ?? null,
  });
  if (error) throw error;
  return data as Fechaya;
}

export async function upsertJunteRsvp(
  junteId: string,
  status: RsvpStatus,
  etaNote = '',
): Promise<JunteRsvp> {
  const { data, error } = await supabase.rpc('upsert_junte_rsvp', {
    p_junte_id: junteId,
    p_status: status,
    p_eta_note: etaNote,
  });
  if (error) throw error;
  return data as JunteRsvp;
}

export async function createJuntePoll(
  junteId: string,
  question: string,
  options: string[],
  allowMultiple = false,
): Promise<JuntePoll> {
  const { data, error } = await supabase.rpc('create_junte_poll', {
    p_junte_id: junteId,
    p_question: question,
    p_options: options,
    p_allow_multiple: allowMultiple,
  });
  if (error) throw error;
  return data as JuntePoll;
}

export async function togglePollVote(optionId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('toggle_poll_vote', { p_option_id: optionId });
  if (error) throw error;
  return Boolean(data);
}

export async function closeJuntePoll(pollId: string, closed: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc('close_junte_poll', {
    p_poll_id: pollId,
    p_closed: closed,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function deleteJuntePoll(pollId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('delete_junte_poll', { p_poll_id: pollId });
  if (error) throw error;
  return Boolean(data);
}

export async function addJunteExpense(input: {
  junteId: string;
  title: string;
  amountCents: number;
  currency: ExpenseCurrency;
  paidBy?: string;
  splitBetween?: string[];
}): Promise<JunteExpense> {
  const { data, error } = await supabase.rpc('add_junte_expense', {
    p_junte_id: input.junteId,
    p_title: input.title,
    p_amount_cents: input.amountCents,
    p_currency: input.currency,
    p_paid_by: input.paidBy ?? null,
    p_split_between: input.splitBetween ?? null,
  });
  if (error) throw error;
  return data as JunteExpense;
}

export async function deleteJunteExpense(expenseId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('delete_junte_expense', {
    p_expense_id: expenseId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function addJunteTask(
  junteId: string,
  title: string,
  assigneeId?: string | null,
): Promise<JunteTask> {
  const { data, error } = await supabase.rpc('add_junte_task', {
    p_junte_id: junteId,
    p_title: title,
    p_assignee_id: assigneeId ?? null,
  });
  if (error) throw error;
  return data as JunteTask;
}

export async function toggleJunteTask(taskId: string): Promise<JunteTask> {
  const { data, error } = await supabase.rpc('toggle_junte_task', { p_task_id: taskId });
  if (error) throw error;
  return data as JunteTask;
}

export async function deleteJunteTask(taskId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('delete_junte_task', { p_task_id: taskId });
  if (error) throw error;
  return Boolean(data);
}

export async function addJunteNote(junteId: string, body: string): Promise<JunteNote> {
  const { data, error } = await supabase.rpc('add_junte_note', {
    p_junte_id: junteId,
    p_body: body,
  });
  if (error) throw error;
  return data as JunteNote;
}

export async function togglePinJunteNote(noteId: string): Promise<JunteNote> {
  const { data, error } = await supabase.rpc('toggle_pin_junte_note', { p_note_id: noteId });
  if (error) throw error;
  return data as JunteNote;
}

export async function deleteJunteNote(noteId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('delete_junte_note', { p_note_id: noteId });
  if (error) throw error;
  return Boolean(data);
}

export async function upsertJunteVote(
  junteId: string,
  voteDate: string,
  status: VoteStatus,
  reason = '',
  timeSlot: TimeSlot = 'full_day',
  emoji = '',
): Promise<JunteVote> {
  const { data, error } = await supabase.rpc('upsert_junte_vote', {
    p_junte_id: junteId,
    p_vote_date: voteDate,
    p_status: status,
    p_reason: reason,
    p_time_slot: timeSlot,
    p_emoji: emoji,
  });
  if (error) throw error;
  return data as JunteVote;
}

export async function removeJunteVote(
  junteId: string,
  voteDate: string,
  timeSlot: TimeSlot = 'full_day',
): Promise<boolean> {
  const { data, error } = await supabase.rpc('remove_junte_vote', {
    p_junte_id: junteId,
    p_vote_date: voteDate,
    p_time_slot: timeSlot,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function bulkUpsertJunteVotes(
  junteId: string,
  dates: string[],
  status: 'available' | 'maybe' | 'unavailable' | 'clear',
  reason = '',
  timeSlot: TimeSlot = 'full_day',
): Promise<JunteVote[]> {
  const { data, error } = await supabase.rpc('bulk_upsert_junte_votes', {
    p_junte_id: junteId,
    p_dates: dates,
    p_status: status,
    p_reason: reason,
    p_time_slot: timeSlot,
  });
  if (error) throw error;
  return (Array.isArray(data) ? data : []) as JunteVote[];
}

export async function setMemberRequired(
  junteId: string,
  targetUserId: string,
  isRequired: boolean,
): Promise<boolean> {
  const { data, error } = await supabase.rpc('set_member_required', {
    p_junte_id: junteId,
    p_target_user_id: targetUserId,
    p_is_required: isRequired,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function updateJunteSettings(
  junteId: string,
  input: UpdateJunteSettingsInput,
): Promise<Fechaya> {
  const locationUrlError = validateLocationUrl(
    (input as { location_url?: string }).location_url ?? '',
  );
  if (locationUrlError) {
    throw new Error(`INVALID_LINK: ${locationUrlError}`);
  }

  const { data, error } = await supabase.rpc('update_junte_settings', {
    p_junte_id: junteId,
    p_title: input.title,
    p_description: input.description,
    p_time_hint: input.time_hint,
    p_location_hint: input.location_hint,
    p_date_range_start: input.date_range_start,
    p_date_range_end: input.date_range_end,
    p_allowed_weekdays: input.allowed_weekdays,
    p_red_on_any_unavailable: input.red_on_any_unavailable,
    p_require_reason_on_unavailable: input.require_reason_on_unavailable,
    p_allow_double_click_reason: input.allow_double_click_reason,
    p_voting_locked: input.voting_locked,
    p_allow_member_share_invite: input.allow_member_share_invite,
    p_time_mode: input.time_mode ?? 'full_day',
    p_quorum_mode: input.quorum_mode ?? 'strict',
    p_quorum_value: input.quorum_value ?? 1,
    p_voting_deadline: input.voting_deadline ?? null,
    p_allow_member_bring_items: input.allow_member_bring_items ?? true,
    p_location_url: input.location_url ?? '',
    p_photos_url: input.photos_url ?? '',
    p_location_address: input.location_address ?? '',
    p_bring_title: input.bring_title ?? null,
    p_bring_everyone_title: input.bring_everyone_title ?? null,
  });
  if (error) throw error;
  return data as Fechaya;
}

export async function setConfirmedDate(
  junteId: string,
  confirmedDate: string | null,
  confirmedTime?: string | null,
  locationHint?: string | null,
  confirmedNote = '',
  locationAddress?: string | null,
  locationUrl?: string | null,
): Promise<Fechaya> {
  const { data, error } = await supabase.rpc('set_confirmed_date', {
    p_junte_id: junteId,
    p_confirmed_date: confirmedDate,
    p_confirmed_time: confirmedTime ?? null,
    p_location_hint: locationHint ?? null,
    p_confirmed_note: confirmedNote,
    p_location_address: locationAddress ?? null,
    p_location_url: locationUrl ?? null,
  });
  if (error) throw error;
  return data as Fechaya;
}

export async function rotateInviteCode(junteId: string): Promise<string> {
  const { data, error } = await supabase.rpc('rotate_invite_code', {
    p_junte_id: junteId,
  });
  if (error) throw error;
  return data as string;
}

export async function kickJunteMember(junteId: string, targetUserId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('kick_junte_member', {
    p_junte_id: junteId,
    p_target_user_id: targetUserId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function leaveJunte(junteId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('leave_junte', {
    p_junte_id: junteId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function deleteJunte(junteId: string): Promise<void> {
  // La política RLS «juntes_delete_owner» (owner_id = auth.uid()) decide en el
  // servidor; el cliente no manda owner_id ni confía en el botón. Se pide la
  // fila borrada porque PostgREST responde 0 filas sin error cuando RLS filtra.
  const { data, error } = await supabase.from('juntes').delete().eq('id', junteId).select('id');
  if (error) throw error;
  ensureJunteDeleted(data);
}

export interface RealtimeHandlers {
  onVotePayload?: (payload: RealtimePostgresChangesPayload<JunteVote>) => void;
  onActivityInsert?: (activity: JunteActivity) => void;
  onPresenceChange?: (online: OnlineMember[]) => void;
  onReload: () => void;
}

export function subscribeToJunteRealtime(
  junteId: string,
  handlers: RealtimeHandlers,
  presenceUser?: OnlineMember | null,
): () => void {
  // Coalesce bursty postgres_changes into a single reload every 350ms
  let reloadTimer: ReturnType<typeof setTimeout> | null = null;
  const scheduleReload = () => {
    if (reloadTimer) return;
    reloadTimer = setTimeout(() => {
      reloadTimer = null;
      handlers.onReload();
    }, 350);
  };

  const channel: RealtimeChannel = supabase
    .channel(`junte-live-${junteId}`, {
      config: {
        presence: {
          key: presenceUser?.user_id ?? 'anon',
        },
      },
    })
    .on('presence', { event: 'sync' }, () => {
      if (!handlers.onPresenceChange) return;
      const state = channel.presenceState<OnlineMember>();
      const byId = new Map<string, OnlineMember>();
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (entry && entry.user_id) {
            byId.set(entry.user_id, {
              user_id: entry.user_id,
              display_name: entry.display_name,
              avatar_tone: entry.avatar_tone,
            });
          }
        }
      }
      handlers.onPresenceChange(Array.from(byId.values()));
    })
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_votes', filter: `junte_id=eq.${junteId}` },
      (payload) => {
        if (handlers.onVotePayload) {
          handlers.onVotePayload(payload as RealtimePostgresChangesPayload<JunteVote>);
        } else {
          scheduleReload();
        }
      },
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'juntes', filter: `id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_members', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'junte_activity', filter: `junte_id=eq.${junteId}` },
      (payload) => {
        if (handlers.onActivityInsert && payload.new) {
          handlers.onActivityInsert(payload.new as JunteActivity);
        } else {
          scheduleReload();
        }
      },
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_bring_items', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_bring_checks', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_rsvps', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_polls', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_poll_votes', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_expenses', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_expense_settlements', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_tasks', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'junte_notes', filter: `junte_id=eq.${junteId}` },
      scheduleReload,
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED' && presenceUser) {
        void channel.track(presenceUser);
      }
    });

  return () => {
    if (reloadTimer) clearTimeout(reloadTimer);
    void supabase.removeChannel(channel);
  };
}

/**
 * Cuántos juntes se crearon en Fechaya (dato agregado y anónimo).
 * Lo devuelve una función SQL `stable` que solo expone count(*).
 * Si la migración 012 aún no está aplicada, devuelve null y la UI no muestra nada.
 */
export async function fetchPublicJunteCount(): Promise<number | null> {
  try {
    const { data, error } = await supabase.rpc('public_junte_count');
    if (error) return null;
    const value = typeof data === 'number' ? data : Number(data);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}
