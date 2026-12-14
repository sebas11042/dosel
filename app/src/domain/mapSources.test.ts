import { describe, expect, it } from "vitest";
import {
  attributionForMode,
  AWS_TERRARIUM_DEM_SOURCE,
  BASEMAP_MODES,
  EOX_SENTINEL2_SOURCE,
  OPENFREEMAP_POSITRON_STYLE
} from "./mapSources";

describe("Fuentes verificadas de mapa, terreno y satélite", () => {
  it("configura proveedores gratuitos sin claves API y con atribución explícita", () => {
    expect(OPENFREEMAP_POSITRON_STYLE).toBe("https://tiles.openfreemap.org/styles/positron");
    expect(AWS_TERRARIUM_DEM_SOURCE.encoding).toBe("terrarium");
    expect(EOX_SENTINEL2_SOURCE.maxzoom).toBe(13);

    for (const mode of BASEMAP_MODES) {
      expect(mode.apiKeyRequired).toBe(false);
      expect(mode.attribution.length).toBeGreaterThan(10);
      expect(attributionForMode(mode.id)).toContain("DOSEL");
    }
  });
});
