import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeDaySummary,
  enumerateSelectableDates,
  explainDisabledDate,
  formatLongDate,
  formatRelativeTime,
  formatShortDate,
  parseDateParts,
  rankBestDates,
  shiftMonth,
  todayISODate,
} from '../lib/calendar';
import {
  bulkUpsertJunteVotes,
  duplicateJunte,
  fetchJunteWorkspace,
  kickJunteMember,
  leaveJunte,
  removeJunteVote,
  setConfirmedDate,
  setMemberRequired,
  subscribeToJunteRealtime,
  upsertJunteRsvp,
  upsertJunteVote,
  type JunteWorkspaceData,
} from '../lib/api';
import {
  buildFullEventWhatsAppSummary,
  buildGoogleCalendarUrl,
  buildIcsCalendarFile,
  buildInviteUrl,
  buildWhatsAppShareText,
  friendlyErrorMessage,
  isAccessLostError,
} from '../lib/security';
import { fetchForecastForLocation } from '../lib/weather';
import { getTourStorage, markTourSeen, shouldAutoOpenTour } from '../lib/tourPreference';
import { buildWhatsAppShareUrl, openExternalLink } from '../lib/shareLinks';

const WEATHER_CONSENT_KEY = 'fechaya_weather_consent_v1';
import type {
  CalendarClickMode,
  DailyWeather,
  JunteVote,
  OnlineMember,
  RsvpStatus,
  TimeSlot,
  VoteStatus,
} from '../types';
import { AnchoredMenu } from './AnchoredMenu';
import { Avatar } from './BrandMark';
import { BringChecklistPanel } from './BringChecklistPanel';
import { CalendarGrid } from './CalendarGrid';
import { ConfirmDateModal } from './ConfirmDateModal';
import { GuidedTour } from './GuidedTour';
import { MapsButton } from './MapsButton';
import {
  IconCalendar,
  IconCheckSquare,
  IconClock,
  IconEdit,
  IconLayers,
  IconMapPin,
  IconSettings,
  IconUsers,
} from './Icons';
import { ReasonModal } from './ReasonModal';


const ShareConfirmedModal = lazy(() =>
  import('./ShareConfirmedModal').then((m) => ({ default: m.ShareConfirmedModal })),
);
const PlanHubPanel = lazy(() =>
  import('./PlanHubPanel').then((m) => ({ default: m.PlanHubPanel })),
);
const OwnerSettingsPanel = lazy(() =>
  import('./OwnerSettingsPanel').then((m) => ({ default: m.OwnerSettingsPanel })),
);

interface JunteWorkspaceViewProps {
  junteId: string;
  currentUserId: string;
  profileVersion: number;
  onBack: () => void;
  onOpenJunte?: (junteId: string) => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

type WorkspaceTab = 'calendar' | 'bring' | 'plan' | 'group' | 'settings';
type CalendarSideTab = 'detail' | 'top';

function computeCountdownLabel(confirmedDate: string, todayISO: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(confirmedDate)) return null;
  const [cy, cm, cd] = confirmedDate.split('-').map(Number);
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const diffDays = Math.round(
    (Date.UTC(cy, cm - 1, cd) - Date.UTC(ty, tm - 1, td)) / 86_400_000,
  );
  if (diffDays === 0) return '¡Es hoy!';
  if (diffDays === 1) return 'Mañana';
  if (diffDays > 1) return `Faltan ${diffDays} días`;
  if (diffDays === -1) return 'Fue ayer';
  return `Hace ${Math.abs(diffDays)} días`;
}

function describeActivity(action: string, actorName: string, targetDate: string | null, detail: string): string {
  const datePart = targetDate ? ` (${formatShortDate(targetDate)})` : '';
  switch (action) {
    case 'created':
      return `${actorName} creó el junte`;
    case 'joined':
      return `${actorName} se unió al grupo`;
    case 'vote_available':
      return `${actorName} marcó que puede${datePart}`;
    case 'vote_maybe':
      return `${actorName} marcó tal vez${datePart}${detail ? ` — “${detail}”` : ''}`;
    case 'vote_unavailable':
      return `${actorName} marcó que no puede${datePart}${detail ? ` — “${detail}”` : ''}`;
    case 'vote_note':
      return `${actorName} dejó una nota${datePart}${detail ? ` — “${detail}”` : ''}`;
    case 'vote_removed':
      return `${actorName} quitó su marca${datePart}`;
    case 'vote_bulk':
      return `${actorName} actualizó ${detail}`;
    case 'confirmed_date':
      return `${actorName} confirmó la fecha${datePart}`;
    case 'cleared_confirmed_date':
      return `${actorName} quitó la fecha confirmada`;
    case 'settings_updated':
      return `${actorName} actualizó los ajustes`;
    case 'invite_rotated':
      return `${actorName} renovó el enlace de invitación`;
    case 'member_removed':
      return `${actorName} removió a un integrante`;
    default:
      return `${actorName} actualizó el calendario`;
  }
}

