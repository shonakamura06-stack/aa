import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeDaySummary,
  enumerateSelectableDates,
  formatLongDate,
  formatRelativeTime,
  formatShortDate,
  parseDateParts,
  rankBestDates,
  shiftMonth,
  todayISODate,
} from '../lib/calendar';
import {
  fetchJunteWorkspace,
  kickJunteMember,
  leaveJunte,
  removeJunteVote,
  setConfirmedDate,
  subscribeToJunteRealtime,
  upsertJunteVote,
  type JunteWorkspaceData,
} from '../lib/api';
import {
  buildIcsCalendarFile,
  buildInviteUrl,
  buildWhatsAppShareText,
  friendlyErrorMessage,
  isAccessLostError,
} from '../lib/security';
import type { CalendarClickMode, JunteVote, VoteStatus } from '../types';
import { Avatar } from './BrandMark';
import { BringChecklistPanel } from './BringChecklistPanel';
import { CalendarGrid } from './CalendarGrid';
import { OwnerSettingsPanel } from './OwnerSettingsPanel';
import { ReasonModal } from './ReasonModal';

const ShareConfirmedModal = lazy(() =>
  import('./ShareConfirmedModal').then((m) => ({ default: m.ShareConfirmedModal })),
);

interface JunteWorkspaceViewProps {
  junteId: string;
  currentUserId: string;
  profileVersion: number;
  onBack: () => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

type DesktopTab = 'detail' | 'top' | 'bring' | 'group' | 'settings';
type MobileSection = 'calendar' | 'top' | 'bring' | 'group' | 'settings';

function describeActivity(action: string, actorName: string, targetDate: string | null, detail: string): string {
  const datePart = targetDate ? ` (${formatShortDate(targetDate)})` : '';
  switch (action) {
    case 'created':
      return `${actorName} creó el junte`;
    case 'joined':
      return `${actorName} se unió al grupo`;
    case 'vote_available':
      return `${actorName} marcó que puede${datePart}`;
    case 'vote_unavailable':
      return `${actorName} marcó que no puede${datePart}${detail ? ` — “${detail}”` : ''}`;
    case 'vote_note':
      return `${actorName} dejó una nota${datePart}${detail ? ` — “${detail}”` : ''}`;
    case 'vote_removed':
      return `${actorName} quitó su marca${datePart}`;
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

  const [desktopTab, setDesktopTab] = useState<DesktopTab>('detail');
  const [mobileSection, setMobileSection] = useState<MobileSection>('calendar');

  const [reasonModal, setReasonModal] = useState<{
    dateISO: string;
    status: VoteStatus;
    reason: string;
    hasExisting: boolean;
  } | null>(null);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [confirmTimeInput, setConfirmTimeInput] = useState('');
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [leavingBusy, setLeavingBusy] = useState(false);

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
          setSelectedDate(ws.junte.confirmed_date ?? null);
          setConfirmTimeInput(ws.junte.confirmed_time || ws.junte.time_hint || '');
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

  // Refresh silently when current user edits their profile name/avatar
  useEffect(() => {
    if (profileVersion > 0) {
      void loadWorkspace(true);
    }
  }, [profileVersion, loadWorkspace]);

  // Realtime subscription
  useEffect(() => {
    let debounceTimer: number | null = null;
    const unsubscribe = subscribeToJunteRealtime(junteId, () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void loadWorkspace(true);
      }, 220);
    });
    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [junteId, loadWorkspace]);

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
      if (reasonModal || shareModalOpen) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setViewMonth((m) => {
          const next = shiftMonth(viewYear, m, -1);
          setViewYear(next.year);
          return next.month;
        });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setViewMonth((m) => {
          const next = shiftMonth(viewYear, m, 1);
          setViewYear(next.year);
          return next.month;
        });
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewYear, reasonModal, shareModalOpen]);

  const votesByDate = useMemo(() => {
    const map = new Map<string, JunteVote[]>();
    if (!data) return map;
    for (const v of data.votes) {
      const arr = map.get(v.vote_date) ?? [];
      arr.push(v);
      map.set(v.vote_date, arr);
    }
    return map;
  }, [data]);

  const memberMap = useMemo(() => {
    const map = new Map<string, { name: string; tone: 'olive' | 'terracotta' | 'ochre' | 'slate' | 'plum' | 'pine' }>();
    if (!data) return map;
    for (const m of data.members) {
      map.set(m.user_id, {
        name: m.profile.display_name,
        tone: m.profile.avatar_tone,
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
        ),
      );
      cursor.setDate(cursor.getDate() + 1);
    }

    // Ensure selected date is always computed even if outside current view month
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
        ),
      );
    }
    return map;
  }, [data, viewYear, viewMonth, votesByDate, currentUserId, today, selectedDate]);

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
      ),
    );
    return rankBestDates(summaries).slice(0, 8);
  }, [data, votesByDate, currentUserId, today]);

  if (loading) {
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

  const { junte, members, activity, bringItems, bringChecks } = data;
  const isOwner = junte.owner_id === currentUserId;
  const selectedSummary = selectedDate ? daySummaries.get(selectedDate) ?? null : null;

  async function saveVote(dateISO: string, status: VoteStatus, reason = '') {
    try {
      const saved = await upsertJunteVote(junte.id, dateISO, status, reason);
      setData((prev) => {
        if (!prev) return prev;
        const filtered = prev.votes.filter(
          (v) => !(v.vote_date === dateISO && v.user_id === currentUserId),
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
      await removeJunteVote(junte.id, dateISO);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          votes: prev.votes.filter(
            (v) => !(v.vote_date === dateISO && v.user_id === currentUserId),
          ),
        };
      });
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
      throw err;
    }
  }

  function openReasonFor(dateISO: string, defaultStatus?: VoteStatus) {
    const existing = daySummaries.get(dateISO)?.myVote ?? null;
    setReasonModal({
      dateISO,
      status: defaultStatus ?? existing?.status ?? 'unavailable',
      reason: existing?.reason ?? '',
      hasExisting: Boolean(existing),
    });
  }

  async function handlePrimaryDayAction(dateISO: string) {
    setSelectedDate(dateISO);

    if (clickMode === 'inspect' || junte.voting_locked) {
      setDesktopTab('detail');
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

    // Cycle mode: empty -> available -> unavailable -> clear
    if (!myVote) {
      await saveVote(dateISO, 'available', '').catch(() => {});
    } else if (myVote.status === 'available') {
      if (junte.require_reason_on_unavailable) {
        openReasonFor(dateISO, 'unavailable');
      } else {
        await saveVote(dateISO, 'unavailable', '').catch(() => {});
      }
    } else {
      await clearVote(dateISO).catch(() => {});
    }
  }

  async function handleConfirmDate(dateISO: string | null) {
    setConfirmBusy(true);
    try {
      const updated = await setConfirmedDate(
        junte.id,
        dateISO,
        dateISO ? confirmTimeInput.trim() || junte.time_hint || null : null,
      );
      setData((prev) => (prev ? { ...prev, junte: { ...updated, invite_code: prev.junte.invite_code } } : prev));
      onToast(dateISO ? 'Fecha confirmada para todo el grupo' : 'Confirmación retirada', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setConfirmBusy(false);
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
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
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
    setDesktopTab('detail');
    setMobileSection('calendar');
  }

  const activeSidePanel: DesktopTab =
    mobileSection === 'calendar' ? desktopTab : mobileSection;

  const showCalendarOnMobile = mobileSection === 'calendar';
  const showSideOnMobile = mobileSection !== 'calendar' || Boolean(selectedDate);

  return (
    <main className="page-shell">
      <header className="ws-header">
        <div className="ws-title-group">
          <div className="ws-title-row">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
              ← Juntes
            </button>
            <h1 className="ws-title">{junte.title}</h1>
            {junte.voting_locked && <span className="badge badge-warn">Votación cerrada</span>}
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
          </div>
          {junte.description && (
            <p style={{ fontSize: 13.5, color: 'var(--ink-secondary)', maxWidth: '68ch' }}>
              {junte.description}
            </p>
          )}
        </div>

        <div className="ws-actions">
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
          {junte.confirmed_date && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShareModalOpen(true)}
            >
              Tarjeta PNG
            </button>
          )}
        </div>
      </header>

      {junte.confirmed_date && (
        <section className="confirmed-banner" aria-label="Fecha confirmada">
          <div className="confirmed-banner-info">
            <span className="confirmed-banner-kicker">Fecha confirmada</span>
            <span className="confirmed-banner-date">
              {formatLongDate(junte.confirmed_date)}
              {junte.confirmed_time || junte.time_hint
                ? ` · ${junte.confirmed_time || junte.time_hint}`
                : ''}
            </span>
          </div>
          <div className="confirmed-banner-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadIcs}>
              Agregar a calendario (.ics)
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShareModalOpen(true)}
            >
              Compartir tarjeta
            </button>
            {isOwner && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={confirmBusy}
                onClick={() => handleConfirmDate(null)}
              >
                Quitar confirmación
              </button>
            )}
          </div>
        </section>
      )}

      <div className="ws-layout">
        <div className={showCalendarOnMobile ? '' : 'ws-mobile-hidden'}>
          <CalendarGrid
            year={viewYear}
            month={viewMonth}
            selectedDate={selectedDate}
            clickMode={clickMode}
            votingLocked={junte.voting_locked}
            allowDoubleClickReason={junte.allow_double_click_reason}
            daySummaries={daySummaries}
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
            onPrimaryDayAction={handlePrimaryDayAction}
            onDoubleClickDay={(iso) => openReasonFor(iso)}
          />
        </div>

        <aside className={`side-panel ${showSideOnMobile ? '' : 'ws-mobile-hidden'}`}>
          <div className="desktop-side-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={desktopTab === 'detail'}
              className={`side-tab-btn ${desktopTab === 'detail' ? 'is-active' : ''}`}
              onClick={() => setDesktopTab('detail')}
            >
              Día
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={desktopTab === 'top'}
              className={`side-tab-btn ${desktopTab === 'top' ? 'is-active' : ''}`}
              onClick={() => setDesktopTab('top')}
            >
              Top
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={desktopTab === 'bring'}
              className={`side-tab-btn ${desktopTab === 'bring' ? 'is-active' : ''}`}
              onClick={() => setDesktopTab('bring')}
            >
              Llevar ({bringItems.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={desktopTab === 'group'}
              className={`side-tab-btn ${desktopTab === 'group' ? 'is-active' : ''}`}
              onClick={() => setDesktopTab('group')}
            >
              Grupo ({members.length})
            </button>
            {isOwner && (
              <button
                type="button"
                role="tab"
                aria-selected={desktopTab === 'settings'}
                className={`side-tab-btn ${desktopTab === 'settings' ? 'is-active' : ''}`}
                onClick={() => setDesktopTab('settings')}
              >
                Ajustes
              </button>
            )}
          </div>

          {activeSidePanel === 'detail' && (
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
                      <h3 style={{ fontSize: 17, fontWeight: 600, textTransform: 'capitalize' }}>
                        {formatLongDate(selectedDate)}
                      </h3>
                    </div>
                    {!junte.voting_locked && selectedSummary.selectable && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openReasonFor(selectedDate)}
                      >
                        Editar voto / nota
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <span className="badge badge-ok">
                      ✓ {selectedSummary.availableVotes.length} pueden
                    </span>
                    <span className="badge badge-danger">
                      ✕ {selectedSummary.unavailableVotes.length} no pueden
                    </span>
                  </div>

                  {isOwner && selectedSummary.selectable && junte.confirmed_date !== selectedDate && (
                    <div
                      style={{
                        padding: 12,
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-subtle)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <label className="field">
                        <span className="field-label">Horario al confirmar (opcional)</span>
                        <input
                          className="input"
                          type="text"
                          maxLength={60}
                          value={confirmTimeInput}
                          onChange={(e) => setConfirmTimeInput(e.target.value)}
                          placeholder="Ej. 20:00"
                        />
                      </label>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={confirmBusy}
                        onClick={() => handleConfirmDate(selectedDate)}
                      >
                        {confirmBusy ? 'Confirmando…' : 'Confirmar este día'}
                      </button>
                    </div>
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
                                <div className="vote-row-name">{info?.name ?? 'Integrante'}</div>
                                {v.reason && <div className="vote-row-reason">{v.reason}</div>}
                              </div>
                            </div>
                            <span className="badge badge-ok">✓</span>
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
                                {v.reason && <div className="vote-row-reason">{v.reason}</div>}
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
                                <div className="vote-row-reason">{v.reason}</div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {selectedSummary.availableVotes.length === 0 &&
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

          {activeSidePanel === 'top' && (
            <div className="inspector-section">
              <div>
                <strong style={{ fontSize: 15 }}>Mejores fechas</strong>
                <p style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                  Ordenadas por mayor disponibilidad y menos bloqueos.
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
                        </div>
                        <div className="ranking-sub">
                          {d.availableVotes.length} pueden
                          {d.unavailableVotes.length > 0
                            ? ` · ${d.unavailableVotes.length} no pueden`
                            : ' · Sin bloqueos'}
                        </div>
                      </div>
                      <span
                        className={`badge ${d.unavailableVotes.length === 0 ? 'badge-ok' : 'badge-warn'}`}
                      >
                        {Math.round(d.availableRatio * 100)}%
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSidePanel === 'bring' && (
            <BringChecklistPanel
              junteId={junte.id}
              isOwner={isOwner}
              currentUserId={currentUserId}
              items={bringItems}
              checks={bringChecks}
              members={members}
              onRefresh={() => loadWorkspace(true)}
              onToast={onToast}
            />
          )}

          {activeSidePanel === 'group' && (
            <div className="inspector-section">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ fontSize: 15 }}>Integrantes ({members.length})</strong>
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

              <div className="vote-chip-list">
                {members.map((m) => (
                  <div key={m.user_id} className="vote-row" style={{ alignItems: 'center' }}>
                    <div className="vote-row-left" style={{ alignItems: 'center' }}>
                      <Avatar name={m.profile.display_name} tone={m.profile.avatar_tone} />
                      <div>
                        <div className="vote-row-name">
                          {m.profile.display_name}
                          {m.user_id === currentUserId ? ' (tú)' : ''}
                        </div>
                        <div className="vote-row-reason">
                          {m.role === 'owner' ? 'Organizador' : 'Integrante'}
                        </div>
                      </div>
                    </div>

                    {isOwner && m.user_id !== currentUserId && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleKickMember(m.user_id)}
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 8 }}>
                <span className="section-kicker">Actividad reciente</span>
                <div className="activity-list" style={{ marginTop: 8 }}>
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
          )}

          {activeSidePanel === 'settings' && isOwner && (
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
                onToast('Junte eliminado', 'ok');
                onBack();
              }}
              onToast={onToast}
            />
          )}
        </aside>
      </div>

      {/* Thumb-zone mobile Bottom Bar */}
      <nav className="mobile-bottom-bar" aria-label="Secciones del calendario">
        <button
          type="button"
          className={`mobile-tab-btn ${mobileSection === 'calendar' ? 'is-active' : ''}`}
          onClick={() => setMobileSection('calendar')}
        >
          <span aria-hidden="true">📅</span>
          <span>Calendario</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${mobileSection === 'top' ? 'is-active' : ''}`}
          onClick={() => setMobileSection('top')}
        >
          <span aria-hidden="true">★</span>
          <span>Top</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${mobileSection === 'bring' ? 'is-active' : ''}`}
          onClick={() => setMobileSection('bring')}
        >
          <span aria-hidden="true">✓</span>
          <span>Llevar</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${mobileSection === 'group' ? 'is-active' : ''}`}
          onClick={() => setMobileSection('group')}
        >
          <span aria-hidden="true">👥</span>
          <span>Grupo</span>
        </button>
        {isOwner && (
          <button
            type="button"
            className={`mobile-tab-btn ${mobileSection === 'settings' ? 'is-active' : ''}`}
            onClick={() => setMobileSection('settings')}
          >
            <span aria-hidden="true">⚙</span>
            <span>Ajustes</span>
          </button>
        )}
      </nav>

      {reasonModal && (
        <ReasonModal
          dateISO={reasonModal.dateISO}
          initialStatus={reasonModal.status}
          initialReason={reasonModal.reason}
          requireReasonOnUnavailable={junte.require_reason_on_unavailable}
          onSave={async (status, reason) => {
            await saveVote(reasonModal.dateISO, status, reason);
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
