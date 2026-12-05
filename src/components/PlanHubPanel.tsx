import { useMemo, useState } from 'react';
import { IconPin, IconPlus } from './Icons';
import {
  addJunteExpense,
  addJunteNote,
  addJunteTask,
  closeJuntePoll,
  createJuntePoll,
  deleteJunteExpense,
  deleteJunteNote,
  deleteJuntePoll,
  deleteJunteTask,
  deleteVaquitaSettlement,
  markVaquitaSettlement,
  toggleJunteTask,
  togglePinJunteNote,
  togglePollVote,
} from '../lib/api';
import { formatRelativeTime } from '../lib/calendar';
import { computeVaquitaSettlements, formatMoneyCents } from '../lib/expenses';
import { friendlyErrorMessage } from '../lib/security';
import type {
  ExpenseCurrency,
  JunteExpense,
  JunteExpenseSettlement,
  JunteMember,
  JunteNote,
  JuntePoll,
  JuntePollOption,
  JuntePollVote,
  JunteTask,
} from '../types';

interface PlanHubPanelProps {
  junteId: string;
  isOwner: boolean;
  currentUserId: string;
  members: JunteMember[];
  polls: JuntePoll[];
  pollOptions: JuntePollOption[];
  pollVotes: JuntePollVote[];
  expenses: JunteExpense[];
  expenseSettlements: JunteExpenseSettlement[];
  tasks: JunteTask[];
  notes: JunteNote[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

type PlanSubTab = 'polls' | 'vaquita' | 'tasks' | 'notes';
type ActiveComposer = PlanSubTab | null;

const CURRENCIES: ExpenseCurrency[] = ['BOB', 'USD', 'ARS', 'CLP', 'PEN', 'MXN', 'EUR'];

export function PlanHubPanel({
  junteId,
  isOwner,
  currentUserId,
  members,
  polls,
  pollOptions,
  pollVotes,
  expenses,
  expenseSettlements,
  tasks,
  notes,
  onRefresh,
  onToast,
}: PlanHubPanelProps) {
  const [subTab, setSubTab] = useState<PlanSubTab>('polls');
  const [activeComposer, setActiveComposer] = useState<ActiveComposer>(null);

  // Polls form
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('');
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [creatingPoll, setCreatingPoll] = useState(false);

  // Vaquita form
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCurrency, setExpCurrency] = useState<ExpenseCurrency>('BOB');
  const [expPaidBy, setExpPaidBy] = useState(currentUserId);
  const [expSplitIds, setExpSplitIds] = useState<string[]>(() => members.map((m) => m.user_id));
  const [addingExpense, setAddingExpense] = useState(false);

  // Tasks form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [addingTask, setAddingTask] = useState(false);

  // Notes form
  const [noteBody, setNoteBody] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  const memberName = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) map.set(m.user_id, m.profile.display_name);
    return (uid: string | null) => (uid ? map.get(uid) ?? 'Integrante' : 'Sin asignar');
  }, [members]);

  const settlements = useMemo(
    () => computeVaquitaSettlements(expenses, expenseSettlements),
    [expenses, expenseSettlements],
  );

  function openComposer(kind: PlanSubTab) {
    if (kind === 'vaquita') {
      setExpPaidBy(currentUserId);
      setExpSplitIds(members.map((m) => m.user_id));
    }
    setActiveComposer(kind);
  }

  async function handleCreatePoll(e: React.FormEvent) {
    e.preventDefault();
    const opts = pollOptionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (opts.length < 2) {
      onToast('Escribe al menos 2 opciones (una por línea).', 'danger');
      return;
    }
    setCreatingPoll(true);
    try {
      await createJuntePoll(junteId, pollQuestion.trim(), opts, pollAllowMultiple);
      setPollQuestion('');
      setPollOptionsText('');
      setPollAllowMultiple(false);
      setActiveComposer(null);
      await onRefresh();
      onToast('Encuesta creada', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setCreatingPoll(false);
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const numeric = Number(expAmount.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) {
      onToast('Ingresa un monto mayor a 0.', 'danger');
      return;
    }
    const cents = Math.round(numeric * 100);
    const split = expSplitIds.length > 0 ? expSplitIds : members.map((m) => m.user_id);
    setAddingExpense(true);
    try {
      await addJunteExpense({
        junteId,
        title: expTitle.trim(),
        amountCents: cents,
        currency: expCurrency,
        paidBy: expPaidBy || currentUserId,
        splitBetween: split,
      });
      setExpTitle('');
      setExpAmount('');
      setActiveComposer(null);
      await onRefresh();
      onToast('Gasto registrado en la vaquita', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setAddingExpense(false);
    }
  }

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setAddingTask(true);
    try {
      await addJunteTask(junteId, taskTitle.trim(), taskAssignee || null);
      setTaskTitle('');
      setTaskAssignee('');
      setActiveComposer(null);
      await onRefresh();
      onToast('Tarea agregada', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setAddingTask(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setAddingNote(true);
    try {
      await addJunteNote(junteId, noteBody.trim());
      setNoteBody('');
      setActiveComposer(null);
      await onRefresh();
      onToast('Nota publicada', 'ok');
    } catch (err) {
      onToast(friendlyErrorMessage(err), 'danger');
    } finally {
      setAddingNote(false);
    }
  }

  function toggleSplitMember(uid: string) {
    setExpSplitIds((prev) => {
      if (prev.includes(uid)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== uid);
      }
      return [...prev, uid];
    });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="plan-subtabs" role="tablist">
        <button
          type="button"
          className={`drp-preset-btn ${subTab === 'polls' ? 'is-slot-active' : ''}`}
          onClick={() => setSubTab('polls')}
        >
          Encuestas ({polls.length})
        </button>
        <button
          type="button"
          className={`drp-preset-btn ${subTab === 'vaquita' ? 'is-slot-active' : ''}`}
          onClick={() => setSubTab('vaquita')}
        >
          Vaquita ({expenses.length})
        </button>
        <button
          type="button"
          className={`drp-preset-btn ${subTab === 'tasks' ? 'is-slot-active' : ''}`}
          onClick={() => setSubTab('tasks')}
        >
          Tareas ({tasks.filter((t) => !t.is_done).length})
        </button>
        <button
          type="button"
          className={`drp-preset-btn ${subTab === 'notes' ? 'is-slot-active' : ''}`}
          onClick={() => setSubTab('notes')}
        >
          Notas ({notes.length})
        </button>
      </div>

      {/* ─── ENCUESTAS (SOLO INFO) ─── */}
      {subTab === 'polls' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="section-head-bar">
            <div>
              <div className="section-head-title">Encuestas del grupo</div>
              <div className="section-head-sub">Voten comida, lugar o plan rápido.</div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openComposer('polls')}
            >
              <span className="icon-inline">
                <IconPlus size={13} />
                Añadir
              </span>
            </button>
          </div>

          {polls.length === 0 ? (
            <div className="empty-info-box">
              <div className="empty-info-title">Todavía no hay encuestas</div>
              <div className="empty-info-desc">
                Crea una encuesta si necesitan decidir comida, horario o lugar entre todos.
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openComposer('polls')}
              >
                <span className="icon-inline">
                  <IconPlus size={13} />
                  Crear primera encuesta
                </span>
              </button>
            </div>
          ) : (
            polls.map((poll) => {
              const opts = pollOptions.filter((o) => o.poll_id === poll.id);
              const votes = pollVotes.filter((v) => v.poll_id === poll.id);
              const uniqueVoters = new Set(votes.map((v) => v.user_id)).size;
              const canManage = isOwner || poll.created_by === currentUserId;

              return (
                <div
                  key={poll.id}
                  style={{
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontSize: 14 }}>{poll.question}</strong>
                    {poll.is_closed && <span className="badge badge-warn">Cerrada</span>}
                  </div>

                  {opts.map((opt) => {
                    const optVotes = votes.filter((v) => v.option_id === opt.id);
                    const myVoted = optVotes.some((v) => v.user_id === currentUserId);
                    const pct = uniqueVoters > 0 ? Math.round((optVotes.length / uniqueVoters) * 100) : 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={poll.is_closed}
                        onClick={() =>
                          togglePollVote(opt.id)
                            .then(() => onRefresh())
                            .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                        }
                        style={{
                          position: 'relative',
                          overflow: 'hidden',
                          border: myVoted
                            ? '1.5px solid var(--accent-brand)'
                            : '1px solid var(--border-subtle)',
                          background: 'var(--bg-surface)',
                          borderRadius: 'var(--radius-xs)',
                          padding: '8px 10px',
                          textAlign: 'left',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <span
                          style={{
                            position: 'absolute',
                            inset: 0,
                            width: `${pct}%`,
                            background: 'var(--accent-brand-soft)',
                            pointerEvents: 'none',
                          }}
                        />
                        <span style={{ position: 'relative', fontSize: 13.5, fontWeight: myVoted ? 600 : 400 }}>
                          {myVoted ? '✓ ' : ''}
                          {opt.label}
                        </span>
                        <span style={{ position: 'relative', fontSize: 12, color: 'var(--ink-secondary)' }} className="tabular-nums">
                          {optVotes.length} ({pct}%)
                        </span>
                      </button>
                    );
                  })}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--ink-muted)' }}>
                    <span>
                      {uniqueVoters} {uniqueVoters === 1 ? 'voto' : 'votos'}
                      {poll.allow_multiple ? ' · Selección múltiple' : ''}
                    </span>
                    {canManage && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            closeJuntePoll(poll.id, !poll.is_closed)
                              .then(() => onRefresh())
                              .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                          }
                        >
                          {poll.is_closed ? 'Reabrir' : 'Cerrar'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            deleteJuntePoll(poll.id)
                              .then(() => onRefresh())
                              .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                          }
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ─── VAQUITA (SOLO INFO) ─── */}
      {subTab === 'vaquita' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="section-head-bar">
            <div>
              <div className="section-head-title">Vaquita y cuentas</div>
              <div className="section-head-sub">Resumen de gastos y quién debe a quién.</div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openComposer('vaquita')}
            >
              <span className="icon-inline">
                <IconPlus size={13} />
                Añadir gasto
              </span>
            </button>
          </div>

          {expenses.length === 0 ? (
            <div className="empty-info-box">
              <div className="empty-info-title">Sin gastos registrados</div>
              <div className="empty-info-desc">
                Anota lo que alguien compró para el grupo y calculamos automáticamente cuánto le toca a cada uno.
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openComposer('vaquita')}
              >
                <span className="icon-inline">
                  <IconPlus size={13} />
                  Registrar primer gasto
                </span>
              </button>
            </div>
          ) : (
            <>
              {settlements.length > 0 && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--ok-bg)',
                    border: '1px solid var(--ok-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <span className="section-kicker" style={{ color: 'var(--ok-text)' }}>
                    Resumen para saldar
                  </span>
                  {settlements.map((s) => (
                    <div key={s.currency} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }} className="tabular-nums">
                        Total gastado: {formatMoneyCents(s.totalCents, s.currency)}
                      </div>
                      {s.transfers.length === 0 ? (
                        <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                          Cuentas cuadradas. Nadie debe nada.
                        </span>
                      ) : (
                        s.transfers.map((t, idx) => {
                          const canMarkPaid =
                            isOwner ||
                            t.fromUserId === currentUserId ||
                            t.toUserId === currentUserId;
                          return (
                            <div
                              key={idx}
                              style={{
                                fontSize: 13,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                              className="tabular-nums"
                            >
                              <span>
                                <strong>{memberName(t.fromUserId)}</strong> →{' '}
                                <strong>{memberName(t.toUserId)}</strong>:{' '}
                                <span className="badge badge-ok">
                                  {formatMoneyCents(t.amountCents, s.currency)}
                                </span>
                              </span>
                              {canMarkPaid && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() =>
                                    markVaquitaSettlement({
                                      junteId,
                                      fromUserId: t.fromUserId,
                                      toUserId: t.toUserId,
                                      amountCents: t.amountCents,
                                      currency: s.currency,
                                    })
                                      .then(() => {
                                        onToast('Pago marcado como saldado', 'ok');
                                        return onRefresh();
                                      })
                                      .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                                  }
                                >
                                  ✓ Pagado
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  ))}
                  {expenseSettlements.length > 0 && (
                    <div style={{ borderTop: '1px solid var(--ok-border)', paddingTop: 6, marginTop: 4 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--ok-text)' }}>
                        Pagos ya saldados ({expenseSettlements.length}):
                      </span>
                      {expenseSettlements.map((ps) => {
                        const canUndo =
                          isOwner ||
                          ps.from_user_id === currentUserId ||
                          ps.to_user_id === currentUserId ||
                          ps.paid_by_actor === currentUserId;
                        return (
                          <div
                            key={ps.id}
                            style={{
                              fontSize: 12,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 6,
                              marginTop: 4,
                            }}
                          >
                            <span>
                              ✓ {memberName(ps.from_user_id)} pagó{' '}
                              {formatMoneyCents(ps.amount_cents, ps.currency)} a{' '}
                              {memberName(ps.to_user_id)}
                            </span>
                            {canUndo && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() =>
                                  deleteVaquitaSettlement(ps.id)
                                    .then(() => onRefresh())
                                    .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                                }
                              >
                                Deshacer
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <span className="info-group-label">Gastos registrados ({expenses.length})</span>
              <div className="vote-chip-list">
                {expenses.map((exp) => {
                  const canDel = isOwner || exp.paid_by === currentUserId;
                  return (
                    <div key={exp.id} className="vote-row">
                      <div>
                        <div className="vote-row-name">{exp.title}</div>
                        <div className="vote-row-reason tabular-nums">
                          Pagó {memberName(exp.paid_by)} · Se divide entre {exp.split_between.length}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 13.5 }} className="tabular-nums">
                          {formatMoneyCents(exp.amount_cents, exp.currency)}
                        </strong>
                        {canDel && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title="Eliminar gasto"
                            onClick={() =>
                              deleteJunteExpense(exp.id)
                                .then(() => onRefresh())
                                .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                            }
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* ─── TAREAS (SOLO INFO) ─── */}
      {subTab === 'tasks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="section-head-bar">
            <div>
              <div className="section-head-title">Tareas pendientes</div>
              <div className="section-head-sub">Reservas, encargos o cosas por coordinar antes.</div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openComposer('tasks')}
            >
              <span className="icon-inline">
                <IconPlus size={13} />
                Añadir
              </span>
            </button>
          </div>

          {tasks.length === 0 ? (
            <div className="empty-info-box">
              <div className="empty-info-title">Sin tareas pendientes</div>
              <div className="empty-info-desc">
                Agrega pendientes como reservar la cancha, confirmar transporte o pedir presupuesto.
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openComposer('tasks')}
              >
                <span className="icon-inline">
                  <IconPlus size={13} />
                  Agregar primera tarea
                </span>
              </button>
            </div>
          ) : (
            <div className="vote-chip-list">
              {tasks.map((task) => {
                const canDel = isOwner || task.created_by === currentUserId;
                return (
                  <div key={task.id} className={`bring-item ${task.is_done ? 'is-covered' : ''}`}>
                    <button
                      type="button"
                      className="bring-check-btn"
                      onClick={() =>
                        toggleJunteTask(task.id)
                          .then(() => onRefresh())
                          .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                      }
                    >
                      <span className={`bring-box ${task.is_done ? 'is-checked' : ''}`}>
                        {task.is_done ? '✓' : ''}
                      </span>
                      <span>
                        <span
                          className="bring-label"
                          style={{
                            display: 'block',
                            textDecoration: task.is_done ? 'line-through' : 'none',
                          }}
                        >
                          {task.title}
                        </span>
                        {task.assignee_id && (
                          <span className="bring-note" style={{ display: 'block' }}>
                            Responsable: {memberName(task.assignee_id)}
                          </span>
                        )}
                      </span>
                    </button>
                    {canDel && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        title="Eliminar tarea"
                        onClick={() =>
                          deleteJunteTask(task.id)
                            .then(() => onRefresh())
                            .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                        }
                      >
                        ✕
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── NOTAS (SOLO INFO) ─── */}
      {subTab === 'notes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="section-head-bar">
            <div>
              <div className="section-head-title">Avisos y notas</div>
              <div className="section-head-sub">Información útil que el grupo debe tener a mano.</div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openComposer('notes')}
            >
              <span className="icon-inline">
                <IconPlus size={13} />
                Añadir
              </span>
            </button>
          </div>

          {notes.length === 0 ? (
            <div className="empty-info-box">
              <div className="empty-info-title">Sin notas todavía</div>
              <div className="empty-info-desc">
                Publica avisos importantes, reglas del lugar o datos que no quieran perder en el chat.
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => openComposer('notes')}
              >
                <span className="icon-inline">
                  <IconPlus size={13} />
                  Publicar primera nota
                </span>
              </button>
            </div>
          ) : (
            <div className="vote-chip-list">
              {notes.map((note) => {
                const canDel = isOwner || note.author_id === currentUserId;
                return (
                  <div
                    key={note.id}
                    className="vote-row"
                    style={{
                      flexDirection: 'column',
                      borderColor: note.is_pinned ? 'var(--accent-brand)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                      <span className="icon-inline" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {note.is_pinned && (
                          <>
                            <IconPin size={12} />
                            <span>Fijado ·</span>
                          </>
                        )}
                        {memberName(note.author_id)} · {formatRelativeTime(note.created_at)}
                      </span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {isOwner && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              togglePinJunteNote(note.id)
                                .then(() => onRefresh())
                                .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                            }
                          >
                            {note.is_pinned ? 'Soltar' : 'Fijar'}
                          </button>
                        )}
                        {canDel && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title="Eliminar nota"
                            onClick={() =>
                              deleteJunteNote(note.id)
                                .then(() => onRefresh())
                                .catch((err) => onToast(friendlyErrorMessage(err), 'danger'))
                            }
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>
                    <p style={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{note.body}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── DEDICATED SLATE-GRAY CREATION MODALS (SEPARATE FROM INFO) ─── */}
      {activeComposer === 'polls' && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Nueva encuesta"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveComposer(null);
          }}
        >
          <form className="composer-sheet" onSubmit={handleCreatePoll}>
            <div className="composer-header">
              <div>
                <span className="composer-kicker">
                  <IconPlus size={12} /> Añadir encuesta
                </span>
                <h3 className="composer-title">Nueva encuesta para el grupo</h3>
                <p className="composer-desc">
                  Todos los invitados podrán votar en vivo para decidir rápido.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setActiveComposer(null)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <div className="composer-body">
              <label className="field">
                <span className="field-label">Pregunta</span>
                <input
                  className="input"
                  type="text"
                  maxLength={160}
                  required
                  autoFocus
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Ej. ¿Qué comemos ese día?"
                />
              </label>
              <label className="field">
                <span className="field-label">
                  Opciones <span className="field-hint">(escribe una por línea, mínimo 2)</span>
                </span>
                <textarea
                  className="textarea"
                  style={{ minHeight: 96 }}
                  required
                  value={pollOptionsText}
                  onChange={(e) => setPollOptionsText(e.target.value)}
                  placeholder={'Churrasco\nPizzas\nHamburguesas'}
                />
              </label>
              <label className="consent-check" style={{ fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={pollAllowMultiple}
                  onChange={(e) => setPollAllowMultiple(e.target.checked)}
                />
                <span>Permitir elegir varias opciones a la vez</span>
              </label>
            </div>
            <div className="composer-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveComposer(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={creatingPoll}>
                {creatingPoll ? 'Creando…' : 'Crear encuesta'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeComposer === 'vaquita' && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar gasto en la vaquita"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveComposer(null);
          }}
        >
          <form className="composer-sheet" onSubmit={handleAddExpense}>
            <div className="composer-header">
              <div>
                <span className="composer-kicker">
                  <IconPlus size={12} /> Añadir gasto
                </span>
                <h3 className="composer-title">Nuevo gasto en la Vaquita</h3>
                <p className="composer-desc">
                  Registra qué se compró, quién puso la plata y entre quiénes se divide.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setActiveComposer(null)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <div className="composer-body">
              <label className="field">
                <span className="field-label">¿Qué se compró o pagó?</span>
                <input
                  className="input"
                  type="text"
                  required
                  autoFocus
                  maxLength={100}
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="Ej. Carne, bebidas, alquiler de cancha"
                />
              </label>

              <div className="field">
                <span className="field-label">Monto total y moneda</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 96px', gap: 8 }}>
                  <input
                    className="input"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="Ej. 180"
                  />
                  <select
                    className="select"
                    value={expCurrency}
                    onChange={(e) => setExpCurrency(e.target.value as ExpenseCurrency)}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="field">
                <span className="field-label">¿Quién pagó este gasto?</span>
                <select
                  className="select"
                  value={expPaidBy}
                  onChange={(e) => setExpPaidBy(e.target.value)}
                >
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.profile.display_name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="field">
                <span className="field-label">
                  ¿Entre quiénes se divide?{' '}
                  <span className="field-hint">
                    ({expSplitIds.length}{' '}
                    {expSplitIds.length === 1 ? 'seleccionado' : 'seleccionados'})
                  </span>
                </span>
                <div className="drp-presets">
                  {members.map((m) => {
                    const active = expSplitIds.includes(m.user_id);
                    return (
                      <button
                        key={m.user_id}
                        type="button"
                        className={`drp-preset-btn ${active ? 'is-slot-active' : ''}`}
                        onClick={() => toggleSplitMember(m.user_id)}
                      >
                        {active ? '✓ ' : ''}
                        {m.profile.display_name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="composer-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveComposer(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={addingExpense}>
                {addingExpense ? 'Guardando…' : 'Guardar gasto'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeComposer === 'tasks' && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Nueva tarea"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveComposer(null);
          }}
        >
          <form className="composer-sheet" onSubmit={handleAddTask}>
            <div className="composer-header">
              <div>
                <span className="composer-kicker">
                  <IconPlus size={12} /> Añadir tarea
                </span>
                <h3 className="composer-title">Nueva tarea pendiente</h3>
                <p className="composer-desc">
                  Asigna algo concreto por hacer antes del día del evento.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setActiveComposer(null)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <div className="composer-body">
              <label className="field">
                <span className="field-label">¿Qué hay que hacer?</span>
                <input
                  className="input"
                  type="text"
                  required
                  autoFocus
                  maxLength={120}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Ej. Reservar mesa para 10 personas"
                />
              </label>
              <label className="field">
                <span className="field-label">
                  Responsable <span className="field-hint">(opcional)</span>
                </span>
                <select
                  className="select"
                  value={taskAssignee}
                  onChange={(e) => setTaskAssignee(e.target.value)}
                >
                  <option value="">Sin responsable asignado</option>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.profile.display_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="composer-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveComposer(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={addingTask}>
                {addingTask ? 'Guardando…' : 'Agregar tarea'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeComposer === 'notes' && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Nueva nota"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveComposer(null);
          }}
        >
          <form className="composer-sheet" onSubmit={handleAddNote}>
            <div className="composer-header">
              <div>
                <span className="composer-kicker">
                  <IconPlus size={12} /> Añadir nota
                </span>
                <h3 className="composer-title">Publicar aviso para el grupo</h3>
                <p className="composer-desc">
                  Quedará visible para todos sin perderse en el chat.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setActiveComposer(null)}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <div className="composer-body">
              <label className="field">
                <span className="field-label">
                  Mensaje <span className="field-hint">{noteBody.length}/600</span>
                </span>
                <textarea
                  className="textarea"
                  style={{ minHeight: 110 }}
                  required
                  autoFocus
                  maxLength={600}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Ej. Hay parqueo interno entrando por el portón lateral."
                />
              </label>
            </div>
            <div className="composer-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setActiveComposer(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={addingNote}>
                {addingNote ? 'Publicando…' : 'Publicar nota'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