export function JunteWorkspaceView({
  junteId,
  currentUserId,
  profileVersion,
  onBack,
  onOpenJunte,
  onToast,
}: JunteWorkspaceViewProps) {
  const [data, setData] = useState<JunteWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const today = todayISODate();
  const initialDate = parseDateParts(today);
  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.month);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [clickMode, setClickMode] = useState<CalendarClickMode>('cycle');
  const [activeSlot, setActiveSlot] = useState<TimeSlot>('full_day');

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('calendar');
  const [calendarSideTab, setCalendarSideTab] = useState<CalendarSideTab>('detail');
  const [mobileCalendarView, setMobileCalendarView] = useState<'month' | 'top'>('month');
  const [confirmedDetailsOpen, setConfirmedDetailsOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const [onlineMembers, setOnlineMembers] = useState<OnlineMember[]>([]);

  const switchTab = useCallback((tab: WorkspaceTab) => {
    setActiveTab(tab);
    setMobileDaySheetOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const [reasonModal, setReasonModal] = useState<{
    dateISO: string;
    status: VoteStatus;
    reason: string;
    emoji: string;
    hasExisting: boolean;
  } | null>(null);

  const [confirmModalDate, setConfirmModalDate] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [mobileDaySheetOpen, setMobileDaySheetOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStepId, setTourStepId] = useState<string | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [leavingBusy, setLeavingBusy] = useState(false);

  // La guía se abre sola solo la primera vez (`src/lib/tourPreference.ts`
  // entiende las claves heredadas `junte_*`, así no vuelve a salir en cada recarga).
  useEffect(() => {
    if (loading || !data) return;
    if (!shouldAutoOpenTour(getTourStorage())) return;
    const timer = window.setTimeout(() => setTourOpen(true), 600);
    return () => window.clearTimeout(timer);
  }, [loading, data]);

  function handleCloseTour() {
    setTourOpen(false);
    markTourSeen(getTourStorage());
  }

  // Consentimiento explícito antes de consultar Open-Meteo (servicio externo).
  const [weatherConsent, setWeatherConsent] = useState<'unknown' | 'yes' | 'no'>(() => {
    try {
      const saved = window.localStorage.getItem(WEATHER_CONSENT_KEY);
      return saved === 'yes' || saved === 'no' ? saved : 'unknown';
    } catch {
      return 'unknown';
    }
  });
  const [weatherByDate, setWeatherByDate] = useState<Map<string, DailyWeather>>(new Map());
  const [weatherPlace, setWeatherPlace] = useState<string | null>(null);

  const initializedMonthRef = useRef(false);

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const ws = await fetchJunteWorkspace(junteId);
        setData(ws);
        setLoadError(null);

        if (!initializedMonthRef.current) {
          initializedMonthRef.current = true;
          const anchor =
            ws.junte.confirmed_date ||
            (ws.junte.date_range_start > today ? ws.junte.date_range_start : today);
          const parsed = parseDateParts(anchor);
          setViewYear(parsed.year);
          setViewMonth(parsed.month);
          const initialDay =
            ws.junte.confirmed_date ??
            (today >= ws.junte.date_range_start && today <= ws.junte.date_range_end
              ? today
              : ws.junte.date_range_start);
          setSelectedDate(initialDay);
          setActiveSlot(ws.junte.time_mode === 'slots' ? 'night' : 'full_day');
        }
      } catch (err) {
        if (isAccessLostError(err)) {
          onToast('Ya no tienes acceso a este junte.', 'danger');
          onBack();
          return;
        }
        if (!silent) {
          setLoadError(friendlyErrorMessage(err));
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [junteId, onBack, onToast, today],
  );

  useEffect(() => {
    initializedMonthRef.current = false;
    void loadWorkspace(false);
  }, [loadWorkspace]);

  // Keep activeSlot compatible if owner changes time_mode
  useEffect(() => {
    if (!data) return;
    if (data.junte.time_mode === 'full_day' && activeSlot !== 'full_day') {
      setActiveSlot('full_day');
    } else if (data.junte.time_mode === 'slots' && activeSlot === 'full_day') {
      setActiveSlot('night');
    }
  }, [data?.junte.time_mode, activeSlot]);

  // Pronóstico de 14 días (Open-Meteo) — solo después de que la persona acepte
  useEffect(() => {
    const loc = data?.junte.location_hint?.trim();
    if (!loc || weatherConsent !== 'yes') {
      setWeatherByDate(new Map());
      setWeatherPlace(null);
      return;
    }
    let cancelled = false;
    fetchForecastForLocation(loc).then((res) => {
      if (cancelled) return;
      if (res) {
        setWeatherByDate(res.days);
        setWeatherPlace(res.placeLabel);
      } else {
        setWeatherByDate(new Map());
        setWeatherPlace(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [data?.junte.location_hint, weatherConsent]);

  // Silent reload when local profile changes
  useEffect(() => {
    if (profileVersion > 0) {
      void loadWorkspace(true);
    }
  }, [profileVersion, loadWorkspace]);

  const currentMemberProfile = useMemo(() => {
    const me = data?.members.find((m) => m.user_id === currentUserId);
    if (!me) return null;
    return {
      user_id: me.user_id,
      display_name: me.profile.display_name,
      avatar_tone: me.profile.avatar_tone,
    } satisfies OnlineMember;
  }, [data?.members, currentUserId]);

  // Incremental Realtime subscription + Live Presence tracking
  useEffect(() => {
    let debounceTimer: number | null = null;
    const unsubscribe = subscribeToJunteRealtime(
      junteId,
      {
        onPresenceChange: (online) => {
          setOnlineMembers(online);
        },
        onVotePayload: (payload) => {
          setData((prev) => {
            if (!prev) return prev;
            if (payload.eventType === 'DELETE') {
              const oldId = (payload.old as Partial<JunteVote>)?.id;
              if (!oldId) return prev;
              return { ...prev, votes: prev.votes.filter((v) => v.id !== oldId) };
            }
            const incoming = payload.new as JunteVote;
            if (!incoming?.id) return prev;
            const idx = prev.votes.findIndex((v) => v.id === incoming.id);
            if (idx === -1) {
              return { ...prev, votes: [...prev.votes, incoming] };
            }
            const nextVotes = [...prev.votes];
            nextVotes[idx] = incoming;
            return { ...prev, votes: nextVotes };
          });
        },
        onActivityInsert: (act) => {
          setData((prev) => {
            if (!prev) return prev;
            if (prev.activity.some((a) => a.id === act.id)) return prev;
            return { ...prev, activity: [act, ...prev.activity].slice(0, 35) };
          });
        },
        onReload: () => {
          if (debounceTimer) window.clearTimeout(debounceTimer);
          debounceTimer = window.setTimeout(() => {
            void loadWorkspace(true);
          }, 220);
        },
      },
      currentMemberProfile,
    );
    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [junteId, loadWorkspace, currentMemberProfile?.user_id, currentMemberProfile?.display_name, currentMemberProfile?.avatar_tone]);

  // Keyboard shortcuts ← / → for previous / next month on desktop
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (reasonModal || shareModalOpen || confirmModalDate) return;

      // Dentro de la cuadrícula el teclado lo maneja CalendarGrid (flechas = días).
      const insideGrid = Boolean(target?.closest('.calendar-grid'));

      if (!insideGrid && (e.key === 'PageUp' || e.key === 'PageDown')) {
        e.preventDefault();
        const delta = e.key === 'PageUp' ? -1 : 1;
        setViewMonth((m) => {
          const next = shiftMonth(viewYear, m, delta);
          setViewYear(next.year);
          return next.month;
        });
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewYear, reasonModal, shareModalOpen, confirmModalDate]);

  const effectiveSlot: TimeSlot = data?.junte.time_mode === 'slots' ? activeSlot : 'full_day';

  const requiredMemberIds = useMemo(
    () => (data?.members ?? []).filter((m) => m.is_required).map((m) => m.user_id),
    [data?.members],
  );

  const votesByDate = useMemo(() => {
    const map = new Map<string, JunteVote[]>();
    if (!data) return map;
    for (const v of data.votes) {
      if ((v.time_slot || 'full_day') !== effectiveSlot) continue;
      const arr = map.get(v.vote_date) ?? [];
      arr.push(v);
      map.set(v.vote_date, arr);
    }
    return map;
  }, [data, effectiveSlot]);

  const memberMap = useMemo(() => {
    const map = new Map<
      string,
      { name: string; tone: 'olive' | 'terracotta' | 'ochre' | 'slate' | 'plum' | 'pine'; isRequired: boolean }
    >();
    if (!data) return map;
    for (const m of data.members) {
      map.set(m.user_id, {
        name: m.profile.display_name,
        tone: m.profile.avatar_tone,
        isRequired: m.is_required,
      });
    }
    return map;
  }, [data]);

  const daySummaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeDaySummary>>();
    if (!data) return map;
    const start = parseDateParts(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`);
    const prev = shiftMonth(start.year, start.month, -1);
    const next = shiftMonth(start.year, start.month, 2);
    const cursor = new Date(prev.year, prev.month, 20);
    const limit = new Date(next.year, next.month, 10);

    while (cursor <= limit) {
      const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
        cursor.getDate(),
      ).padStart(2, '0')}`;
      map.set(
        iso,
        computeDaySummary(
          iso,
          data.junte,
          votesByDate.get(iso) ?? [],
          currentUserId,
          data.members.length,
          today,
          requiredMemberIds,
        ),
      );
      cursor.setDate(cursor.getDate() + 1);
    }

    if (selectedDate && !map.has(selectedDate)) {
      map.set(
        selectedDate,
        computeDaySummary(
          selectedDate,
          data.junte,
          votesByDate.get(selectedDate) ?? [],
          currentUserId,
          data.members.length,
          today,
          requiredMemberIds,
        ),
      );
    }
    return map;
  }, [data, viewYear, viewMonth, votesByDate, currentUserId, today, selectedDate, requiredMemberIds]);

  const rankedDates = useMemo(() => {
    if (!data) return [];
    const allSelectable = enumerateSelectableDates(data.junte, today);
    const summaries = allSelectable.map((iso) =>
      computeDaySummary(
        iso,
        data.junte,
        votesByDate.get(iso) ?? [],
        currentUserId,
        data.members.length,
        today,
        requiredMemberIds,
      ),
    );
    return rankBestDates(summaries).slice(0, 8);
  }, [data, votesByDate, currentUserId, today, requiredMemberIds]);

  const topCandidate = rankedDates[0] ?? null;

  if (loading && !data) {
    return (
      <main className="page-shell">
        <div className="skeleton-card" style={{ marginBottom: 18 }}>
          <div className="skeleton" style={{ height: 26, width: '42%' }} />
          <div className="skeleton" style={{ height: 15, width: '64%' }} />
        </div>
        <div className="ws-layout">
          <div className="skeleton-card" style={{ minHeight: 420 }}>
            <div className="skeleton" style={{ height: 32, width: '100%' }} />
            <div className="skeleton" style={{ height: 340, width: '100%' }} />
          </div>
          <div className="skeleton-card" style={{ minHeight: 320 }}>
            <div className="skeleton" style={{ height: 28, width: '100%' }} />
            <div className="skeleton" style={{ height: 180, width: '100%' }} />
          </div>
        </div>
      </main>
    );
  }

  if (loadError || !data) {
    return (
      <main className="page-shell">
        <div className="alert alert-danger" style={{ marginBottom: 14 }}>
          {loadError || 'No se pudo cargar este junte.'}
        </div>
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          ← Volver a mis juntes
        </button>
      </main>
    );
  }

  const {
    junte,
    members,
    votes,
    activity,
    bringItems,
    bringChecks,
    rsvps,
    polls,
    pollOptions,
    pollVotes,
    expenses,
    expenseSettlements,
    tasks,
    notes,
  } = data;
  const isOwner = junte.owner_id === currentUserId;
  const isConfirmed = Boolean(junte.confirmed_date);
  const isDeadlineExpired = Boolean(
    junte.voting_deadline && new Date(junte.voting_deadline).getTime() < Date.now(),
  );
  // When date is confirmed, calendar switches to compact reference mode (no more voting)
  const effectiveVotingLocked = junte.voting_locked || isDeadlineExpired || isConfirmed;
  const selectedSummary = selectedDate ? daySummaries.get(selectedDate) ?? null : null;
  const googleCalUrl = buildGoogleCalendarUrl(junte);
  const safeLocationUrl = junte.location_url?.startsWith('https://') ? junte.location_url : '';
  const safePhotosUrl = junte.photos_url?.startsWith('https://') ? junte.photos_url : '';
  const locationQuery = [junte.location_hint, junte.location_address].filter(Boolean).join(', ');
  const mapsSearchUrl = safeLocationUrl
    ? safeLocationUrl
    : locationQuery
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationQuery)}`
      : '';
  const wazeSearchUrl = locationQuery
    ? `https://waze.com/ul?q=${encodeURIComponent(locationQuery)}`
    : '';
  const myRsvp = rsvps.find((r) => r.user_id === currentUserId) ?? null;
  const rsvpGoingCount = rsvps.filter((r) => r.status === 'going').length;
  const rsvpLateCount = rsvps.filter((r) => r.status === 'late').length;
  const rsvpNotGoingCount = rsvps.filter((r) => r.status === 'not_going').length;
  const countdownLabel = junte.confirmed_date
    ? computeCountdownLabel(junte.confirmed_date, today)
    : null;

  // Members who haven't cast any vote yet
  const votersSet = new Set(votes.map((v) => v.user_id));
  const membersWithoutVotes = members.filter((m) => !votersSet.has(m.user_id));

  // My assigned / claimed bring items for quick reminder
  const myBringItemLabels = bringItems
    .filter((item) =>
      bringChecks.some((c) => c.item_id === item.id && c.user_id === currentUserId),
    )
    .map((i) => (i.quantity ? `${i.label} (${i.quantity})` : i.label));

  async function handleCopyFullWhatsAppSummary() {
    const memberNames = new Map(members.map((m) => [m.user_id, m.profile.display_name]));
    const goingNames = rsvps
      .filter((r) => r.status === 'going' || r.status === 'late')
      .map((r) => {
        const n = memberNames.get(r.user_id) ?? 'Integrante';
        return r.status === 'late' ? `${n} (llega tarde)` : n;
      });

    const everyoneItems = bringItems
      .filter((i) => i.item_type === 'everyone')
      .map((i) => {
        const checked = new Set(bringChecks.filter((c) => c.item_id === i.id).map((c) => c.user_id));
        const missingNames = members
          .filter((m) => !checked.has(m.user_id))
          .map((m) => m.profile.display_name);
        return { label: i.label, quantity: i.quantity, missingNames };
      });

    const sharedItems = bringItems
      .filter((i) => i.item_type !== 'everyone')
      .map((i) => {
        const claimers = bringChecks
          .filter((c) => c.item_id === i.id)
          .map((c) => {
            const n = memberNames.get(c.user_id) ?? 'Integrante';
            return c.claim_note ? `${n} (${c.claim_note})` : n;
          });
        return {
          label: i.label,
          quantity: i.quantity,
          maxClaims: i.max_claims || 1,
          claimers,
        };
      });

    const text = buildFullEventWhatsAppSummary({
      junte,
      shareUrl: junte.invite_code ? buildInviteUrl(junte.invite_code) : undefined,
      formattedDate: junte.confirmed_date ? formatLongDate(junte.confirmed_date) : undefined,
      goingNames,
      everyoneItems,
      sharedItems,
    });

    try {
      await navigator.clipboard.writeText(text);
      onToast('Resumen completo copiado para WhatsApp', 'ok');
    } catch {
      onToast('No se pudo copiar el resumen', 'danger');
    }
  }

  async function handleRsvp(status: RsvpStatus) {
    try {
      const saved = await upsertJunteRsvp(junte.id, status, '');
      setData((prev) => {
        if (!prev) return prev;
        const others = prev.rsvps.filter((r) => r.user_id !== currentUserId);
        return { ...prev, rsvps: [...others, saved] };
      });
      onToast(
        status === 'going'
          ? 'Asistencia confirmada'
          : status === 'late'
            ? 'Marcado: llegas un poco tarde'
            : 'Marcado: no podrás asistir',
        'ok',
      );
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    }
  }

  async function handleDuplicateJunte() {
    try {
      const copy = await duplicateJunte(junte.id);
      onToast('Fechaya duplicado listo para votar', 'ok');
      if (onOpenJunte) onOpenJunte(copy.id);
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    }
  }

  async function saveVote(dateISO: string, status: VoteStatus, reason = '', emoji = '') {
    try {
      const saved = await upsertJunteVote(junte.id, dateISO, status, reason, effectiveSlot, emoji);
      setData((prev) => {
        if (!prev) return prev;
        const filtered = prev.votes.filter(
          (v) =>
            !(
              v.vote_date === dateISO &&
              v.user_id === currentUserId &&
              (v.time_slot || 'full_day') === effectiveSlot
            ),
        );
        return { ...prev, votes: [...filtered, saved] };
      });
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
      throw err;
    }
  }

  async function clearVote(dateISO: string) {
    try {
      await removeJunteVote(junte.id, dateISO, effectiveSlot);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          votes: prev.votes.filter(
            (v) =>
              !(
                v.vote_date === dateISO &&
                v.user_id === currentUserId &&
                (v.time_slot || 'full_day') === effectiveSlot
              ),
          ),
        };
      });
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
      throw err;
    }
  }

  async function handleBulkAction(
    dates: string[],
    status: 'available' | 'maybe' | 'unavailable' | 'clear',
  ) {
    if (dates.length === 0) return;
    try {
      const returned = await bulkUpsertJunteVotes(junte.id, dates, status, '', effectiveSlot);
      const dateSet = new Set(dates);
      setData((prev) => {
        if (!prev) return prev;
        const remaining = prev.votes.filter(
          (v) =>
            !(
              v.user_id === currentUserId &&
              (v.time_slot || 'full_day') === effectiveSlot &&
              dateSet.has(v.vote_date)
            ),
        );
        return { ...prev, votes: [...remaining, ...returned] };
      });
      onToast(
        status === 'clear'
          ? `Se limpiaron ${dates.length} días`
          : `${dates.length} días actualizados`,
        'ok',
      );
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    }
  }

  function openReasonFor(dateISO: string, defaultStatus?: VoteStatus) {
    const existing = daySummaries.get(dateISO)?.myVote ?? null;
    setReasonModal({
      dateISO,
      status: defaultStatus ?? existing?.status ?? 'unavailable',
      reason: existing?.reason ?? '',
      emoji: existing?.emoji ?? '',
      hasExisting: Boolean(existing),
    });
  }

  async function handlePrimaryDayAction(dateISO: string) {
    setSelectedDate(dateISO);

    if (clickMode === 'inspect' || effectiveVotingLocked) {
      setCalendarSideTab('detail');
      if (typeof window !== 'undefined' && window.innerWidth <= 960) {
        setMobileDaySheetOpen(true);
      }
      return;
    }

    const myVote = daySummaries.get(dateISO)?.myVote ?? null;

    if (clickMode === 'available') {
      if (myVote?.status === 'available') {
        await clearVote(dateISO).catch(() => {});
      } else {
        await saveVote(dateISO, 'available', '').catch(() => {});
      }
      return;
    }

    if (clickMode === 'maybe') {
      if (myVote?.status === 'maybe') {
        await clearVote(dateISO).catch(() => {});
      } else {
        await saveVote(dateISO, 'maybe', '').catch(() => {});
      }
      return;
    }

    if (clickMode === 'unavailable') {
      if (myVote?.status === 'unavailable') {
        await clearVote(dateISO).catch(() => {});
      } else if (junte.require_reason_on_unavailable) {
        openReasonFor(dateISO, 'unavailable');
      } else {
        await saveVote(dateISO, 'unavailable', '').catch(() => {});
      }
      return;
    }

    // Cycle mode: empty -> available -> maybe -> unavailable -> clear
    if (!myVote) {
      await saveVote(dateISO, 'available', '').catch(() => {});
    } else if (myVote.status === 'available') {
      await saveVote(dateISO, 'maybe', '').catch(() => {});
    } else if (myVote.status === 'maybe') {
      if (junte.require_reason_on_unavailable) {
        openReasonFor(dateISO, 'unavailable');
      } else {
        await saveVote(dateISO, 'unavailable', '').catch(() => {});
      }
    } else {
      await clearVote(dateISO).catch(() => {});
    }
  }

  async function handleConfirmDateSubmit(
    dateISO: string,
    confirmedTime: string,
    locationHint: string,
    confirmedNote: string,
    locationAddress: string,
    locationUrl: string,
  ) {
    setConfirmBusy(true);
    try {
      const updated = await setConfirmedDate(
        junte.id,
        dateISO,
        confirmedTime || null,
        locationHint,
        confirmedNote,
        locationAddress,
        locationUrl,
      );
      setData((prev) =>
        prev ? { ...prev, junte: { ...updated, invite_code: prev.junte.invite_code } } : prev,
      );
      onToast('Fecha confirmada para todo el grupo', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
      throw err;
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleClearConfirmation() {
    setConfirmBusy(true);
    try {
      const updated = await setConfirmedDate(junte.id, null, null, null, '');
      setData((prev) =>
        prev ? { ...prev, junte: { ...updated, invite_code: prev.junte.invite_code } } : prev,
      );
      onToast('Confirmación retirada', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleToggleVip(memberId: string, nextVal: boolean) {
    try {
      await setMemberRequired(junte.id, memberId, nextVal);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          members: prev.members.map((m) =>
            m.user_id === memberId ? { ...m, is_required: nextVal } : m,
          ),
        };
      });
      onToast(
        nextVal ? 'Marcado como asistente imprescindible' : 'Asistente imprescindible quitado',
        'ok',
      );
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    }
  }

  async function handleCopyInvite() {
    if (!junte.invite_code) return;
    try {
      await navigator.clipboard.writeText(buildInviteUrl(junte.invite_code));
      onToast('Enlace de invitación copiado', 'ok');
    } catch {
      onToast('No se pudo copiar el enlace', 'danger');
    }
  }

  function handleShareWhatsAppInvite() {
    if (!junte.invite_code) return;
    const text = buildWhatsAppShareText(junte, buildInviteUrl(junte.invite_code));
    openExternalLink(buildWhatsAppShareUrl(text));
    // La app no manda nada: deja el mensaje listo y la persona elige el chat.
    onToast('WhatsApp abierto con el mensaje listo: elegí el chat y tocá enviar.', 'default');
  }

  function handleDownloadIcs() {
    const ics = buildIcsCalendarFile(junte);
    if (!ics) return;
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `junte-${junte.confirmed_date}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast('Archivo .ics descargado', 'ok');
  }

  async function handleKickMember(memberId: string) {
    try {
      await kickJunteMember(junte.id, memberId);
      onToast('Integrante removido del junte', 'ok');
      await loadWorkspace(true);
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    }
  }

  async function handleLeaveJunte() {
    setLeavingBusy(true);
    try {
      await leaveJunte(junte.id);
      onToast('Saliste del junte', 'ok');
      onBack();
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
      setLeavingBusy(false);
    }
  }

  function jumpToDate(iso: string) {
    const parsed = parseDateParts(iso);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setSelectedDate(iso);
    setCalendarSideTab('detail');
    setMobileCalendarView('month');
    switchTab('calendar');
  }

  const confirmModalSummary = confirmModalDate ? daySummaries.get(confirmModalDate) : null;

  return (
    <main className={`page-shell ws-shell ${activeTab === 'calendar' ? 'is-calendar-tab' : ''}`}>
      <header className="ws-header ws-header-compact">
        <div className="ws-title-group">
          <div className="ws-title-row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
              ← Juntes
            </button>
            <h1 className="ws-title">{junte.title}</h1>
            {isConfirmed && countdownLabel && (
              <span className="badge badge-ok tabular-nums">✓ {countdownLabel}</span>
            )}
            {!isConfirmed && effectiveVotingLocked && (
              <span className="badge badge-warn">
                {isDeadlineExpired ? 'Plazo vencido' : 'Votación cerrada'}
              </span>
            )}
            {!isConfirmed && junte.voting_deadline && !isDeadlineExpired && (
              <span className="badge badge-brand tabular-nums">
                Cierra{' '}
                {new Date(junte.voting_deadline).toLocaleDateString('es-ES', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>

          <div className="ws-meta tabular-nums">
            <span>
              {members.length} {members.length === 1 ? 'persona' : 'personas'}
            </span>
            <span>
              · {formatShortDate(junte.date_range_start)} — {formatShortDate(junte.date_range_end)}
            </span>
            {junte.time_hint && <span>· {junte.time_hint}</span>}
            {junte.location_hint && <span>· {junte.location_hint}</span>}
            {junte.location_address && <span>· {junte.location_address}</span>}
            {mapsSearchUrl && (
              <MapsButton place={junte.location_hint ?? ''} compact />
            )}
            {wazeSearchUrl && (
              <a
                href={wazeSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--ink-secondary)' }}
              >
                · Waze ↗
              </a>
            )}
            {safePhotosUrl && (
              <a
                href={safePhotosUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--accent-brand)', fontWeight: 500 }}
              >
                · Fotos ↗
              </a>
            )}
          </div>
          {junte.description && activeTab !== 'calendar' && (
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', maxWidth: '68ch' }}>
              {junte.description}
            </p>
          )}
        </div>

        <div className="ws-actions" style={{ alignItems: 'center' }}>
          {onlineMembers.length > 0 && (
            <div
              className="presence-bar"
              title={`Conectados ahora: ${onlineMembers.map((o) => o.display_name).join(', ')}`}
            >
              <div className="presence-avatars">
                {onlineMembers.slice(0, 6).map((om) => (
                  <span
                    key={om.user_id}
                    className="presence-avatar-item"
                    title={`${om.display_name}${om.user_id === currentUserId ? ' (tú)' : ''} · En línea`}
                  >
                    <Avatar name={om.display_name} tone={om.avatar_tone} />
                    <span className="presence-dot" aria-hidden="true" />
                  </span>
                ))}
                {onlineMembers.length > 6 && (
                  <span className="badge" style={{ marginLeft: 6, fontSize: 11 }}>
                    +{onlineMembers.length - 6}
                  </span>
                )}
              </div>
              <span className="presence-label tabular-nums">
                {onlineMembers.length === 1
                  ? '1 aquí'
                  : `${onlineMembers.length} viendo ahora`}
              </span>
            </div>
          )}

          {junte.invite_code && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyInvite}>
                Copiar enlace
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleShareWhatsAppInvite}
              >
                WhatsApp
              </button>
            </>
          )}
          <div className="popover-wrap ws-more-wrap">
            <button
              type="button"
              ref={moreBtnRef}
              className="btn btn-ghost btn-sm"
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
              onClick={() => setMoreMenuOpen((v) => !v)}
            >
              Más ▾
            </button>
            <AnchoredMenu
              open={moreMenuOpen}
              anchor={moreBtnRef.current}
              onClose={() => setMoreMenuOpen(false)}
              label="Más opciones del junte"
            >
              <button
                type="button"
                role="menuitem"
                className="popover-item"
                onClick={() => {
                  setMoreMenuOpen(false);
                  handleCopyFullWhatsAppSummary();
                }}
              >
                Copiar resumen para WhatsApp
              </button>
              {junte.confirmed_date && (
                <button
                  type="button"
                  role="menuitem"
                  className="popover-item"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setShareModalOpen(true);
                  }}
                >
                  Descargar tarjeta PNG
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className="popover-item"
                onClick={() => {
                  setMoreMenuOpen(false);
                  switchTab('calendar');
                  setTourOpen(true);
                }}
              >
                Ver guía rápida (¿Cómo se usa?)
              </button>
              <button
                type="button"
                role="menuitem"
                className="popover-item"
                onClick={() => {
                  setMoreMenuOpen(false);
                  handleDuplicateJunte();
                }}
              >
              Duplicar este junte
            </button>
            </AnchoredMenu>
          </div>
        </div>
      </header>

      {/* ─── UNIFIED TOP-LEVEL WORKSPACE TABS (Desktop & Tablet) ─── */}
      <nav className="ws-tabs-bar" role="tablist" aria-label="Secciones del junte">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'calendar'}
          className={`ws-tab-btn ${activeTab === 'calendar' ? 'is-active' : ''}`}
          onClick={() => switchTab('calendar')}
        >
          <IconCalendar size={15} />
          <span>Calendario</span>
        </button>
        <button
          type="button"
          role="tab"
          data-tour="bring-tab"
          aria-selected={activeTab === 'bring'}
          className={`ws-tab-btn ${activeTab === 'bring' ? 'is-active' : ''}`}
          onClick={() => switchTab('bring')}
        >
          <IconCheckSquare size={15} />
          <span>Llevar</span>
          <span className="ws-tab-count tabular-nums">{bringItems.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'plan'}
          className={`ws-tab-btn ${activeTab === 'plan' ? 'is-active' : ''}`}
          onClick={() => switchTab('plan')}
        >
          <IconLayers size={15} />
          <span>Plan</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'group'}
          className={`ws-tab-btn ${activeTab === 'group' ? 'is-active' : ''}`}
          onClick={() => switchTab('group')}
        >
          <IconUsers size={15} />
          <span>Grupo</span>
          <span className="ws-tab-count tabular-nums">{members.length}</span>
        </button>
        {isOwner && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'settings'}
            className={`ws-tab-btn ${activeTab === 'settings' ? 'is-active' : ''}`}
            onClick={() => switchTab('settings')}
          >
            <IconSettings size={15} />
            <span>Ajustes</span>
          </button>
        )}
      </nav>

      {/* ─── TAB 1: CALENDARIO (Auto-ajustable a pantalla en PC) ─── */}
      {activeTab === 'calendar' && (
        <section className="ws-calendar-stage" aria-label="Calendario de disponibilidad">
          {junte.confirmed_date ? (
            <div className="confirmed-strip" aria-label="Resumen del evento confirmado">
              <div className="confirmed-strip-main">
                <span className="badge badge-ok">✓ Confirmado</span>
                <strong className="confirmed-strip-date">
                  {formatLongDate(junte.confirmed_date)}
                  {junte.confirmed_time || junte.time_hint
                    ? ` · ${junte.confirmed_time || junte.time_hint}`
                    : ''}
                </strong>
                {junte.location_hint && (
                  <span className="confirmed-strip-place">· {junte.location_hint}</span>
                )}
              </div>

              <div className="confirmed-strip-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${myRsvp?.status === 'going' ? 'btn-ok' : 'btn-secondary'}`}
                  onClick={() => handleRsvp('going')}
                >
                  ✓ Voy ({rsvpGoingCount})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${myRsvp?.status === 'late' ? 'btn-accent' : 'btn-secondary'}`}
                  onClick={() => handleRsvp('late')}
                >
                  <span className="icon-inline">
                    <IconClock size={13} />
                    Tarde ({rsvpLateCount})
                  </span>
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${myRsvp?.status === 'not_going' ? 'btn-danger' : 'btn-secondary'}`}
                  onClick={() => handleRsvp('not_going')}
                >
                  ✕ No ({rsvpNotGoingCount})
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => switchTab('bring')}
                >
                  Ir a Llevar ({bringItems.length})
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmedDetailsOpen((v) => !v)}
                  aria-expanded={confirmedDetailsOpen}
                >
                  {confirmedDetailsOpen ? 'Ocultar detalles' : 'Detalles y exportar'}
                </button>
              </div>

              {confirmedDetailsOpen && (
                <div className="confirmed-strip-drawer">
                  <div className="confirmed-hero-grid">
                    <div className="confirmed-info-tile">
                      <span className="confirmed-info-label">Dónde es</span>
                      <span className="confirmed-info-value">
                        {junte.location_hint || 'Lugar por confirmar'}
                      </span>
                      {junte.location_address && (
                        <span className="icon-inline" style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                          <IconMapPin size={13} />
                          <span>{junte.location_address}</span>
                        </span>
                      )}
                      {junte.confirmed_note && (
                        <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                          {junte.confirmed_note}
                        </span>
                      )}
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        {mapsSearchUrl && (
                          <MapsButton place={junte.location_hint ?? ''} />
                        )}
                        {wazeSearchUrl && (
                          <a
                            href={wazeSearchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}
                          >
                            Waze ↗
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="confirmed-info-tile">
                      <span className="confirmed-info-label">Te toca llevar</span>
                      {myBringItemLabels.length > 0 ? (
                        <span className="confirmed-info-value" style={{ fontSize: 13 }}>
                          {myBringItemLabels.join(' · ')}
                        </span>
                      ) : (
                        <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                          Todavía no marcaste nada en la pestaña Llevar.
                        </span>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ alignSelf: 'flex-start', marginTop: 4 }}
                        onClick={() => switchTab('bring')}
                      >
                        Abrir lista de qué llevar
                      </button>
                    </div>

                    <div className="confirmed-info-tile">
                      <span className="confirmed-info-label">Compartir y calendario</span>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={handleCopyFullWhatsAppSummary}
                        >
                          Copiar WhatsApp
                        </button>
                        {googleCalUrl && (
                          <a
                            href={googleCalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                          >
                            Google Calendar
                          </a>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleDownloadIcs}
                        >
                          .ics
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setShareModalOpen(true)}
                        >
                          Tarjeta PNG
                        </button>
                        {isOwner && (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setConfirmModalDate(junte.confirmed_date)}
                            >
                              Editar hora/lugar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={confirmBusy}
                              onClick={handleClearConfirmation}
                            >
                              Reabrir votación
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            topCandidate && (
              <div className="winning-banner winning-banner-compact ws-mobile-only-banner" aria-label="Mejor fecha actual">
                <div className="winning-banner-inline">
                  <span className="winning-banner-title">
                    {topCandidate.meetsQuorum ? '★ Quórum: ' : 'Mejor opción: '}
                    <span>{formatLongDate(topCandidate.date)}</span>
                  </span>
                  <span className="winning-banner-sub tabular-nums">
                    ({topCandidate.availableVotes.length} pueden
                    {topCandidate.maybeVotes.length > 0
                      ? ` · ${topCandidate.maybeVotes.length} tal vez`
                      : ''}
                    {topCandidate.unavailableVotes.length > 0
                      ? ` · ${topCandidate.unavailableVotes.length} no`
                      : ' · sin bloqueos'})
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => jumpToDate(topCandidate.date)}
                  >
                    Ver día
                  </button>
                  {isOwner && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setConfirmModalDate(topCandidate.date)}
                    >
                      Confirmar
                    </button>
                  )}
                </div>
              </div>
            )
          )}

          {/* Mobile sub-switcher: Mes vs Mejores fechas */}
          <div className="mobile-cal-subtabs" role="tablist" aria-label="Vista de calendario">
            <button
              type="button"
              role="tab"
              aria-selected={mobileCalendarView === 'month'}
              className={`side-tab-btn ${mobileCalendarView === 'month' ? 'is-active' : ''}`}
              onClick={() => setMobileCalendarView('month')}
            >
              Calendario
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileCalendarView === 'top'}
              className={`side-tab-btn ${mobileCalendarView === 'top' ? 'is-active' : ''}`}
              onClick={() => setMobileCalendarView('top')}
            >
              Mejores fechas ({rankedDates.length})
            </button>
          </div>

          <div className="ws-layout is-pc-fit">
            <div className={`ws-calendar-col ${mobileCalendarView === 'month' ? '' : 'ws-mobile-hidden'}`}>
              {data.junte.location_hint?.trim() && weatherConsent === 'unknown' && (
                <div className="weather-notice" role="note">
                  <span className="weather-notice-text">
                    ¿Quieres ver el pronóstico? Se consulta en Open-Meteo usando «
                    {data.junte.location_hint.trim()}».
                  </span>
                  <span className="weather-notice-actions">
                    <button
                      type="button"
                      className="weather-notice-btn is-primary"
                      onClick={() => {
                        setWeatherConsent('yes');
                        try {
                          window.localStorage.setItem(WEATHER_CONSENT_KEY, 'yes');
                        } catch {
                          /* modo privado */
                        }
                      }}
                    >
                      Ver pronóstico
                    </button>
                    <button
                      type="button"
                      className="weather-notice-btn"
                      onClick={() => {
                        setWeatherConsent('no');
                        try {
                          window.localStorage.setItem(WEATHER_CONSENT_KEY, 'no');
                        } catch {
                          /* modo privado */
                        }
                      }}
                    >
                      No, gracias
                    </button>
                  </span>
                </div>
              )}
              <CalendarGrid
                year={viewYear}
                month={viewMonth}
                selectedDate={selectedDate}
                clickMode={clickMode}
                timeMode={junte.time_mode ?? 'full_day'}
                activeSlot={effectiveSlot}
                votingLocked={effectiveVotingLocked}
                allowDoubleClickReason={junte.allow_double_click_reason}
                requireReasonOnUnavailable={junte.require_reason_on_unavailable}
                daySummaries={daySummaries}
                weatherByDate={weatherByDate}
                weatherPlace={weatherPlace}
                explainDisabledDay={(iso) => explainDisabledDate(junte, iso)}
                onDisabledDayClick={(msg) => onToast(msg, 'default')}
                onPrevMonth={() => {
                  const next = shiftMonth(viewYear, viewMonth, -1);
                  setViewYear(next.year);
                  setViewMonth(next.month);
                }}
                onNextMonth={() => {
                  const next = shiftMonth(viewYear, viewMonth, 1);
                  setViewYear(next.year);
                  setViewMonth(next.month);
                }}
                onJumpToday={() => {
                  const now = parseDateParts(today);
                  setViewYear(now.year);
                  setViewMonth(now.month);
                }}
                onChangeMode={setClickMode}
                onChangeSlot={setActiveSlot}
                onPrimaryDayAction={handlePrimaryDayAction}
                tourStepId={tourOpen ? tourStepId : null}
                onFocusDay={(iso) => {
                  setSelectedDate(iso);
                  setCalendarSideTab('detail');
                }}
                onDoubleClickDay={(iso) => openReasonFor(iso)}
                onBulkAction={handleBulkAction}
              />
            </div>

            <aside className={`side-panel ${mobileCalendarView === 'top' ? '' : 'ws-mobile-hidden'}`}>
              {!isConfirmed && topCandidate && (
                <div className="side-top-pick" aria-label="Mejor opción actual">
                  <div className="side-top-pick-info">
                    <span className="section-kicker">
                      {topCandidate.meetsQuorum ? '★ Quórum alcanzado' : 'Mejor opción actual'}
                    </span>
                    <strong style={{ fontSize: 14 }}>
                      {formatLongDate(topCandidate.date)}
                    </strong>
                    <span className="tabular-nums" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                      {topCandidate.availableVotes.length} pueden
                      {topCandidate.maybeVotes.length > 0
                        ? ` · ${topCandidate.maybeVotes.length} tal vez`
                        : ''}
                      {topCandidate.unavailableVotes.length > 0
                        ? ` · ${topCandidate.unavailableVotes.length} no`
                        : ' · sin bloqueos'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => jumpToDate(topCandidate.date)}
                    >
                      Ver
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setConfirmModalDate(topCandidate.date)}
                      >
                        Confirmar
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="desktop-side-tabs" role="tablist" aria-label="Inspector del calendario">
                <button
                  type="button"
                  role="tab"
                  aria-selected={calendarSideTab === 'detail'}
                  className={`side-tab-btn ${calendarSideTab === 'detail' ? 'is-active' : ''}`}
                  onClick={() => setCalendarSideTab('detail')}
                >
                  Detalle del día
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={calendarSideTab === 'top'}
                  className={`side-tab-btn ${calendarSideTab === 'top' ? 'is-active' : ''}`}
                  onClick={() => setCalendarSideTab('top')}
                >
                  Mejores fechas
                </button>
              </div>

              {(calendarSideTab === 'detail' && mobileCalendarView !== 'top') && (
                <div className="inspector-section">
                  {!selectedDate || !selectedSummary ? (
                    <div className="alert">
                      Selecciona un día en el calendario para ver quién puede, motivos y notas.
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                        <div>
                          <p className="section-kicker">Detalle del día</p>
                          <h3 style={{ fontSize: 17, fontWeight: 600 }}>
                            {formatLongDate(selectedDate)}
                          </h3>
                        </div>
                        {!effectiveVotingLocked && selectedSummary.selectable && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openReasonFor(selectedDate)}
                          >
                            Voto / nota
                          </button>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        <span className="badge badge-ok">
                          ✓ {selectedSummary.availableVotes.length} pueden
                        </span>
                        {selectedSummary.maybeVotes.length > 0 && (
                          <span className="badge badge-warn">
                            ~ {selectedSummary.maybeVotes.length} tal vez
                          </span>
                        )}
                        <span className="badge badge-danger">
                          ✕ {selectedSummary.unavailableVotes.length} no pueden
                        </span>
                        {selectedSummary.meetsQuorum && (
                          <span className="badge badge-brand">★ Quórum</span>
                        )}
                      </div>

                      {isOwner && selectedSummary.selectable && junte.confirmed_date !== selectedDate && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setConfirmModalDate(selectedDate)}
                        >
                          Confirmar este día…
                        </button>
                      )}

                      {selectedSummary.availableVotes.length > 0 && (
                        <div className="vote-chip-list">
                          <span className="section-kicker">Pueden asistir</span>
                          {selectedSummary.availableVotes.map((v) => {
                            const info = memberMap.get(v.user_id);
                            return (
                              <div key={v.id} className="vote-row">
                                <div className="vote-row-left">
                                  <Avatar name={info?.name ?? 'M'} tone={info?.tone} />
                                  <div>
                                    <div className="vote-row-name">
                                      {info?.name ?? 'Integrante'}
                                      {info?.isRequired ? ' ★' : ''}
                                    </div>
                                    {(v.emoji || v.reason) && (
                                      <div className="vote-row-reason">
                                        {v.emoji ? `${v.emoji} ` : ''}
                                        {v.reason}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span className="badge badge-ok">✓</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {selectedSummary.maybeVotes.length > 0 && (
                        <div className="vote-chip-list">
                          <span className="section-kicker">Tal vez</span>
                          {selectedSummary.maybeVotes.map((v) => {
                            const info = memberMap.get(v.user_id);
                            return (
                              <div key={v.id} className="vote-row">
                                <div className="vote-row-left">
                                  <Avatar name={info?.name ?? 'M'} tone={info?.tone} />
                                  <div>
                                    <div className="vote-row-name">{info?.name ?? 'Integrante'}</div>
                                    {(v.emoji || v.reason) && (
                                      <div className="vote-row-reason">
                                        {v.emoji ? `${v.emoji} ` : ''}
                                        {v.reason}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span className="badge badge-warn">~</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {selectedSummary.unavailableVotes.length > 0 && (
                        <div className="vote-chip-list">
                          <span className="section-kicker">No pueden</span>
                          {selectedSummary.unavailableVotes.map((v) => {
                            const info = memberMap.get(v.user_id);
                            return (
                              <div key={v.id} className="vote-row">
                                <div className="vote-row-left">
                                  <Avatar name={info?.name ?? 'M'} tone={info?.tone} />
                                  <div>
                                    <div className="vote-row-name">
                                      {info?.name ?? 'Integrante'}
                                      {info?.isRequired ? ' ★' : ''}
                                    </div>
                                    {(v.emoji || v.reason) && (
                                      <div className="vote-row-reason">
                                        {v.emoji ? `${v.emoji} ` : ''}
                                        {v.reason}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span className="badge badge-danger">✕</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {selectedSummary.noteVotes.length > 0 && (
                        <div className="vote-chip-list">
                          <span className="section-kicker">Notas</span>
                          {selectedSummary.noteVotes.map((v) => {
                            const info = memberMap.get(v.user_id);
                            return (
                              <div key={v.id} className="vote-row">
                                <div className="vote-row-left">
                                  <Avatar name={info?.name ?? 'M'} tone={info?.tone} />
                                  <div>
                                    <div className="vote-row-name">{info?.name ?? 'Integrante'}</div>
                                    <div className="vote-row-reason">
                                      {v.emoji ? `${v.emoji} ` : ''}
                                      {v.reason}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {selectedSummary.availableVotes.length === 0 &&
                        selectedSummary.maybeVotes.length === 0 &&
                        selectedSummary.unavailableVotes.length === 0 &&
                        selectedSummary.noteVotes.length === 0 && (
                          <p style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                            Todavía no hay votos para esta fecha.
                          </p>
                        )}
                    </>
                  )}
                </div>
              )}

              {(calendarSideTab === 'top' || mobileCalendarView === 'top') && (
                <div className="inspector-section">
                  <div>
                    <strong style={{ fontSize: 15 }}>Mejores fechas</strong>
                    <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      Prioriza quórum, imprescindibles y menor cantidad de bloqueos.
                    </p>
                  </div>

                  {rankedDates.length === 0 ? (
                    <div className="alert">Todavía no hay votos registrados.</div>
                  ) : (
                    <div className="vote-chip-list">
                      {rankedDates.map((d, idx) => (
                        <button
                          key={d.date}
                          type="button"
                          className="ranking-item"
                          onClick={() => jumpToDate(d.date)}
                        >
                          <div style={{ textAlign: 'left' }}>
                            <div className="ranking-date">
                              #{idx + 1} · {formatShortDate(d.date)}
                              {d.meetsQuorum ? ' ★' : ''}
                            </div>
                            <div className="ranking-sub">
                              {d.availableVotes.length} pueden
                              {d.maybeVotes.length > 0 ? ` · ${d.maybeVotes.length} tal vez` : ''}
                              {d.unavailableVotes.length > 0
                                ? ` · ${d.unavailableVotes.length} no pueden`
                                : ' · Sin bloqueos'}
                            </div>
                          </div>
                          <span
                            className={`badge ${d.meetsQuorum ? 'badge-ok' : d.unavailableVotes.length === 0 ? 'badge-brand' : 'badge-warn'}`}
                          >
                            {Math.round(d.availableRatio * 100)}%
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </aside>
          </div>
        </section>
      )}

      {/* ─── TAB 2: QUÉ LLEVAR (Vista independiente completa) ─── */}
      {activeTab === 'bring' && (
        <section className="ws-tab-panel" aria-label="Lista de qué llevar">
          <BringChecklistPanel
            junteId={junte.id}
            isOwner={isOwner}
            allowMemberBringItems={junte.allow_member_bring_items ?? true}
            currentUserId={currentUserId}
            bringTitle={junte.bring_title ?? ''}
            bringEveryoneTitle={junte.bring_everyone_title ?? ''}
            items={bringItems}
            checks={bringChecks}
            members={members}
            priority={isConfirmed}
            onRefresh={() => loadWorkspace(true)}
            onCopySummary={handleCopyFullWhatsAppSummary}
            onToast={onToast}
          />
        </section>
      )}

      {/* ─── TAB 3: PLAN (Opciones, Itinerario, Vaquita, Notas) ─── */}
      {activeTab === 'plan' && (
        <section className="ws-tab-panel ws-tab-panel-card" aria-label="Plan del evento">
          <Suspense fallback={<div className="alert">Cargando plan…</div>}>
            <PlanHubPanel
              junteId={junte.id}
              isOwner={isOwner}
              currentUserId={currentUserId}
              members={members}
              polls={polls}
              pollOptions={pollOptions}
              pollVotes={pollVotes}
              expenses={expenses}
              expenseSettlements={expenseSettlements}
              tasks={tasks}
              notes={notes}
              onRefresh={() => loadWorkspace(true)}
              onToast={onToast}
            />
          </Suspense>
        </section>
      )}

      {/* ─── TAB 4: GRUPO (Integrantes y actividad) ─── */}
      {activeTab === 'group' && (
        <section className="ws-tab-panel ws-tab-panel-card" aria-label="Grupo e integrantes">
          <div className="ws-group-grid">
            <div className="inspector-section">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ fontSize: 16 }}>Integrantes ({members.length})</strong>
                {!isOwner && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={leavingBusy}
                    onClick={handleLeaveJunte}
                  >
                    {leavingBusy ? 'Saliendo…' : 'Salir del grupo'}
                  </button>
                )}
              </div>

              {isOwner && (
                <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Toca ★ para marcar integrantes imprescindibles en el cálculo de quórum.
                </p>
              )}

              {!isConfirmed && membersWithoutVotes.length > 0 && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--warn-bg)',
                    border: '1px solid var(--warn-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--warn-text)' }}>
                    Faltan por votar ({membersWithoutVotes.length}):
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-primary)' }}>
                    {membersWithoutVotes.map((m) => m.profile.display_name).join(', ')}
                  </div>
                  {junte.invite_code && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => {
                        const names = membersWithoutVotes
                          .map((m) => m.profile.display_name)
                          .join(', ');
                        const msg = `¡Hola ${names}! Falta que marquen sus días para *${junte.title}*: ${buildInviteUrl(junte.invite_code!)}`;
                        navigator.clipboard
                          .writeText(msg)
                          .then(() => onToast('Recordatorio copiado para WhatsApp', 'ok'))
                          .catch(() => onToast('No se pudo copiar', 'danger'));
                      }}
                    >
                      Copiar recordatorio
                    </button>
                  )}
                </div>
              )}

              <div className="vote-chip-list">
                {members.map((m) => (
                  <div key={m.user_id} className="vote-row" style={{ alignItems: 'center' }}>
                    <div className="vote-row-left" style={{ alignItems: 'center' }}>
                      <Avatar name={m.profile.display_name} tone={m.profile.avatar_tone} />
                      <div>
                        <div className="vote-row-name">
                          {m.profile.display_name}
                          {m.user_id === currentUserId ? ' (tú)' : ''}
                          {m.is_required ? ' ★' : ''}
                        </div>
                        <div className="vote-row-reason">
                          {m.role === 'owner' ? 'Organizador' : 'Integrante'}
                          {m.is_required ? ' · Imprescindible' : ''}
                        </div>
                      </div>
                    </div>

                    {isOwner && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${m.is_required ? 'btn-ok' : 'btn-ghost'}`}
                          title={
                            m.is_required
                              ? 'Quitar imprescindible'
                              : 'Marcar como imprescindible'
                          }
                          onClick={() => handleToggleVip(m.user_id, !m.is_required)}
                        >
                          ★
                        </button>
                        {m.user_id !== currentUserId && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleKickMember(m.user_id)}
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="inspector-section">
              <strong style={{ fontSize: 16 }}>Actividad reciente</strong>
              <div className="activity-list">
                {activity.length === 0 ? (
                  <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                    Sin actividad registrada.
                  </span>
                ) : (
                  activity.map((act) => (
                    <div key={act.id} className="activity-item">
                      <span>
                        {describeActivity(act.action, act.actor_name, act.target_date, act.detail)}
                      </span>
                      <span style={{ color: 'var(--ink-muted)', flexShrink: 0 }}>
                        {formatRelativeTime(act.created_at)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ─── TAB 5: AJUSTES (Solo organizador) ─── */}
      {activeTab === 'settings' && isOwner && (
        <section className="ws-tab-panel ws-tab-panel-card ws-tab-panel-narrow" aria-label="Ajustes del junte">
          <Suspense fallback={<div className="alert">Cargando ajustes…</div>}>
            <OwnerSettingsPanel
              junte={junte}
              onUpdated={(updated) =>
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        junte: {
                          ...updated,
                          invite_code: updated.invite_code ?? prev.junte.invite_code,
                        },
                      }
                    : prev,
                )
              }
              onDeleted={() => {
                onToast('Fechaya eliminado', 'ok');
                onBack();
              }}
              onToast={onToast}
            />
          </Suspense>
        </section>
      )}

      {/* ─── MOBILE BOTTOM BAR (5 pestañas reales independientes, cero saltos) ─── */}
      <nav className="mobile-bottom-bar" aria-label="Secciones del junte">
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'calendar' ? 'is-active' : ''}`}
          onClick={() => switchTab('calendar')}
        >
          <IconCalendar size={18} />
          <span>Calendario</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'bring' ? 'is-active' : ''}`}
          onClick={() => switchTab('bring')}
        >
          <IconCheckSquare size={18} />
          <span>Llevar ({bringItems.length})</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'plan' ? 'is-active' : ''}`}
          onClick={() => switchTab('plan')}
        >
          <IconLayers size={18} />
          <span>Plan</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'group' ? 'is-active' : ''}`}
          onClick={() => switchTab('group')}
        >
          <IconUsers size={18} />
          <span>Grupo</span>
        </button>
        {isOwner && (
          <button
            type="button"
            className={`mobile-tab-btn ${activeTab === 'settings' ? 'is-active' : ''}`}
            onClick={() => switchTab('settings')}
          >
            <IconSettings size={18} />
            <span>Ajustes</span>
          </button>
        )}
      </nav>

      {mobileDaySheetOpen && selectedDate && selectedSummary && (
        <div
          className="mobile-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Detalle del día"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDaySheetOpen(false);
          }}
        >
          <div className="mobile-day-sheet">
            <div className="mobile-sheet-handle" />
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <p className="section-kicker">Detalle del día</p>
                <h3 style={{ fontSize: 18, fontWeight: 700 }}>
                  {formatLongDate(selectedDate)}
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setMobileDaySheetOpen(false)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span className="badge badge-ok">✓ {selectedSummary.availableVotes.length} pueden</span>
              {selectedSummary.maybeVotes.length > 0 && (
                <span className="badge badge-warn">~ {selectedSummary.maybeVotes.length} tal vez</span>
              )}
              <span className="badge badge-danger">✕ {selectedSummary.unavailableVotes.length} no pueden</span>
              {selectedSummary.meetsQuorum && <span className="badge badge-brand">★ Quórum</span>}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!effectiveVotingLocked && selectedSummary.selectable && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setMobileDaySheetOpen(false);
                    openReasonFor(selectedDate);
                  }}
                >
                  <span className="icon-inline">
                    <IconEdit size={13} />
                    Voto / nota / emoji
                  </span>
                </button>
              )}
              {isOwner && selectedSummary.selectable && junte.confirmed_date !== selectedDate && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setMobileDaySheetOpen(false);
                    setConfirmModalDate(selectedDate);
                  }}
                >
                  Confirmar este día…
                </button>
              )}
            </div>

            {selectedSummary.availableVotes.length > 0 && (
              <div className="vote-chip-list">
                <span className="section-kicker">Pueden asistir</span>
                {selectedSummary.availableVotes.map((v) => {
                  const info = memberMap.get(v.user_id);
                  return (
                    <div key={v.id} className="vote-row">
                      <div className="vote-row-left">
                        <Avatar name={info?.name ?? 'M'} tone={info?.tone} />
                        <div>
                          <div className="vote-row-name">{info?.name ?? 'Integrante'}</div>
                          {(v.emoji || v.reason) && (
                            <div className="vote-row-reason">
                              {v.emoji ? `${v.emoji} ` : ''}
                              {v.reason}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="badge badge-ok">✓</span>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedSummary.maybeVotes.length > 0 && (
              <div className="vote-chip-list">
                <span className="section-kicker">Tal vez</span>
                {selectedSummary.maybeVotes.map((v) => {
                  const info = memberMap.get(v.user_id);
                  return (
                    <div key={v.id} className="vote-row">
                      <div className="vote-row-left">
                        <Avatar name={info?.name ?? 'M'} tone={info?.tone} />
                        <div>
                          <div className="vote-row-name">{info?.name ?? 'Integrante'}</div>
                          {(v.emoji || v.reason) && (
                            <div className="vote-row-reason">
                              {v.emoji ? `${v.emoji} ` : ''}
                              {v.reason}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="badge badge-warn">~</span>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedSummary.unavailableVotes.length > 0 && (
              <div className="vote-chip-list">
                <span className="section-kicker">No pueden</span>
                {selectedSummary.unavailableVotes.map((v) => {
                  const info = memberMap.get(v.user_id);
                  return (
                    <div key={v.id} className="vote-row">
                      <div className="vote-row-left">
                        <Avatar name={info?.name ?? 'M'} tone={info?.tone} />
                        <div>
                          <div className="vote-row-name">{info?.name ?? 'Integrante'}</div>
                          {(v.emoji || v.reason) && (
                            <div className="vote-row-reason">
                              {v.emoji ? `${v.emoji} ` : ''}
                              {v.reason}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className="badge badge-danger">✕</span>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedSummary.noteVotes.length > 0 && (
              <div className="vote-chip-list">
                <span className="section-kicker">Notas</span>
                {selectedSummary.noteVotes.map((v) => {
                  const info = memberMap.get(v.user_id);
                  return (
                    <div key={v.id} className="vote-row">
                      <div className="vote-row-left">
                        <Avatar name={info?.name ?? 'M'} tone={info?.tone} />
                        <div>
                          <div className="vote-row-name">{info?.name ?? 'Integrante'}</div>
                          <div className="vote-row-reason">
                            {v.emoji ? `${v.emoji} ` : ''}
                            {v.reason}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedSummary.availableVotes.length === 0 &&
              selectedSummary.maybeVotes.length === 0 &&
              selectedSummary.unavailableVotes.length === 0 &&
              selectedSummary.noteVotes.length === 0 && (
                <p style={{ fontSize: 13.5, color: 'var(--ink-muted)' }}>
                  Todavía no hay votos ni notas para esta fecha.
                </p>
              )}
          </div>
        </div>
      )}

      {reasonModal && (
        <ReasonModal
          dateISO={reasonModal.dateISO}
          initialStatus={reasonModal.status}
          initialReason={reasonModal.reason}
          initialEmoji={reasonModal.emoji}
          requireReasonOnUnavailable={junte.require_reason_on_unavailable}
          onSave={async (status, reason, emoji) => {
            await saveVote(reasonModal.dateISO, status, reason, emoji);
          }}
          onRemove={
            reasonModal.hasExisting
              ? async () => {
                  await clearVote(reasonModal.dateISO);
                }
              : undefined
          }
          onClose={() => setReasonModal(null)}
        />
      )}

      <GuidedTour open={tourOpen} onClose={handleCloseTour} onStepChange={setTourStepId} />

      {confirmModalDate && (
        <ConfirmDateModal
          junte={junte}
          dateISO={confirmModalDate}
          availableCount={confirmModalSummary?.availableVotes.length ?? 0}
          maybeCount={confirmModalSummary?.maybeVotes.length ?? 0}
          unavailableCount={confirmModalSummary?.unavailableVotes.length ?? 0}
          onConfirm={async (time, loc, note, address, locUrl) => {
            await handleConfirmDateSubmit(confirmModalDate, time, loc, note, address, locUrl);
          }}
          onClose={() => setConfirmModalDate(null)}
        />
      )}

      {shareModalOpen && (
        <Suspense fallback={null}>
          <ShareConfirmedModal
            junte={junte}
            members={members}
            bringItems={bringItems}
            bringChecks={bringChecks}
            onClose={() => setShareModalOpen(false)}
            onToast={onToast}
          />
        </Suspense>
      )}
    </main>
  );
}
