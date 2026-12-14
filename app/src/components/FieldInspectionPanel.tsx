import { useRef } from "react";
import { BRIDGE_IDS, BRIDGE_MAP, INSPECTION_REASONS, SCENARIO, SITE_STATE_LONG, SITE_STATE_SHORT } from "../domain/scenario";
import type { SiteInspectionState } from "../domain/types";
import { actorDisplayName, formatDateISO, formatTime, type DoselStore } from "../state/useDoselStore";
import { NetworkFallbackView } from "./NetworkFallbackView";

interface FieldInspectionPanelProps {
  store: DoselStore;
}

export function FieldInspectionPanel({ store }: FieldInspectionPanelProps) {
  const { snapshot, derived, ui, actions } = store;
  const f = ui.fieldForm;
  const id = f.site;
  const bridge = BRIDGE_MAP[id];
  const st = derived.statuses[id];
  const ha = SCENARIO.patchesHa;
  const usedBy = snapshot.saved.filter((r) => r.sites.includes(id));
  const combosWith = derived.combos.filter((c) => c.sites.includes(id)).length;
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
    <aside className="panel" id="panel" aria-label="Ficha de inspección de campo">
      <header className="panel-head">
        <div>
          <p className="eyebrow">Inspección de campo</p>
          <h2>{derived.user?.name}</h2>
        </div>
        <span className="chip">Disponibilidad v{derived.version}</span>
      </header>

      {/* Selector rápido de sitios P01–P05 */}
      <div className="tabs" role="tablist" aria-label="Sitios candidatos" ref={tabsRef}>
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
              onClick={() => actions.setFieldSite(siteId)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
            >
              <span className={`dot st-${siteSt}`} aria-hidden="true" />
              {siteId}
            </button>
          );
        })}
      </div>

      {/* Ficha del sitio */}
      <section className="site-card" aria-labelledby="hSite">
        <figure className="mini">
          <NetworkFallbackView store={store} compactFocusBridge={id} />
          <figcaption>Esquema ilustrativo · terreno ficticio</figcaption>
        </figure>

        <div className="site-title">
          <h3 id="hSite">
            <span className="code">{id}</span> Puente {bridge.nodes[0]} ↔ {bridge.nodes[1]}
          </h3>
        </div>

        <div className={`status-now st-${st.state}`}>
          <p className="sn-label">Estado actual</p>
          <p className="sn-val">{SITE_STATE_LONG[st.state]}</p>
          {st.reason && (
            <>
              <p className="sn-reason">Motivo: «{st.reason}»</p>
              <p className="sn-meta">
                {actorDisplayName(st.by ?? "joel")}
                {st.date ? ` · visita ${formatDateISO(st.date)}` : ""}
                {st.at ? ` · registrado ${formatTime(st.at)}` : ""}
              </p>
            </>
          )}
        </div>

        <dl className="facts">
          <div>
            <dt>Extremos</dt>
            <dd>
              {bridge.nodes[0]} · {ha[bridge.nodes[0]]} ha — {bridge.nodes[1]} · {ha[bridge.nodes[1]]} ha
            </dd>
          </div>
          <div>
            <dt>Costo</dt>
            <dd>{bridge.cost} unidad</dd>
          </div>
          <div>
            <dt>En propuestas</dt>
            <dd>
              {usedBy.length > 0
                ? usedBy.map((r) => `${r.id} (${r.author === "system" ? "plan inicial" : actorDisplayName(r.author)})`).join(", ")
                : "Ninguna"}
            </dd>
          </div>
          <div>
            <dt>Combinaciones</dt>
            <dd>
              {combosWith} de {derived.combos.length} lo usan
            </dd>
          </div>
        </dl>

        {canUndo && last && last.type === "inspection" && (
          <div className="undo-box" role="status">
            <p>
              Registraste <b>{id} → {SITE_STATE_SHORT[last.to.state]}</b> a las {formatTime(last.at)} (v{last.versionTo}).
            </p>
            <button type="button" className="btn sm" onClick={() => actions.undoInspection(last.id)}>
              Deshacer registro
            </button>
          </div>
        )}
      </section>

      {/* Formulario de inspección / reapertura */}
      <form
        className="inspect-form"
        noValidate
        aria-labelledby="hForm"
        onSubmit={(e) => {
          e.preventDefault();
          actions.reviewFieldInspection();
        }}
      >
        <h3 id="hForm">{reopening ? "Reabrir sitio" : "Registrar visita"}</h3>

        <fieldset className="opts">
          <legend>Resultado</legend>
          {renderStateOption("viable", "Viable", "Disponible para el cálculo")}
          {renderStateOption("inconclusive", "Inconclusa", "Disponible · evidencia pendiente")}
          {renderStateOption("excluded", "Inviable", "Se excluye de combinaciones")}
        </fieldset>

        <fieldset className={`reasons${needReason ? " is-required" : ""}`}>
          <legend>
            Motivo {needReason ? <span className="req">obligatorio</span> : <span className="opt-l">opcional</span>}
          </legend>
          {INSPECTION_REASONS.map((reason) => (
            <label key={reason} className={`reason${f.reason === reason ? " is-on" : ""}`}>
              <input
                type="radio"
                name="freason"
                value={reason}
                checked={f.reason === reason}
                onChange={() => actions.setFieldReason(reason)}
              />
              <span>{reason}</span>
            </label>
          ))}
          <label className="detail">
            <span>Detalle breve</span>
            <textarea
              rows={2}
              value={f.detail}
              placeholder="Observación de campo, sin datos personales"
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
            Revisar y registrar
          </button>
        </div>

        <p className="fine">
          La persona y la hora se registran en este navegador (persistencia local simulada). Terreno y cuentas ficticios.
        </p>
      </form>
    </aside>
  );
}
