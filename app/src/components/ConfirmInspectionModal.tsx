import { useEffect, useRef } from "react";
import { bestValidCombination, enumerateCombinations } from "../domain/connectivity";
import { BRIDGE_IDS, BRIDGE_MAP, SCENARIO, SITE_STATE_SHORT } from "../domain/scenario";
import { formatDateISO, type DoselStore } from "../state/useDoselStore";

interface ConfirmInspectionModalProps {
  store: DoselStore;
}

export function ConfirmInspectionModal({ store }: ConfirmInspectionModalProps) {
  const { snapshot, derived, ui, actions } = store;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const okBtnRef = useRef<HTMLButtonElement>(null);
  const f = ui.fieldForm;

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (ui.confirmOpen && !dlg.open) {
      dlg.showModal();
      window.setTimeout(() => okBtnRef.current?.focus(), 0);
    } else if (!ui.confirmOpen && dlg.open) {
      dlg.close();
    }
  }, [ui.confirmOpen]);

  if (!ui.confirmOpen || !f.state) {
    return <dialog ref={dialogRef} className="confirm" />;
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

  return (
    <dialog
      ref={dialogRef}
      className="confirm"
      aria-labelledby="cTitle"
      onCancel={(e) => {
        e.preventDefault();
        actions.setConfirmOpen(false);
      }}
    >
      <div className="confirm-body">
        <p className="eyebrow">Confirmar registro de campo</p>
        <h2 id="cTitle">
          {f.site} · Puente {BRIDGE_MAP[f.site].nodes.join(" ↔ ")}
        </h2>
        <p className="change">
          <span className={`st-tag st-${curStatus.state}`}>{SITE_STATE_SHORT[curStatus.state]}</span>
          <span aria-hidden="true">→</span>
          <span className={`st-tag st-${f.state}`}>{SITE_STATE_SHORT[f.state]}</span>
        </p>

        <dl className="facts">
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

        <h3>Efecto en el proyecto</h3>
        <ul className="effects">
          <li>
            Disponibilidad <b>v{snapshot.version} → v{snapshot.version + 1}</b>
          </li>
          <li>
            Combinaciones válidas <b>{validBefore} → {validAfter}</b>
          </li>
          <li>
            Mayor bloque posible{" "}
            <b>
              {derived.bestValid ? `${derived.bestValid.ha}` : "0"} → {afterBest ? `${afterBest.ha}` : "0"} ha
            </b>
          </li>
          {f.state === "excluded" && affectedSaved.length > 0 && (
            <li>
              <b>{affectedSaved.map((r) => r.id).join(", ")}</b> quedará{affectedSaved.length > 1 ? "n" : ""} marcada
              {affectedSaved.length > 1 ? "s" : ""} para revisión; su resultado guardado se conserva.
            </li>
          )}
          {f.state === "inconclusive" && <li>El sitio sigue disponible y se señala con evidencia pendiente.</li>}
        </ul>

        <div className="confirm-actions">
          <button type="button" className="btn" onClick={() => actions.setConfirmOpen(false)}>
            Volver a editar
          </button>
          <button type="button" ref={okBtnRef} className="btn primary" onClick={actions.confirmFieldInspection}>
            Confirmar registro
          </button>
        </div>
      </div>
    </dialog>
  );
}
