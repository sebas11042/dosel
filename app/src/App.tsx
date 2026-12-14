import { useEffect } from "react";
import { AccessOverlay } from "./components/AccessOverlay";
import { ConfirmInspectionModal } from "./components/ConfirmInspectionModal";
import { DecisionPanel } from "./components/DecisionPanel";
import { FieldInspectionPanel } from "./components/FieldInspectionPanel";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { MethodologyDialog } from "./components/MethodologyDialog";
import { TerritoryMap } from "./components/TerritoryMap";
import { ToastBar } from "./components/ToastBar";
import { TopBar } from "./components/TopBar";
import type { ConnectedProject } from "./state/useDoselStore";
import { useDoselStore } from "./state/useDoselStore";

export function App({ connected }: { connected?: ConnectedProject } = {}) {
  const store = useDoselStore(undefined, connected);
  const { derived, ui, actions } = store;

  useEffect(() => {
    document.body.dataset.role = derived.role ?? "none";
    document.body.classList.toggle("is-locked", !derived.user);
  }, [derived.role, derived.user]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (ui.movingBridge) actions.setMovingBridge(null);
        else if (ui.previewSites) actions.setPreviewSites(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [ui.movingBridge, ui.previewSites, actions]);

  return (
    <>
      <a className="skip" href="#visor">
        Saltar al mapa
      </a>
      <TopBar store={store} />

      <main className="workspace" id="workspace">
        <section className="map-stage" aria-label="Mapa de conectividad arbórea">
          <TerritoryMap store={store} />
        </section>

        {derived.role === "field" ? <FieldInspectionPanel store={store} /> : <DecisionPanel store={store} />}
      </main>

      <ToastBar store={store} />
      <ConfirmInspectionModal store={store} />
      <HistoryDrawer store={store} />
      <MethodologyDialog store={store} />
      <AccessOverlay store={store} />
    </>
  );
}
