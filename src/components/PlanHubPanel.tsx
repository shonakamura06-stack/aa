import { useMemo, useState } from 'react';
import { IconPin } from './Icons';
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
      await onRefresh();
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
      await onRefresh();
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
      await onRefresh();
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

      {subTab === 'polls' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {polls.length === 0 ? (
            <div className="alert">
              Decidan comida, lugar o temática con una encuesta rápida.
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

          <form
            onSubmit={handleCreatePoll}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <input
              className="input"
              type="text"
              maxLength={160}
              required
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Nueva pregunta (ej. ¿Qué comemos?)"
            />
            <textarea
              className="textarea"
              style={{ minHeight: 74 }}
              required
              value={pollOptionsText}
              onChange={(e) => setPollOptionsText(e.target.value)}
              placeholder={'Una opción por línea:\nChurrasco\nPizzas\nHamburguesas'}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="consent-check" style={{ fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={pollAllowMultiple}
                  onChange={(e) => setPollAllowMultiple(e.target.checked)}
                />
                <span>Permitir varias opciones</span>
              </label>
              <button type="submit" className="btn btn-primary btn-sm" disabled={creatingPoll}>
                {creatingPoll ? 'Creando…' : 'Crear encuesta'}
              </button>
            </div>
          </form>
        </div>
      )}

      {subTab === 'vaquita' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
                Resumen para saldar la vaquita
              </span>
              {settlements.map((s) => (
                <div key={s.currency} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }} className="tabular-nums">
                    Total: {formatMoneyCents(s.totalCents, s.currency)}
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
                                    onToast('Pago marcado como saldado ✓', 'ok');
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
                    Pagos registrados ({expenseSettlements.length}):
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

          {expenses.length > 0 && (
            <div className="vote-chip-list">
              {expenses.map((exp) => {
                const canDel = isOwner || exp.paid_by === currentUserId;
                return (
                  <div key={exp.id} className="vote-row">
                    <div>
                      <div className="vote-row-name">{exp.title}</div>
                      <div className="vote-row-reason tabular-nums">
                        Pagó {memberName(exp.paid_by)} · Entre {exp.split_between.length}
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
          )}

          <form
            onSubmit={handleAddExpense}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <input
              className="input"
              type="text"
              required
              maxLength={100}
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Concepto (ej. Carne, bebidas, cancha)"
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
              <input
                className="input"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Monto (ej. 180)"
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

            <label className="field">
              <span className="field-label">Pagó</span>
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
              <span className="field-label">Dividir entre</span>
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

            <button type="submit" className="btn btn-primary btn-sm" disabled={addingExpense}>
              {addingExpense ? 'Guardando…' : 'Agregar gasto'}
            </button>
          </form>
        </div>
      )}

      {subTab === 'tasks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tasks.length === 0 ? (
            <div className="alert">Agrega pendientes como reservar cancha o confirmar transporte.</div>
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

          <form
            onSubmit={handleAddTask}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <input
              className="input"
              type="text"
              required
              maxLength={120}
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Nueva tarea (ej. Reservar mesa)"
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <select
                className="select"
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
              >
                <option value="">Sin responsable</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.profile.display_name}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary btn-sm" disabled={addingTask}>
                {addingTask ? '…' : 'Agregar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {subTab === 'notes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notes.length === 0 ? (
            <div className="alert">Deja avisos, direcciones o datos importantes para el grupo.</div>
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

          <form
            onSubmit={handleAddNote}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <textarea
              className="textarea"
              style={{ minHeight: 72 }}
              required
              maxLength={600}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Escribe un aviso para el grupo…"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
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
