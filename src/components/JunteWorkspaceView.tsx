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
} from '../lib/security';
import {
  deleteJunte,
  fetchJunteWorkspace,
  kickJunteMember,
  leaveJunte,
  removeJunteVote,
  rotateInviteCode,
  setConfirmedDate,
  subscribeToJunteRealtime,
  updateJunteSettings,
  upsertJunteVote,
  type JunteWorkspaceData,
  type UpdateJunteSettingsInput,
} from '../lib/api';
import type { CalendarClickMode, DaySummary, JunteActivity, VoteStatus } from '../types';
import { Avatar } from './BrandMark';
import { CalendarGrid } from './CalendarGrid';
import { OwnerSettingsPanel } from './OwnerSettingsPanel';
import { ReasonModal } from './ReasonModal';

interface JunteWorkspaceViewProps {
  junteId: string;
  currentUserId: string;
  onBack: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

type SideTab = 'day' | 'best' | 'group' | 'settings';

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
  onBack,
  onNotify,
}: JunteWorkspaceViewProps) {
  const [data, setData] = useState<JunteWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [calendarOpen, setCalendarOpen] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [clickMode, setClickMode] = useState<CalendarClickMode>('cycle');
  const [sideTab, setSideTab] = useState<SideTab>('day');
  const [monthIdx, setMonthIdx] = useState(0);

  const [reasonModalState, setReasonModalState] = useState<{
    isoDate: string;
    initialStatus: VoteStatus;
    initialReason: string;
  } | null>(null);

  const calendarSectionRef = useRef<HTMLDivElement | null>(null);
  const refreshTimerRef = useRef<number | null>(null);

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const ws = await fetchJunteWorkspace(junteId);
        setData(ws);
        setError(null);
      } catch (err) {
        if (!silent) setError(friendlyErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [junteId],
  );

  useEffect(() => {
    void loadWorkspace(false);
  }, [loadWorkspace]);

  // Realtime sync with debounce so bursts never jitter UI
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
  const isOwner = junte?.owner_id === currentUserId;

  const rangeMonths = useMemo(() => {
    if (!junte) return [{ year: new Date().getFullYear(), month: new Date().getMonth() }];
    return getRangeMonths(junte.date_range_start, junte.date_range_end);
  }, [junte]);

  const safeMonthIdx = Math.min(monthIdx, Math.max(0, rangeMonths.length - 1));
  const currentMonth = rangeMonths[safeMonthIdx];

  // Auto-select first selectable day on initial load
  useEffect(() => {
    if (!junte || selectedDate) return;
    const todayISO = getTodayISO();
    if (junte.confirmed_date) {
      setSelectedDate(junte.confirmed_date);
      return;
    }
    const candidateStart = junte.date_range_start > todayISO ? junte.date_range_start : todayISO;
    const startDate = parseISODate(candidateStart);
    for (let offset = 0; offset < 45; offset++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + offset);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (isDateSelectable(junte, iso, todayISO)) {
        setSelectedDate(iso);
        break;
      }
    }
  }, [junte, selectedDate]);

  const memberMap = useMemo(() => {
    const map = new Map<string, { display_name: string; avatar_tone: 'olive' | 'terracotta' | 'ochre' | 'slate' | 'plum' | 'pine'; role: 'owner' | 'member' }>();
    for (const m of members) {
      map.set(m.user_id, {
        display_name: m.profile.display_name,
        avatar_tone: m.profile.avatar_tone,
        role: m.role,
      });
    }
    return map;
  }, [members]);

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
    );
  }, [junte, selectedDate, votesByDate, currentUserId, members.length]);

  const bestDays = useMemo(() => {
    if (!junte) return [];
    return computeBestDays(junte, votes);
  }, [junte, votes]);

  const groupNotices = useMemo(() => {
    const todayISO = getTodayISO();
    return votes
      .filter((v) => v.reason.trim().length > 0 && v.vote_date >= todayISO)
      .sort((a, b) => a.vote_date.localeCompare(b.vote_date));
  }, [votes]);

  const jumpToDate = (iso: string) => {
    setSelectedDate(iso);
    setSideTab('day');
    const parsed = parseISODate(iso);
    const idx = rangeMonths.findIndex(
      (m) => m.year === parsed.getFullYear() && m.month === parsed.getMonth(),
    );
    if (idx !== -1) setMonthIdx(idx);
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

    if (clickMode === 'available') {
      if (currentStatus === 'available') {
        void clearMyVote(summary.date);
      } else {
        void applyVote(summary.date, 'available', '');
      }
      return;
    }

    if (clickMode === 'unavailable') {
      if (currentStatus === 'unavailable') {
        void clearMyVote(summary.date);
      } else {
        void applyVote(summary.date, 'unavailable', summary.myVote?.reason ?? '');
      }
      return;
    }

    // Default 'cycle': Empty -> Available (green) -> Unavailable (red) -> Empty
    if (!currentStatus || currentStatus === 'note') {
      void applyVote(summary.date, 'available', '');
    } else if (currentStatus === 'available') {
      void applyVote(summary.date, 'unavailable', '');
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
    const url = buildInviteUrl(junte.invite_code);
    const text = buildWhatsAppShareText(
      junte,
      url,
      junte.confirmed_date ? formatFullDateEs(junte.confirmed_date) : undefined,
    );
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
          ? `Fecha definitiva fijada para el ${formatFullDateEs(isoDate)}.`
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

  const handleFocusCalendar = () => {
    setCalendarOpen(true);
    window.setTimeout(() => {
      calendarSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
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

  return (
    <main className="page-wrap">
      <div className="workspace-crumb">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={15} />
          Mis juntes
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {junte.voting_locked && (
            <span className="stamp stamp-warn">
              <Lock size={11} />
              Votación cerrada
            </span>
          )}
          <span className="stamp">
            {junte.red_on_any_unavailable ? 'Rojo automático activo' : 'Conflicto en ámbar'}
          </span>
        </div>
      </div>

      {/* Event Editorial Header */}
      <header className="junte-hero">
        <div>
          <div className="eyebrow">
            {isOwner ? 'Organizas este junte' : `Organiza ${memberMap.get(junte.owner_id)?.display_name ?? 'tu grupo'}`}
            {' · '}
            {members.length} {members.length === 1 ? 'participante' : 'participantes'}
          </div>
          <h1 className="junte-hero-title">{junte.title}</h1>
          {junte.description && <p className="junte-hero-desc">{junte.description}</p>}

          <div className="junte-meta-strip">
            <span className="junte-meta-item">
              <CalendarDays size={15} />
              {formatShortDateEs(junte.date_range_start)} — {formatShortDateEs(junte.date_range_end)}
            </span>
            {junte.time_hint && (
              <span className="junte-meta-item">
                <Clock size={15} />
                {junte.time_hint}
              </span>
            )}
            {junte.location_hint && (
              <span className="junte-meta-item">
                <MapPin size={15} />
                {junte.location_hint}
              </span>
            )}
          </div>
        </div>

        <div className="junte-hero-actions">
          <button type="button" className="btn btn-primary" onClick={handleFocusCalendar}>
            <CalendarDays size={16} />
            Acordar día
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
              title="Compartir invitación por WhatsApp"
            >
              <Send size={14} />
              WhatsApp
            </button>
          </div>
        </div>
      </header>

      {/* Confirmed Final Date Banner */}
      {junte.confirmed_date && (
        <section className="confirmed-ribbon" aria-label="Fecha confirmada">
          <div>
            <div className="eyebrow" style={{ color: 'var(--confirmed-accent)' }}>
              Día acordado
            </div>
            <div className="confirmed-ribbon-date">
              {formatFullDateEs(junte.confirmed_date)}
              {junte.confirmed_time || junte.time_hint
                ? ` · ${junte.confirmed_time || junte.time_hint}`
                : ''}
            </div>
          </div>
          <div className="confirmed-ribbon-actions">
            <button type="button" className="btn btn-on-dark btn-sm" onClick={handleDownloadIcs}>
              <Download size={14} />
              Guardar en calendario (.ics)
            </button>
            <button type="button" className="btn btn-on-dark btn-sm" onClick={handleShareWhatsApp}>
              <Send size={14} />
              Avisar en WhatsApp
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

      {/* Main 12-Col Planner Workspace */}
      {calendarOpen && (
        <div ref={calendarSectionRef} className="workspace-grid">
          <div>
            <CalendarGrid
              junte={junte}
              votesByDate={votesByDate}
              currentUserId={currentUserId}
              totalMembers={members.length}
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
                if (sideTab !== 'day') setSideTab('day');
              }}
              onSingleClickAction={handleSingleClickVote}
              onDoubleClickDate={handleDoubleClickDate}
            />

            {/* Group Important Notices Strip (from double-click reasons) */}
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

          {/* Right Editorial Notebook */}
          <aside className="notebook-panel" aria-label="Detalle y herramientas del junte">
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
                aria-selected={sideTab === 'best'}
                className={`notebook-tab ${sideTab === 'best' ? 'is-active' : ''}`}
                onClick={() => setSideTab('best')}
              >
                <Award size={14} />
                Mejores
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
                  Ajustes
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
                          onClick={() => void applyVote(selectedSummary.date, 'available', '')}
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

                  {/* Who can attend */}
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

                  {/* Who cannot attend + reasons */}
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

                  {/* Group-only notes */}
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
                          <button
                            type="button"
                            className="btn-icon"
                            title={`Retirar a ${m.profile.display_name}`}
                            aria-label={`Retirar a ${m.profile.display_name}`}
                            onClick={() => void handleKickMember(m.user_id, m.profile.display_name)}
                          >
                            <UserMinus size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {!isOwner && (
                    <div style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        style={{ width: '100%' }}
                        onClick={() => void handleLeaveJunte()}
                      >
                        <LogOut size={14} />
                        Salir de este junte
                      </button>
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
                  onSaveSettings={handleSaveSettings}
                  onRotateInvite={handleRotateInvite}
                  onDeleteJunte={handleDeleteJunte}
                />
              )}
            </div>
          </aside>
        </div>
      )}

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
    </main>
  );
}
