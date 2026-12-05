import { useAccessibleModal } from '../hooks/useAccessibleModal';

interface ShortcutsModalProps {
  onClose: () => void;
}

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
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
        aria-labelledby="shortcuts-title"
        tabIndex={-1}
        className="modal-sheet modal-sheet-sm"
      >
        <div className="modal-header">
          <h2 id="shortcuts-title" className="modal-title">
            Atajos de teclado
          </h2>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="modal-body" style={{ gap: 4 }}>
          <div className="shortcut-row">
            <span>Crear nuevo junte</span>
            <kbd>N</kbd>
          </div>
          <div className="shortcut-row">
            <span>Mes anterior / siguiente en el calendario</span>
            <span style={{ display: 'inline-flex', gap: 6 }}>
              <kbd>←</kbd>
              <kbd>→</kbd>
            </span>
          </div>
          <div className="shortcut-row">
            <span>Cerrar ventana activa</span>
            <kbd>Esc</kbd>
          </div>
          <div className="shortcut-row">
            <span>Mostrar esta ayuda</span>
            <kbd>?</kbd>
          </div>
        </div>
      </div>
    </div>
  );
}
