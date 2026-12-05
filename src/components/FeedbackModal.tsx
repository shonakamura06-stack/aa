import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { SupportForm } from './SupportForm';

interface FeedbackModalProps {
  defaultName?: string;
  onClose: () => void;
}

export function FeedbackModal({ defaultName = '', onClose }: FeedbackModalProps) {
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
        aria-labelledby="feedback-modal-title"
        tabIndex={-1}
        className="modal-sheet modal-sheet-sm"
      >
        <div className="modal-header">
          <div>
            <p className="section-kicker">Feedback directo</p>
            <h2 id="feedback-modal-title" className="modal-title">
              Reportar un fallo o sugerencia
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="modal-body">
          <SupportForm defaultCategory="bug" defaultName={defaultName} compact />
        </div>
      </div>
    </div>
  );
}
