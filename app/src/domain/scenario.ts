import type { BridgeId, FragmentId, ProfileId, ProfileSpec, ScenarioSpec, SiteInspectionState, SiteStatus } from "./types";

/**
 * Copia literal del escenario sintético definido en `estudio/escenario.json`.
 * La prueba unitaria `connectivity.test.ts` verifica que no exista divergencia.
 */
export const SCENARIO: ScenarioSpec = {
  synthetic: true,
  id: "pacifico-sur-01",
  version: 1,
  budget: 2,
  patchesHa: {
    A: 42,
    B: 6,
    C: 36,
    D: 11,
    E: 5
  },
  bridges: [
    { id: "P01", nodes: ["A", "B"], cost: 1 },
    { id: "P02", nodes: ["B", "C"], cost: 1 },
    { id: "P03", nodes: ["A", "D"], cost: 1 },
    { id: "P04", nodes: ["D", "E"], cost: 1 },
    { id: "P05", nodes: ["C", "E"], cost: 1 }
  ],
  profiles: [
    { name: "Ana Vargas", role: "planner" },
    { name: "Joel Solís", role: "field" }
  ],
  initial: ["P01", "P03"],
  incident: {
    site: "P02",
    reason: "Sin punto de apoyo confirmado",
    excluded: true
  },
  expected: {
    baselineHa: 42,
    initialHa: 59,
    pairs: 10,
    best: ["P01", "P02"],
    bestHa: 84,
    afterExclusion: {
      pairs: 6,
      bestHa: 59
    }
  }
};

export const FRAGMENT_IDS: readonly FragmentId[] = ["A", "B", "C", "D", "E"];
export const BRIDGE_IDS: readonly BridgeId[] = ["P01", "P02", "P03", "P04", "P05"];

export const BRIDGE_MAP = Object.fromEntries(
  SCENARIO.bridges.map((bridge) => [bridge.id, bridge])
) as Readonly<Record<BridgeId, (typeof SCENARIO.bridges)[number]>>;

export const ORG_META = {
  name: "Red Dosel Sur",
  orgTag: "organización ficticia",
  project: "Pacífico Sur 01",
  projectTag: "escenario sintético",
  region: "Pacífico Sur de Costa Rica (Península de Osa · contexto ilustrativo)"
} as const;

export const PROFILES: Readonly<Record<ProfileId, ProfileSpec>> = {
  ana: {
    id: "ana",
    name: "Ana Vargas",
    initials: "AV",
    role: "planner",
    roleLabel: "Planificación",
    team: "Equipo de planificación",
    permissionsSummary: "Compara combinaciones, edita su borrador y guarda versiones."
  },
  joel: {
    id: "joel",
    name: "Joel Solís",
    initials: "JS",
    role: "field",
    roleLabel: "Campo",
    team: "Equipo de campo",
    permissionsSummary: "Inspecciona sitios, registra inviabilidad con motivo o los reabre."
  },
  guest: {
    id: "guest",
    name: "Invitado",
    initials: "IN",
    role: "guest",
    roleLabel: "Exploración",
    team: "Sin equipo",
    permissionsSummary: "Explora una copia aislada del caso sintético. Sin guardado."
  }
};

export const INSPECTION_REASONS: readonly string[] = [
  "Sin punto de apoyo confirmado",
  "Árboles de anclaje con daño visible",
  "Permiso de paso pendiente",
  "Acceso al sitio no verificado"
];

export const SITE_STATE_SHORT: Readonly<Record<SiteInspectionState, string>> = {
  none: "Sin inspección",
  viable: "Viable",
  inconclusive: "Inconclusa",
  excluded: "Inviable"
};

export const SITE_STATE_LONG: Readonly<Record<SiteInspectionState, string>> = {
  none: "Sin inspección",
  viable: "Viable según inspección",
  inconclusive: "Inspección inconclusa · evidencia pendiente",
  excluded: "Inviable · excluido de las combinaciones"
};

export function createPristineStatuses(): Record<BridgeId, SiteStatus> {
  return {
    P01: { state: "none" },
    P02: { state: "none" },
    P03: { state: "none" },
    P04: { state: "none" },
    P05: { state: "none" }
  };
}
