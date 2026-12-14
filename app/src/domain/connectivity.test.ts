import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  availableSitesCount,
  bestValidCombination,
  enumerateCombinations,
  evaluateSelection,
  explainEvaluation,
  swapOptions
} from "./connectivity";
import { SCENARIO } from "./scenario";

describe("Motor puro de conectividad DOSEL", () => {
  it("coincide literalmente con estudio/escenario.json", () => {
    const scenarioPath = path.resolve(process.cwd(), "../estudio/escenario.json");
    if (fs.existsSync(scenarioPath)) {
      const disk = JSON.parse(fs.readFileSync(scenarioPath, "utf8"));
      expect(SCENARIO).toEqual(disk);
    }
    const totalHa = Object.values(SCENARIO.patchesHa).reduce((sum, v) => sum + v, 0);
    expect(totalHa).toBe(100);
  });

  it("calcula correctamente la línea base (42 ha), sitios individuales y plan inicial (59 ha)", () => {
    expect(evaluateSelection(SCENARIO, []).largest.ha).toBe(42);
    expect(evaluateSelection(SCENARIO, ["P01"]).largest.ha).toBe(48);
    expect(evaluateSelection(SCENARIO, ["P02"]).largest.ha).toBe(42);
    expect(evaluateSelection(SCENARIO, ["P03"]).largest.ha).toBe(53);
    expect(evaluateSelection(SCENARIO, ["P04"]).largest.ha).toBe(42);
    expect(evaluateSelection(SCENARIO, ["P05"]).largest.ha).toBe(42);

    const initial = evaluateSelection(SCENARIO, SCENARIO.initial);
    expect(initial.largest.ha).toBe(59);
    expect(initial.largest.nodes).toEqual(["A", "B", "D"]);
    expect(initial.outside).toEqual(["C", "E"]);
  });

  it("enumera las 10 combinaciones y ordena exactamente 84..42 ha", () => {
    const all = enumerateCombinations(SCENARIO);
    expect(all).toHaveLength(10);
    expect(all.map((c) => c.ha)).toEqual([84, 59, 58, 53, 53, 52, 48, 48, 47, 42]);
    expect(all[0]?.sites).toEqual(["P01", "P02"]);
    expect(all[0]?.result.largest.order).toEqual(["A", "B", "C"]);
    expect(all[0]?.result.largest.links).toEqual(["B"]);

    const explanation = explainEvaluation(SCENARIO, all[0]!.result);
    expect(explanation.linkNote).toContain("bosque pequeño");
    expect(explanation.linkNote).toContain("6 ha");
    expect(explanation.linkNote).toContain("42 ha");
    expect(explanation.linkNote).toContain("36 ha");
  });

  it("al excluir P02 deja 6 combinaciones válidas y mejor de 59 ha", () => {
    const after = enumerateCombinations(SCENARIO, { excluded: ["P02"] });
    const valid = after.filter((c) => c.valid);
    expect(valid).toHaveLength(6);
    const best = bestValidCombination(after);
    expect(best?.ha).toBe(59);
    expect(best?.sites).toEqual(["P01", "P03"]);
  });

  it("maneja múltiples exclusiones y el caso con menos de dos sitios disponibles", () => {
    const oneLeft = enumerateCombinations(SCENARIO, { excluded: ["P02", "P03", "P04", "P05"] });
    expect(availableSitesCount(SCENARIO, ["P02", "P03", "P04", "P05"])).toBe(1);
    expect(oneLeft.filter((c) => c.valid)).toHaveLength(0);
    expect(bestValidCombination(oneLeft)).toBeNull();

    const zeroLeft = enumerateCombinations(SCENARIO, { excluded: ["P01", "P02", "P03", "P04", "P05"] });
    expect(availableSitesCount(SCENARIO, ["P01", "P02", "P03", "P04", "P05"])).toBe(0);
    expect(bestValidCombination(zeroLeft)).toBeNull();
  });

  it("calcula opciones de sustitución desde el plan inicial hacia P02", () => {
    const swaps = swapOptions(SCENARIO, ["P01", "P03"], "P02");
    expect(swaps[0]).toEqual({ out: "P03", sites: ["P01", "P02"], ha: 84 });
    expect(swaps[1]?.ha).toBe(53);
  });
});
