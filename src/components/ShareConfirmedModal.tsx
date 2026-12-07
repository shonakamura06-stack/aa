import { buildWhatsAppShareUrl, openExternalLink } from '../lib/shareLinks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { formatLongDate } from '../lib/calendar';
import { canvasToPngBlob, renderConfirmedInviteCanvas } from '../lib/inviteCard';
import { buildInviteUrl, buildWhatsAppShareText } from '../lib/security';
import type { Fechaya, JunteBringCheck, JunteBringItem, JunteMember, JunteMoment } from '../types';

interface ShareConfirmedModalProps {
  junte: Fechaya;
  members: JunteMember[];
  moments?: JunteMoment[];
  bringItems: JunteBringItem[];
  bringChecks: JunteBringCheck[];
  onClose: () => void;
  onToast: (msg: string, tone?: 'default' | 'ok' | 'danger') => void;
}

export function ShareConfirmedModal({
  junte,
  members,
  moments = [],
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
  const latestDataRef = useRef({ junte, members, bringItems, bringChecks, moments });
  latestDataRef.current = { junte, members, bringItems, bringChecks, moments };

  const renderKey = useMemo(() => {
    const itemsSig = bringItems.map((i) => `${i.id}:${i.label}:${i.note}`).join('|');
    const checksSig = bringChecks.map((c) => `${c.item_id}:${c.user_id}`).join('|');
    const momentsSig = moments.map((m) => `${m.id}:${m.at_time}:${m.title}:${m.note}`).join('|');
    const membersSig = members.map((m) => `${m.user_id}:${m.profile.display_name}`).join('|');
    return `${junte.title}|${junte.description}|${junte.confirmed_date}|${junte.confirmed_time}|${junte.starts_at}|${junte.ends_at}|${junte.place_label}|${junte.time_hint}|${junte.location_hint}|${itemsSig}|${checksSig}|${momentsSig}|${membersSig}|${closingNote}`;
  }, [junte, members, bringItems, bringChecks, moments, closingNote]);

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
          moments: latestDataRef.current.moments,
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
    moments,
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

  async function copyShareText(): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(shareText);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * WhatsApp (y casi cualquier app) puede descartar el texto cuando recibe una
   * imagen en el mismo `share`: el estándar no obliga a aceptar ambos. Por eso
   * se comparte **solo la imagen** y el mensaje se copia aparte, para pegarlo en
   * el mismo chat. Si el navegador no puede compartir archivos, se descarga.
   */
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
        await navigator.share({ title: junte.title, files: [file] });
        const copied = await copyShareText();
        onToast(
          copied
            ? 'Imagen compartida. El mensaje quedó copiado: pégalo en el chat.'
            : 'Imagen compartida. Copia el mensaje con «Copiar mensaje» y pégalo en el chat.',
          'ok',
        );
        return;
      }
      await handleDownloadPng();
      onToast('Este navegador no comparte archivos: la imagen se descargó.', 'default');
    } catch (err) {
      // Cancelar la hoja de compartir no es un error.
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        onToast('No se pudo abrir la hoja de compartir.', 'danger');
      }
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
    if (await copyShareText()) {
      onToast('Mensaje copiado: pégalo en el chat', 'ok');
    } else {
      onToast('No se pudo copiar. Selecciona el texto y cópialo a mano.', 'danger');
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
            <p className="section-kicker">Compartir el junte</p>
            <h2 id="share-confirmed-title" className="modal-title">
              Imagen y mensaje listos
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

          {!shareUrl && (
            <div className="alert alert-warn" role="status">
              Este junte no tiene enlace de invitación activo, así que el mensaje saldrá sin
              enlace. La imagen y el resto de los datos siguen siendo correctos.
            </div>
          )}

          <div className="field">
            <span className="field-label">Mensaje que se enviará</span>
            <pre className="share-text-preview" aria-label="Vista previa del mensaje para WhatsApp">
              {shareText}
            </pre>
          </div>

          <p className="field-hint">
            WhatsApp no permite adjuntar imagen y texto en el mismo envío desde el navegador.
            Comparte o descarga la imagen y después pega el mensaje copiado en el mismo chat.
          </p>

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
            Copiar mensaje
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={rendering}
              onClick={handleDownloadPng}
            >
              Descargar imagen
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleOpenWhatsApp}
            >
              Abrir WhatsApp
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
