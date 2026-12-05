import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CalendarCheck2,
  CalendarDays,
  Check,
  Clock,
  Copy,
  Download,
  Image as ImageIcon,
  ListChecks,
  Lock,
  LogOut,
  MapPin,
  MessageSquareText,
  Send,
  Settings,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  computeBestDays,
  computeDaySummary,
  formatFullDateEs,
  formatRelativeTimeEs,
  formatShortDateEs,
  getRangeMonths,
  getTodayISO,
  isDateSelectable,
  parseISODate,
} from '../lib/calendar';
import {
  buildIcsCalendarFile,
  buildInviteUrl,
  buildWhatsAppShareText,
  friendlyErrorMessage,
  isAccessLostError,
} from '../lib/security';
import {
  addBringItem,
  deleteBringItem,
  deleteJunte,
  fetchJunteWorkspace,
  kickJunteMember,
  leaveJunte,
  removeJunteVote,
  rotateInviteCode,
  setConfirmedDate,
  subscribeToJunteRealtime,
  toggleBringCheck,
  updateBringItem,
  updateJunteSettings,
  upsertJunteVote,
  type JunteWorkspaceData,
  type UpdateJunteSettingsInput,
} from '../lib/api';
import type { CalendarClickMode, DaySummary, JunteActivity, VoteStatus } from '../types';
import { Avatar } from './BrandMark';
import { BringChecklistPanel } from './BringChecklistPanel';
import { CalendarGrid } from './CalendarGrid';
import { OwnerSettingsPanel } from './OwnerSettingsPanel';
import { ReasonModal } from './ReasonModal';
import { ShareConfirmedModal } from './ShareConfirmedModal';

interface JunteWorkspaceViewProps {
  junteId: string;
  currentUserId: string;
  profileVersion?: number;
  onBack: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

type SideTab = 'day' | 'bring' | 'best' | 'group' | 'settings';
type MobileSection = 'calendar' | 'bring' | 'group' | 'settings';

function describeActivity(item: JunteActivity): string {
  const datePart = item.target_date ? ` el ${formatShortDateEs(item.target_date)}` : '';
  switch (item.action) {
    case 'created':
      return 'creó este junte';
    case 'joined':
      return 'se sumó al grupo';
    case 'vote_available':
      return `marcó que puede${datePart}${item.detail ? ` ("${item.detail}")` : ''}`;
    case 'vote_unavailable':
      return `marcó que no puede${datePart}${item.detail ? `: "${item.detail}"` : ''}`;
    case 'vote_note':
      return `dejó un aviso${datePart}: "${item.detail}"`;
    case 'vote_removed':
      return `quitó su voto${datePart}`;
    case 'confirmed_date':
      return `fijó la fecha definitiva${datePart}`;
    case 'cleared_confirmed_date':
      return 'quitó la fecha confirmada para seguir votando';
    case 'invite_rotated':
      return 'regeneró el enlace privado';
    case 'member_removed':
      return item.detail ? `actualizó el grupo (${item.detail})` : 'actualizó el grupo';
    case 'settings_updated':
      return 'actualizó los ajustes del calendario';
    default:
      return 'actualizó el junte';
  }
}

export function JunteWorkspaceView({
  junteId,
  currentUserId,
  profileVersion = 0,
  onBack,
  onNotify,
}: JunteWorkspaceViewProps) {
  const [data, setData] = useState<JunteWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [clickMode, setClickMode] = useState<CalendarClickMode>('cycle');
  const [sideTab, setSideTab] = useState<SideTab>('day');
  const [mobileSection, setMobileSection] = useState<MobileSection>('calendar');
  const [monthIdx, setMonthIdx] = useState(0);
  const [showShareModal, setShowShareModal] = useState(false);
  const [todayISO, setTodayISO] = useState<string>(() => getTodayISO());
  const [confirmKickId, setConfirmKickId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const [reasonModalState, setReasonModalState] = useState<{
    isoDate: string;
    initialStatus: VoteStatus;
    initialReason: string;
  } | null>(null);

  const calendarSectionRef = useRef<HTMLDivElement | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const kickedHandledRef = useRef(false);

  // Keep todayISO fresh if the tab stays open past midnight
  useEffect(() => {
    const syncToday = () => {
      const next = getTodayISO();
      setTodayISO((prev) => (prev === next ? prev : next));
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncToday();
    };
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(syncToday, 60_000);
    return () => {
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, []);

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const ws = await fetchJunteWorkspace(junteId);
        // If current user is no longer in members (e.g. kicked in real time), exit cleanly
        const stillMember = ws.members.some((m) => m.user_id === currentUserId);
        if (!stillMember) {
          if (!kickedHandledRef.current) {
            kickedHandledRef.current = true;
            onNotify('Ya no eres parte de este junte.', true);
            onBack();
          }
          return;
        }
        setData(ws);
        setError(null);
      } catch (err) {
        if (silent && isAccessLostError(err)) {
          if (!kickedHandledRef.current) {
            kickedHandledRef.current = true;
            onNotify('Ya no tienes acceso a este junte (fue eliminado o fuiste retirado).', true);
            onBack();
          }
          return;
        }
        if (!silent) setError(friendlyErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [junteId, currentUserId, onBack, onNotify],
  );

  useEffect(() => {
    void loadWorkspace(false);
  }, [loadWorkspace]);

  // Immediately reflect local profile edits (name / avatar color) inside the open workspace
  useEffect(() => {
    if (profileVersion > 0) {
      void loadWorkspace(true);
    }
  }, [profileVersion, loadWorkspace]);

  useEffect(() => {
    const unsubscribe = subscribeToJunteRealtime(junteId, () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = window.setTimeout(() => {
        void loadWorkspace(true);
      }, 160);
    });
    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      unsubscribe();
    };
  }, [junteId, loadWorkspace]);

  const junte = data?.junte ?? null;
  const members = data?.members ?? [];
  const votes = data?.votes ?? [];
  const activity = data?.activity ?? [];
  const bringItems = data?.bringItems ?? [];
  const bringChecks = data?.bringChecks ?? [];
  const isOwner = junte?.owner_id === currentUserId;

  const myBringCheckedCount = useMemo(
    () => bringChecks.filter((c) => c.user_id === currentUserId).length,
    [bringChecks, currentUserId],
  );

  const rangeMonths = useMemo(() => {
    if (!junte) return [{ year: new Date().getFullYear(), month: new Date().getMonth() }];
    return getRangeMonths(junte.date_range_start, junte.date_range_end);
  }, [junte]);

  const safeMonthIdx = Math.min(monthIdx, Math.max(0, rangeMonths.length - 1));
  const currentMonth = rangeMonths[safeMonthIdx];

  useEffect(() => {
    if (!junte || selectedDate) return;
    if (junte.confirmed_date) {
      setSelectedDate(junte.confirmed_date);
      return;
    }
    const candidateStart = junte.date_range_start > todayISO ? junte.date_range_start : todayISO;
    const startDate = parseISODate(candidateStart);
    const endDate = parseISODate(junte.date_range_end);
    const maxSpan = Math.min(
      366,
      Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1),
    );
    for (let offset = 0; offset < maxSpan; offset++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + offset);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (isDateSelectable(junte, iso, todayISO)) {
        setSelectedDate(iso);
        return;
      }
    }
    // Always fall back to range start so the "Día" tab is never blank
    setSelectedDate(junte.date_range_start);
  }, [junte, selectedDate, todayISO]);

