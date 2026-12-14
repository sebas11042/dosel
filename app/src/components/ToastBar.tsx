import type { DoselStore } from "../state/useDoselStore";

interface ToastBarProps {
  store: DoselStore;
}

export function ToastBar({ store }: ToastBarProps) {
  const { ui, actions } = store;
  const toast = ui.toast;
  if (!toast) return null;

  return (
    <div className="toasts" aria-live="polite">
      <div className="toast" role="status">
        <span>{toast.text}</span>
        {toast.undoEventId && (
          <button
            type="button"
            className="btn xs inverse"
            onClick={() => actions.undoInspection(toast.undoEventId!)}
          >
            Deshacer
          </button>
        )}
        <button type="button" className="toast-x" aria-label="Cerrar aviso" onClick={actions.dismissToast}>
          ×
        </button>
      </div>
    </div>
  );
}
