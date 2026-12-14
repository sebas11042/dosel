import { describe, expect, it } from "vitest";
import { evaluateSelection } from "./connectivity";
import { buildBridgesGeoJSON, buildFragmentLabelsGeoJSON, buildFragmentsGeoJSON } from "./geojson";
import { createPristineStatuses, SCENARIO } from "./scenario";

describe("GeoJSON de comparación visual (puente sustituido y bosque incorporado)", () => {
  it("marca P03 como sustituido, P02 como nuevo, C como incorporado y D como saliente al comparar 59 vs 84 ha", () => {
    const eval59 = evaluateSelection(SCENARIO, ["P01", "P03"]);
    const statuses = createPristineStatuses();

    const bridges = buildBridgesGeoJSON(["P01", "P03"], statuses, null, null, ["P01", "P02"]);
    const byBridge = Object.fromEntries(bridges.features.map((f) => [f.properties.id, f.properties]));

    expect(byBridge.P01?.selected).toBe(true);
    expect(byBridge.P01?.replaced).toBe(false);
    expect(byBridge.P03?.replaced).toBe(true);
    expect(byBridge.P02?.previewed).toBe(true);

    const frags = buildFragmentsGeoJSON(eval59, null, ["P01", "P02"]);
    const byFrag = Object.fromEntries(frags.features.map((f) => [f.properties.id, f.properties]));

    expect(byFrag.C?.isPreviewJoined).toBe(true);
    expect(byFrag.D?.isPreviewLost).toBe(true);
    expect(byFrag.A?.isPreviewJoined).toBe(false);
    expect(byFrag.A?.isPreviewLost).toBe(false);
    expect(byFrag.A?.isLink).toBe(false);
    expect(byFrag.B?.isLink).toBe(true);
  });

  it("conserva el nombre de Bosque Oeste en 59 ha y destaca el puente del bosque pequeño en 84 ha y en previsualización", () => {
    const eval59 = evaluateSelection(SCENARIO, ["P01", "P03"]);
    const labels59 = Object.fromEntries(
      buildFragmentLabelsGeoJSON(eval59).features.map((f) => [f.properties.id, f.properties.title])
    );
    expect(labels59.A).toBe("Bosque Oeste\n42 ha");
    expect(labels59.B).toBe("Pequeño\n6 ha");

    const labelsPreview = Object.fromEntries(
      buildFragmentLabelsGeoJSON(eval59, ["P01", "P02"]).features.map((f) => [f.properties.id, f.properties.title])
    );
    expect(labelsPreview.A).toBe("Bosque Oeste\n42 ha");
    expect(labelsPreview.B).toBe("6 ha\nune ambos");
    expect(labelsPreview.C).toBe("Bosque Este\n36 ha");
  });
});
