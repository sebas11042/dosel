import { evaluateSelection } from "./connectivity";
import { OPENFREEMAP_POSITRON_STYLE } from "./mapSources";
import { BRIDGE_IDS, BRIDGE_MAP, FRAGMENT_IDS, FRAGMENT_LABELS, SCENARIO } from "./scenario";
import type { BridgeId, EvaluationResult, FragmentId, SiteStatus } from "./types";

type XY = readonly [number, number];
type LngLat = [number, number];

export { OPENFREEMAP_POSITRON_STYLE };

/**
 * Geometría esquemática compartida en un plano local de 100 × 72 unidades.
 * Se proyecta a la capa GeoJSON ilustrativa sobre el Pacífico Sur de Costa Rica
 * y también a la vista de respaldo en red cuando el mapa base no carga.
 * Los polígonos son ilustrativos del escenario de demostración, no mediciones reales.
 */
export const SCHEMATIC_BOUNDS = { width: 100, height: 72 } as const;

export const SCHEMATIC_FRAGMENTS: Readonly<Record<FragmentId, { readonly points: readonly XY[]; readonly label: XY }>> = {
  A: {
    points: [[6, 9], [19, 4], [34, 6], [41, 13], [42, 22], [39, 32], [34, 42], [22, 45], [10, 41], [4, 30], [3, 18]],
    label: [22, 24]
  },
  B: {
    points: [[48.5, 13.5], [56.2, 12.5], [60.6, 17], [60.5, 24.5], [56, 28.6], [49.5, 27.6], [47.6, 21]],
    label: [54.2, 20.6]
  },
  C: {
    points: [[68, 7], [82, 5], [95, 9], [98, 22], [95, 35], [86, 44], [72, 46], [66, 40], [66, 28], [67, 16]],
    label: [82, 25]
  },
  D: {
    points: [[11, 54], [22, 53], [33, 55], [38, 60], [34, 66], [22, 67], [13, 65], [10, 60]],
    label: [23, 60]
  },
  E: {
    points: [[51, 56], [58, 54], [63, 57], [63, 63], [58, 67], [52, 66], [49, 61]],
    label: [56, 61]
  }
};

export const SCHEMATIC_ANCHORS: Readonly<Record<BridgeId, readonly [XY, XY]>> = {
  P01: [[40.2, 20], [49.0, 20.4]],
  P02: [[59.2, 20], [67.4, 20.8]],
  P03: [[22, 43.4], [22.5, 54.4]],
  P04: [[36.8, 60], [50.4, 61]],
  P05: [[70, 42.4], [60.6, 56.8]]
};

export const SCHEMATIC_ROADS: readonly { readonly id: string; readonly label: string; readonly points: readonly XY[] }[] = [
  { id: "C1", label: "Corredor vial ilustrativo", points: [[45, 0], [44.8, 22], [45.2, 44], [44.8, 72]] },
  { id: "C2", label: "Camino secundario", points: [[63, 0], [63.3, 24], [63, 49.6]] },
  { id: "C3", label: "Trocha transversal", points: [[0, 49.6], [34, 49.2], [65, 50], [100, 50.2]] }
];

/**
 * Encuadre geográfico en el interior de la Península de Osa (Pacífico Sur de Costa Rica).
 * Permite apreciar el relieve costero y los valles en la vista Terreno y el dosel real en Satélite.
 */
export const COSTA_RICA_VIEW = {
  center: [-83.525, 8.695] as LngLat,
  zoom: 12.65,
  minZoom: 7.5,
  maxZoom: 15.2,
  pitch: 0,
  bearing: 0,
  bounds: [
    [-83.562, 8.668],
    [-83.488, 8.722]
  ] as [LngLat, LngLat]
} as const;

export const BASEMAP_ATTRIBUTION = "Capa DOSEL ficticia";

function smoothClosed(points: readonly XY[], steps: number): XY[] {
  const out: XY[] = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n]!;
    const p1 = points[i]!;
    const p2 = points[(i + 1) % n]!;
    const p3 = points[(i + 2) % n]!;
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

export function schematicToLngLat(point: XY): LngLat {
  const lngMin = -83.553;
  const lngMax = -83.497;
  const latMin = 8.675;
  const latMax = 8.715;
  const nx = point[0] / SCHEMATIC_BOUNDS.width;
  const ny = point[1] / SCHEMATIC_BOUNDS.height;
  return [
    Number((lngMin + nx * (lngMax - lngMin)).toFixed(6)),
    Number((latMax - ny * (latMax - latMin)).toFixed(6))
  ];
}

export function bridgeMidpointLngLat(id: BridgeId): LngLat {
  const [a, b] = SCHEMATIC_ANCHORS[id];
  return schematicToLngLat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
}

export function fragmentLabelLngLat(id: FragmentId): LngLat {
  return schematicToLngLat(SCHEMATIC_FRAGMENTS[id].label);
}

export interface FragmentGeoProperties {
  id: FragmentId;
  ha: number;
  roleState: "block" | "group" | "iso";
  isLink: boolean;
  isEndpoint: boolean;
  isPreviewJoined: boolean;
  heightMeters: number;
  simulated: true;
}

export interface BridgeGeoProperties {
  id: BridgeId;
  from: FragmentId;
  to: FragmentId;
  cost: number;
  selected: boolean;
  previewed: boolean;
  fieldState: SiteStatus["state"];
  focused: boolean;
  moving: boolean;
  simulated: true;
}