  const memberMap = useMemo(() => {
    const map = new Map<
      string,
      {
        display_name: string;
        avatar_tone: 'olive' | 'terracotta' | 'ochre' | 'slate' | 'plum' | 'pine';
        role: 'owner' | 'member';
      }
    >();
    for (const m of members) {
      map.set(m.user_id, {
        display_name: m.profile.display_name,
        avatar_tone: m.profile.avatar_tone,
        role: m.role,
      });
    }
    return map;
  }, [members]);

  const ownerName = junte ? memberMap.get(junte.owner_id)?.display_name ?? 'Organizador' : 'Organizador';

  const votesByDate = useMemo(() => {
    const map = new Map<string, typeof votes>();
    for (const v of votes) {
      const list = map.get(v.vote_date);
      if (list) list.push(v);
      else map.set(v.vote_date, [v]);
    }
    return map;
  }, [votes]);

  const selectedSummary = useMemo(() => {
    if (!junte || !selectedDate) return null;
    return computeDaySummary(
      selectedDate,
      junte,
      votesByDate.get(selectedDate) ?? [],
      currentUserId,
      members.length,
      todayISO,
    );
  }, [junte, selectedDate, votesByDate, currentUserId, members.length, todayISO]);

  const pendingMembersForSelectedDay = useMemo(() => {
    if (!selectedSummary) return [];
    const votedIds = new Set([
      ...selectedSummary.availableVotes.map((v) => v.user_id),
      ...selectedSummary.unavailableVotes.map((v) => v.user_id),
    ]);
    return members.filter((m) => !votedIds.has(m.user_id));
  }, [selectedSummary, members]);

  const bestDays = useMemo(() => {
    if (!junte) return [];
    return computeBestDays(junte, votes, todayISO);
  }, [junte, votes, todayISO]);

  const groupNotices = useMemo(() => {
    if (!junte) return [];
    return votes
      .filter(
        (v) =>
          v.reason.trim().length > 0 &&
          v.vote_date >= todayISO &&
          isDateSelectable(junte, v.vote_date, todayISO),
      )
      .sort((a, b) => a.vote_date.localeCompare(b.vote_date));
  }, [junte, votes, todayISO]);

  const jumpToDate = (iso: string) => {
    setSelectedDate(iso);
    setSideTab('day');
    setMobileSection('calendar');
    const parsed = parseISODate(iso);
    const idx = rangeMonths.findIndex(
      (m) => m.year === parsed.getFullYear() && m.month === parsed.getMonth(),
    );
    if (idx !== -1) setMonthIdx(idx);
  };

  const openBringView = () => {
    setSideTab('bring');
    setMobileSection('bring');
  };

  const handleMobileSwitch = (section: MobileSection) => {
    setMobileSection(section);
    if (section === 'bring') setSideTab('bring');
    else if (section === 'settings') setSideTab('settings');
    else if (section === 'group') setSideTab('group');
    else setSideTab('day');
  };

