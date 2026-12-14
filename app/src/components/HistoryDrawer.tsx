import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, CheckCircle2, Clock, X } from "lucide-react";
import { BRIDGE_LABELS, PROFILES, SCENARIO, SITE_STATE_SHORT } from "../domain/scenario";
import type { ActivityEvent, ProfileId } from "../domain/types";
import {
  actorDisplayName,
  formatDateISO,
  formatTime,
  pairHumanLabel,
  pairLabel,
  type DoselStore
} from "../state/useDoselStore";

interface HistoryDrawerProps {
  store: DoselStore;
}

function ActorAvatar({ actor }: { actor: ProfileId | "system" }) {
  if (actor === "system") {
    return (
      <span className="avatar av-system sm" aria-hidden="true">
        ·
      </span>
    );
  }
  return (
    <span className={`avatar av-${actor} sm`} aria-hidden="true">
      {PROFILES[actor].initials}
    </span>
  );
}

export function HistoryDrawer({ store }: HistoryDrawerProps) {
  const { snapshot, derived, ui, actions } = store;
  const [showVersions, setShowVersions] = useState(false);
  const newest = [...snapshot.saved].reverse();
  const latestByPair = new Map<string, string>();
  for (const plan of newest) if (!latestByPair.has([...plan.sites].sort().join(","))) {
    latestByPair.set([...plan.sites].sort().join(","), plan.id);
  }
  const isOlder = (plan: (typeof newest)[number]) =>
    latestByPair.get([...plan.sites].sort().join(",")) !== plan.id;
  const olderCount = newest.filter(isOlder).length;

  const describeEvent = (ev: ActivityEvent): { body: string; meta: string } => {
    if (ev.type === "seed") {
      return {
        body: `Escenario de demostración cargado con plan inicial de ${SCENARIO.expected.initialHa} ha.`,
        meta: `Disponibilidad v${ev.version} · ${pairLabel(SCENARIO.initial)}`
      };
    }
    if (ev.type === "save") {
      return {
        body: `${actorDisplayName(ev.actor)} guardó un plan de ${ev.ha} ha (${pairHumanLabel(ev.sites)}).`,
        meta: `${ev.saved} · ${pairLabel(ev.sites)} · base v${ev.version}`
      };
    }
    if (ev.type === "inspection") {
      const place = `${BRIDGE_LABELS[ev.site].name} (${ev.site})`;
      const verb =
        ev.to.state === "excluded"
          ? `marcó ${place} como no disponible`
          : ev.from.state === "excluded"
            ? `volvió a habilitar ${place}`
            : `registró ${place} como ${SITE_STATE_SHORT[ev.to.state].toLowerCase()}`;
      return {
        body: `${actorDisplayName(ev.actor)} ${verb}${ev.to.reason ? ` — «${ev.to.reason}»` : ""}.`,
        meta: `v${ev.versionFrom} → v${ev.versionTo}${ev.to.date ? ` · visita ${formatDateISO(ev.to.date)}` : ""}`
      };
    }
    return {
      body: `${actorDisplayName(ev.actor)} deshizo su último registro en ${BRIDGE_LABELS[ev.site].name} (${ev.site}).`,
      meta: `v${ev.versionFrom} → v${ev.versionTo}`
    };
  };

  return (
    <Dialog.Root open={ui.historyOpen} onOpenChange={actions.setHistoryOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="dlg-overlay" />
        <Dialog.Content className="drawer-content" aria-describedby="histDesc">
          <header className="dlg-head">
            <div>
              <p className="eyebrow">{store.connected ? "Proyecto compartido" : "Historial del escenario"}</p>
              <Dialog.Title className="dlg-title">Historial y planes guardados</Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="icon-close" aria-label="Cerrar historial">
                <X size={18} />
              </button>
            </Dialog.Close>
          </header>

          <p id="histDesc" className="drawer-sub">
            Los planes guardados se conservan aunque cambie la disponibilidad en campo. Disponibilidad actual: <b>v{derived.version}</b>.
          </p>

          <div className="drawer-body">
            <section className="drawer-sec" aria-labelledby="hSavedPlans">
              <h3 id="hSavedPlans">Planes guardados</h3>
              <ul className="versions">
                {newest.filter((plan) => showVersions || !isOlder(plan)).map((rec) => {
                  const older = isOlder(rec);
                  const info = derived.reviewBySavedId[rec.id];
                  const isOpen = derived.draft?.savedId === rec.id;
                  const by = rec.author === "system" ? "Plan inicial" : actorDisplayName(rec.author);
                  const why = older ? "Mismos cruces que una versión más reciente. Este guardado permanece en el historial." : info?.requiresReview
                    ? `Usa ${info.invalidSites.map((s) => `${BRIDGE_LABELS[s].name} (${s})`).join(", ")}, descartado por ${actorDisplayName(
                        info.lastAffecting?.actor ?? "joel"
                      )}${info.lastAffecting?.to.reason ? `: «${info.lastAffecting.to.reason}»` : ""}. Se conserva el resultado guardado (${rec.ha} ha).`
                    : info?.changedAfterSave && info.lastAffecting
                      ? `${BRIDGE_LABELS[info.lastAffecting.site].name} cambió desde que se guardó. El plan se puede usar hoy.`
                      : null;

                  const content = (
                    <>
                      <span className="v-head">
                        <span className="v-title">
                          <b className="num">{rec.ha} ha</b>
                          <span className="code">{rec.id}</span>
                        </span>
                        {older ? <span className="chip pend">Versión anterior</span> : info?.requiresReview ? (
                          <span className="chip warn">
                            <AlertTriangle size={12} aria-hidden="true" />
                            Requiere revisión
                          </span>
                        ) : info?.changedAfterSave ? (
                          <span className="chip pend">
                            <Clock size={12} aria-hidden="true" />
                            Disponible hoy
                          </span>
                        ) : (
                          <span className="chip ok">
                            <CheckCircle2 size={12} aria-hidden="true" />
                            Vigente
                          </span>
                        )}
                      </span>
                      <span className="v-places">{pairHumanLabel(rec.sites)}</span>
                      <span className="v-meta">
                        {by} · {formatTime(rec.at)} · {pairLabel(rec.sites)} · base v{rec.baseVersion}
                      </span>
                      {why && <span className="v-why">{why}</span>}
                    </>
                  );

                  return (
                    <li key={rec.id}>
                      {derived.canEdit ? (
                        <button
                          type="button"
                          className={`version${isOpen ? " is-open" : ""}${!older && info?.requiresReview ? " is-review" : ""}`}
                          onClick={() => {
                            actions.openSaved(rec.id);
                            actions.setHistoryOpen(false);
                          }}
                        >
                          {content}
                        </button>
                      ) : (
                        <div className={`version${!older && info?.requiresReview ? " is-review" : ""}`}>{content}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {olderCount > 0 && <button type="button" className="btn sm" onClick={() => setShowVersions(!showVersions)}>
                {showVersions ? "Ocultar versiones anteriores" : "Ver versiones anteriores (" + olderCount + ")"}
              </button>}
            </section>

            <section className="drawer-sec" aria-labelledby="hActivityLog">
              <h3 id="hActivityLog">Registro de cambios</h3>
              <ol className="feed">
                {[...snapshot.events].reverse().map((ev) => {
                  const { body, meta } = describeEvent(ev);
                  return (
                    <li key={ev.id} className="feed-item">
                      <ActorAvatar actor={ev.actor} />
                      <div>
                        <p>{body}</p>
                        <p className="feed-meta">
                          {formatTime(ev.at)} · {meta}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
