import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Eye, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { explainEvaluation } from "../domain/connectivity";
import { BRIDGE_LABELS, FRAGMENT_LABELS, SCENARIO } from "../domain/scenario";
import { pairHumanLabel, sameSiteSet, type DoselStore } from "../state/useDoselStore";
import { CombinationsList } from "./CombinationsList";

interface ComparePanelProps {
  store: DoselStore;
}

export function ComparePanel({ store }: ComparePanelProps) {
  const { derived, ui, actions } = store;
  const [showAll, setShowAll] = useState(false);

  const best = derived.bestShown ?? derived.bestValid;
  const curHa = derived.evaluation.largest.ha;
  const curSameAsBest = Boolean(best && sameSiteSet(best.sites, derived.selection));
  const validCount = derived.combos.filter((c) => c.valid).length;

  const blocked = !curSameAsBest && derived.usesExcluded.length > 0;
  const leftTitle = curSameAsBest ? "Plan inicial" : blocked ? "Plan anterior · no disponible" : "Tu plan";
  const leftSites = curSameAsBest ? SCENARIO.initial : derived.selection;
  const leftHa = curSameAsBest ? derived.initialEvaluation.largest.ha : curHa;

  const rightTitle = ui.hypoOpen && derived.excluded.length > 0 ? "Si se reabre" : "Mejor opción";
  const rightHa = best?.ha ?? 0;
  const gain = best ? rightHa - leftHa : 0;

  const bestExplain = best ? explainEvaluation(SCENARIO, best.result) : null;
  const previewActive = Boolean(best && ui.previewSites && sameSiteSet(ui.previewSites, best.sites));

  const replacedSites = best ? derived.selection.filter((s) => !best.sites.includes(s)) : [];
  const addedSites = best ? best.sites.filter((s) => !derived.selection.includes(s)) : [];
  const addedForests = best
    ? best.result.largest.nodes.filter((n) => !derived.evaluation.largest.nodes.includes(n))
    : [];

  return (
    <motion.div
      className="panel-inner compare-mode"
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="compare-top">
        <button
          type="button"
          className="back-link"
          onClick={() => {
            actions.setPreviewSites(null);
            actions.setPanelMode("plan");
          }}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Volver a mi selección
        </button>
        <h2>Comparar opciones</h2>
        <p className="sub">
          {best
            ? blocked
              ? "Un cruce de tu plan quedó descartado. Esta es la alternativa disponible con el mismo presupuesto."
              : gain > 0
                ? `Cambia un puente para conectar hasta ${best.ha} hectáreas.`
                : "Tu selección ya alcanza la mejor superficie disponible."
            : "No hay suficientes lugares disponibles para formar un par de dos puentes."}
        </p>
      </div>

      {best ? (
        <section className="head-to-head" aria-label="Comparación entre tu plan y la mejor opción">
          <div className="h2h-cards">
            <div className="h2h-card">
              <span className="h2h-kicker">
                {leftTitle}
              </span>
              <p className="h2h-num num">
                {leftHa}
                <span>ha</span>
              </p>
              <div className="h2h-bar" aria-hidden="true">
                <motion.div
                  className="h2h-bar-fill is-base"
                  initial={{ width: 0 }}
                  animate={{ width: `${leftHa}%` }}
                  transition={{ duration: 0.35 }}
                />
              </div>
              <p className="h2h-places">{leftSites.length > 0 ? pairHumanLabel(leftSites) : "Sin puentes elegidos"}</p>
            </div>

            <div className="h2h-card is-best">
              <span className="h2h-kicker">
                <Sparkles size={12} aria-hidden="true" />
                {rightTitle}
              </span>
              <p className="h2h-num num">
                {rightHa}
                <span>ha</span>
                {gain > 0 && <em className="h2h-gain">+{gain} ha</em>}
              </p>
              <div className="h2h-bar" aria-hidden="true">
                <motion.div
                  className="h2h-bar-fill is-best"
                  initial={{ width: 0 }}
                  animate={{ width: `${rightHa}%` }}
                  transition={{ duration: 0.42 }}
                />
              </div>
              <p className="h2h-places">{pairHumanLabel(best.sites)}</p>
            </div>
          </div>

          {bestExplain && (
            <p className="h2h-why">
              {bestExplain.linkNote ?? bestExplain.plainHeadline}
            </p>
          )}

          {previewActive && (replacedSites.length > 0 || addedSites.length > 0) && (
            <div className="diff-pills" role="status">
              {replacedSites.map((s) => (
                <span key={s} className="dpill out">
                  Se sustituye: {BRIDGE_LABELS[s].name}
                </span>
              ))}
              {addedSites.map((s) => (
                <span key={s} className="dpill in">
                  Puente nuevo: {BRIDGE_LABELS[s].name}
                </span>
              ))}
              {addedForests.map((f) => (
                <span key={f} className="dpill forest">
                  Se incorpora: {FRAGMENT_LABELS[f].name} ({SCENARIO.patchesHa[f]} ha)
                </span>
              ))}
            </div>
          )}

          <div className="h2h-actions">
            {!curSameAsBest && derived.canEdit && (
              <>
                <button
                  type="button"
                  className={`btn sm${previewActive ? " is-active" : ""}`}
                  aria-pressed={previewActive}
                  onClick={() => actions.setPreviewSites(previewActive ? null : best.sites)}
                >
                  <Eye size={14} aria-hidden="true" />
                  {previewActive ? "Ocultar cambio en el mapa" : "Ver el cambio en el mapa"}
                </button>
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => {
                    actions.setPreviewSites(null);
                    actions.selectCombination(best.sites);
                    actions.setPanelMode("plan");
                  }}
                >
                  Usar plan de {best.ha} ha
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </>
            )}
            {curSameAsBest && (
              <span className="h2h-ok">Ya tienes elegida la mejor opción disponible ({best.ha} ha).</span>
            )}
          </div>
        </section>
      ) : (
        <section className="alert warn" role="alert">
          <p>
            <b>Sin alternativas suficientes.</b> Menos de dos lugares están disponibles en este momento; habilita al menos dos
            lugares en campo para comparar combinaciones.
          </p>
        </section>
      )}

      {/* Nivel secundario: las 10 combinaciones completas con códigos P01–P05 */}
      <div className="accordion-box">
        <button
          type="button"
          className="accordion-trigger"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
        >
          <span>
            Ver todas las combinaciones ({validCount} disponibles de {derived.combos.length})
          </span>
          {showAll ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </button>

        {showAll && <CombinationsList store={store} />}
      </div>
    </motion.div>
  );
}
