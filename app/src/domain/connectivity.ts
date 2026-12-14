import { BRIDGE_LABELS, FRAGMENT_LABELS } from "./scenario";
import type {
  BridgeId,
  BridgeSpec,
  CombinationEntry,
  ConnectedComponent,
  EvaluationResult,
  FragmentId,
  ScenarioSpec,
  SwapOption
} from "./types";

function bridgeIndex(scenario: ScenarioSpec): Record<BridgeId, BridgeSpec> {
  return Object.fromEntries(scenario.bridges.map((b) => [b.id, b])) as Record<BridgeId, BridgeSpec>;
}

function compareNodes(a: readonly FragmentId[], b: readonly FragmentId[]): number {
  return a.join("").localeCompare(b.join(""));
}

/**
 * Orden de lectura lineal de un componente desde un extremo (grado 1)
 * siguiendo las aristas activas. Hace explícito qué fragmento enlaza a otros dos.
 */
export function chainOrder(
  nodes: readonly FragmentId[],
  edges: readonly (readonly [FragmentId, FragmentId, BridgeId])[]
): FragmentId[] {
  if (nodes.length < 3) return [...nodes].sort();
  const adj: Record<string, FragmentId[]> = {};
  for (const n of nodes) adj[n] = [];
  for (const [u, v] of edges) {
    if (adj[u] && adj[v]) {
      adj[u].push(v);
      adj[v].push(u);
    }
  }
  const sorted = [...nodes].sort();
  const leaves = sorted.filter((n) => (adj[n]?.length ?? 0) === 1);
  const start = leaves[0] ?? sorted[0];
  if (!start) return [];

  const seen = new Set<FragmentId>();
  const out: FragmentId[] = [];
  const walk = (n: FragmentId) => {
    seen.add(n);
    out.push(n);
    const neighbors = [...(adj[n] ?? [])].sort();
    for (const next of neighbors) {
      if (!seen.has(next)) walk(next);
    }
  };
  walk(start);
  for (const n of sorted) {
    if (!seen.has(n)) out.push(n);
  }
  return out;
}

/**
 * Evalúa una selección de puentes usando Union-Find sobre los fragmentos.
 * Cada fragmento se suma una sola vez; las islas sin puente cuentan como grupo individual.
 */
export function evaluateSelection(scenario: ScenarioSpec, siteIds: readonly BridgeId[]): EvaluationResult {
  const bm = bridgeIndex(scenario);
  const ids = (Object.keys(scenario.patchesHa) as FragmentId[]).sort();
  const parent: Record<string, FragmentId> = {};
  for (const id of ids) parent[id] = id;

  const find = (x: FragmentId): FragmentId => {
    const p = parent[x] ?? x;
    if (p === x) return x;
    const root = find(p);
    parent[x] = root;
    return root;
  };

  const sites = Array.from(new Set(siteIds)).sort() as BridgeId[];
  let cost = 0;
  const edges: [FragmentId, FragmentId, BridgeId][] = [];

  for (const id of sites) {
    const bridge = bm[id];
    if (!bridge) throw new Error(`Sitio desconocido: ${id}`);
    cost += bridge.cost;
    const [u, v] = bridge.nodes;
    edges.push([u, v, id]);
    parent[find(u)] = find(v);
  }

  const groups: Record<string, FragmentId[]> = {};
  for (const id of ids) {
    const root = find(id);
    (groups[root] ??= []).push(id);
  }

  const components: ConnectedComponent[] = Object.values(groups)
    .map((nodes) => {
      const own = edges.filter(([u]) => nodes.includes(u));
      const degree: Record<string, number> = {};
      for (const n of nodes) degree[n] = 0;
      for (const [u, v] of own) {
        degree[u] = (degree[u] ?? 0) + 1;
        degree[v] = (degree[v] ?? 0) + 1;
      }
      const sortedNodes = [...nodes].sort();
      return {
        nodes: sortedNodes,
        order: chainOrder(sortedNodes, own),
        ha: sortedNodes.reduce((sum, n) => sum + scenario.patchesHa[n], 0),
        bridges: own.map((e) => e[2]).sort(),
        links: sortedNodes.filter((n) => (degree[n] ?? 0) >= 2)
      };
    })
    .sort((a, b) => b.ha - a.ha || compareNodes(a.nodes, b.nodes));

  const largest = components[0];
  if (!largest) throw new Error("El escenario no contiene fragmentos.");

  const totalHa = ids.reduce((sum, n) => sum + scenario.patchesHa[n], 0);
  const componentOf = {} as Record<FragmentId, number>;
  components.forEach((comp, idx) => {
    for (const n of comp.nodes) componentOf[n] = idx;
  });

  return {
    sites,
    cost,
    budget: scenario.budget,
    overBudget: cost > scenario.budget,
    components,
    componentOf,
    largest,
    outside: ids.filter((n) => !largest.nodes.includes(n)),
    totalHa
  };
}

export function rankCombinations(list: readonly CombinationEntry[]): CombinationEntry[] {
  return [...list].sort((a, b) => b.ha - a.ha || a.key.localeCompare(b.key));
}

/**
 * Enumera todos los pares distintos que caben en el presupuesto, marcando
 * cuáles quedan bloqueados por sitios excluidos.
 */
