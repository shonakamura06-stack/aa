import { useState } from "react";
import { useAccessibleModal } from "../hooks/useAccessibleModal";
import { deleteJunte } from "../lib/api";
import {
  DELETE_CONFIRM_WORD,
  DELETE_CONSEQUENCES,
  DELETE_IRREVERSIBLE_NOTE,
  canConfirmDelete,
} from "../lib/deleteJunte";
import { friendlyErrorMessage } from "../lib/security";

interface DeleteJunteDialogProps {
  open: boolean;
  junteId: string;
  junteTitle: string;
  onClose: () => void;
  /** Se llama solo cuando la base confirmó el borrado. */
  onDeleted: () => void;
}

const TITLE_ID = "delete-junte-title";
const DESC_ID = "delete-junte-desc";
const HINT_ID = "delete-junte-hint";

export function DeleteJunteDialog({
  open,
  junteId,
  junteTitle,
  onClose,
  onDeleted,
}: DeleteJunteDialogProps) {
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Escape cierra solo si no hay un borrado en vuelo.
  const sheetRef = useAccessibleModal<HTMLDivElement>(open, onClose, {
    allowEscape: !busy,
  });
  const canConfirm = canConfirmDelete(word, busy);

  if (!open) return null;

  async function handleConfirm() {
    if (!canConfirm) return;
    setBusy(true);
    setError(null);
    try {
      await deleteJunte(junteId);
      onDeleted();
      return;
    } catch (err) {
      // Se queda abierto y dice la verdad: no se borró nada.
      setError(friendlyErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        aria-describedby={DESC_ID}
        tabIndex={-1}
        className="modal-sheet modal-sheet-sm"
      >
        <div className="modal-header">
          <div>
            <p className="section-kicker">Zona de peligro</p>
            <h2 id={TITLE_ID} className="modal-title">
              Eliminar «{junteTitle}»
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={onClose}
            aria-label="Cerrar sin eliminar"
            disabled={busy}
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <p id={DESC_ID}>
            <strong>Esta acción es permanente.</strong> Se borrará «{junteTitle}
            » y todo lo que hay dentro:
          </p>
          <ul className="danger-zone-list">
            {DELETE_CONSEQUENCES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>{DELETE_IRREVERSIBLE_NOTE}</p>

          <label className="field">
            <span className="field-label">
              Escribe <strong>{DELETE_CONFIRM_WORD}</strong> para confirmar
            </span>
            <input
              className="input"
              type="text"
              value={word}
              onChange={(e) => setWord(e.target.value)}
              placeholder={DELETE_CONFIRM_WORD}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={busy}
              aria-describedby={HINT_ID}
            />
          </label>
          <p id={HINT_ID} className="field-hint">
            El botón rojo se habilita solo cuando escribes la palabra exacta.
          </p>

          {error && (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleConfirm}
            disabled={!canConfirm}
            aria-busy={busy}
          >
            {busy ? "Eliminando…" : "Eliminar junte para siempre"}
          </button>
        </div>
      </div>
    </div>
  );
}
