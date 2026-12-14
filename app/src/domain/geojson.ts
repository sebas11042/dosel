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
    points: [[4.5, 9], [17.5, 4], [32.5, 6], [39.5, 13], [40.5, 22], [37.5, 32], [32.5, 42], [20.5, 45], [8.5, 41], [2.5, 30], [1.5, 18]],
    label: [21, 24]
  },
  B: {
    points: [[48.5, 13.5], [56.2, 12.5], [60.8, 17], [60.6, 25.5], [56, 29.8], [49.4, 28.8], [47.4, 21.5]],
    label: [54.2, 24.4]
  },
  C: {
    points: [[69.5, 7], [83.5, 5], [96.5, 9], [99.5, 22], [96.5, 35], [87.5, 44], [73.5, 46], [67.5, 40], [67.5, 28], [68.5, 16]],
    label: [83.5, 25]
  },
  D: {
    points: [[10, 54], [21, 53], [32, 55], [37, 60], [33, 66], [21, 67], [12, 65], [9, 60]],
    label: [22, 60]
  },
  E: {
    points: [[51, 56], [58, 54], [63, 57], [63, 63], [58, 67], [52, 66], [49, 61]],
    label: [56, 61]
  }
};

export const SCHEMATIC_ANCHORS: Readonly<Record<BridgeId, readonly [XY, XY]>> = {
  P01: [[38.8, 17.6], [48.8, 17.8]],
  P02: [[59.4, 17.8], [68.8, 18.2]],
  P03: [[21, 43.4], [21.5, 54.4]],
  P04: [[35.8, 60], [50.4, 61]],
  P05: [[71.4, 42.4], [60.6, 56.8]]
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
  isPreviewLost: boolean;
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
  replaced: boolean;
  fieldState: SiteStatus["state"];
  focused: boolean;
  moving: boolean;
  simulated: true;
}

function isSmallConnectorPatch(evaluation: EvaluationResult, id: FragmentId): boolean {
  if (evaluation.largest.nodes.length <= 2 || !evaluation.largest.links.includes(id)) {
    return false;
  }
  const ha = SCENARIO.patchesHa[id];
  return evaluation.largest.nodes.every((other) => other === id || SCENARIO.patchesHa[other] > ha);
}

export function buildFragmentsGeoJSON(
  evaluation: EvaluationResult,
  activeBridge: BridgeId | null,
  previewSelection?: readonly BridgeId[] | null
): GeoJSON.FeatureCollection<GeoJSON.Polygon, FragmentGeoProperties> {
  const endpoints = new Set<FragmentId>(activeBridge ? BRIDGE_MAP[activeBridge].nodes : []);
  const previewEval = previewSelection ? evaluateSelection(SCENARIO, previewSelection) : null;
  const previewJoined = new Set<FragmentId>(
    previewEval
      ? previewEval.largest.nodes.filter((n) => !evaluation.largest.nodes.includes(n))
      : []
  );
  const previewLost = new Set<FragmentId>(
    previewEval
      ? evaluation.largest.nodes.filter((n) => !previewEval.largest.nodes.includes(n))
      : []
  );

  return {
    type: "FeatureCollection",
    features: FRAGMENT_IDS.map((id) => {
      const compIdx = evaluation.componentOf[id];
      const comp = evaluation.components[compIdx];
      const roleState: "block" | "group" | "iso" =
        compIdx === 0 ? "block" : comp && comp.nodes.length > 1 ? "group" : "iso";
      const isLink = isSmallConnectorPatch(evaluation, id) || Boolean(previewEval && isSmallConnectorPatch(previewEval, id));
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
          isPreviewLost: previewLost.has(id),
          heightMeters: roleState === "block" ? 42 : roleState === "group" ? 26 : 14,
          simulated: true
        }
      };
    })
  };
}

export function buildFragmentLabelsGeoJSON(
  evaluation: EvaluationResult,
  previewSelection?: readonly BridgeId[] | null
): GeoJSON.FeatureCollection<GeoJSON.Point, { id: FragmentId; title: string; roleState: "block" | "group" | "iso"; isLink: boolean }> {
  const previewEval = previewSelection ? evaluateSelection(SCENARIO, previewSelection) : null;
  return {
    type: "FeatureCollection",
    features: FRAGMENT_IDS.map((id) => {
      const compIdx = evaluation.componentOf[id];
      const comp = evaluation.components[compIdx];
      const roleState: "block" | "group" | "iso" =
        compIdx === 0 ? "block" : comp && comp.nodes.length > 1 ? "group" : "iso";
      const isLink = isSmallConnectorPatch(evaluation, id) || Boolean(previewEval && isSmallConnectorPatch(previewEval, id));
      const ha = SCENARIO.patchesHa[id];
      const meta = FRAGMENT_LABELS[id];
      const title = isLink
        ? `${ha} ha\nune ambos`
        : id === "B"
          ? `Pequeño\n${ha} ha`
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
  const hasPreview = Boolean(previewSelection && previewSelection.length > 0);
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
          previewed: hasPreview && previewSet.has(id) && !selected,
          replaced: hasPreview && selected && !previewSet.has(id),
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
