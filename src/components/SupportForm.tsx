import { useState } from 'react';
import { submitSupportMessage } from '../lib/api';
import { friendlyErrorMessage } from '../lib/security';
import type { SupportCategory } from '../types';

interface SupportFormProps {
  defaultCategory?: SupportCategory;
  defaultName?: string;
  compact?: boolean;
  onSuccess?: () => void;
}

const CATEGORY_LABELS: Array<{ id: SupportCategory; label: string }> = [
  { id: 'soporte', label: 'Soporte' },
  { id: 'bug', label: 'Reportar un fallo' },
  { id: 'sugerencia', label: 'Sugerencia' },
  { id: 'arco', label: 'Privacidad y datos personales' },
];

export function SupportForm({
  defaultCategory = 'soporte',
  defaultName = '',
  compact = false,
  onSuccess,
}: SupportFormProps) {
  const [category, setCategory] = useState<SupportCategory>(defaultCategory);
  const [name, setName] = useState(defaultName);
  const [replyContact, setReplyContact] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentId, setSentId] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await submitSupportMessage({
        category,
        name,
        replyContact,
        subject,
        message,
      });
      setSentId(res.id);
      setSubject('');
      setMessage('');
      onSuccess?.();
    } catch (err) {
      setError(friendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (sentId) {
    return (
      <div className="alert alert-ok" role="status">
        <strong>Mensaje recibido.</strong> Quedó registrado con referencia{' '}
        <span className="tabular-nums">{sentId.slice(0, 8)}</span>. Sho Nakamura lo revisará a la
        brevedad.
        <div style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSentId(null)}
          >
            Enviar otro mensaje
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="field">
        <span className="field-label">Motivo</span>
        <div className="drp-presets">
          {CATEGORY_LABELS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`weekday-chip ${category === item.id ? 'is-active' : ''}`}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 12,
        }}
      >
        <label className="field">
          <span className="field-label">Tu nombre</span>
          <input
            className="input"
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Valeria"
          />
        </label>

        <label className="field">
          <span className="field-label">
            Cómo responderte <span className="field-hint">(opcional)</span>
          </span>
          <input
            className="input"
            type="text"
            maxLength={140}
            value={replyContact}
            onChange={(e) => setReplyContact(e.target.value)}
            placeholder="Correo o WhatsApp si esperas respuesta"
          />
        </label>
      </div>

      <label className="field">
        <span className="field-label">Asunto</span>
        <input
          className="input"
          type="text"
          required
          minLength={2}
          maxLength={140}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder={
            category === 'bug'
              ? 'Qué ocurrió y en qué pantalla'
              : category === 'arco'
                ? 'Solicitud de acceso, rectificación o eliminación'
                : 'Resumen breve de tu consulta'
          }
        />
      </label>

      <label className="field">
        <span className="field-label">Detalle</span>
        <textarea
          className="textarea"
          required
          minLength={5}
          maxLength={2500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Cuéntame los detalles para poder ayudarte rápido."
        />
      </label>

      {error && <div className="alert alert-danger">{error}</div>}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Enviando…' : 'Enviar mensaje'}
        </button>
      </div>
    </form>
  );
}
