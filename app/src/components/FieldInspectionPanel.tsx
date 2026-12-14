import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Clock, RotateCcw } from "lucide-react";
import { motion } from "motion/react";
import { useRef } from "react";
import {
  BRIDGE_IDS,
  BRIDGE_LABELS,
  BRIDGE_MAP,
  FRAGMENT_LABELS,
  INSPECTION_REASONS,
  SCENARIO,
  SITE_STATE_LONG,
  SITE_STATE_SHORT
} from "../domain/scenario";
import type { SiteInspectionState } from "../domain/types";
import { actorDisplayName, formatDateISO, formatTime, type DoselStore } from "../state/useDoselStore";

interface FieldInspectionPanelProps {
  store: DoselStore;
}

export function FieldInspectionPanel({ store }: FieldInspectionPanelProps) {
  const { snapshot, derived, ui, actions } = store;
  const f = ui.fieldForm;
  const id = f.site;
  const bridge = BRIDGE_MAP[id];
  const place = BRIDGE_LABELS[id];
  const st = derived.statuses[id];
  const ha = SCENARIO.patchesHa;
  const usedBy = snapshot.saved.filter((r) => r.sites.includes(id));
  const last = derived.lastAvail;
  const canUndo = Boolean(last && last.type === "inspection" && last.actor === snapshot.activeUser && last.site === id);
  const reopening = st.state === "excluded";
  const needReason = f.state === "excluded" || f.state === "inconclusive";
  const tabsRef = useRef<HTMLDivElement>(null);

  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const buttons = tabsRef.current?.querySelectorAll<HTMLButtonElement>('button[role="tab"]');
    if (!buttons || buttons.length === 0) return;
    e.preventDefault();
    const nextIdx = (idx + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    const nextId = BRIDGE_IDS[nextIdx];
    if (nextId) {
      actions.setFieldSite(nextId);
      buttons[nextIdx]?.focus();
    }
  };

  const renderStateOption = (val: Exclude<SiteInspectionState, "none">, label: string, hint: string) => {
    const isCurrent = st.state === val;
    const isChecked = f.state === val;
    return (
      <label key={val} className={`opt opt-${val}${isChecked ? " is-on" : ""}`}>
        <input
          type="radio"
          name="fstate"
          value={val}
          checked={isChecked}
          disabled={isCurrent}
          onChange={() => actions.setFieldState(val)}
        />
        <span>
          <b>{label}</b>
          <small>{isCurrent ? "Estado actual" : hint}</small>
        </span>
      </label>
    );
  };

  return (
    <aside
      className={`panel field-panel${ui.sheetExpanded ? " is-expanded" : ""}`}
      id="panel"
      aria-label="Ficha de revisión en campo"
    >
      {/* Tirador móvil que permite ver e interactuar con el mapa arriba */}
      <button
        type="button"
        className="sheet-handle"
        aria-expanded={ui.sheetExpanded}
        onClick={() => actions.setSheetExpanded(!ui.sheetExpanded)}
      >
        <span className="sheet-grip" aria-hidden="true" />
        <span className="sheet-summary">
          <b>{place.name}</b> ({id}) · {SITE_STATE_SHORT[st.state]}
        </span>
        {ui.sheetExpanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
      </button>

      <div className="panel-inner">
        <header className="field-head">
          <div>
            <p className="eyebrow">Revisión en campo · {derived.user?.name}</p>
            <h1>{place.name}</h1>
            <p className="field-sub">
              Une {FRAGMENT_LABELS[bridge.nodes[0]].name} ({ha[bridge.nodes[0]]} ha) y{" "}
              {FRAGMENT_LABELS[bridge.nodes[1]].name} ({ha[bridge.nodes[1]]} ha) · <span className="code">{id}</span>
            </p>
          </div>
        </header>

        {/* Selector rápido de sitios sincronizado con el mapa */}
        <div className="tabs" role="tablist" aria-label="Lugares para revisar en campo" ref={tabsRef}>
          {BRIDGE_IDS.map((siteId, idx) => {
            const siteSt = derived.statuses[siteId].state;
            const active = siteId === id;
            return (
              <button
                key={siteId}
                type="button"
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                className={`tab st-${siteSt}`}
                title={`${BRIDGE_LABELS[siteId].name} (${siteId})`}
                onClick={() => actions.setFieldSite(siteId)}
                onKeyDown={(e) => onTabKeyDown(e, idx)}
              >
                <span className={`dot st-${siteSt}`} aria-hidden="true" />
                {siteId}
              </button>
            );
          })}
        </div>

        {/* Estado actual del lugar */}
        <motion.section
          key={`${id}-${st.state}`}
          className={`status-now st-${st.state}`}
          initial={{ opacity: 0.5, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          aria-live="polite"
        >
          <div className="sn-top">
            {st.state === "excluded" ? (
              <AlertTriangle size={15} aria-hidden="true" />
            ) : st.state === "viable" ? (
              <CheckCircle2 size={15} aria-hidden="true" />
            ) : (
              <Clock size={15} aria-hidden="true" />
            )}
            <span className="sn-val">{SITE_STATE_LONG[st.state]}</span>
          </div>
          {st.reason && (
            <>
              <p className="sn-reason">Motivo: «{st.reason}»</p>
              <p className="sn-meta">
                {actorDisplayName(st.by ?? "joel")}
                {st.date ? ` · visita ${formatDateISO(st.date)}` : ""}
                {st.at ? ` · ${formatTime(st.at)}` : ""}
              </p>
            </>
          )}
          {usedBy.length > 0 && (
            <p className="sn-used">
              Incluido en: {usedBy.map((r) => `${r.id} (${r.ha} ha)`).join(", ")}
            </p>
          )}
        </motion.section>

        {canUndo && last && last.type === "inspection" && (
          <div className="undo-box" role="status">
            <p>
              Reportaste <b>{place.short}</b> a las {formatTime(last.at)}.
            </p>
            <button type="button" className="btn sm" onClick={() => actions.undoInspection(last.id)}>
              <RotateCcw size={13} aria-hidden="true" />
              Deshacer
            </button>
          </div>
        )}

        {/* Formulario de revisión o reapertura */}
        <form
          className="inspect-form"
          noValidate
          aria-labelledby="hForm"
          onSubmit={(e) => {
            e.preventDefault();
            actions.reviewFieldInspection();
          }}
        >
          <h2 id="hForm">{reopening ? "Volver a habilitar o actualizar sitio" : "Registrar estado en campo"}</h2>

          <fieldset className="opts">
            <legend>¿Se puede instalar un puente aquí?</legend>
            {renderStateOption("excluded", "No se puede usar por ahora", "Se excluye de las opciones")}
            {renderStateOption("viable", "Sí, disponible", "Se puede usar en el plan")}
            {renderStateOption("inconclusive", "Falta por confirmar", "Sigue disponible con aviso")}
          </fieldset>

          <fieldset className={`reasons${needReason ? " is-required" : ""}`}>
            <legend>
              Motivo {needReason ? <span className="req">obligatorio</span> : <span className="opt-l">opcional</span>}
            </legend>
            <div className="reason-chips">
              {INSPECTION_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  className={`reason-chip${f.reason === reason ? " is-on" : ""}`}
                  aria-pressed={f.reason === reason}
                  onClick={() => actions.setFieldReason(f.reason === reason ? "" : reason)}
                >
                  {reason}
                </button>
              ))}
            </div>
            <label className="detail">
              <span>Nota de campo</span>
              <textarea
                rows={2}
                value={f.detail}
                placeholder="Describe brevemente lo encontrado en el sitio"
                onChange={(e) => actions.setFieldDetail(e.target.value)}
              />
            </label>
          </fieldset>

          <label className="date">
            <span>Fecha de la visita</span>
            <input type="date" value={f.date} onChange={(e) => actions.setFieldDate(e.target.value)} />
          </label>

          {f.error && (
            <p className="form-error" role="alert">
              {f.error}
            </p>
          )}

          <div className="inspect-submit-bar">
            <button type="submit" className="btn primary wide">
              {reopening ? "Revisar y reabrir sitio" : "Revisar y confirmar"}
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}
