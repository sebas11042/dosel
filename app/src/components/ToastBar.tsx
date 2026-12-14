import { RotateCcw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { DoselStore } from "../state/useDoselStore";

interface ToastBarProps {
  store: DoselStore;
}

export function ToastBar({ store }: ToastBarProps) {
  const { ui, actions } = store;
  const toast = ui.toast;

  return (
    <div className="toasts" aria-live="polite">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
          >
            <span>{toast.text}</span>
            {toast.undoEventId && (
              <button
                type="button"
                className="btn xs inverse"
                onClick={() => actions.undoInspection(toast.undoEventId!)}
              >
                <RotateCcw size={12} aria-hidden="true" />
                Deshacer
              </button>
            )}
            <button type="button" className="toast-x" aria-label="Cerrar aviso" onClick={actions.dismissToast}>
              <X size={15} aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