export function buildFragmentsGeoJSON(
  evaluation: EvaluationResult,
  activeBridge: BridgeId | null,
  previewSelection?: readonly BridgeId[] | null
): GeoJSON.FeatureCollection<GeoJSON.Polygon, FragmentGeoProperties> {
  const endpoints = new Set<FragmentId>(activeBridge ? BRIDGE_MAP[activeBridge].nodes : []);
  const links = new Set<FragmentId>(evaluation.largest.nodes.length > 2 ? evaluation.largest.links : []);
  const previewEval = previewSelection ? evaluateSelection(SCENARIO, previewSelection) : null;
  const previewJoined = new Set<FragmentId>(
    previewEval
      ? previewEval.largest.nodes.filter((n) => !evaluation.largest.nodes.includes(n))
      : []
  );

  return {
    type: "FeatureCollection",
    features: FRAGMENT_IDS.map((id) => {
      const compIdx = evaluation.componentOf[id];
      const comp = evaluation.components[compIdx];
      const roleState: "block" | "group" | "iso" =
        compIdx === 0 ? "block" : comp && comp.nodes.length > 1 ? "group" : "iso";
      const isLink = links.has(id);
      const ring = smoothClosed(SCHEMATIC_FRAGMENTS[id].points, 5).map(schematicToLngLat);
      if (ring[0]) ring.push(ring[0]);
      const ha = SCENARIO.patchesHa[id];
      return {
        type: "Feature",
        id,
        geometry: {
          type: "Polygon",
          coordinates: [ring]
        },
        properties: {
          id,
          ha,
          roleState,
          isLink,
          isEndpoint: endpoints.has(id),
          isPreviewJoined: previewJoined.has(id),
          heightMeters: roleState === "block" ? 42 : roleState === "group" ? 26 : 14,
          simulated: true
        }
      };
    })
  };
}

export function buildFragmentLabelsGeoJSON(
  evaluation: EvaluationResult
): GeoJSON.FeatureCollection<GeoJSON.Point, { id: FragmentId; title: string; roleState: "block" | "group" | "iso"; isLink: boolean }> {
  const links = new Set<FragmentId>(evaluation.largest.nodes.length > 2 ? evaluation.largest.links : []);
  return {
    type: "FeatureCollection",
    features: FRAGMENT_IDS.map((id) => {
      const compIdx = evaluation.componentOf[id];
      const comp = evaluation.components[compIdx];
      const roleState: "block" | "group" | "iso" =
        compIdx === 0 ? "block" : comp && comp.nodes.length > 1 ? "group" : "iso";
      const isLink = links.has(id);
      const ha = SCENARIO.patchesHa[id];
      const meta = FRAGMENT_LABELS[id];
      const title = isLink
        ? `${meta.short} · ${ha} ha\nune ambos`
        : `${meta.name}\n${ha} ha`;
      return {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: fragmentLabelLngLat(id)
        },
        properties: {
          id,
          title,
          roleState,
          isLink
        }
      };
    })
  };
}

export function buildBridgesGeoJSON(
  selection: readonly BridgeId[],
  statuses: Readonly<Record<BridgeId, SiteStatus>>,
  activeBridge: BridgeId | null,
  movingBridge: BridgeId | null,
  previewSelection?: readonly BridgeId[] | null
): GeoJSON.FeatureCollection<GeoJSON.LineString, BridgeGeoProperties> {
  const previewSet = new Set<BridgeId>(previewSelection ?? []);
  return {
    type: "FeatureCollection",
    features: BRIDGE_IDS.map((id) => {
      const bridge = BRIDGE_MAP[id];
      const [start, end] = SCHEMATIC_ANCHORS[id];
      const selected = selection.includes(id);
      return {
        type: "Feature",
        id,
        geometry: {
          type: "LineString",
          coordinates: [schematicToLngLat(start), schematicToLngLat(end)]
        },
        properties: {
          id,
          from: bridge.nodes[0],
          to: bridge.nodes[1],
          cost: bridge.cost,
          selected,
          previewed: previewSet.has(id) && !selected,
          fieldState: statuses[id].state,
          focused: activeBridge === id,
          moving: movingBridge === id,
          simulated: true
        }
      };
    })
  };
}

export function buildEndpointsGeoJSON(
  selection: readonly BridgeId[],
  activeBridge: BridgeId | null,
  previewSelection?: readonly BridgeId[] | null
): GeoJSON.FeatureCollection<GeoJSON.Point, { bridgeId: BridgeId; selected: boolean; focused: boolean }> {
  const previewSet = new Set<BridgeId>(previewSelection ?? []);
  const features: GeoJSON.Feature<GeoJSON.Point, { bridgeId: BridgeId; selected: boolean; focused: boolean }>[] = [];
  for (const id of BRIDGE_IDS) {
    const [a, b] = SCHEMATIC_ANCHORS[id];
    const selected = selection.includes(id) || previewSet.has(id);
    const focused = activeBridge === id;
    for (const pt of [a, b]) {
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: schematicToLngLat(pt) },
        properties: { bridgeId: id, selected, focused }
      });
    }
  }
  return { type: "FeatureCollection", features };
}

export function smoothSchematicPath(points: readonly XY[]): string {
  const smoothed = smoothClosed(points, 4);
  if (smoothed.length === 0) return "";
  return "M" + smoothed.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + "Z";
}
