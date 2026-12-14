import { evaluateSelection } from "../domain/connectivity";
import {
  SCHEMATIC_ANCHORS,
  SCHEMATIC_BOUNDS,
  SCHEMATIC_FRAGMENTS,
  SCHEMATIC_ROADS,
  smoothSchematicPath
} from "../domain/geojson";
import { BRIDGE_IDS, BRIDGE_LABELS, BRIDGE_MAP, FRAGMENT_IDS, FRAGMENT_LABELS, SCENARIO, SITE_STATE_SHORT } from "../domain/scenario";
import type { BridgeId, FragmentId } from "../domain/types";
import type { DoselStore } from "../state/useDoselStore";

interface NetworkFallbackViewProps {
  store: DoselStore;
  compactFocusBridge?: BridgeId;
}

export function NetworkFallbackView({ store, compactFocusBridge }: NetworkFallbackViewProps) {
  const { derived, ui, actions } = store;
  const mini = Boolean(compactFocusBridge);
  const activeBridge = compactFocusBridge ?? ui.hoverBridge ?? (derived.role === "field" ? ui.fieldForm.site : ui.focusBridge);
  const endpoints = new Set<FragmentId>(activeBridge ? BRIDGE_MAP[activeBridge].nodes : []);
  const links = new Set<FragmentId>(derived.evaluation.largest.nodes.length > 2 ? derived.evaluation.largest.links : []);
  const previewEval = ui.previewSites ? evaluateSelection(SCENARIO, ui.previewSites) : null;
  const previewJoined = new Set<FragmentId>(
    previewEval ? previewEval.largest.nodes.filter((n) => !derived.evaluation.largest.nodes.includes(n)) : []
  );
  const previewLost = new Set<FragmentId>(
    previewEval ? derived.evaluation.largest.nodes.filter((n) => !previewEval.largest.nodes.includes(n)) : []
  );
  const ha = SCENARIO.patchesHa;

  const S = 8;
  const sx = (x: number) => x * S;
  const sy = (y: number) => y * S;

  let viewBox = `-24 -24 ${SCHEMATIC_BOUNDS.width * S + 48} ${SCHEMATIC_BOUNDS.height * S + 48}`;
  if (compactFocusBridge) {
    const [u, v] = BRIDGE_MAP[compactFocusBridge].nodes;
    const pts = [...SCHEMATIC_FRAGMENTS[u].points, ...SCHEMATIC_FRAGMENTS[v].points];
    const xs = pts.map((p) => p[0] * S);
    const ys = pts.map((p) => p[1] * S);
    const pad = 42;
    const x0 = Math.min(...xs) - pad;
    const y0 = Math.min(...ys) - pad;
    const x1 = Math.max(...xs) + pad;
    const y1 = Math.max(...ys) + pad;
    viewBox = `${x0.toFixed(1)} ${y0.toFixed(1)} ${(x1 - x0).toFixed(1)} ${(y1 - y0).toFixed(1)}`;
  }

  return (
    <svg
      className={`schematic-svg${mini ? " is-mini" : ""}`}
      viewBox={viewBox}
      role="group"
      aria-label={
        compactFocusBridge
          ? `Esquema del lugar ${BRIDGE_LABELS[compactFocusBridge].name} (${compactFocusBridge})`
          : "Esquema interactivo de cinco zonas de bosque y cinco lugares para puentes arbóreos."
      }
    >
      <g className="sch-grid" aria-hidden="true">
        {Array.from({ length: 11 }, (_, i) => (
          <line key={`vx-${i}`} x1={i * 10 * S} y1={0} x2={i * 10 * S} y2={SCHEMATIC_BOUNDS.height * S} />
        ))}
        {Array.from({ length: 8 }, (_, i) => (
          <line key={`vy-${i}`} x1={0} y1={i * 10 * S} x2={SCHEMATIC_BOUNDS.width * S} y2={i * 10 * S} />
        ))}
      </g>

      <g className="sch-roads" aria-hidden="true">
        {SCHEMATIC_ROADS.map((road) => {
          const d = "M" + road.points.map(([x, y]) => `${sx(x)} ${sy(y)}`).join("L");
          return (
            <g key={road.id}>
              <path d={d} className="sch-road-base" />
              <path d={d} className="sch-road-dash" />
            </g>
          );
        })}
      </g>

      <g className="sch-frags">
        {FRAGMENT_IDS.map((id) => {
          const compIdx = derived.evaluation.componentOf[id];
          const comp = derived.evaluation.components[compIdx];
          const state = compIdx === 0 ? "block" : comp && comp.nodes.length > 1 ? "group" : "iso";
          const isLink = links.has(id);
          const isEndpoint = endpoints.has(id);
          const isPreview = previewJoined.has(id);
          const isLost = previewLost.has(id);
          const isDim = mini && !isEndpoint;
          const frag = SCHEMATIC_FRAGMENTS[id];
          const scaledPts = frag.points.map(([x, y]) => [sx(x), sy(y)] as const);
          const pathD = smoothSchematicPath(scaledPts);
          const [lx, ly] = frag.label;
          const meta = FRAGMENT_LABELS[id];

          const cls = [
            "sch-frag",
            `is-${state}`,
            isLink ? "is-link" : "",
            isEndpoint ? "is-endpoint" : "",
            isPreview ? "is-preview" : "",
            isLost ? "is-lost" : "",
            isDim ? "is-dim" : ""
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <g key={id} className={cls} data-id={id}>
              <path d={pathD} className="sch-frag-shadow" transform="translate(0 7)" />
              <path d={pathD} className="sch-frag-fill" />
              <path d={pathD} className="sch-frag-ring" />
              <text x={sx(lx)} y={sy(ly) - 6} textAnchor="middle" className="sch-letter">
                {ha[id] >= 10 ? meta.name : meta.short}
              </text>
              <text x={sx(lx)} y={sy(ly) + 12} textAnchor="middle" className="sch-ha">
                {ha[id]} ha
              </text>
              {isLink && (
                <g transform={`translate(${sx(lx)} ${sy(ly) + 27})`} className="sch-link-tag">
                  <rect x={-32} y={-10} width={64} height={16} rx={3} />
                  <text y={1.5} textAnchor="middle">
                    une ambos
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>

      <g className="sch-bridges">
        {BRIDGE_IDS.map((id) => {
          const [p1, p2] = SCHEMATIC_ANCHORS[id];
          const x1 = sx(p1[0]);
          const y1 = sy(p1[1]);
          const x2 = sx(p2[0]);
          const y2 = sy(p2[1]);
          const cx = (x1 + x2) / 2;
          const cy = (y1 + y2) / 2 - 22;
          const d = `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`;
          const midX = (x1 + 2 * cx + x2) / 4;
          const midY = (y1 + 2 * cy + y2) / 4;

          const st = derived.statuses[id].state;
          const selected = derived.selection.includes(id);
          const hasPreview = Boolean(ui.previewSites && ui.previewSites.length > 0);
          const previewed = hasPreview && Boolean(ui.previewSites?.includes(id)) && !selected;
          const replaced = hasPreview && selected && !ui.previewSites?.includes(id);
          const focused = (compactFocusBridge ?? ui.focusBridge) === id;
          const hovered = ui.hoverBridge === id;
          const moving = ui.movingBridge === id;
          const pv = !mini ? derived.previews[id] : undefined;
          const isDim = mini && id !== compactFocusBridge;

          const cls = [
            "sch-bridge",
            selected ? "is-selected" : "is-candidate",
            previewed ? "is-preview" : "",
            replaced ? "is-replaced" : "",
            st === "excluded" ? "is-excluded" : "",
            st === "inconclusive" ? "is-pending" : "",
            focused ? "is-focus" : "",
            hovered ? "is-hover" : "",
            moving ? "is-moving" : "",
            isDim ? "is-dim" : ""
          ]
            .filter(Boolean)
            .join(" ");

          const verb = derived.role === "field" ? "Revisar" : selected ? "Quitar" : "Elegir";
          const label = `${verb} ${BRIDGE_LABELS[id].name} (${id}), ${selected ? "puente elegido" : "disponible"}, ${SITE_STATE_SHORT[st]}`;

          return (
            <g
              key={id}
              className={cls}
              tabIndex={mini ? undefined : 0}
              role={mini ? undefined : "button"}
              aria-label={mini ? undefined : label}
              aria-pressed={mini ? undefined : derived.role === "field" ? focused : selected}
              onClick={mini ? undefined : () => actions.selectSite(id)}
              onKeyDown={
                mini
                  ? undefined
                  : (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        actions.selectSite(id);
                      }
                    }
              }
              onMouseEnter={mini ? undefined : () => actions.setHoverBridge(id)}
              onMouseLeave={mini ? undefined : () => actions.setHoverBridge(null)}
              onFocus={mini ? undefined : () => actions.setHoverBridge(id)}
              onBlur={mini ? undefined : () => actions.setHoverBridge(null)}
            >
              <path d={d} className="sch-b-hit" />
              <path d={d} className="sch-b-under" />
              <path d={d} className="sch-b-line" />
              <circle cx={x1} cy={y1} r={4.5} className="sch-b-knob" />
              <circle cx={x2} cy={y2} r={4.5} className="sch-b-knob" />
              {(hovered || focused) && (
                <>
                  <circle cx={x1} cy={y1} r={11} className="sch-b-ring" />
                  <circle cx={x2} cy={y2} r={11} className="sch-b-ring" />
                </>
              )}
              <g transform={`translate(${midX} ${midY - 3})`} className="sch-b-pill">
                <rect x={-20} y={-11} width={40} height={22} rx={5} />
                <text y={4} textAnchor="middle">
                  {id}
                </text>
                {st === "excluded" && (
                  <g transform="translate(19 -9)" className="sch-b-x">
                    <circle r={6.5} />
                    <path d="M-2.6 -2.6L2.6 2.6M2.6 -2.6L-2.6 2.6" />
                  </g>
                )}
              </g>
              {(previewed || replaced || pv) && (
                <g
                  transform={`translate(${midX} ${midY - 29})`}
                  className={`sch-b-badge ${previewed || (pv && pv.delta > 0) ? "is-up" : replaced ? "is-replaced" : ""}`}
                >
                  <rect x={-36} y={-9} width={72} height={18} rx={4} />
                  <text y={4} textAnchor="middle">
                    {previewed ? "Nuevo" : replaced ? "Se sustituye" : pv?.text}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
