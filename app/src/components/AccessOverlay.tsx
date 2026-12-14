import { ORG_META, PROFILES } from "../domain/scenario";
import type { ProfileId } from "../domain/types";
import type { DoselStore } from "../state/useDoselStore";

interface AccessOverlayProps {
  store: DoselStore;
}

export function AccessOverlay({ store }: AccessOverlayProps) {
  const { derived, actions } = store;
  if (derived.user) return null;

  return (
    <div className="access">
      <div className="access-card" role="dialog" aria-modal="true" aria-labelledby="accTitle">
        <div className="brand on-light">
          <svg viewBox="0 0 28 18" aria-hidden="true">
            <rect x="1" y="9" width="8" height="8" rx="1.5" />
            <rect x="19" y="9" width="8" height="8" rx="1.5" />
            <path d="M5 9 Q14 -1 23 9" fill="none" />
          </svg>
          <span>DOSEL</span>
        </div>
        <h1 id="accTitle">Acceso simulado (local)</h1>
        <p>
          Elige una cuenta ficticia para probar los roles de planificación y campo. No hay autenticación real ni servidor remoto:
          los cambios persisten únicamente en este navegador.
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
                  <svg className="chev" viewBox="0 0 6 10" aria-hidden="true">
                    <path d="M1 1l4 4-4 4" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="fine">
          {ORG_META.name} ({ORG_META.orgTag}) · {ORG_META.project} ({ORG_META.projectTag}). Las hectáreas expresan conectividad
          teórica en el modelo.
        </p>
      </div>
    </div>
  );
}
