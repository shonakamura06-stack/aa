import { buildWhatsAppShareUrl, openExternalLink } from '../lib/shareLinks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { formatLongDate } from '../lib/calendar';
import { canvasToPngBlob, renderConfirmedInviteCanvas } from '../lib/inviteCard';
import { buildInviteUrl, buildWhatsAppShareText } from '../lib/security';
import type { Fechaya, JunteBringCheck, JunteBringItem, JunteMember } from '../types';

interface ShareConfirmedModalProps {
  junte: Fechaya;
  members: JunteMember[];
  bringItems: JunteBringItem[];
  bringChecks: JunteBringCheck[];
  onClose: () => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

export function ShareConfirmedModal({
  junte,
  members,
  bringItems,
  bringChecks,
  onClose,
  onToast,
}: ShareConfirmedModalProps) {
  const [closingNote, setClosingNote] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [sharing, setSharing] = useState(false);

  const blobRef = useRef<Blob | null>(null);
  const latestDataRef = useRef({ junte, members, bringItems, bringChecks });
  latestDataRef.current = { junte, members, bringItems, bringChecks };

  const renderKey = useMemo(() => {
    const itemsSig = bringItems.map((i) => `${i.id}:${i.label}:${i.note}`).join('|');
    const checksSig = bringChecks.map((c) => `${c.item_id}:${c.user_id}`).join('|');
    const membersSig = members.map((m) => `${m.user_id}:${m.profile.display_name}`).join('|');
    return `${junte.title}|${junte.description}|${junte.confirmed_date}|${junte.confirmed_time}|${junte.time_hint}|${junte.location_hint}|${itemsSig}|${checksSig}|${membersSig}|${closingNote}`;
  }, [junte, members, bringItems, bringChecks, closingNote]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    async function renderCard() {
      setRendering(true);
      try {
        const {
          junte: curJunte,
          members: curMembers,
          bringItems: curItems,
          bringChecks: curChecks,
        } = latestDataRef.current;
        const canvas = await renderConfirmedInviteCanvas({
          junte: curJunte,
          members: curMembers,
          bringItems: curItems,
          bringChecks: curChecks,
          closingNote,
        });
        const blob = await canvasToPngBlob(canvas);
        if (cancelled) return;
        blobRef.current = blob;
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      } catch {
        if (!cancelled) onToast('No se pudo renderizar la tarjeta visual.', 'danger');
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    const timer = window.setTimeout(renderCard, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [renderKey, closingNote, onToast]);

  const shareUrl = junte.invite_code ? buildInviteUrl(junte.invite_code) : '';
  const formattedDate = junte.confirmed_date ? formatLongDate(junte.confirmed_date) : undefined;
  const shareText = buildWhatsAppShareText(
    junte,
    shareUrl,
    formattedDate,
    bringItems,
    closingNote,
  );

  async function handleDownloadPng() {
    if (!blobRef.current) return;
    const url = URL.createObjectURL(blobRef.current);
    const a = document.createElement('a');
    a.href = url;
    a.download = `junte-${junte.confirmed_date || 'invitacion'}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast('Imagen PNG descargada', 'ok');
  }

  async function handleNativeShare() {
    if (!blobRef.current) return;
    setSharing(true);
    try {
      const file = new File(
        [blobRef.current],
        `junte-${junte.confirmed_date || 'invitacion'}.png`,
        { type: 'image/png' },
      );
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: junte.title,
          text: shareText,
          files: [file],
        });
        return;
      }
      await handleDownloadPng();
    } catch {
      // user cancelled share sheet
    } finally {
      setSharing(false);
    }
  }

  function handleOpenWhatsApp() {
    openExternalLink(buildWhatsAppShareUrl(shareText));
    // Igual que en el botón del encabezado: se abre WhatsApp, no se envía.
    onToast('WhatsApp abierto con el texto listo: elegí el chat y tocá enviar.', 'default');
  }

  async function handleCopyText() {
    try {
      await navigator.clipboard.writeText(shareText);
      onToast('Texto copiado para WhatsApp', 'ok');
    } catch {
      onToast('No se pudo copiar el texto', 'danger');
    }
  }

  const sheetRef = useAccessibleModal<HTMLDivElement>(true, onClose);

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-confirmed-title"
        tabIndex={-1}
        className="modal-sheet"
      >
        <div className="modal-header">
          <div>
            <p className="section-kicker">Compartir confirmación</p>
            <h2 id="share-confirmed-title" className="modal-title">
              Tarjeta para WhatsApp
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={onClose}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Vista previa de la tarjeta de confirmación"
              className="invite-canvas-preview"
            />
          ) : (
            <div className="loading-screen" style={{ minHeight: 260 }}>
              <div className="spinner" />
              <span>Generando tarjeta…</span>
            </div>
          )}

          <label className="field">
            <span className="field-label">
              Nota adicional <span className="field-hint">(opcional)</span>
            </span>
            <input
              className="input"
              type="text"
              maxLength={140}
              value={closingNote}
              onChange={(e) => setClosingNote(e.target.value)}
              placeholder="Ej. Confirmar asistencia hasta el jueves"
            />
          </label>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyText}>
            Copiar texto
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={rendering}
              onClick={handleDownloadPng}
            >
              Descargar PNG
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleOpenWhatsApp}
            >
              WhatsApp
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={rendering || sharing}
              onClick={handleNativeShare}
            >
              {sharing ? 'Compartiendo…' : 'Compartir imagen'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
