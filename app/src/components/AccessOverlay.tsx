import { ChevronRight } from "lucide-react";
import { ORG_META, PROFILES } from "../domain/scenario";
import type { ProfileId } from "../domain/types";
import type { DoselStore } from "../state/useDoselStore";
import { DoselBrand } from "./DoselBrand";

interface AccessOverlayProps {
  store: DoselStore;
}

export function AccessOverlay({ store }: AccessOverlayProps) {
  const { derived, actions } = store;
  if (derived.user) return null;

  return (
    <div className="access">
      <div className="access-card" role="dialog" aria-modal="true" aria-labelledby="accTitle">
        <DoselBrand tone="light" />
        <h1 id="accTitle">Elige un perfil para continuar</h1>
        <p>
          Escenario de demostración local. Las cuentas son ficticias y los cambios se guardan solo en este navegador.
        </p>
        <ul className="acc-list">
          {(Object.keys(PROFILES) as ProfileId[]).map((pid) => {
            const p = PROFILES[pid];
            return (
              <li key={pid}>
                <button type="button" className="acc" onClick={() => actions.login(pid)}>
                  <span className={`avatar av-${pid}`} aria-hidden="true">
                    {p.initials}
                  </span>
                  <span>
                    <b>{p.name}</b>
                    <small>
                      {p.team} · {p.roleLabel}
                    </small>
                    <small className="can">{p.permissionsSummary}</small>
                  </span>
                  <ChevronRight size={16} className="chev" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
        <p className="fine">
          {ORG_META.project} · {ORG_META.projectTag}.
        </p>
      </div>
    </div>
  );
}
