import { BRIDGE_IDS, BRIDGE_MAP, PROFILES, SCENARIO, SITE_STATE_SHORT } from "../domain/scenario";
import type { ActivityEvent, ProfileId } from "../domain/types";
import { actorDisplayName, formatDateISO, formatTime, pairLabel, type DoselStore } from "../state/useDoselStore";

interface LeftRailProps {
  store: DoselStore;
}

function AvatarBadge({ actor }: { actor: ProfileId | "system" }) {
  if (actor === "system") {
    return (
      <span className="avatar av-system" aria-hidden="true">
        ·
      </span>
    );
  }
  const p = PROFILES[actor];
  return (
    <span className={`avatar av-${actor}`} aria-hidden="true">
      {p.initials}
    </span>
  );
}

export function LeftRail({ store }: LeftRailProps) {
  const { snapshot, derived, ui, actions } = store;
  const isField = derived.role === "field";
  const ha = SCENARIO.patchesHa;

  const describeEvent = (ev: ActivityEvent): { body: string; meta: string } => {
    if (ev.type === "seed") {
      return {
        body: `Escenario sintético ${SCENARIO.id} cargado con ${BRIDGE_IDS.length} sitios y presupuesto ${SCENARIO.budget} u`,
        meta: `v${ev.version} · S-01 = plan inicial ${pairLabel(SCENARIO.initial)}`
      };
    }
    if (ev.type === "save") {
      return {
        body: `${actorDisplayName(ev.actor)} guardó ${ev.saved} · ${pairLabel(ev.sites)} · ${ev.ha} ha`,
        meta: `base v${ev.version}`
      };
    }
    if (ev.type === "inspection") {
      const verb =
        ev.to.state === "excluded"
          ? `marcó ${ev.site} como inviable`
          : ev.from.state === "excluded"
            ? `reabrió ${ev.site} (${SITE_STATE_SHORT[ev.to.state].toLowerCase()})`
            : `registró ${ev.site} como ${SITE_STATE_SHORT[ev.to.state].toLowerCase()}`;
      const affected = snapshot.saved
        .filter((r) => r.sites.includes(ev.site) && r.baseVersion < ev.versionTo)
        .map((r) => r.id);
      return {
        body: `${actorDisplayName(ev.actor)} ${verb}${ev.to.reason ? ` — «${ev.to.reason}»` : ""}`,
        meta: `v${ev.versionFrom} → v${ev.versionTo}${ev.to.date ? ` · visita ${formatDateISO(ev.to.date)}` : ""}${
          affected.length > 0 && ev.to.state === "excluded" ? ` · ${affected.join(", ")} a revisión` : ""
        }`
      };
    }
    return {
      body: `${actorDisplayName(ev.actor)} deshizo su registro de ${ev.site} (${ev.ref})`,
      meta: `v${ev.versionFrom} → v${ev.versionTo} · vuelve a ${SITE_STATE_SHORT[ev.to.state].toLowerCase()}`
    };
  };

  return (
    <aside className="rail" id="rail" aria-label="Sitios, versiones guardadas e historial">
      <section className="rail-sec sec-sites" aria-labelledby="hSites">
        <header className="sec-head">
          <h2 id="hSites">Sitios candidatos</h2>
          {isField ? (
            <span className="meta">Elige un sitio para inspeccionar</span>
          ) : (
            <span className="budget" aria-label={`Presupuesto usado: ${derived.usedUnits} de ${SCENARIO.budget} unidades`}>
              {Array.from({ length: SCENARIO.budget }, (_, i) => (
                <i key={i} className={i < derived.usedUnits ? "on" : ""} />
              ))}
              <b>
                {derived.usedUnits}/{SCENARIO.budget}
              </b>{" "}
              u
            </span>
          )}
        </header>

        <ul className="sites">
          {BRIDGE_IDS.map((id) => {
            const b = BRIDGE_MAP[id];
            const st = derived.statuses[id];
            const selected = derived.selection.includes(id);
            const pressed = isField ? ui.fieldForm.site === id : selected;
            const pv = derived.previews[id];
            const cls = [
              "site-row",
              selected ? "is-selected" : "",
              ui.focusBridge === id ? "is-focus" : "",
              ui.hoverBridge === id ? "is-hover" : "",
              ui.movingBridge === id ? "is-moving" : "",
              `st-${st.state}`
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <li key={id}>
                <button
                  type="button"
                  className={cls}
                  aria-pressed={pressed}
                  onClick={() => actions.selectSite(id)}
                  onMouseEnter={() => actions.setHoverBridge(id)}
                  onMouseLeave={() => actions.setHoverBridge(null)}
                  onFocus={() => actions.setHoverBridge(id)}
                  onBlur={() => actions.setHoverBridge(null)}
                >
                  {isField ? (
                    <span className={`dot st-${st.state}`} aria-hidden="true" />
                  ) : (
                    <span className="check" aria-hidden="true" />
                  )}
                  <span className="code">{id}</span>
                  <span className="ends">
                    <span className="ends-pair">
                      {b.nodes[0]} <i aria-hidden="true">↔</i> {b.nodes[1]}
                    </span>
                    <small>
                      {ha[b.nodes[0]]} + {ha[b.nodes[1]]} ha
                    </small>
                  </span>
                  <span className="row-meta">
                    {pv ? (
                      <span className={`pv ${pv.delta > 0 ? "up" : pv.delta < 0 ? "down" : ""}`}>→ {pv.ha} ha</span>
                    ) : (
                      <span className={`st-tag st-${st.state}`}>{SITE_STATE_SHORT[st.state]}</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {isField ? (
          <p className="hint">
            Viendo referencia de planificación{derived.viewingSaved ? ` (${derived.viewingSaved.id})` : ""}. Campo no edita propuestas.
          </p>
        ) : ui.movingBridge ? (
          <p className="hint is-live">
            Moviendo <b>{ui.movingBridge}</b>: elige el destino en el mapa o la lista. <kbd>Esc</kbd> cancela.
          </p>
        ) : derived.budgetFull ? (
          <p className="hint">Presupuesto completo. Selecciona otro sitio para ver opciones de sustitución.</p>
        ) : (
          <p className="hint">Quedan {SCENARIO.budget - derived.usedUnits} u. Cada puente cuesta 1 u.</p>
        )}
      </section>

      <section className="rail-sec sec-versions" aria-labelledby="hVersions">
        <header className="sec-head">
          <h2 id="hVersions">Versiones guardadas</h2>
        </header>
        {derived.isGuest ? (
          <p className="empty">La copia aislada del invitado no accede a las versiones del proyecto.</p>
        ) : (
          <ul className="versions">
            {[...snapshot.saved].reverse().map((rec) => {
              const info = derived.reviewBySavedId[rec.id];
              const isOpen = derived.draft?.savedId === rec.id;
              const chip = info?.requiresReview ? (
                <span className="chip warn">Requiere revisión</span>
              ) : info?.changedAfterSave ? (
                <span className="chip pend">Revisar cambios</span>
              ) : (
                <span className="chip ok">Vigente</span>
              );
              const by = rec.author === "system" ? "Escenario" : actorDisplayName(rec.author);
              const why = info?.requiresReview
                ? `Usa ${info.invalidSites.join(", ")}, excluido en v${info.lastAffecting?.versionTo ?? derived.version} por ${actorDisplayName(
                    info.lastAffecting?.actor ?? "joel"
                  )}. Resultado guardado: ${rec.ha} ha (conservado).`
                : info?.changedAfterSave && info.lastAffecting
                  ? `${info.lastAffecting.site} cambió en v${info.lastAffecting.versionTo}.`
                  : null;

              const content = (
                <>
                  <span className="v-head">
                    <b>{rec.id}</b> {chip}
                  </span>
                  <span className="v-main">
                    {pairLabel(rec.sites)} <b className="num">{rec.ha} ha</b>
                  </span>
                  <span className="v-meta">
                    {by} · {formatTime(rec.at)} · base v{rec.baseVersion}
                    {rec.note ? ` · ${rec.note}` : ""}
                  </span>
                  {why && <span className="v-why">{why}</span>}
                </>
              );

              return (
                <li key={rec.id}>
                  {derived.canEdit ? (
                    <button
                      type="button"
                      className={`version${isOpen ? " is-open" : ""}${info?.requiresReview ? " is-review" : ""}`}
                      onClick={() => actions.openSaved(rec.id)}
                      aria-label={`Abrir ${rec.id} en borrador: ${pairLabel(rec.sites)}, ${rec.ha} ha`}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className={`version${info?.requiresReview ? " is-review" : ""}`}>{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rail-sec sec-feed" aria-labelledby="hFeed">
        <header className="sec-head">
          <h2 id="hFeed">Actividad</h2>
          <span className="meta">Historial inmutable</span>
        </header>
        {derived.isGuest ? (
          <p className="empty">Sin historial en exploración aislada.</p>
        ) : (
          <ol className="feed">
            {[...snapshot.events].reverse().map((ev) => {
              const origIndex = snapshot.events.indexOf(ev);
              const isNew =
                ui.noticeFrom !== null &&
                origIndex >= ui.noticeFrom &&
                ev.actor !== snapshot.activeUser &&
                ev.actor !== "system";
              const { body, meta } = describeEvent(ev);
              return (
                <li key={ev.id} className={`feed-item${isNew ? " is-new" : ""}`}>
                  <AvatarBadge actor={ev.actor} />
                  <div>
                    <p>{body}</p>
                    <p className="feed-meta">
                      {formatTime(ev.at)} · {meta}
                      {isNew && (
                        <>
                          {" "}
                          · <span className="new-tag">nuevo</span>
                        </>
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </aside>
  );
}
