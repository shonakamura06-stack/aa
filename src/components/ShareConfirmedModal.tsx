import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Send, Share2, X } from 'lucide-react';
import { formatFullDateEs } from '../lib/calendar';
import { renderConfirmedInviteCard } from '../lib/inviteCard';
import { buildInviteUrl, buildWhatsAppShareText } from '../lib/security';
import type { Junte, JunteBringItem } from '../types';

interface ShareConfirmedModalProps {
  junte: Junte;
  ownerName: string;
  memberNames: string[];
  bringItems: JunteBringItem[];
  onClose: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export function ShareConfirmedModal({
  junte,
  ownerName,
  memberNames,
  bringItems,
  onClose,
  onNotify,
}: ShareConfirmedModalProps) {
  const [closingMessage, setClosingMessage] = useState('Los esperamos a todos.');
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [copiedImage, setCopiedImage] = useState(false);

  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;
  const latestPayloadRef = useRef({ junte, ownerName, memberNames, bringItems, closingMessage });
  latestPayloadRef.current = { junte, ownerName, memberNames, bringItems, closingMessage };

  // Stable primitive render key so unrelated Realtime ticks (votes / checklist checks) never flicker the canvas
  const renderKey = useMemo(
    () =>
      JSON.stringify({
        title: junte.title,
        description: junte.description,
        confirmed_date: junte.confirmed_date,
        confirmed_time: junte.confirmed_time,
        time_hint: junte.time_hint,
        location_hint: junte.location_hint,
        ownerName,
        members: memberNames,
        bring: bringItems.map((i) => [i.label, i.note]),
        closingMessage,
      }),
    [
      junte.title,
      junte.description,
      junte.confirmed_date,
      junte.confirmed_time,
      junte.time_hint,
      junte.location_hint,
      ownerName,
      memberNames,
      bringItems,
      closingMessage,
    ],
  );

  const shareUrl = buildInviteUrl(junte.invite_code);
  const formattedDate = junte.confirmed_date ? formatFullDateEs(junte.confirmed_date) : '';
  const whatsappText = buildWhatsAppShareText(
    junte,
    shareUrl,
    formattedDate,
    bringItems,
    closingMessage,
  );

  const canNativeShareFile =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    const timer = window.setTimeout(async () => {
      const snap = latestPayloadRef.current;
      setRendering(true);
      try {
        const blob = await renderConfirmedInviteCard({
          junte: snap.junte,
          ownerName: snap.ownerName,
          memberNames: snap.memberNames,
          bringItems: snap.bringItems,
          closingMessage: snap.closingMessage,
          shareDomain: typeof window !== 'undefined' ? window.location.host : 'junte-agenda.vercel.app',
        });
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setImageBlob(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return objectUrl;
        });
      } catch (err) {
        if (!cancelled) {
          onNotifyRef.current(
            err instanceof Error ? err.message : 'No se pudo generar la imagen de invitación.',
            true,
          );
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [renderKey]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleDownloadPng = () => {
    if (!imageBlob || !junte.confirmed_date) return;
    const url = URL.createObjectURL(imageBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `junte-${junte.confirmed_date}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('Tarjeta PNG descargada. Ya puedes enviarla al grupo.');
  };

  const handleCopyImage = async () => {
    if (!imageBlob) return;
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      handleDownloadPng();
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': imageBlob })]);
      setCopiedImage(true);
      onNotify('Imagen copiada. Pégala con Ctrl+V directo en WhatsApp.');
      window.setTimeout(() => setCopiedImage(false), 2600);
    } catch {
      handleDownloadPng();
    }
  };

  const handleNativeShare = async () => {
    if (!imageBlob || !junte.confirmed_date) return;
    const file = new File([imageBlob], `junte-${junte.confirmed_date}.png`, {
      type: 'image/png',
    });

    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: junte.title,
          text: whatsappText,
          files: [file],
        });
        onNotify('Invitación compartida.');
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
    }

    // Fallback: open WhatsApp with message
    handleOpenWhatsAppText();
  };

  const handleOpenWhatsAppText = () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(whatsappText)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet modal-sheet-share">
        <div className="modal-head">
          <div>
            <div className="eyebrow">Tarjeta de fecha confirmada</div>
            <h2 id="share-card-title" className="modal-title">
              Mandar invitación a WhatsApp
            </h2>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body share-modal-grid">
          <div className="share-preview-frame">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`Tarjeta confirmada para ${junte.title} el ${formattedDate}`}
                className={`share-preview-img ${rendering ? 'is-updating' : ''}`}
              />
            ) : (
              <div className="share-preview-loading">
                <div className="spinner" />
                <span>Preparando tarjeta...</span>
              </div>
            )}
          </div>

          <div className="share-controls-col">
            <div className="field">
              <label className="field-label" htmlFor="closing-msg">
                Mensaje de cierre en la tarjeta
              </label>
              <input
                id="closing-msg"
                type="text"
                className="input"
                maxLength={68}
                value={closingMessage}
                onChange={(e) => setClosingMessage(e.target.value)}
                placeholder="Ej. Los esperamos a todos."
              />
            </div>

            <div className="share-info-box">
              <div className="eyebrow">Qué incluye la foto</div>
              <ul>
                <li>Día designado marcado en dorado dentro del calendario del mes.</li>
                <li>Fecha, horario, lugar y descripción del junte.</li>
                <li>
                  {bringItems.length > 0
                    ? `Lista completa de qué llevar (${bringItems.length} ${bringItems.length === 1 ? 'cosa' : 'cosas'}).`
                    : 'Integrantes convocados y enlace del grupo.'}
                </li>
              </ul>
            </div>

            <div className="share-actions-stack">
              {canNativeShareFile && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!imageBlob || rendering}
                  onClick={() => void handleNativeShare()}
                >
                  <Share2 size={15} />
                  Compartir imagen en WhatsApp
                </button>
              )}

              <button
                type="button"
                className={canNativeShareFile ? 'btn btn-secondary' : 'btn btn-primary'}
                disabled={!imageBlob || rendering}
                onClick={() => void handleCopyImage()}
              >
                {copiedImage ? <Check size={15} /> : <Copy size={15} />}
                {copiedImage ? 'Imagen copiada — pega en WhatsApp' : 'Copiar imagen (para pegar en chat)'}
              </button>

              <div className="share-actions-pair">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!imageBlob || rendering}
                  onClick={handleDownloadPng}
                >
                  <Download size={14} />
                  Descargar PNG
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleOpenWhatsAppText}
                >
                  <Send size={14} />
                  Abrir WhatsApp
                </button>
              </div>
            </div>

            <p className="field-hint" style={{ lineHeight: 1.45 }}>
              En celular, &ldquo;Compartir imagen&rdquo; adjunta la foto directo a tu grupo. En PC,
              toca &ldquo;Copiar imagen&rdquo;, abre WhatsApp y pega con <kbd>Ctrl+V</kbd>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
