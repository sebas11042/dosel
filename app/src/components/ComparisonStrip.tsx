import { useRef } from "react";
import { BRIDGE_IDS, SCENARIO } from "../domain/scenario";
import { pairLabel, sameSiteSet, type DoselStore } from "../state/useDoselStore";

interface ComparisonStripProps {
  store: DoselStore;
}

export function ComparisonStrip({ store }: ComparisonStripProps) {
  const { snapshot, derived, ui, actions } = store;
  const listRef = useRef<HTMLOListElement>(null);

  const ordered = [
    ...derived.shownCombos.filter((c) => c.valid),
    ...derived.shownCombos.filter((c) => !c.valid)
  ];
  const validCount = derived.shownCombos.filter((c) => c.valid).length;
  const ha = SCENARIO.patchesHa;

  const onBarKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>("button.bar");
    if (!buttons || buttons.length === 0) return;
    e.preventDefault();
    const nextIdx = (index + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
  };

  return (
    <section className="compare" id="compare" aria-label="Comparación de combinaciones">
      <header className="cmp-head">
        <div className="cmp-title">
          <h2>Comparación de combinaciones</h2>
          <p>
            <span className="num">{derived.shownCombos.length}</span> pares de {BRIDGE_IDS.length} sitios · presupuesto{" "}
            {SCENARIO.budget} u · <b className="num">{validCount} válidas</b>
            {derived.bestShown ? (
              <>
                {" "}
                · mejor <b className="num">{derived.bestShown.ha} ha</b>
              </>
            ) : (
              <>
                {" "}
                · <b>sin par completo disponible</b>
              </>
            )}
          </p>
        </div>

        <div className="cmp-tools">
          <span className="lg">
            <span className="sw sw-block" />
            Fragmento del bloque mayor
          </span>
          <span className="lg">
            <span className="sw sw-link" />
            Fragmento de enlace
          </span>
          {derived.excluded.length > 0 && (
            <label className="switch">
              <input type="checkbox" checked={ui.hypoOpen} onChange={actions.toggleHypo} />
              <span className="sw-track" aria-hidden="true" />
              Comprobar con {derived.excluded.join(", ")} disponible
            </label>
          )}
        </div>
      </header>

      {ui.hypoOpen && derived.excluded.length > 0 && (
        <p className="cmp-hypo" role="status">
          Hipótesis: {derived.excluded.join(", ")} se evalúa como disponible. No modifica la disponibilidad v{derived.version} ni
          las versiones guardadas.
        </p>
      )}

      <ol className="cmp-bars" ref={listRef} aria-label="Combinaciones ordenadas por mayor bloque">
        {ordered.map((combo, idx) => {
          const largest = combo.result.largest;
          const isCurrent = sameSiteSet(combo.sites, derived.selection);
          const isInitial = sameSiteSet(combo.sites, SCENARIO.initial);
          const isBest = derived.bestShown?.key === combo.key;
          const savedHere = derived.isGuest
            ? []
            : snapshot.saved.filter((r) => sameSiteSet(r.sites, combo.sites)).map((r) => r.id);
          const pendingUse = combo.sites.filter((s) => derived.pending.includes(s));

          const cls = [
            "bar",
            isCurrent ? "is-current" : "",
            isBest ? "is-best" : "",
            combo.valid ? "" : "is-invalid"
          ]
            .filter(Boolean)
            .join(" ");

          const aria = `${pairLabel(combo.sites)}: ${combo.ha} hectáreas, bloque ${largest.order.join(" + ")}${
            combo.valid ? "" : `, no válida, usa ${combo.blockedBy.join(", ")}`
          }${isCurrent ? ", selección actual" : ""}${isBest ? ", mejor combinación" : ""}`;

          const inner = (
            <>
              <span className="bar-val num">{combo.ha}</span>
              <span className="bar-col">
                <span className="bar-stack" style={{ height: `${combo.ha}%` }}>
                  {largest.order.map((node) => {
                    const isLink = largest.nodes.length > 2 && largest.links.includes(node);
                    const nodeHa = ha[node];
                    return (
                      <span
                        key={node}
                        className={`seg-n${isLink ? " is-link" : ""}`}
                        style={{ flexGrow: nodeHa }}
                      >
                        <i>{nodeHa >= 12 ? `${node} ${nodeHa}` : nodeHa >= 5 ? node : ""}</i>
                      </span>
                    );
                  })}
                </span>
              </span>
              <span className="bar-key">
                {combo.sites[0]}
                <i>+</i>
                {combo.sites[1]}
              </span>
              <span className="bar-tags">
                {!combo.valid && <em className="t-bad">Usa {combo.blockedBy.join(", ")}</em>}
                {isCurrent && <em className="t-cur">Actual</em>}
                {isBest && <em className="t-best">{ui.hypoOpen && derived.excluded.length > 0 ? "Hipótesis" : "Mejor válida"}</em>}
                {isInitial && <em>Inicial</em>}
                {savedHere.map((sid) => (
                  <em key={sid}>{sid}</em>
                ))}
                {pendingUse.length > 0 && <em className="t-pend">{pendingUse.join(", ")} pend.</em>}
              </span>
            </>
          );

          return (
            <li key={combo.key}>
              {derived.canEdit ? (
                <button
                  type="button"
                  className={cls}
                  aria-pressed={isCurrent}
                  aria-label={aria}
                  onClick={() => actions.selectCombination(combo.sites)}
                  onKeyDown={(e) => onBarKeyDown(e, idx)}
                >
                  {inner}
                </button>
              ) : (
                <div className={cls} role="img" aria-label={aria}>
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
