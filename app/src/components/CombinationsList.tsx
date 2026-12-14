import { AlertCircle, Check } from "lucide-react";
import { BRIDGE_LABELS, SCENARIO } from "../domain/scenario";
import { pairHumanLabel, sameSiteSet, type DoselStore } from "../state/useDoselStore";

interface CombinationsListProps {
  store: DoselStore;
}

/**
 * Vista secundaria con las 10 combinaciones completas (y códigos P01–P05)
 * para quienes desean auditar el ranking completo o probar la reapertura de un sitio descartado.
 */
export function CombinationsList({ store }: CombinationsListProps) {
  const { snapshot, derived, ui, actions } = store;

  const ordered = [
    ...derived.shownCombos.filter((c) => c.valid),
    ...derived.shownCombos.filter((c) => !c.valid)
  ];
  const validCount = derived.shownCombos.filter((c) => c.valid).length;
  const ha = SCENARIO.patchesHa;

  return (
    <div className="combo-secondary" aria-label="Detalle de las diez combinaciones">
      <div className="combo-sec-head">
        <p>
          <b>{validCount}</b> de {derived.shownCombos.length} opciones disponibles con presupuesto de {SCENARIO.budget} puentes.
        </p>
        {derived.excluded.length > 0 && (
          <label className="switch">
            <input type="checkbox" checked={ui.hypoOpen} onChange={actions.toggleHypo} />
            <span className="sw-track" aria-hidden="true" />
            Probar si {derived.excluded.map((s) => `${BRIDGE_LABELS[s].short} (${s})`).join(", ")} vuelve a estar disponible
          </label>
        )}
      </div>

      {ui.hypoOpen && derived.excluded.length > 0 && (
        <p className="combo-hypo" role="status">
          Vista hipotética: muestra el resultado si {derived.excluded.join(", ")} se reabre. No cambia el estado de campo (v
          {derived.version}).
        </p>
      )}

      <ol className="combo-list">
        {ordered.map((combo) => {
          const isCurrent = sameSiteSet(combo.sites, derived.selection);
          const isBest = derived.bestShown?.key === combo.key;
          const isInitial = sameSiteSet(combo.sites, SCENARIO.initial);
          const savedHere = derived.isGuest
            ? []
            : snapshot.saved.filter((r) => sameSiteSet(r.sites, combo.sites)).map((r) => r.id);
          const largest = combo.result.largest;

          const inner = (
            <>
              <div className="combo-row-top">
                <span className="combo-places">
                  <b>{pairHumanLabel(combo.sites)}</b>
                  <span className="code">{combo.sites.join(" + ")}</span>
                </span>
                <span className="combo-ha num">{combo.ha} ha</span>
              </div>
              <div className="combo-bar-track" aria-hidden="true">
                <div className="combo-bar-fill" style={{ width: `${combo.ha}%` }}>
                  {largest.order.map((node) => {
                    const isLink = largest.nodes.length > 2 && largest.links.includes(node);
                    return <span key={node} className={isLink ? "is-link" : ""} style={{ flexGrow: ha[node] }} />;
                  })}
                </div>
              </div>
              <div className="combo-tags">
                {!combo.valid && (
                  <span className="ctag bad">
                    <AlertCircle size={11} aria-hidden="true" />
                    No disponible ({combo.blockedBy.join(", ")})
                  </span>
                )}
                {isCurrent && (
                  <span className="ctag cur">
                    <Check size={11} aria-hidden="true" />
                    Tu plan
                  </span>
                )}
                {isBest && <span className="ctag best">{ui.hypoOpen && derived.excluded.length > 0 ? "Mejor hipótesis" : "Mejor opción"}</span>}
                {isInitial && <span className="ctag">Inicial</span>}
                {savedHere.map((sid) => (
                  <span key={sid} className="ctag">
                    {sid}
                  </span>
                ))}
              </div>
            </>
          );

          return (
            <li key={combo.key}>
              {derived.canEdit ? (
                <button
                  type="button"
                  className={`combo-row${isCurrent ? " is-current" : ""}${combo.valid ? "" : " is-invalid"}`}
                  aria-pressed={isCurrent}
                  onMouseEnter={() => actions.setPreviewSites(combo.sites)}
                  onMouseLeave={() => actions.setPreviewSites(null)}
                  onFocus={() => actions.setPreviewSites(combo.sites)}
                  onBlur={() => actions.setPreviewSites(null)}
                  onClick={() => {
                    actions.setPreviewSites(null);
                    actions.selectCombination(combo.sites);
                  }}
                >
                  {inner}
                </button>
              ) : (
                <div className={`combo-row${combo.valid ? "" : " is-invalid"}`}>{inner}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
