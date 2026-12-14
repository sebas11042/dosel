import { useEffect, useRef } from "react";
import { ORG_META, PROFILES } from "../domain/scenario";
import type { ProfileId } from "../domain/types";
import type { DoselStore } from "../state/useDoselStore";

interface TopBarProps {
  store: DoselStore;
}

export function TopBar({ store }: TopBarProps) {
  const { snapshot, derived, ui, actions } = store;
  const user = derived.user;
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ui.menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuHostRef.current && !menuHostRef.current.contains(e.target as Node)) {
        actions.setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        actions.setMenuOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [ui.menuOpen, actions]);

  return (
    <header className="topbar" id="topbar">
      <div className="brand">
        <svg viewBox="0 0 28 18" aria-hidden="true">
          <rect x="1" y="9" width="8" height="8" rx="1.5" />
          <rect x="19" y="9" width="8" height="8" rx="1.5" />
          <path d="M5 9 Q14 -1 23 9" fill="none" />
        </svg>
        <span>DOSEL</span>
      </div>

      <nav className="crumbs" aria-label="Contexto del proyecto">
        <span className="crumb-org">
          {ORG_META.name} <em>{ORG_META.orgTag}</em>
        </span>
        <span className="sep" aria-hidden="true">
          /
        </span>
        <span className="crumb-project">{ORG_META.project}</span>
        <span className="ver-chip" title="Versión de disponibilidad de sitios">
          Disponibilidad <b>v{derived.version}</b>
        </span>
        {derived.isGuest && <span className="ver-chip is-guest">Copia aislada</span>}
      </nav>

      <span
        className="synthetic"
        title="Perfiles simulados y persistencia local en este navegador. Las hectáreas representan conectividad teórica del modelo."
      >
        Datos ficticios · persistencia local
      </span>

      {user && (
        <div className="identity" ref={menuHostRef}>
          <button
            ref={btnRef}
            type="button"
            className="id-btn"
            aria-haspopup="true"
            aria-expanded={ui.menuOpen}
            aria-controls="idMenu"
            onClick={() => actions.setMenuOpen(!ui.menuOpen)}
          >
            <span className={`avatar av-${user.id}`} aria-hidden="true">
              {user.initials}
            </span>
            <span className="id-text">
              <b>{user.name}</b>
              <small>{user.roleLabel}</small>
            </span>
            <svg className="caret" viewBox="0 0 10 6" aria-hidden="true">
              <path d="M1 1l4 4 4-4" />
            </svg>
          </button>

          {ui.menuOpen && (
            <div className="id-menu" id="idMenu" role="menu">
              <p className="menu-label">Cambiar perfil · demostración local</p>
              {(Object.keys(PROFILES) as ProfileId[]).map((pid) => {
                const p = PROFILES[pid];
                const isCurrent = p.id === user.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isCurrent}
                    className={`menu-item${isCurrent ? " is-current" : ""}`}
                    onClick={() => actions.login(p.id)}
                  >
                    <span className={`avatar av-${p.id}`} aria-hidden="true">
                      {p.initials}
                    </span>
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {p.roleLabel} · {p.permissionsSummary}
                      </small>
                    </span>
                  </button>
                );
              })}

              <div className="menu-sep" />
              <p className="menu-label">Pruebas de resiliencia</p>

              <label className="menu-check">
                <input type="checkbox" checked={snapshot.failNextSave} onChange={actions.toggleFailNextSave} />
                Simular fallo de red en próximo guardado
              </label>

              <label className="menu-check">
                <input
                  type="checkbox"
                  checked={ui.simulateBasemapFailure}
                  onChange={actions.toggleSimulateBasemapFailure}
                />
                Simular fallo de carga del mapa base
              </label>

              <div className="menu-sep" />

              <button type="button" className="menu-item plain" onClick={actions.resetDemo}>
                Reiniciar escenario a v1
              </button>
              <button type="button" className="menu-item plain" onClick={actions.logout}>
                Cerrar sesión simulada
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
