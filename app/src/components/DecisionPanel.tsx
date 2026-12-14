import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  GitCompareArrows,
  History,
  Lock,
  Sparkles,
  X
} from "lucide-react";
import { motion } from "motion/react";
import {
  bestValidCombination,
  enumerateCombinations,
  explainEvaluation,
  swapOptions
} from "../domain/connectivity";
import {
  BRIDGE_IDS,
  BRIDGE_LABELS,
  BRIDGE_MAP,
  FRAGMENT_LABELS,
  SCENARIO,
  SITE_STATE_SHORT
} from "../domain/scenario";
import type { BridgeId } from "../domain/types";
import {
  actorDisplayName,
  formatDateISO,
  pairHumanLabel,
  sameSiteSet,
  signedDelta,
  type DoselStore
} from "../state/useDoselStore";
import { ComparePanel } from "./ComparePanel";

interface DecisionPanelProps {
  store: DoselStore;
}

export function DecisionPanel({ store }: DecisionPanelProps) {
  const { snapshot, derived, ui, actions } = store;
  const ev = derived.evaluation;
  const largest = ev.largest;
  const ha = SCENARIO.patchesHa;
  const explain = explainEvaluation(SCENARIO, ev);
  const best = derived.bestValid;
  const potentialGain = best ? best.ha - largest.ha : 0;

  // Evaluar si el botón Guardar plan está habilitado
  let disableReason = "";
  if (derived.isGuest) {
    disableReason = "Modo invitado: solo exploración local.";
  } else if (derived.availableCount < SCENARIO.budget) {
    disableReason = "Faltan lugares disponibles para guardar un par.";
  } else if (derived.selection.length < SCENARIO.budget) {
    disableReason = `Elige ${SCENARIO.budget - derived.selection.length} lugar más para guardar.`;
  } else if (derived.usesExcluded.length > 0) {
    disableReason = "Incluye un lugar que no se puede usar ahora.";
  } else if (!derived.dirty && !derived.stale) {
    disableReason = `Plan guardado (${derived.savedRecord?.id ?? "S-01"}).`;
  }

  const allowConflictCheck =
    derived.stale &&
    derived.usesExcluded.length === 0 &&
    derived.selection.length === SCENARIO.budget &&
    !derived.isGuest;
  const saveDisabled = Boolean(disableReason) && !allowConflictCheck;

  const flagged = derived.flaggedSaved;
  const flaggedInfo = flagged ? derived.reviewBySavedId[flagged.id] : null;
  const latestUnseenReopen = derived.unseenEvents.find(
    (evItem) => evItem.type === "inspection" && evItem.from.state === "excluded" && evItem.to.state !== "excluded"
  );

  const renderPlaceRow = (id: BridgeId) => {
    const bridge = BRIDGE_MAP[id];
    const meta = BRIDGE_LABELS[id];
    const st = derived.statuses[id];
    const selected = derived.selection.includes(id);
    const isExcluded = st.state === "excluded";
    const isFocused = ui.focusBridge === id;
    const isHovered = ui.hoverBridge === id;
    const pv = derived.previews[id];
    const swaps = derived.budgetFull && !selected && !isExcluded ? swapOptions(SCENARIO, derived.selection, id) : [];

    const reopenCombos = isExcluded
      ? enumerateCombinations(SCENARIO, { excluded: derived.excluded.filter((x) => x !== id) })
      : [];
    const reopenBest = isExcluded ? bestValidCombination(reopenCombos) : null;

    return (
      <li key={id} className="place-item">
        <button
          type="button"
          className={`place-btn${selected ? " is-selected" : ""}${isExcluded ? " is-excluded" : ""}${
            isFocused ? " is-focus" : ""
          }${isHovered ? " is-hover" : ""}`}
          aria-pressed={selected}
          onClick={() => actions.selectSite(id)}
          onMouseEnter={() => actions.setHoverBridge(id)}
          onMouseLeave={() => actions.setHoverBridge(null)}
          onFocus={() => actions.setHoverBridge(id)}
          onBlur={() => actions.setHoverBridge(null)}
        >
          <span className={`place-mark${selected ? " on" : ""}${isExcluded ? " off" : ""}`} aria-hidden="true">
            {selected ? <Check size={12} strokeWidth={2.8} /> : isExcluded ? <X size={12} strokeWidth={2.5} /> : null}
          </span>
          <span className="place-copy">
            <span className="place-name">
              <b>{meta.name}</b>
              <span className="place-code">{id}</span>
            </span>
            <small>
              {FRAGMENT_LABELS[bridge.nodes[0]].name} ({ha[bridge.nodes[0]]} ha) ↔ {FRAGMENT_LABELS[bridge.nodes[1]].name} (
              {ha[bridge.nodes[1]]} ha)
            </small>
          </span>
          <span className="place-end">
            {pv ? (
              <span className={`pv-pill${pv.delta > 0 ? " up" : ""}`}>{pv.text}</span>
            ) : selected ? (
              <span className="state-pill is-chosen">Elegido</span>
            ) : isExcluded ? (
              <span className="state-pill is-off">No disponible</span>
            ) : st.state === "inconclusive" ? (
              <span className="state-pill is-pend">{SITE_STATE_SHORT[st.state]}</span>
            ) : (
              <span className="state-pill">Disponible</span>
            )}
          </span>
        </button>

        {/* Opciones directas al tocar un 3.er lugar cuando ya hay 2 elegidos */}
        {isFocused && swaps.length > 0 && derived.canEdit && (
          <div className="swap-drawer">
            <p>Ya elegiste 2 puentes. ¿Cuál quieres cambiar por {meta.name}?</p>
            <div className="swap-actions">
              {swaps.map((opt) => {
                const diff = opt.ha - largest.ha;
                return (
                  <button
                    key={opt.out}
                    type="button"
                    className={`btn sm${diff > 0 ? " primary" : ""}`}
                    onMouseEnter={() => actions.setPreviewSites(opt.sites)}
                    onMouseLeave={() => actions.setPreviewSites(null)}
                    onClick={() => {
                      actions.setPreviewSites(null);
                      actions.replaceBridge(opt.out, id);
                    }}
                  >
                    Cambiar {BRIDGE_LABELS[opt.out].short} → {opt.ha} ha ({signedDelta(diff)})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Motivo de campo si el lugar está descartado */}
        {isExcluded && (isFocused || selected) && (
          <div className="excluded-drawer">
            <p>
              <b>No se puede usar por ahora:</b> «{st.reason ?? "Sin motivo registrado"}» ({actorDisplayName(st.by ?? "joel")}
              {st.date ? `, ${formatDateISO(st.date)}` : ""}).
            </p>
            <p className="fine">Solo el equipo de campo (Joel Solís) puede volver a habilitar este lugar.</p>
            <label className="switch">
              <input type="checkbox" checked={ui.hypoOpen} onChange={actions.toggleHypo} />
              <span className="sw-track" aria-hidden="true" />
              Probar qué cambiaría si vuelve a habilitarse
            </label>
            {ui.hypoOpen && reopenBest && (
              <p className="hypo-note">
                Si {meta.name} ({id}) vuelve a estar disponible, la mejor opción sube a <b>{reopenBest.ha} ha</b> (
                {pairHumanLabel(reopenBest.sites)}).
              </p>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <aside
      className={`panel${ui.sheetExpanded ? " is-expanded" : ""}`}
      id="panel"
      aria-label="Panel de decisión"
    >
      {/* Tirador compacto para móvil que deja interactuar con el mapa */}
      <button
        type="button"
        className="sheet-handle"
        aria-expanded={ui.sheetExpanded}
        onClick={() => actions.setSheetExpanded(!ui.sheetExpanded)}
      >
        <span className="sheet-grip" aria-hidden="true" />
        <span className="sheet-summary">
          <b>{largest.ha} ha</b> de bosque conectado · {derived.selection.length}/{SCENARIO.budget} puentes
        </span>
        {ui.sheetExpanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
      </button>

      {ui.panelMode === "compare" ? (
        <ComparePanel store={store} />
      ) : (
        <div className="panel-inner">
          {/* Pregunta central visible en el primer segundo */}
          <header className="hero-question">
            <h1>¿Dónde pondrías dos puentes?</h1>
            <p>Elige dos lugares para unir la mayor superficie de bosque.</p>
          </header>

          {/* Aviso de cambio tras inspección de Joel: conserva propuesta guardada + nueva mejor opción */}
          {!derived.isGuest && flagged && flaggedInfo && (
            <section className="review-banner" role="status">
              <div className="rb-head">
                <AlertTriangle size={16} aria-hidden="true" />
                <b>Tu plan guardado ({flagged.ha} ha) requiere revisión</b>
              </div>
              <p>
                {actorDisplayName(flaggedInfo.lastAffecting?.actor ?? "joel")} marcó{" "}
                <b>
                  {flaggedInfo.invalidSites.map((s) => `${BRIDGE_LABELS[s].name} (${s})`).join(", ")}
                </b>{" "}
                como no disponible
                {flaggedInfo.lastAffecting?.to.reason ? `: «${flaggedInfo.lastAffecting.to.reason}»` : ""}.
              </p>
              <p className="rb-next">
                {best
                  ? `Quedan ${derived.combos.filter((c) => c.valid).length} opciones válidas; la mejor ahora conecta ${best.ha} ha.`
                  : "Ahora mismo no quedan dos lugares disponibles para completar un plan."}
              </p>
              <div className="rb-actions">
                {best && !sameSiteSet(best.sites, derived.selection) && (
                  <button type="button" className="btn sm primary" onClick={actions.applyBestValid}>
                    Usar mejor opción ({best.ha} ha)
                  </button>
                )}
                <button type="button" className="btn sm" onClick={() => actions.setHistoryOpen(true)}>
                  <History size={13} aria-hidden="true" />
                  Ver historial
                </button>
              </div>
            </section>
          )}

          {/* Aviso cuando Joel reabre un sitio descartado */}
          {!derived.isGuest && !flagged && latestUnseenReopen && best && (
            <section className="reopen-banner" role="status">
              <p>
                <b>{BRIDGE_LABELS[latestUnseenReopen.site].name} ({latestUnseenReopen.site}) volvió a habilitarse</b> por{" "}
                {actorDisplayName(latestUnseenReopen.actor)}. Ya vuelve a estar disponible la opción de <b>{best.ha} ha</b>.
              </p>
              <div className="rb-actions">
                {!sameSiteSet(best.sites, derived.selection) && (
                  <button type="button" className="btn sm primary" onClick={actions.applyBestValid}>
                    Ver plan de {best.ha} ha
                  </button>
                )}
                <button type="button" className="btn sm ghost" onClick={actions.dismissNotice}>
                  Entendido
                </button>
              </div>
            </section>
          )}

          {/* Aviso si el borrador quedó en versión anterior sin usar sitios excluidos */}
          {!derived.isGuest &&
            derived.usesExcluded.length === 0 &&
            derived.stale &&
            ui.saveError?.code !== "VERSION_CONFLICT" && (
              <section className="alert info" role="status">
                <p>
                  La disponibilidad de campo cambió a <b>v{derived.version}</b>. Actualiza tu borrador antes de guardar.
                </p>
                <div className="row-actions">
                  <button type="button" className="btn sm" onClick={actions.rebaseDraft}>
                    Actualizar borrador
                  </button>
                </div>
              </section>
            )}

          {derived.availableCount < SCENARIO.budget && (
            <section className="alert warn" role="alert">
              <p>
                <b>Sin opciones completas.</b> Solo queda {derived.availableCount} lugar disponible; hacen falta al menos dos para
                formar un plan.
              </p>
            </section>
          )}

          {/* Resultado principal: Bosque conectado */}
          <section className="connected-card" aria-labelledby="hConnected">
            <div className="cc-top">
              <span id="hConnected" className="cc-label">
                Bosque conectado
              </span>
              {potentialGain > 0 && (
                <span className="gain-chip">
                  <Sparkles size={12} aria-hidden="true" />
                  Hasta {best?.ha} ha disponibles
                </span>
              )}
              {potentialGain === 0 && best && (
                <span className="best-chip">Mejor opción disponible</span>
              )}
            </div>

            <div className="cc-metric">
              <motion.span
                key={`${largest.ha}-${ui.pulseToken}`}
                className="cc-num num"
                initial={{ opacity: 0.45, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24 }}
              >
                {largest.ha}
              </motion.span>
              <span className="cc-unit">hectáreas</span>
              <span className="cc-total">de {ev.totalHa} ha</span>
            </div>

            {/* Barra de bosque conectado vs separado */}
            <div
              className="forest-bar"
              role="img"
              aria-label={`${largest.ha} hectáreas de bosque conectado y ${ev.totalHa - largest.ha} hectáreas separadas`}
            >
              {ev.components.map((comp, ci) =>
                comp.order.map((node, ni) => {
                  const kind = ci === 0 ? "block" : comp.nodes.length > 1 ? "group" : "iso";
                  const isLink = ci === 0 && comp.nodes.length > 2 && comp.links.includes(node);
                  return (
                    <span
                      key={node}
                      className={`fb-seg k-${kind}${isLink ? " is-link" : ""}${ni === 0 && ci > 0 ? " gap" : ""}`}
                      style={{ flexGrow: ha[node] }}
                      title={`${FRAGMENT_LABELS[node].name}: ${ha[node]} ha`}
                    />
                  );
                })
              )}
            </div>
            <div className="fb-scale">
              <span>{largest.ha} ha unidas</span>
              <span>{ev.totalHa - largest.ha} ha separadas</span>
            </div>

            <p className="cc-explain">{explain.plainHeadline}</p>
          </section>

          {/* Selección de lugares para un puente */}
          <section className="places-sec" aria-labelledby="hPlaces">
            <header className="sec-head">
              <h2 id="hPlaces">Lugares para un puente</h2>
              <span className="budget-pill">
                <b>{derived.selection.length}</b> de {SCENARIO.budget} elegidos
              </span>
            </header>

            <ul className="places-list">{BRIDGE_IDS.map(renderPlaceRow)}</ul>
          </section>

          {/* Acciones principales siempre visibles */}
          <footer className="panel-footer">
            {ui.saveError && (
              <div className="alert warn" role="alert">
                {ui.saveError.code === "VERSION_CONFLICT" ? (
                  <>
                    <p>
                      <b>Hubo cambios en campo mientras editabas.</b> Tu borrador se conservó; actualízalo para guardar sobre la
                      disponibilidad v{derived.version}.
                    </p>
                    <div className="row-actions">
                      <button type="button" className="btn sm" onClick={actions.rebaseDraft}>
                        Actualizar y recalcular
                      </button>
                    </div>
                  </>
                ) : ui.saveError.code === "NETWORK_ERROR" ? (
                  <>
                    <p>
                      <b>No se pudo guardar</b> (fallo de red simulado). Reintentar usa la misma clave y no duplica el registro.
                    </p>
                    <div className="row-actions">
                      <button type="button" className="btn sm primary" onClick={actions.saveProposal}>
                        Reintentar guardado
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
                <BookmarkCheck size={14} aria-hidden="true" />
                Plan guardado en historial ({ui.lastSavedId} · {largest.ha} ha).
              </p>
            )}

            <div className="footer-actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  actions.setFocusBridge(null);
                  actions.setPanelMode("compare");
                }}
              >
                <GitCompareArrows size={16} aria-hidden="true" />
                Comparar opciones
                {potentialGain > 0 && <span className="btn-badge">+{potentialGain} ha</span>}
              </button>

              <button
                type="button"
                className="btn"
                disabled={saveDisabled}
                title={disableReason || "Guardar este plan en el historial"}
                onClick={actions.saveProposal}
              >
                {derived.isGuest ? <Lock size={15} aria-hidden="true" /> : <BookmarkCheck size={15} aria-hidden="true" />}
                Guardar plan
              </button>
            </div>

            {saveDisabled && (
              <p className="footer-note">
                {disableReason}
                {!derived.isGuest && snapshot.saved.length > 1 && (
                  <>
                    {" "}
                    <button type="button" className="link" onClick={() => actions.setHistoryOpen(true)}>
                      Ver planes guardados <ArrowRight size={11} aria-hidden="true" />
                    </button>
                  </>
                )}
              </p>
            )}
          </footer>
        </div>
      )}
    </aside>
  );
}
