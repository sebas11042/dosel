import { useEffect } from "react";
import { AccessOverlay } from "./components/AccessOverlay";
import { ComparisonStrip } from "./components/ComparisonStrip";
import { ConfirmInspectionModal } from "./components/ConfirmInspectionModal";
import { DecisionPanel } from "./components/DecisionPanel";
import { FieldInspectionPanel } from "./components/FieldInspectionPanel";
import { LeftRail } from "./components/LeftRail";
import { TerritoryMap } from "./components/TerritoryMap";
import { ToastBar } from "./components/ToastBar";
import { TopBar } from "./components/TopBar";
import { useDoselStore } from "./state/useDoselStore";

export function App() {
  const store = useDoselStore();
  const { derived, ui, actions } = store;

  useEffect(() => {
    document.body.dataset.role = derived.role ?? "none";
    document.body.classList.toggle("is-locked", !derived.user);
  }, [derived.role, derived.user]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ui.movingBridge) {
        actions.setMovingBridge(null);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [ui.movingBridge, actions]);

  return (
    <>
      <a className="skip" href="#visor">
        Saltar al visor territorial
      </a>
      <TopBar store={store} />

      <main className="bench" id="bench">
        <LeftRail store={store} />

        <section className="stage" aria-label="Mapa territorial y comparación de combinaciones">
          <TerritoryMap store={store} />
          <ComparisonStrip store={store} />
        </section>

        {derived.role === "field" ? <FieldInspectionPanel store={store} /> : <DecisionPanel store={store} />}
      </main>

      <ToastBar store={store} />
      <ConfirmInspectionModal store={store} />
      <AccessOverlay store={store} />
    </>
  );
}
