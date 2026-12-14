import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, X } from "lucide-react";
import { bestValidCombination, enumerateCombinations } from "../domain/connectivity";
import { BRIDGE_IDS, BRIDGE_LABELS, SCENARIO, SITE_STATE_SHORT } from "../domain/scenario";
import { formatDateISO, type DoselStore } from "../state/useDoselStore";

interface ConfirmInspectionModalProps {
  store: DoselStore;
}

export function ConfirmInspectionModal({ store }: ConfirmInspectionModalProps) {
  const { snapshot, derived, ui, actions } = store;
  const f = ui.fieldForm;

  if (!f.state) {
    return null;
  }

  const curStatus = derived.statuses[f.site];
  const nextExcluded = BRIDGE_IDS.filter((id) =>
    id === f.site ? f.state === "excluded" : derived.statuses[id].state === "excluded"
  );
  const afterCombos = enumerateCombinations(SCENARIO, { excluded: nextExcluded });
  const afterBest = bestValidCombination(afterCombos);
  const validBefore = derived.combos.filter((c) => c.valid).length;
  const validAfter = afterCombos.filter((c) => c.valid).length;
  const affectedSaved = snapshot.saved.filter((r) => r.sites.includes(f.site));
  const reasonText = [f.reason, f.detail.trim()].filter(Boolean).join(" · ");
  const place = BRIDGE_LABELS[f.site];

  return (
    <Dialog.Root open={ui.confirmOpen} onOpenChange={actions.setConfirmOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="dlg-overlay" />
        <Dialog.Content className="dlg-content confirm-dlg" aria-describedby="confirmDesc">
          <header className="dlg-head">
            <div>
              <p className="eyebrow">Confirmar reporte de campo</p>
              <Dialog.Title className="dlg-title">
                {place.name} <span className="code">{f.site}</span>
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="icon-close" aria-label="Cancelar confirmación">
                <X size={18} />
              </button>
            </Dialog.Close>
          </header>

          <div className="dlg-body">
            <p className="change-row">
              <span className={`state-pill st-${curStatus.state}`}>{SITE_STATE_SHORT[curStatus.state]}</span>
              <ArrowRight size={14} aria-hidden="true" />
              <span className={`state-pill st-${f.state}`}>
                {f.state === "excluded" ? "No se puede usar por ahora" : SITE_STATE_SHORT[f.state]}
              </span>
            </p>

            <dl className="facts" id="confirmDesc">
              {reasonText && (
                <div>
                  <dt>Motivo</dt>
                  <dd>«{reasonText}»</dd>
                </div>
              )}
              <div>
                <dt>Fecha</dt>
                <dd>{formatDateISO(f.date)}</dd>
              </div>
              <div>
                <dt>Registra</dt>
                <dd>
                  {derived.user?.name} · {derived.user?.roleLabel}
                </dd>
              </div>
            </dl>

            <div className="impact-box">
              <h3>Qué cambia en la planificación</h3>
              <ul className="effects">
                <li>
                  Opciones disponibles: <b>{validBefore} → {validAfter}</b>
                </li>
                <li>
                  Mayor bosque posible:{" "}
                  <b>
                    {derived.bestValid ? derived.bestValid.ha : 0} → {afterBest ? afterBest.ha : 0} ha
                  </b>
                </li>
                {f.state === "excluded" && affectedSaved.length > 0 && (
                  <li>
                    El plan guardado (<b>{affectedSaved.map((r) => r.id).join(", ")}</b>) se conserva en el historial marcado
                    para revisión.
                  </li>
                )}
                {f.state === "viable" && curStatus.state === "excluded" && (
                  <li>Este lugar volverá a incluirse en la comparación de combinaciones.</li>
                )}
              </ul>
            </div>

            <div className="confirm-actions">
              <Dialog.Close asChild>
                <button type="button" className="btn">
                  Volver a editar
                </button>
              </Dialog.Close>
              <button type="button" className="btn primary" onClick={actions.confirmFieldInspection} disabled={store.syncing}>
                Confirmar reporte
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
