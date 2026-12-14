import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, HelpCircle, History, LogOut, RefreshCw, RotateCcw, WifiOff } from "lucide-react";
import { ORG_META, PROFILES } from "../domain/scenario";
import type { ProfileId } from "../domain/types";
import type { DoselStore } from "../state/useDoselStore";
import { DoselBrand } from "./DoselBrand";

interface TopBarProps {
  store: DoselStore;
}

export function TopBar({ store }: TopBarProps) {
  const { snapshot, derived, ui, actions } = store;
  const user = derived.user;
  const unreadCount = derived.unseenEvents.length;
  const hasReview = Boolean(derived.flaggedSaved);

  return (
    <header className="topbar" id="topbar">
      <div className="topbar-left">
        <DoselBrand tone="dark" />
        <span className="topbar-sep" aria-hidden="true" />
        <div className="project-id">
          <span className="project-name">{ORG_META.project}</span>
          <span className="demo-tag" title={store.connected ? "Territorio y perfiles ficticios. Cambios compartidos en Amplify." : "Escenario guardado en este navegador"}>
            {ORG_META.projectTag}
          </span>
          {derived.isGuest && <span className="demo-tag is-guest">Solo lectura</span>}
        </div>
      </div>

      <div className="topbar-right">
        {store.connected && <button type="button" className="top-action" disabled={store.syncing}
          onClick={actions.refreshShared} aria-label="Actualizar proyecto">
          <RefreshCw size={15} aria-hidden="true" />
          <span className="top-action-label">Actualizar proyecto</span>
        </button>}
        {!derived.isGuest && (
          <button
            type="button"
            className={`top-action${hasReview || unreadCount > 0 ? " has-alert" : ""}`}
            onClick={() => actions.setHistoryOpen(true)}
            aria-label={
              unreadCount > 0
                ? `Historial (${unreadCount} cambios nuevos)`
                : hasReview
                  ? "Historial (propuesta requiere revisión)"
                  : "Abrir historial y planes guardados"
            }
          >
            <History size={15} aria-hidden="true" />
            <span className="top-action-label">Historial</span>
            {(unreadCount > 0 || hasReview) && <span className="top-dot" aria-hidden="true" />}
          </button>
        )}

        <button
          type="button"
          className="top-action"
          onClick={() => actions.setMethodologyOpen(true)}
        >
          <HelpCircle size={15} aria-hidden="true" />
          <span className="top-action-label">Cómo se calcula</span>
        </button>

        {user && (
          <DropdownMenu.Root open={ui.menuOpen} onOpenChange={actions.setMenuOpen}>
            <DropdownMenu.Trigger asChild>
              <button type="button" className="id-btn" aria-label={`Perfil activo: ${user.name}, ${user.roleLabel}`}>
                <span className={`avatar av-${user.id}`} aria-hidden="true">
                  {user.initials}
                </span>
                <span className="id-text">
                  <b>{user.name}</b>
                  <small>{user.roleLabel}</small>
                </span>
                <ChevronDown size={14} className="caret" aria-hidden="true" />
              </button>
            </DropdownMenu.Trigger>

            <DropdownMenu.Portal>
              <DropdownMenu.Content className="id-menu" align="end" sideOffset={8}>
                {!store.connected && <>
                <DropdownMenu.Label className="menu-label">Cambiar perfil (demostración local)</DropdownMenu.Label>
                <DropdownMenu.RadioGroup value={user.id} onValueChange={(v) => actions.login(v as ProfileId)}>
                  {(Object.keys(PROFILES) as ProfileId[]).map((pid) => {
                    const p = PROFILES[pid];
                    const current = p.id === user.id;
                    return (
                      <DropdownMenu.RadioItem
                        key={p.id}
                        value={p.id}
                        className={`menu-item${current ? " is-current" : ""}`}
                      >
                        <span className={`avatar av-${p.id}`} aria-hidden="true">
                          {p.initials}
                        </span>
                        <span className="menu-item-body">
                          <b>{p.name}</b>
                          <small>
                            {p.roleLabel} · {p.permissionsSummary}
                          </small>
                        </span>
                        {current && <Check size={14} className="menu-check-icon" aria-hidden="true" />}
                      </DropdownMenu.RadioItem>
                    );
                  })}
                </DropdownMenu.RadioGroup>

                <DropdownMenu.Separator className="menu-sep" />
                <DropdownMenu.Label className="menu-label">Pruebas de respaldo</DropdownMenu.Label>

                <DropdownMenu.CheckboxItem
                  className="menu-check-item"
                  checked={ui.simulateBasemapFailure}
                  onCheckedChange={actions.toggleSimulateBasemapFailure}
                >
                  <WifiOff size={14} aria-hidden="true" />
                  <span>Simular fallo de carga del mapa</span>
                  {ui.simulateBasemapFailure && <Check size={14} className="menu-check-icon" aria-hidden="true" />}
                </DropdownMenu.CheckboxItem>

                <DropdownMenu.CheckboxItem
                  className="menu-check-item"
                  checked={snapshot.failNextSave}
                  onCheckedChange={actions.toggleFailNextSave}
                >
                  <WifiOff size={14} aria-hidden="true" />
                  <span>Simular fallo al guardar plan</span>
                  {snapshot.failNextSave && <Check size={14} className="menu-check-icon" aria-hidden="true" />}
                </DropdownMenu.CheckboxItem>

                <DropdownMenu.Separator className="menu-sep" />

                <DropdownMenu.Item className="menu-item plain" onSelect={actions.resetDemo}>
                  <RotateCcw size={14} aria-hidden="true" />
                  <span>Reiniciar escenario a 59 ha</span>
                </DropdownMenu.Item>
                </>}
                <DropdownMenu.Item className="menu-item plain" onSelect={actions.logout} disabled={store.syncing}>
                  <LogOut size={14} aria-hidden="true" />
                  <span>{store.connected ? "Cerrar sesión" : "Cambiar desde pantalla de acceso"}</span>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
    </header>
  );
}