export function enumerateCombinations(
  scenario: ScenarioSpec,
  options?: { readonly excluded?: readonly BridgeId[] }
): CombinationEntry[] {
  const excluded = new Set(options?.excluded ?? []);
  const ids = scenario.bridges.map((b) => b.id).sort() as BridgeId[];
  const bm = bridgeIndex(scenario);
  const out: CombinationEntry[] = [];

  for (let i = 0; i < ids.length; i += 1) {
    const idA = ids[i];
    if (!idA) continue;
    for (let j = i + 1; j < ids.length; j += 1) {
      const idB = ids[j];
      if (!idB) continue;
      if (bm[idA].cost + bm[idB].cost > scenario.budget) continue;
      const sites: [BridgeId, BridgeId] = [idA, idB];
      const result = evaluateSelection(scenario, sites);
      const blockedBy = sites.filter((s) => excluded.has(s));
      out.push({
        key: `${idA}+${idB}`,
        sites,
        result,
        ha: result.largest.ha,
        valid: blockedBy.length === 0,
        blockedBy
      });
    }
  }
  return rankCombinations(out);
}

export function bestValidCombination(combos: readonly CombinationEntry[]): CombinationEntry | null {
  return rankCombinations(combos.filter((c) => c.valid))[0] ?? null;
}

/**
 * Evaluates valid single-site options when fewer than two bridges remain available.
 */
export function availableSitesCount(scenario: ScenarioSpec, excluded: readonly BridgeId[]): number {
  const blocked = new Set(excluded);
  return scenario.bridges.filter((b) => !blocked.has(b.id)).length;
}

export function swapOptions(
  scenario: ScenarioSpec,
  currentSites: readonly BridgeId[],
  candidate: BridgeId
): SwapOption[] {
  return currentSites
    .filter((s) => s !== candidate)
    .map((out) => {
      const next = [...currentSites.filter((s) => s !== out), candidate].sort() as BridgeId[];
      return {
        out,
        sites: next,
        ha: evaluateSelection(scenario, next).largest.ha
      };
    })
    .sort((a, b) => b.ha - a.ha || a.out.localeCompare(b.out));
}

export function withoutBridgeHa(
  scenario: ScenarioSpec,
  currentSites: readonly BridgeId[],
  id: BridgeId
): number {
  return evaluateSelection(
    scenario,
    currentSites.filter((s) => s !== id)
  ).largest.ha;
}

export interface ExplanationParts {
  readonly summary: string;
  readonly linkNote: string | null;
  readonly sideNotes: readonly string[];
  readonly plainHeadline: string;
}

export function explainEvaluation(scenario: ScenarioSpec, ev: EvaluationResult): ExplanationParts {
  const bm = bridgeIndex(scenario);
  const ha = scenario.patchesHa;
  const largest = ev.largest;

  if (ev.sites.length === 0) {
    const first = largest.nodes[0]!;
    return {
      summary: `Sin puentes elegidos, cada zona de bosque queda aislada. La mayor es ${FRAGMENT_LABELS[first].name} con ${largest.ha} ha.`,
      linkNote: null,
      sideNotes: [],
      plainHeadline: "Elige dos lugares en el mapa para conectar zonas de bosque."
    };
  }

  let summary: string;
  if (largest.bridges.length > 0) {
    const joined = largest.bridges
      .map((id) => `${BRIDGE_LABELS[id].name} (${id})`)
      .join(" y ");
    const zoneNames = largest.order.map((n) => `${FRAGMENT_LABELS[n].name} (${ha[n]} ha)`).join(" + ");
    summary = `${joined} unen ${zoneNames} para sumar ${largest.ha} ha continuas.`;
  } else {
    const first = largest.nodes[0]!;
    summary = `Ningún puente elegido toca el bosque mayor: ${FRAGMENT_LABELS[first].name} permanece aislado con ${largest.ha} ha.`;
  }

  let linkNote: string | null = null;
  for (const linkId of largest.links) {
    const neighbors = largest.bridges
      .map((id) => bm[id].nodes)
      .filter((pair) => pair.includes(linkId))
      .map((pair) => (pair[0] === linkId ? pair[1] : pair[0]));
    const first = neighbors[0];
    const second = neighbors[1];
    if (first && second) {
      if (ha[linkId] < Math.min(ha[first], ha[second])) {
        linkNote = `El ${FRAGMENT_LABELS[linkId].name.toLowerCase()} (${ha[linkId]} ha) permite unir los dos bosques grandes (${FRAGMENT_LABELS[first].name} de ${ha[first]} ha y ${FRAGMENT_LABELS[second].name} de ${ha[second]} ha).`;
      } else {
        linkNote = `${FRAGMENT_LABELS[linkId].name} (${ha[linkId]} ha) actúa como punto de unión para los dos puentes.`;
      }
    }
  }

  const sideNotes = ev.sites
    .filter((id) => !largest.bridges.includes(id))
    .map((id) => {
      const comp = ev.components.find((c) => c.bridges.includes(id));
      if (!comp) return "";
      const names = comp.order.map((n) => FRAGMENT_LABELS[n].name).join(" y ");
      return `${BRIDGE_LABELS[id].name} (${id}) une ${names} (${comp.ha} ha) en un grupo separado, sin ampliar el bosque mayor.`;
    })
    .filter(Boolean);

  const plainHeadline =
    linkNote ??
    (largest.nodes.length > 1
      ? `Une ${largest.order.map((n) => FRAGMENT_LABELS[n].name).join(", ")} en un solo bosque de ${largest.ha} ha.`
      : `${FRAGMENT_LABELS[largest.nodes[0]!].name} sigue separado con ${largest.ha} ha.`);

  return { summary, linkNote, sideNotes, plainHeadline };
}
