import {
  bestValidCombination,
  enumerateCombinations,
  explainEvaluation,
  swapOptions,
  withoutBridgeHa
} from "../domain/connectivity";
import { BRIDGE_MAP, PROFILES, SCENARIO, SITE_STATE_LONG, SITE_STATE_SHORT } from "../domain/scenario";
import type { BridgeId, FragmentId } from "../domain/types";
import {
  actorDisplayName,
  formatDateISO,
  formatTime,
  pairLabel,
  sameSiteSet,
  signedDelta,
  type DoselStore
} from "../state/useDoselStore";

interface DecisionPanelProps {
  store: DoselStore;
}

export function DecisionPanel({ store }: DecisionPanelProps) {
  const { snapshot, derived, ui, actions } = store;
  const ev = derived.evaluation;
  const largest = ev.largest;
  const ha = SCENARIO.patchesHa;
  const deltaVsInitial = largest.ha - derived.initialEvaluation.largest.ha;
  const isInitial = sameSiteSet(derived.selection, SCENARIO.initial);
  const explanation = explainEvaluation(SCENARIO, ev);

  const kindOfFragment = (id: FragmentId): "block" | "group" | "iso" => {
    const ci = ev.componentOf[id];
    const comp = ev.components[ci];
    return ci === 0 ? "block" : comp && comp.nodes.length > 1 ? "group" : "iso";
  };

  // Estado del borrador
  let statusChip: React.ReactNode;
  if (derived.isGuest) {
    statusChip = <span className="chip">Sin guardar · invitado</span>;
  } else if (derived.usesExcluded.length > 0) {
    statusChip = <span className="chip warn">No válido en v{derived.version}</span>;
  } else if (derived.stale) {
    statusChip = <span className="chip pend">Calculado con v{derived.draft?.baseVersion}</span>;
  } else if (derived.dirty) {
    statusChip = <span className="chip">Cambios sin guardar</span>;
  } else {
    statusChip = <span className="chip ok">Guardado como {derived.savedRecord?.id ?? "S-01"}</span>;
  }

  // Botón de guardado y su explicación
  let disableReason = "";
  if (derived.isGuest) {
    disableReason = "Invitado: la copia aislada no se guarda en el proyecto.";
  } else if (derived.availableCount < SCENARIO.budget) {
    disableReason = "No hay suficientes sitios disponibles para guardar un par completo.";
  } else if (derived.selection.length < SCENARIO.budget) {
    disableReason = `Elige ${SCENARIO.budget - derived.selection.length} sitio más para completar el par.`;
  } else if (derived.usesExcluded.length > 0) {
    disableReason = "La selección incluye un sitio excluido.";
  } else if (!derived.dirty && !derived.stale) {
    disableReason = `Sin cambios desde ${derived.savedRecord?.id ?? "la última versión"}.`;
  }

  const allowConflictTest =
    derived.stale && derived.usesExcluded.length === 0 && derived.selection.length === SCENARIO.budget && !derived.isGuest;
  const saveDisabled = Boolean(disableReason) && !allowConflictTest;

  const focusedId = ui.focusBridge;
  const renderInspector = (id: BridgeId) => {
    const bridge = BRIDGE_MAP[id];
    const st = derived.statuses[id];
    const selected = derived.selection.includes(id);
    const curHa = largest.ha;
    const swaps = swapOptions(SCENARIO, derived.selection, id);

    const reopenCombos = enumerateCombinations(SCENARIO, {
      excluded: derived.excluded.filter((x) => x !== id)
    });
    const reopenValid = reopenCombos.filter((c) => c.valid).length;
    const reopenBest = bestValidCombination(reopenCombos);

    return (
      <section className="inspector" aria-labelledby="hIns">
        <header className="sec-head">
          <h3 id="hIns">
            <span className="code">{id}</span> Puente {bridge.nodes[0]} ↔ {bridge.nodes[1]}
          </h3>
          <button type="button" className="link" onClick={() => actions.setFocusBridge(null)}>
            Cerrar
          </button>
        </header>

        <dl className="facts">
          <div>
            <dt>Extremos</dt>
            <dd>
              {bridge.nodes.map((node) => (
                <span key={node} className={`frag-chip k-${kindOfFragment(node)}`}>
                  {node} <b>{ha[node]}</b>
                </span>
              ))}
            </dd>
          </div>
          <div>
            <dt>Costo</dt>
            <dd>
              {bridge.cost} u de {SCENARIO.budget}
            </dd>
          </div>
          <div>
            <dt>Campo</dt>
            <dd>
              <span className={`st-tag st-${st.state}`}>{SITE_STATE_LONG[st.state]}</span>
              {st.reason && (
                <span className="st-reason">
                  «{st.reason}» · {actorDisplayName(st.by ?? "joel")}
                  {st.date ? ` · visita ${formatDateISO(st.date)}` : ""}
                </span>
              )}
              {derived.role === "planner" && (
                <span className="perm">Solo el equipo de campo modifica o reabre inspecciones.</span>
              )}
            </dd>
          </div>
        </dl>

        {selected ? (
          <>
            <p>
              Incluido en el borrador. Sin {id}, el mayor bloque pasaría de {curHa} a{" "}
              <b>{withoutBridgeHa(SCENARIO, derived.selection, id)} ha</b> (
              {signedDelta(withoutBridgeHa(SCENARIO, derived.selection, id) - curHa)}).
            </p>
            {derived.canEdit && (
              <div className="row-actions">
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => actions.setMovingBridge(ui.movingBridge === id ? null : id)}
                >
                  {ui.movingBridge === id ? "Cancelar movimiento" : `Mover ${id}`}
                </button>
                <button type="button" className="btn sm ghost" onClick={() => actions.removeBridge(id)}>
                  Quitar
                </button>
              </div>
            )}
          </>
        ) : st.state === "excluded" && !ui.hypoOpen ? (
          <p>Excluido por campo: no forma parte de las combinaciones válidas.</p>
        ) : derived.budgetFull || ui.movingBridge ? (
          <>
            <p>
              Presupuesto completo ({SCENARIO.budget} de {SCENARIO.budget} u). Para usar {id}, sustituye un sitio:
            </p>
            {derived.canEdit && (
              <div className="row-actions">
                {swaps.map((opt) => (
                  <button
                    key={opt.out}
                    type="button"
                    className={`btn sm${opt.ha > curHa ? " primary" : ""}`}
                    onClick={() => actions.replaceBridge(opt.out, id)}
                  >
                    Sustituir {opt.out} → {opt.ha} ha ({signedDelta(opt.ha - curHa)})
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <p>
              Añadir {id} usa 1 u: el mayor bloque pasaría de {curHa} a{" "}
              <b>{enumerateCombinations(SCENARIO).find((c) => sameSiteSet(c.sites, [...derived.selection, id]))?.ha ?? curHa} ha</b>.
            </p>
            {derived.canEdit && (
              <div className="row-actions">
                <button type="button" className="btn sm primary" onClick={() => actions.selectSite(id)}>
                  Añadir {id}
                </button>
              </div>
            )}
          </>
        )}

        {st.state === "excluded" && (
          <>
            <label className="switch">
              <input type="checkbox" checked={ui.hypoOpen} onChange={actions.toggleHypo} />
              <span className="sw-track" aria-hidden="true" />
              Comprobar el cambio si {id} se reabre (hipótesis)
            </label>
            {ui.hypoOpen && (
              <p className="hypo-out">
                Con {id} disponible: {reopenValid} combinaciones válidas, mejor{" "}
                {reopenBest ? `${reopenBest.ha} ha (${pairLabel(reopenBest.sites)})` : "sin par completo"}. Hoy:{" "}
                {derived.combos.filter((c) => c.valid).length} válidas, mejor{" "}
                {derived.bestValid ? `${derived.bestValid.ha} ha` : "sin par completo"}.
              </p>
            )}
          </>
        )}
      </section>
    );
  };

  return (
    <aside className="panel" id="panel" aria-label="Panel de decisión">
      <header className="panel-head">
        <div>
          <p className="eyebrow">{derived.isGuest ? "Exploración aislada" : "Borrador de propuesta"}</p>
          <h2>{derived.isGuest ? "Invitado" : derived.user?.name}</h2>
        </div>
        {statusChip}
      </header>

      {/* Cambios desde última visita */}
      {derived.unseenEvents.length > 0 && (
        <section className="notice" aria-live="polite">
          <h3>Cambios desde tu última sesión</h3>
          <ul>
            {derived.unseenEvents.map((ev) => {
              const p = PROFILES[ev.actor];
              return (
                <li key={ev.id}>
                  <span className={`avatar av-${ev.actor} sm`} aria-hidden="true">
                    {p.initials}
                  </span>
                  <span>
                    <b>{p.name}</b>{" "}
                    {ev.type === "undo"
                      ? `deshizo su registro de ${ev.site}`
                      : ev.to.state === "excluded"
                        ? `marcó ${ev.site} como inviable — «${ev.to.reason ?? ""}»`
                        : ev.from.state === "excluded"
                          ? `reabrió ${ev.site} (${SITE_STATE_SHORT[ev.to.state].toLowerCase()})`
                          : `registró ${ev.site} como ${SITE_STATE_SHORT[ev.to.state].toLowerCase()}`}
                    <small>
                      {formatTime(ev.at)} · v{ev.versionFrom} → v{ev.versionTo}
                    </small>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="notice-sum">
            Ahora: <b>{derived.combos.filter((c) => c.valid).length} de {derived.combos.length}</b> combinaciones válidas · mejor{" "}
            <b>{derived.bestValid ? `${derived.bestValid.ha} ha (${pairLabel(derived.bestValid.sites)})` : "sin par completo"}</b>.
          </p>
          <div className="row-actions">
            {derived.unseenEvents[derived.unseenEvents.length - 1]?.site && (
              <button
                type="button"
                className="btn sm"
                onClick={() => actions.setFocusBridge(derived.unseenEvents[derived.unseenEvents.length - 1]!.site)}
              >
                Ver {derived.unseenEvents[derived.unseenEvents.length - 1]!.site}
              </button>
            )}
            <button type="button" className="btn sm ghost" onClick={actions.dismissNotice}>
              Entendido
            </button>
          </div>
        </section>
      )}

      {/* Alertas de validez y ausencia de alternativas */}
      {!derived.isGuest && derived.usesExcluded.length > 0 && (
        <section className="alert warn" role="status">
          <p>
            <b>Tu borrador usa {derived.usesExcluded.join(", ")}</b>, excluido por{" "}
            {actorDisplayName(derived.statuses[derived.usesExcluded[0]!]?.by ?? "joel")} en v{derived.version} — «
            {derived.statuses[derived.usesExcluded[0]!]?.reason ?? ""}». No se puede guardar así.
          </p>
          {derived.bestValid && (
            <div className="row-actions">
              <button type="button" className="btn sm primary" onClick={actions.applyBestValid}>
                Aplicar mejor válida · {pairLabel(derived.bestValid.sites)} · {derived.bestValid.ha} ha
              </button>
            </div>
          )}
        </section>
      )}

      {!derived.isGuest && derived.usesExcluded.length === 0 && derived.stale && ui.saveError?.code !== "VERSION_CONFLICT" && (
        <section className="alert info" role="status">
          <p>
            Borrador calculado con disponibilidad <b>v{derived.draft?.baseVersion}</b>; la actual es <b>v{derived.version}</b>.
            Recalcula antes de guardar.
          </p>
          <div className="row-actions">
            <button type="button" className="btn sm" onClick={actions.rebaseDraft}>
              Recalcular con v{derived.version}
            </button>
          </div>
        </section>
      )}

      {derived.availableCount < SCENARIO.budget && (
        <section className="alert warn" role="alert">
          <p>
            <b>Sin alternativas suficientes.</b> Solo queda{derived.availableCount === 1 ? "" : "n"} {derived.availableCount}{" "}
            sitio{derived.availableCount === 1 ? "" : "s"} disponible{derived.availableCount === 1 ? "" : "s"}: no existe un par
            completo dentro del presupuesto de {SCENARIO.budget} u.
          </p>
        </section>
      )}

      {/* Resultado */}
      <section className="result" aria-labelledby="hRes">
        <p className="eyebrow" id="hRes">
          Mayor bloque conectado
        </p>
        <div className="res-row">
          <p className="res-num">
            <span className="num is-changed" key={`${largest.ha}-${ui.pulseToken}`}>
              {largest.ha}
            </span>
            <span className="unit">ha</span>
          </p>
          <div className="res-deltas">
            {isInitial ? (
              <span className="delta flat">Plan inicial</span>
            ) : (
              <span className={`delta ${deltaVsInitial > 0 ? "up" : deltaVsInitial < 0 ? "down" : "flat"}`}>
                {signedDelta(deltaVsInitial)} ha frente al plan inicial
              </span>
            )}
            {derived.bestValid && (
              <span className="delta-note">
                {sameSiteSet(derived.bestValid.sites, derived.selection)
                  ? "Es la mejor combinación válida"
                  : `Mejor válida: ${derived.bestValid.ha} ha (${pairLabel(derived.bestValid.sites)})`}
              </span>
            )}
          </div>
        </div>

        {/* Barra de composición 100 ha */}
        <div className="cb" role="img" aria-label={`Composición de las 100 ha: bloque mayor ${largest.order.join(" + ")} (${largest.ha} ha)`}>
          {ev.components.map((comp, ci) =>
            comp.order.map((node, ni) => {
              const kind = ci === 0 ? "block" : comp.nodes.length > 1 ? "group" : "iso";
              const isLink = ci === 0 && comp.nodes.length > 2 && comp.links.includes(node);
              return (
                <span
                  key={node}
                  className={`cb-seg k-${kind}${isLink ? " is-link" : ""}${ni === 0 && ci > 0 ? " gap" : ""}`}
                  style={{ flexGrow: ha[node] }}
                  title={`${node} · ${ha[node]} ha`}
                >
                  <i>
                    {node}
                    {ha[node] >= 10 ? ` ${ha[node]}` : ""}
                  </i>
                </span>
              );
            })
          )}
        </div>
        <div className="cb-track" aria-hidden="true">
          <i style={{ width: `${largest.ha}%` }} />
        </div>
        <div className="cb-scale" aria-hidden="true">
          <span>{largest.ha} ha conectadas</span>
          <span>{ev.totalHa - largest.ha} ha fuera</span>
        </div>

        <p className="eq">
          {largest.order.map((node, idx) => {
            const isLink = largest.nodes.length > 2 && largest.links.includes(node);
            return (
              <span key={node} className="eq-item">
                {idx > 0 && <i className="op">+</i>}
                <span className={`frag-chip k-block${isLink ? " is-link" : ""}`}>
                  {node} <b>{ha[node]}</b>
                </span>
              </span>
            );
          })}
          <i className="op">=</i>
          <b className="num">{largest.ha} ha</b>
        </p>

        <p className="outside">
          {ev.outside.length > 0
            ? `Fuera del bloque: ${ev.components
                .slice(1)
                .map((c) => (c.nodes.length > 1 ? `${c.order.join(" + ")} (${c.ha} ha, grupo aparte)` : `${c.nodes[0]} ${c.ha} ha`))
                .join(" · ")}`
            : "Todos los fragmentos quedan en un único bloque."}
        </p>

        <p className="fine">
          Conectividad teórica del escenario sintético. Los polígonos del mapa son ilustrativos y no equivalen a mediciones reales ni
          a uso observado por fauna.
        </p>
      </section>

      {/* Presupuesto y puentes seleccionados */}
      <section className="budget-sec" aria-labelledby="hBud">
        <header className="sec-head">
          <h3 id="hBud">Presupuesto</h3>
          <span className="meta">
            <b>
              {derived.usedUnits} de {SCENARIO.budget}
            </b>{" "}
            unidades
          </span>
        </header>
        <ul className="slots">
          {Array.from({ length: SCENARIO.budget }, (_, i) => {
            const id = derived.selection[i];
            if (!id) {
              return (
                <li key={`empty-${i}`} className="slot empty">
                  <span className="slot-code">—</span>
                  <span>Unidad libre · elige un sitio</span>
                </li>
              );
            }
            const b = BRIDGE_MAP[id];
            const moving = ui.movingBridge === id;
            const excluded = derived.excluded.includes(id);
            return (
              <li
                key={id}
                className={`slot${moving ? " is-moving" : ""}${excluded ? " is-excluded" : ""}`}
                onMouseEnter={() => actions.setHoverBridge(id)}
                onMouseLeave={() => actions.setHoverBridge(null)}
              >
                <span className="slot-code">{id}</span>
                <span className="slot-ends">
                  {b.nodes[0]} ↔ {b.nodes[1]}
                  <small>
                    {b.cost} u · sin él: {withoutBridgeHa(SCENARIO, derived.selection, id)} ha
                  </small>
                </span>
                {derived.canEdit && (
                  <span className="slot-acts">
                    <button
                      type="button"
                      className={`btn xs${moving ? " primary" : ""}`}
                      aria-pressed={moving}
                      onClick={() => actions.setMovingBridge(moving ? null : id)}
                    >
                      {moving ? "Moviendo…" : "Mover"}
                    </button>
                    <button
                      type="button"
                      className="btn xs ghost"
                      aria-label={`Quitar ${id}`}
                      onClick={() => actions.removeBridge(id)}
                    >
                      Quitar
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {ui.movingBridge && (
          <p className="hint is-live">
            Elige el nuevo sitio para {ui.movingBridge} en el mapa o en la lista.{" "}
            <button type="button" className="link" onClick={() => actions.setMovingBridge(null)}>
              Cancelar
            </button>
          </p>
        )}
      </section>

      {/* Inspector contextual del sitio seleccionado */}
      {focusedId && renderInspector(focusedId)}

      {/* Explicación del cálculo */}
      <section className="why" aria-labelledby="hWhy">
        <h3 id="hWhy">Cómo se obtiene</h3>
        <p>{explanation.summary}</p>
        {explanation.linkNote && <p className="why-link">{explanation.linkNote}</p>}
        {explanation.sideNotes.map((note, idx) => (
          <p key={idx}>{note}</p>
        ))}
        {!isInitial && deltaVsInitial !== 0 && (
          <p>
            Con el mismo presupuesto de {SCENARIO.budget} u,{" "}
            {deltaVsInitial > 0 ? `conecta ${deltaVsInitial} ha más` : `conecta ${Math.abs(deltaVsInitial)} ha menos`} que el plan
            inicial ({pairLabel(SCENARIO.initial)}, {derived.initialEvaluation.largest.ha} ha).
          </p>
        )}
      </section>

      {/* Barra fija de guardado */}
      <footer className="save-bar">
        {ui.saveError && (
          <div className="alert warn" role="alert">
            {ui.saveError.code === "VERSION_CONFLICT" ? (
              <>
                <p>
                  <b>Conflicto de versión.</b> {ui.saveError.message}
                </p>
                <div className="row-actions">
                  <button type="button" className="btn sm" onClick={actions.rebaseDraft}>
                    Recalcular con v{derived.version}
                  </button>
                </div>
              </>
            ) : ui.saveError.code === "NETWORK_ERROR" ? (
              <>
                <p>
                  <b>Error de red simulado.</b> {ui.saveError.message}{" "}
                  {ui.saveError.retryKey && <code>{ui.saveError.retryKey}</code>}
                </p>
                <div className="row-actions">
                  <button type="button" className="btn sm primary" onClick={actions.saveProposal}>
                    Reintentar
                  </button>
                </div>
              </>
            ) : (
              <p>{ui.saveError.message}</p>
            )}
          </div>
        )}

        {ui.lastSavedId && !ui.saveError && (
          <p className="saved-ok" role="status">
            Guardada <b>{ui.lastSavedId}</b> con base v
            {snapshot.saved.find((s) => s.id === ui.lastSavedId)?.baseVersion ?? derived.version} (persistencia local).
          </p>
        )}

        <div className="save-row">
          <button type="button" className="btn primary wide" disabled={saveDisabled} onClick={actions.saveProposal}>
            Guardar versión
          </button>
          <span className="save-meta">
            {saveDisabled
              ? disableReason
              : derived.stale
                ? `Comprobará la base v${derived.draft?.baseVersion} contra v${derived.version}.`
                : `Se guarda ${pairLabel(derived.selection)} · ${largest.ha} ha · base v${derived.version}`}
          </span>
        </div>
      </footer>
    </aside>
  );
}