  const applyVote = async (isoDate: string, status: VoteStatus, reason = '') => {
    if (!junte) return;
    if (junte.voting_locked) {
      onNotify('La votación está cerrada por el organizador.', true);
      return;
    }

    if (status === 'unavailable' && junte.require_reason_on_unavailable && reason.trim().length < 2) {
      setReasonModalState({
        isoDate,
        initialStatus: 'unavailable',
        initialReason: reason,
      });
      return;
    }

    try {
      const saved = await upsertJunteVote(junte.id, isoDate, status, reason);
      setData((prev) => {
        if (!prev) return prev;
        const filtered = prev.votes.filter(
          (v) => !(v.user_id === currentUserId && v.vote_date === isoDate),
        );
        return { ...prev, votes: [...filtered, saved] };
      });
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
      void loadWorkspace(true);
    }
  };

  const clearMyVote = async (isoDate: string) => {
    if (!junte) return;
    try {
      await removeJunteVote(junte.id, isoDate);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          votes: prev.votes.filter(
            (v) => !(v.user_id === currentUserId && v.vote_date === isoDate),
          ),
        };
      });
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleSingleClickVote = (summary: DaySummary) => {
    if (!junte || junte.voting_locked) return;
    const currentStatus = summary.myVote?.status ?? null;
    const existingReason = summary.myVote?.reason ?? '';

    if (clickMode === 'available') {
      if (currentStatus === 'available') void clearMyVote(summary.date);
      else void applyVote(summary.date, 'available', existingReason);
      return;
    }

    if (clickMode === 'unavailable') {
      if (currentStatus === 'unavailable') void clearMyVote(summary.date);
      else void applyVote(summary.date, 'unavailable', existingReason);
      return;
    }

    if (!currentStatus || currentStatus === 'note') {
      void applyVote(summary.date, 'available', existingReason);
    } else if (currentStatus === 'available') {
      void applyVote(summary.date, 'unavailable', existingReason);
    } else {
      void clearMyVote(summary.date);
    }
  };

  const handleDoubleClickDate = (summary: DaySummary) => {
    if (!junte || !junte.allow_double_click_reason || junte.voting_locked || !summary.selectable) {
      return;
    }
    setReasonModalState({
      isoDate: summary.date,
      initialStatus: summary.myVote?.status ?? 'unavailable',
      initialReason: summary.myVote?.reason ?? '',
    });
  };

  // Checklist "Qué llevar" handlers (optimistic check for instant tactile feel!)
  const handleToggleBringCheck = async (itemId: string) => {
    if (!junte) return;
    const wasChecked = bringChecks.some(
      (c) => c.item_id === itemId && c.user_id === currentUserId,
    );

    setData((prev) => {
      if (!prev) return prev;
      if (wasChecked) {
        return {
          ...prev,
          bringChecks: prev.bringChecks.filter(
            (c) => !(c.item_id === itemId && c.user_id === currentUserId),
          ),
        };
      }
      return {
        ...prev,
        bringChecks: [
          ...prev.bringChecks,
          {
            item_id: itemId,
            junte_id: junte.id,
            user_id: currentUserId,
            checked_at: new Date().toISOString(),
          },
        ],
      };
    });

    try {
      await toggleBringCheck(itemId);
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
      void loadWorkspace(true);
    }
  };

  const handleAddBringItem = async (label: string, note: string) => {
    if (!junte) return;
    try {
      const created = await addBringItem(junte.id, label, note);
      setData((prev) =>
        prev ? { ...prev, bringItems: [...prev.bringItems, created] } : prev,
      );
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleUpdateBringItem = async (itemId: string, label: string, note: string) => {
    try {
      const updated = await updateBringItem(itemId, label, note);
      setData((prev) =>
        prev
          ? {
              ...prev,
              bringItems: prev.bringItems.map((i) => (i.id === itemId ? updated : i)),
            }
          : prev,
      );
      onNotify('Lista actualizada.');
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleDeleteBringItem = async (itemId: string) => {
    try {
      await deleteBringItem(itemId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              bringItems: prev.bringItems.filter((i) => i.id !== itemId),
              bringChecks: prev.bringChecks.filter((c) => c.item_id !== itemId),
            }
          : prev,
      );
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleCopyInvite = async () => {
    if (!junte) return;
    const url = buildInviteUrl(junte.invite_code);
    try {
      await navigator.clipboard.writeText(url);
      onNotify('Enlace privado copiado. Compártelo con tus amigos.');
    } catch {
      onNotify(`Enlace: ${url}`);
    }
  };

  const handleShareWhatsApp = () => {
    if (!junte) return;
    if (junte.confirmed_date) {
      setShowShareModal(true);
      return;
    }
    const url = buildInviteUrl(junte.invite_code);
    const text = buildWhatsAppShareText(junte, url, undefined, bringItems);
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadIcs = () => {
    if (!junte) return;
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
    onNotify('Archivo de calendario (.ics) descargado.');
  };

  const handleConfirmDate = async (isoDate: string | null) => {
    if (!junte || !isOwner) return;
    try {
      const updated = await setConfirmedDate(junte.id, isoDate, junte.time_hint || null);
      setData((prev) => (prev ? { ...prev, junte: updated } : prev));
      onNotify(
        isoDate
          ? `Fecha definitiva fijada para el ${formatFullDateEs(isoDate)}. Ya puedes mandar la tarjeta por WhatsApp.`
          : 'Fecha confirmada retirada. El grupo puede seguir votando.',
      );
      void loadWorkspace(true);
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleSaveSettings = async (input: UpdateJunteSettingsInput) => {
    if (!junte) return;
    try {
      const updated = await updateJunteSettings(junte.id, input);
      setData((prev) => (prev ? { ...prev, junte: updated } : prev));
      onNotify('Ajustes del junte guardados.');
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleRotateInvite = async () => {
    if (!junte) return;
    try {
      const newCode = await rotateInviteCode(junte.id);
      setData((prev) =>
        prev ? { ...prev, junte: { ...prev.junte, invite_code: newCode } } : prev,
      );
      onNotify('Nuevo enlace generado. El enlace anterior quedó revocado.');
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleKickMember = async (targetUserId: string, name: string) => {
    if (!junte) return;
    try {
      await kickJunteMember(junte.id, targetUserId);
      onNotify(`${name} fue retirado del junte.`);
      void loadWorkspace(true);
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleLeaveJunte = async () => {
    if (!junte) return;
    try {
      await leaveJunte(junte.id);
      onNotify('Saliste del junte.');
      onBack();
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  const handleDeleteJunte = async () => {
    if (!junte) return;
    try {
      await deleteJunte(junte.id);
      onNotify('El junte fue eliminado.');
      onBack();
    } catch (err) {
      onNotify(friendlyErrorMessage(err), true);
    }
  };

  if (loading) {
    return (
      <main className="page-wrap">
        <div className="loading-center">
          <div className="spinner" />
          <span>Abriendo calendario del junte...</span>
        </div>
      </main>
    );
  }

  if (error || !junte) {
    return (
      <main className="page-wrap">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={15} />
          Volver a mi agenda
        </button>
        <div className="invite-card">
          <div className="eyebrow">Sin acceso</div>
          <h1 className="font-serif" style={{ fontSize: '1.5rem', marginTop: 6 }}>
            No pudimos cargar este junte
          </h1>
          <p style={{ marginTop: 8, color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
            {error || 'Es posible que haya sido eliminado o que no tengas acceso.'}
          </p>
        </div>
      </main>
    );
  }

  const bringBadgeLabel =
    bringItems.length > 0 ? `${myBringCheckedCount}/${bringItems.length}` : isOwner ? '+' : '';

  return (
    <main className="page-wrap workspace-page">
      <div className="workspace-crumb">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={15} />
          Mis juntes
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {junte.voting_locked && (
            <span className="stamp stamp-warn">
              <Lock size={11} />
              Votación cerrada
            </span>
          )}
          <span className="stamp">
            {junte.red_on_any_unavailable ? 'Rojo automático' : 'Conflicto ámbar'}
          </span>
        </div>
      </div>

      {/* Compact editorial header — keeps calendar + checklist immediately accessible */}
      <header className="junte-hero junte-hero-compact">
        <div>
          <div className="eyebrow">
            {isOwner ? 'Organizas este junte' : `Organiza ${ownerName}`}
            {' · '}
            {members.length} {members.length === 1 ? 'persona' : 'personas'}
          </div>
          <h1 className="junte-hero-title">{junte.title}</h1>
          {junte.description && <p className="junte-hero-desc">{junte.description}</p>}

          <div className="junte-meta-strip">
            <span className="junte-meta-item">
              <CalendarDays size={14} />
              {formatShortDateEs(junte.date_range_start)} — {formatShortDateEs(junte.date_range_end)}
            </span>
            {junte.time_hint && (
              <span className="junte-meta-item">
                <Clock size={14} />
                {junte.time_hint}
              </span>
            )}
            {junte.location_hint && (
              <span className="junte-meta-item">
                <MapPin size={14} />
                {junte.location_hint}
              </span>
            )}
          </div>
        </div>

        <div className="junte-hero-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={openBringView}>
            <ListChecks size={15} />
            Qué llevar
            {bringItems.length > 0 && (
              <span className="btn-count-pill">
                {myBringCheckedCount}/{bringItems.length}
              </span>
            )}
          </button>
          <div className="junte-hero-share-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ flex: 1 }}
              onClick={handleCopyInvite}
            >
              <Copy size={14} />
              Copiar enlace
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleShareWhatsApp}
              aria-label="Compartir por WhatsApp"
            >
              <Send size={14} />
              WhatsApp
            </button>
          </div>
        </div>
      </header>

      {/* Confirmed Date Ribbon — with direct Tarjeta WhatsApp CTA */}
      {junte.confirmed_date && (
        <section className="confirmed-ribbon" aria-label="Fecha confirmada">
          <div>
            <div className="eyebrow" style={{ color: 'var(--confirmed-accent)' }}>
              Día designado
            </div>
            <div className="confirmed-ribbon-date">
              {formatFullDateEs(junte.confirmed_date)}
              {junte.confirmed_time || junte.time_hint
                ? ` · ${junte.confirmed_time || junte.time_hint}`
                : ''}
            </div>
          </div>
          <div className="confirmed-ribbon-actions">
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() => setShowShareModal(true)}
            >
              <ImageIcon size={14} />
              Mandar tarjeta a WhatsApp
            </button>
            <button type="button" className="btn btn-on-dark btn-sm" onClick={handleDownloadIcs}>
              <Download size={14} />
              .ics
            </button>
            {isOwner && (
              <button
                type="button"
                className="btn btn-on-dark btn-sm"
                onClick={() => handleConfirmDate(null)}
              >
                Cambiar día
              </button>
            )}
          </div>
        </section>
      )}

      {/* Sticky Instant Switcher for Mobile / Tablet (zero endless scrolling up and down!) */}
      <nav className="mobile-workspace-nav" aria-label="Cambiar vista rápida">
        <button
          type="button"
          className={`mobile-nav-btn ${mobileSection === 'calendar' ? 'is-active' : ''}`}
          onClick={() => handleMobileSwitch('calendar')}
        >
          <CalendarDays size={15} />
          <span>Calendario</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${mobileSection === 'bring' ? 'is-active' : ''}`}
          onClick={() => handleMobileSwitch('bring')}
        >
          <ListChecks size={15} />
          <span>Llevar</span>
          {bringBadgeLabel && <span className="mobile-nav-count">{bringBadgeLabel}</span>}
        </button>
        <button
          type="button"
          className={`mobile-nav-btn ${mobileSection === 'group' ? 'is-active' : ''}`}
          onClick={() => handleMobileSwitch('group')}
        >
          <Users size={15} />
          <span>Grupo</span>
        </button>
        {isOwner && (
          <button
            type="button"
            className={`mobile-nav-btn ${mobileSection === 'settings' ? 'is-active' : ''}`}
            onClick={() => handleMobileSwitch('settings')}
          >
            <Settings size={15} />
            <span>Ajustes</span>
          </button>
        )}
      </nav>

      {/* Main Workspace Split: Left Calendar (8 cols) | Right Sticky Notebook (4 cols) */}
      <div
        ref={calendarSectionRef}
        className={`workspace-grid mobile-mode-${mobileSection}`}
      >
        <div className="workspace-calendar-col">
          <CalendarGrid
            junte={junte}
            votesByDate={votesByDate}
            currentUserId={currentUserId}
            totalMembers={members.length}
            todayISO={todayISO}
            viewYear={currentMonth.year}
            viewMonth={currentMonth.month}
            canPrevMonth={safeMonthIdx > 0}
            canNextMonth={safeMonthIdx < rangeMonths.length - 1}
            selectedDate={selectedDate}
            clickMode={clickMode}
            onChangeClickMode={setClickMode}
            onPrevMonth={() => setMonthIdx((i) => Math.max(0, i - 1))}
            onNextMonth={() => setMonthIdx((i) => Math.min(rangeMonths.length - 1, i + 1))}
            onSelectDate={(iso) => {
              setSelectedDate(iso);
              if (sideTab !== 'day' && sideTab !== 'bring') setSideTab('day');
            }}
            onSingleClickAction={handleSingleClickVote}
            onDoubleClickDate={handleDoubleClickDate}
          />

          {/* Compact inline selected-day quick bar on mobile so you never have to scroll far */}
          {selectedSummary && (
            <div className="mobile-quick-day-bar">
              <div className="mobile-quick-day-top">
                <strong>{formatFullDateEs(selectedSummary.date)}</strong>
                <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                  {selectedSummary.availableVotes.length}✓ · {selectedSummary.unavailableVotes.length}✕ · {pendingMembersForSelectedDay.length}?
                </span>
              </div>
              {selectedSummary.selectable && !junte.voting_locked && (
                <div className="mobile-quick-day-btns">
                  <button
                    type="button"
                    className={`btn btn-sm btn-go ${selectedSummary.myVote?.status === 'available' ? 'is-active' : ''}`}
                    onClick={() =>
                      void applyVote(
                        selectedSummary.date,
                        'available',
                        selectedSummary.myVote?.reason ?? '',
                      )
                    }
                  >
                    <Check size={13} />
                    Puedo
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm btn-block ${selectedSummary.myVote?.status === 'unavailable' ? 'is-active' : ''}`}
                    onClick={() =>
                      void applyVote(
                        selectedSummary.date,
                        'unavailable',
                        selectedSummary.myVote?.reason ?? '',
                      )
                    }
                  >
                    <X size={13} />
                    No puedo
                  </button>
                  {junte.allow_double_click_reason && (
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() =>
                        setReasonModalState({
                          isoDate: selectedSummary.date,
                          initialStatus: selectedSummary.myVote?.status ?? 'unavailable',
                          initialReason: selectedSummary.myVote?.reason ?? '',
                        })
                      }
                    >
                      <MessageSquareText size={13} />
                      Motivo
                    </button>
                  )}
                </div>
              )}
              {isOwner && selectedSummary.selectable && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ width: '100%', marginTop: 8 }}
                  onClick={() =>
                    void handleConfirmDate(
                      junte.confirmed_date === selectedSummary.date ? null : selectedSummary.date,
                    )
                  }
                >
                  <CalendarCheck2 size={13} />
                  {junte.confirmed_date === selectedSummary.date
                    ? 'Quitar día confirmado'
                    : 'Fijar este día como definitivo'}
                </button>
              )}
            </div>
          )}

          {groupNotices.length > 0 && (
            <section className="notices-strip" aria-label="Motivos y avisos del grupo">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h2 className="eyebrow">Motivos y fechas señaladas por el grupo</h2>
                <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                  {groupNotices.length}
                </span>
              </div>
              <div className="notices-list">
                {groupNotices.slice(0, 6).map((v) => {
                  const author = memberMap.get(v.user_id)?.display_name ?? 'Amigo';
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className={`notice-row ${v.status === 'note' ? 'is-note' : ''}`}
                      onClick={() => jumpToDate(v.vote_date)}
                    >
                      <span>
                        <strong>{author}:</strong> {v.reason}
                      </span>
                      <span className="font-mono" style={{ fontSize: '0.75rem', color: 'var(--ink-3)', flexShrink: 0 }}>
                        {formatShortDateEs(v.vote_date)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <aside className="notebook-panel" aria-label="Detalle, lista qué llevar y ajustes">
          <div className="notebook-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={sideTab === 'day'}
              className={`notebook-tab ${sideTab === 'day' ? 'is-active' : ''}`}
              onClick={() => setSideTab('day')}
            >
              <CalendarDays size={14} />
              Día
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sideTab === 'bring'}
              className={`notebook-tab ${sideTab === 'bring' ? 'is-active' : ''}`}
              onClick={() => setSideTab('bring')}
            >
              <ListChecks size={14} />
              Llevar
              {bringItems.length > 0 && (
                <span className="notebook-tab-badge">
                  {myBringCheckedCount}/{bringItems.length}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sideTab === 'best'}
              className={`notebook-tab ${sideTab === 'best' ? 'is-active' : ''}`}
              onClick={() => setSideTab('best')}
            >
              <Award size={14} />
              Top
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sideTab === 'group'}
              className={`notebook-tab ${sideTab === 'group' ? 'is-active' : ''}`}
              onClick={() => setSideTab('group')}
            >
              <Users size={14} />
              Grupo
            </button>
            {isOwner && (
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === 'settings'}
                className={`notebook-tab ${sideTab === 'settings' ? 'is-active' : ''}`}
                onClick={() => setSideTab('settings')}
              >
                <Settings size={14} />
                Más
              </button>
            )}
          </div>

          <div className="notebook-body">
            {sideTab === 'day' && selectedSummary && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className="eyebrow">Detalle del día</span>
                  <span
                    className={`stamp ${
                      selectedSummary.visualState === 'confirmed'
                        ? 'stamp-confirmed'
                        : selectedSummary.visualState === 'available'
                          ? 'stamp-go'
                          : selectedSummary.visualState === 'blocked'
                            ? 'stamp-block'
                            : selectedSummary.visualState === 'conflict'
                              ? 'stamp-warn'
                              : ''
                    }`}
                  >
                    {selectedSummary.visualState === 'confirmed'
                      ? 'Fijado'
                      : selectedSummary.visualState === 'available'
                        ? 'En verde'
                        : selectedSummary.visualState === 'blocked'
                          ? 'En rojo'
                          : selectedSummary.visualState === 'conflict'
                            ? 'Conflicto parcial'
                            : selectedSummary.visualState === 'disabled'
                              ? 'No habilitado'
                              : 'Disponible'}
                  </span>
                </div>

                <h3 className="day-inspector-date" style={{ marginTop: 6 }}>
                  {formatFullDateEs(selectedSummary.date)}
                </h3>

                {selectedSummary.selectable && !junte.voting_locked ? (
                  <>
                    <div className="day-vote-actions">
                      <button
                        type="button"
                        className={`btn btn-sm btn-go ${selectedSummary.myVote?.status === 'available' ? 'is-active' : ''}`}
                        onClick={() =>
                          void applyVote(
                            selectedSummary.date,
                            'available',
                            selectedSummary.myVote?.reason ?? '',
                          )
                        }
                      >
                        <Check size={14} />
                        Este día puedo
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm btn-block ${selectedSummary.myVote?.status === 'unavailable' ? 'is-active' : ''}`}
                        onClick={() =>
                          void applyVote(
                            selectedSummary.date,
                            'unavailable',
                            selectedSummary.myVote?.reason ?? '',
                          )
                        }
                      >
                        <X size={14} />
                        No puedo
                      </button>
                    </div>

                    <div className="day-secondary-actions">
                      {junte.allow_double_click_reason && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ flex: 1 }}
                          onClick={() =>
                            setReasonModalState({
                              isoDate: selectedSummary.date,
                              initialStatus: selectedSummary.myVote?.status ?? 'unavailable',
                              initialReason: selectedSummary.myVote?.reason ?? '',
                            })
                          }
                        >
                          <MessageSquareText size={14} />
                          {selectedSummary.myVote?.reason ? 'Editar motivo' : 'Escribir motivo / aviso'}
                        </button>
                      )}
                      {selectedSummary.myVote && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void clearMyVote(selectedSummary.date)}
                        >
                          Quitar voto
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <p style={{ marginTop: 10, fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
                    {junte.voting_locked
                      ? 'La votación está cerrada por el dueño del junte.'
                      : 'Este día está fuera de los días hábiles configurados para el junte.'}
                  </p>
                )}

                {isOwner && selectedSummary.selectable && (
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ width: '100%' }}
                      onClick={() =>
                        void handleConfirmDate(
                          junte.confirmed_date === selectedSummary.date ? null : selectedSummary.date,
                        )
                      }
                    >
                      <CalendarCheck2 size={14} />
                      {junte.confirmed_date === selectedSummary.date
                        ? 'Quitar confirmación de este día'
                        : 'Fijar este día como definitivo'}
                    </button>
                  </div>
                )}

                <div className="voter-group">
                  <div className="eyebrow">
                    Pueden asistir ({selectedSummary.availableVotes.length}/{members.length})
                  </div>
                  {selectedSummary.availableVotes.length === 0 ? (
                    <p style={{ marginTop: 6, fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
                      Nadie marcó todavía que puede este día.
                    </p>
                  ) : (
                    <ul className="voter-list">
                      {selectedSummary.availableVotes.map((v) => {
                        const m = memberMap.get(v.user_id);
                        return (
                          <li key={v.id} className="voter-item">
                            <Avatar name={m?.display_name ?? 'A'} tone={m?.avatar_tone ?? 'olive'} />
                            <div style={{ flex: 1 }}>
                              <div style={{ fontWeight: 500 }}>
                                {m?.display_name ?? 'Participante'}
                                {v.user_id === currentUserId ? ' (tú)' : ''}
                              </div>
                              {v.reason && (
                                <div className="voter-reason-quote is-go">{v.reason}</div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="voter-group">
                  <div className="eyebrow">
                    No pueden ({selectedSummary.unavailableVotes.length})
                  </div>
                  {selectedSummary.unavailableVotes.length === 0 ? (
                    <p style={{ marginTop: 6, fontSize: 'var(--text-xs)', color: 'var(--ink-3)' }}>
                      Sin conflictos reportados este día.
                    </p>
                  ) : (
                    <ul className="voter-list">
                      {selectedSummary.unavailableVotes.map((v) => {
                        const m = memberMap.get(v.user_id);
                        return (
                          <li key={v.id} className="voter-item">
                            <Avatar name={m?.display_name ?? 'A'} tone={m?.avatar_tone ?? 'terracotta'} />
                            <div style={{ flex: 1 }}>
                              <div style={{ fontWeight: 500 }}>
                                {m?.display_name ?? 'Participante'}
                                {v.user_id === currentUserId ? ' (tú)' : ''}
                              </div>
                              {v.reason && (
                                <div className="voter-reason-quote">{v.reason}</div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {pendingMembersForSelectedDay.length > 0 && (
                  <div className="voter-group">
                    <div className="eyebrow">
                      Sin respuesta aún ({pendingMembersForSelectedDay.length})
                    </div>
                    <div className="pending-chips">
                      {pendingMembersForSelectedDay.map((m) => (
                        <span key={m.user_id} className="pending-chip">
                          {m.profile.display_name}
                          {m.user_id === currentUserId ? ' (tú)' : ''}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedSummary.noteVotes.length > 0 && (
                  <div className="voter-group">
                    <div className="eyebrow">Avisos del grupo</div>
                    <ul className="voter-list">
                      {selectedSummary.noteVotes.map((v) => {
                        const m = memberMap.get(v.user_id);
                        return (
                          <li key={v.id} className="voter-item">
                            <Avatar name={m?.display_name ?? 'A'} tone={m?.avatar_tone ?? 'slate'} />
                            <div style={{ flex: 1 }}>
                              <div style={{ fontWeight: 500 }}>{m?.display_name ?? 'Participante'}</div>
                              <div className="voter-reason-quote is-note">{v.reason}</div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {sideTab === 'bring' && (
              <BringChecklistPanel
                items={bringItems}
                checks={bringChecks}
                currentUserId={currentUserId}
                isOwner={isOwner}
                ownerName={ownerName}
                memberMap={memberMap}
                onToggleCheck={handleToggleBringCheck}
                onAddItem={handleAddBringItem}
                onUpdateItem={handleUpdateBringItem}
                onDeleteItem={handleDeleteBringItem}
              />
            )}

            {sideTab === 'best' && (
              <div>
                <div className="eyebrow">Consenso en vivo</div>
                <p style={{ marginTop: 6, fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>
                  Priorizamos días 100% verdes (sin nadie en rojo) con más amigos confirmados.
                </p>

                {bestDays.length === 0 ? (
                  <p style={{ marginTop: 16, fontSize: 'var(--text-sm)', color: 'var(--ink-3)' }}>
                    Todavía no hay votos positivos. Toca los días en que puedes en el calendario para
                    empezar a calcular las mejores fechas.
                  </p>
                ) : (
                  <div style={{ marginTop: 12 }}>
                    {bestDays.map((item) => {
                      const pct = Math.min(1, item.availableCount / Math.max(1, members.length));
                      return (
                        <div key={item.date} className="rank-item">
                          <div className="rank-item-top">
                            <button
                              type="button"
                              style={{ textAlign: 'left', fontWeight: 600, fontSize: 'var(--text-sm)' }}
                              onClick={() => jumpToDate(item.date)}
                            >
                              {formatFullDateEs(item.date)}
                            </button>
                            <span className={`stamp ${item.isUnanimousGreen ? 'stamp-go' : 'stamp-warn'}`}>
                              {item.availableCount}/{members.length} ✓
                              {item.unavailableCount > 0 ? ` · ${item.unavailableCount}✕` : ''}
                            </span>
                          </div>

                          <div className="rank-bar-track" aria-hidden="true">
                            <div
                              className={`rank-bar-fill ${item.isUnanimousGreen ? '' : 'has-conflict'}`}
                              style={{ transform: `scaleX(${Math.max(0.08, pct)})` }}
                            />
                          </div>

                          {isOwner && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => void handleConfirmDate(item.date)}
                              >
                                <CalendarCheck2 size={13} />
                                {junte.confirmed_date === item.date ? 'Fecha actual' : 'Fijar este día'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {sideTab === 'group' && (
              <div>
                <div className="eyebrow">Participantes ({members.length})</div>
                <div style={{ marginTop: 8 }}>
                  {members.map((m) => (
                    <div key={m.user_id} className="member-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Avatar name={m.profile.display_name} tone={m.profile.avatar_tone} />
                        <div>
                          <div style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}>
                            {m.profile.display_name}
                            {m.user_id === currentUserId ? ' (tú)' : ''}
                          </div>
                          <div className="font-mono" style={{ fontSize: '0.68rem', color: 'var(--ink-3)' }}>
                            {m.role === 'owner' ? 'Organizador' : 'Participante'}
                          </div>
                        </div>
                      </div>

                      {isOwner && m.role !== 'owner' && (
                        confirmKickId === m.user_id ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-block is-active btn-sm"
                              onClick={() => {
                                setConfirmKickId(null);
                                void handleKickMember(m.user_id, m.profile.display_name);
                              }}
                            >
                              Retirar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setConfirmKickId(null)}
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn-icon"
                            title={`Retirar a ${m.profile.display_name}`}
                            aria-label={`Retirar a ${m.profile.display_name}`}
                            onClick={() => setConfirmKickId(m.user_id)}
                          >
                            <UserMinus size={14} />
                          </button>
                        )
                      )}
                    </div>
                  ))}
                </div>

                {!isOwner && (
                  <div style={{ marginTop: 12 }}>
                    {!confirmLeave ? (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        style={{ width: '100%' }}
                        onClick={() => setConfirmLeave(true)}
                      >
                        <LogOut size={14} />
                        Salir de este junte
                      </button>
                    ) : (
                      <div className="alert-bar" style={{ flexDirection: 'column', gap: 10 }}>
                        <span>
                          ¿Salir de este junte? Se borrarán tus votos y marcas de la lista &ldquo;Qué llevar&rdquo;.
                        </span>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn btn-block is-active btn-sm"
                            onClick={() => {
                              setConfirmLeave(false);
                              void handleLeaveJunte();
                            }}
                          >
                            Sí, salir
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setConfirmLeave(false)}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div style={{ marginTop: 20, paddingTop: 14, borderTop: '1px solid var(--rule)' }}>
                  <div className="eyebrow">Actividad reciente</div>
                  <ul className="activity-list" style={{ marginTop: 6 }}>
                    {activity.slice(0, 15).map((item) => (
                      <li key={item.id} className="activity-item">
                        <strong>{item.actor_name}</strong> {describeActivity(item)}
                        <span className="activity-time">{formatRelativeTimeEs(item.created_at)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {sideTab === 'settings' && isOwner && (
              <OwnerSettingsPanel
                junte={junte}
                bringCount={bringItems.length}
                onOpenBringTab={openBringView}
                onSaveSettings={handleSaveSettings}
                onRotateInvite={handleRotateInvite}
                onDeleteJunte={handleDeleteJunte}
              />
            )}
          </div>
        </aside>
      </div>

      {reasonModalState && (
        <ReasonModal
          isoDate={reasonModalState.isoDate}
          initialStatus={reasonModalState.initialStatus}
          initialReason={reasonModalState.initialReason}
          requireReasonOnUnavailable={junte.require_reason_on_unavailable}
          onClose={() => setReasonModalState(null)}
          onSave={async (status, reason) => {
            await applyVote(reasonModalState.isoDate, status, reason);
          }}
        />
      )}

      {showShareModal && junte.confirmed_date && (
        <ShareConfirmedModal
          junte={junte}
          ownerName={ownerName}
          memberNames={members.map((m) => m.profile.display_name)}
          bringItems={bringItems}
          onClose={() => setShowShareModal(false)}
          onNotify={onNotify}
        />
      )}
    </main>
  );
}
