import maplibregl from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  BASEMAP_ATTRIBUTION,
  bridgeMidpointLngLat,
  buildBridgesGeoJSON,
  buildEndpointsGeoJSON,
  buildFragmentLabelsGeoJSON,
  buildFragmentsGeoJSON,
  COSTA_RICA_VIEW,
  OPENFREEMAP_POSITRON_STYLE
} from "../domain/geojson";
import { BRIDGE_IDS, BRIDGE_MAP, SITE_STATE_SHORT } from "../domain/scenario";
import type { BridgeId } from "../domain/types";
import type { DoselStore } from "../state/useDoselStore";
import { NetworkFallbackView } from "./NetworkFallbackView";

interface TerritoryMapProps {
  store: DoselStore;
}

const FRAG_SRC = "dosel-fragments";
const LABEL_SRC = "dosel-fragment-labels";
const BRIDGE_SRC = "dosel-bridges";
const ENDPOINT_SRC = "dosel-endpoints";

export function TerritoryMap({ store }: TerritoryMapProps) {
  const { derived, ui, actions } = store;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Partial<Record<BridgeId, { marker: maplibregl.Marker; btn: HTMLButtonElement; badge: HTMLSpanElement; xMark: HTMLSpanElement }>>>({});
  const layersReadyRef = useRef(false);
  const [pitchMode, setPitchMode] = useState<"relief" | "plan">("relief");

  // Mantener referencias frescas para los listeners de MapLibre sin reinstanciar el mapa
  const latestRef = useRef({ derived, ui, actions });
  latestRef.current = { derived, ui, actions };

  const showNetwork = ui.mapDisplayMode === "network" || ui.basemapStatus === "error";

  const syncMapSources = () => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    const { derived: d, ui: u } = latestRef.current;
    const activeBridge = u.hoverBridge ?? u.focusBridge;

    const fragSrc = map.getSource(FRAG_SRC) as maplibregl.GeoJSONSource | undefined;
    const labelSrc = map.getSource(LABEL_SRC) as maplibregl.GeoJSONSource | undefined;
    const bridgeSrc = map.getSource(BRIDGE_SRC) as maplibregl.GeoJSONSource | undefined;
    const endpointSrc = map.getSource(ENDPOINT_SRC) as maplibregl.GeoJSONSource | undefined;

    fragSrc?.setData(buildFragmentsGeoJSON(d.evaluation, activeBridge));
    labelSrc?.setData(buildFragmentLabelsGeoJSON(d.evaluation));
    bridgeSrc?.setData(buildBridgesGeoJSON(d.selection, d.statuses, activeBridge, u.movingBridge));
    endpointSrc?.setData(buildEndpointsGeoJSON(d.selection, activeBridge));

    // Sincronizar los botones DOM de marcadores P01–P05
    for (const id of BRIDGE_IDS) {
      const entry = markersRef.current[id];
      if (!entry) continue;
      const st = d.statuses[id].state;
      const selected = d.selection.includes(id);
      const focused = (d.role === "field" ? u.fieldForm.site : u.focusBridge) === id;
      const hovered = u.hoverBridge === id;
      const moving = u.movingBridge === id;
      const pv = d.previews[id];
      const bridge = BRIDGE_MAP[id];

      entry.btn.className = [
        "map-pill",
        selected ? "is-selected" : "is-candidate",
        st === "excluded" ? "is-excluded" : "",
        st === "inconclusive" ? "is-pending" : "",
        focused ? "is-focus" : "",
        hovered ? "is-hover" : "",
        moving ? "is-moving" : ""
      ]
        .filter(Boolean)
        .join(" ");

      const verb = d.role === "field" ? "Abrir inspección de" : selected ? "Quitar" : "Elegir";
      entry.btn.setAttribute(
        "aria-label",
        `${verb} ${id}, une ${bridge.nodes[0]} y ${bridge.nodes[1]}, ${selected ? "seleccionado" : "candidato"}, ${SITE_STATE_SHORT[st]}`
      );
      entry.btn.setAttribute("aria-pressed", String(d.role === "field" ? focused : selected));
      entry.xMark.hidden = st !== "excluded";

      if (pv) {
        entry.badge.hidden = false;
        entry.badge.textContent = pv.text;
        entry.badge.className = `map-pill-badge${pv.delta > 0 ? " is-up" : ""}`;
      } else {
        entry.badge.hidden = true;
      }
    }
  };

  // Inicializar MapLibre GL JS con OpenFreeMap Positron y detección robusta de fallo
  useEffect(() => {
    if (ui.simulateBasemapFailure) return;
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let map: maplibregl.Map | null = null;
    const abortCtrl = new AbortController();
    const timeoutId = window.setTimeout(() => abortCtrl.abort(), 7500);

    const mountMap = async () => {
      try {
        // Verificación explícita de disponibilidad del estilo OpenFreeMap antes de montar MapLibre
        const response = await fetch(OPENFREEMAP_POSITRON_STYLE, {
          method: "GET",
          mode: "cors",
          signal: abortCtrl.signal
        });
        window.clearTimeout(timeoutId);
        if (!response.ok) {
          throw new Error(`El servidor de mapa base respondió HTTP ${response.status}`);
        }
        const styleJson = (await response.json()) as maplibregl.StyleSpecification;
        if (cancelled) return;

        map = new maplibregl.Map({
          container,
          style: styleJson,
          center: COSTA_RICA_VIEW.center,
          zoom: COSTA_RICA_VIEW.zoom,
          minZoom: COSTA_RICA_VIEW.minZoom,
          maxZoom: COSTA_RICA_VIEW.maxZoom,
          pitch: COSTA_RICA_VIEW.pitch,
          bearing: COSTA_RICA_VIEW.bearing,
          attributionControl: false
        });

        map.addControl(
          new maplibregl.AttributionControl({
            compact: false,
            customAttribution: BASEMAP_ATTRIBUTION
          }),
          "bottom-right"
        );
        map.addControl(new maplibregl.NavigationControl({ showCompass: true, showZoom: true }), "bottom-left");

        map.on("error", (ev) => {
          // Si falla la carga crítica antes de que el estilo termine de cargar, pasar al respaldo
          if (!layersReadyRef.current && !cancelled) {
            const msg = ev.error?.message || "No se pudo inicializar el mapa base.";
            latestRef.current.actions.reportBasemapError(msg);
          }
        });

        map.on("load", () => {
          if (cancelled || !map) return;
          const { derived: d, ui: u } = latestRef.current;
          const activeBridge = u.hoverBridge ?? u.focusBridge;

          map.addSource(FRAG_SRC, { type: "geojson", data: buildFragmentsGeoJSON(d.evaluation, activeBridge) });
          map.addSource(LABEL_SRC, { type: "geojson", data: buildFragmentLabelsGeoJSON(d.evaluation) });
          map.addSource(BRIDGE_SRC, {
            type: "geojson",
            data: buildBridgesGeoJSON(d.selection, d.statuses, activeBridge, u.movingBridge)
          });
          map.addSource(ENDPOINT_SRC, { type: "geojson", data: buildEndpointsGeoJSON(d.selection, activeBridge) });

          // Polígonos con extrusión sutil de dosel en modo relieve
          map.addLayer({
            id: "dosel-fragments-extrusion",
            type: "fill-extrusion",
            source: FRAG_SRC,
            paint: {
              "fill-extrusion-color": [
                "case",
                ["boolean", ["get", "isLink"], false],
                "#235483",
                ["==", ["get", "roleState"], "block"],
                "#193f66",
                ["==", ["get", "roleState"], "group"],
                "#6f9cc5",
                "#c9dae8"
              ],
              "fill-extrusion-height": ["get", "heightMeters"],
              "fill-extrusion-base": 0,
              "fill-extrusion-opacity": 0.88
            }
          });

          map.addLayer({
            id: "dosel-fragments-outline",
            type: "line",
            source: FRAG_SRC,
            paint: {
              "line-color": [
                "case",
                ["boolean", ["get", "isEndpoint"], false],
                "#5fb1e0",
                ["boolean", ["get", "isLink"], false],
                "#8fcaec",
                ["==", ["get", "roleState"], "block"],
                "#0b1c2e",
                "#7a93aa"
              ],
              "line-width": [
                "case",
                ["boolean", ["get", "isEndpoint"], false],
                3.2,
                ["boolean", ["get", "isLink"], false],
                2.6,
                1.4
              ]
            }
          });

          // Puentes: halo + trazo principal
          map.addLayer({
            id: "dosel-bridges-casing",
            type: "line",
            source: BRIDGE_SRC,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": [
                "case",
                ["all", ["boolean", ["get", "selected"], false], ["==", ["get", "fieldState"], "excluded"]],
                "#b04a26",
                ["boolean", ["get", "moving"], false],
                "#3d9bd1",
                ["boolean", ["get", "selected"], false],
                "#07131f",
                "rgba(255,255,255,0.9)"
              ],
              "line-width": ["case", ["boolean", ["get", "selected"], false], 7, 4.5]
            }
          });

          map.addLayer({
            id: "dosel-bridges-line",
            type: "line",
            source: BRIDGE_SRC,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": [
                "case",
                ["==", ["get", "fieldState"], "excluded"],
                "#b04a26",
                ["boolean", ["get", "selected"], false],
                "#8fcaec",
                "#235483"
              ],
              "line-width": ["case", ["boolean", ["get", "selected"], false], 3, 2],
              "line-dasharray": ["case", ["boolean", ["get", "selected"], false], ["literal", [1, 0]], ["literal", [2, 2]]]
            }
          });

          // Extremos de cada puente
          map.addLayer({
            id: "dosel-endpoints-ring",
            type: "circle",
            source: ENDPOINT_SRC,
            paint: {
              "circle-radius": ["case", ["boolean", ["get", "focused"], false], 10, 5],
              "circle-color": ["case", ["boolean", ["get", "focused"], false], "rgba(95,177,224,0.28)", "rgba(0,0,0,0)"],
              "circle-stroke-color": ["case", ["boolean", ["get", "focused"], false], "#5fb1e0", "#0b1c2e"],
              "circle-stroke-width": ["case", ["boolean", ["get", "focused"], false], 2, 1.5]
            }
          });

          map.addLayer({
            id: "dosel-endpoints-dot",
            type: "circle",
            source: ENDPOINT_SRC,
            paint: {
              "circle-radius": 3.5,
              "circle-color": ["case", ["boolean", ["get", "selected"], false], "#8fcaec", "#ffffff"],
              "circle-stroke-color": "#0b1c2e",
              "circle-stroke-width": 1.4
            }
          });

          // Etiquetas de fragmentos A–E
          map.addLayer({
            id: "dosel-fragment-labels",
            type: "symbol",
            source: LABEL_SRC,
            layout: {
              "text-field": ["get", "title"],
              "text-size": 11.5,
              "text-line-height": 1.2,
              "text-justify": "center",
              "text-anchor": "center",
              "text-allow-overlap": true
            },
            paint: {
              "text-color": [
                "case",
                ["boolean", ["get", "isLink"], false],
                "#e3f2fb",
                ["==", ["get", "roleState"], "iso"],
                "#112b45",
                "#ffffff"
              ],
              "text-halo-color": [
                "case",
                ["==", ["get", "roleState"], "iso"],
                "rgba(246,249,251,0.9)",
                "rgba(11,28,46,0.75)"
              ],
              "text-halo-width": 1.4
            }
          });

          // Clic directo sobre las líneas de puentes en WebGL
          map.on("click", "dosel-bridges-casing", (e) => {
            const bid = e.features?.[0]?.properties?.id as BridgeId | undefined;
            if (bid) latestRef.current.actions.selectSite(bid);
          });
          map.on("mouseenter", "dosel-bridges-casing", () => {
            if (map) map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "dosel-bridges-casing", () => {
            if (map) map.getCanvas().style.cursor = "";
          });

          // Marcadores DOM accesibles por teclado para P01–P05
          for (const id of BRIDGE_IDS) {
            const outer = document.createElement("div");
            const inner = document.createElement("div");
            inner.className = "map-marker-inner";
            outer.appendChild(inner);

            const badge = document.createElement("span");
            badge.className = "map-pill-badge";
            badge.hidden = true;
            inner.appendChild(badge);

            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "map-pill";
            btn.textContent = id;

            const xMark = document.createElement("span");
            xMark.className = "map-pill-x";
            xMark.setAttribute("aria-hidden", "true");
            xMark.textContent = "×";
            xMark.hidden = true;
            btn.appendChild(xMark);

            btn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              latestRef.current.actions.selectSite(id);
            });
            btn.addEventListener("mouseenter", () => latestRef.current.actions.setHoverBridge(id));
            btn.addEventListener("mouseleave", () => latestRef.current.actions.setHoverBridge(null));
            btn.addEventListener("focus", () => latestRef.current.actions.setHoverBridge(id));
            btn.addEventListener("blur", () => latestRef.current.actions.setHoverBridge(null));

            inner.appendChild(btn);

            const marker = new maplibregl.Marker({ element: outer, anchor: "center" })
              .setLngLat(bridgeMidpointLngLat(id))
              .addTo(map);
            markersRef.current[id] = { marker, btn, badge, xMark };
          }

          mapRef.current = map;
          layersReadyRef.current = true;
          syncMapSources();
          latestRef.current.actions.reportBasemapReady();
        });
      } catch (err) {
        window.clearTimeout(timeoutId);
        if (!cancelled) {
          const reason =
            err instanceof Error && err.name === "AbortError"
              ? "Tiempo de espera agotado al conectar con OpenFreeMap."
              : err instanceof Error
                ? err.message
                : "No se pudo cargar el mapa base.";
          latestRef.current.actions.reportBasemapError(reason);
        }
      }
    };

    mountMap();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      abortCtrl.abort();
      layersReadyRef.current = false;
      for (const id of BRIDGE_IDS) {
        markersRef.current[id]?.marker.remove();
      }
      markersRef.current = {};
      if (map) {
        map.remove();
        map = null;
      }
      mapRef.current = null;
    };
  }, [ui.basemapAttempt, ui.simulateBasemapFailure]);

  // Sincronizar capas y marcadores cada vez que cambia el estado de dominio o UI
  useEffect(() => {
    syncMapSources();
  }, [
    derived.evaluation,
    derived.selection,
    derived.statuses,
    derived.previews,
    derived.role,
    ui.hoverBridge,
    ui.focusBridge,
    ui.movingBridge,
    ui.fieldForm.site
  ]);

  // Redimensionar MapLibre al regresar de la vista de red
  useEffect(() => {
    if (!showNetwork && mapRef.current) {
      window.requestAnimationFrame(() => mapRef.current?.resize());
    }
  }, [showNetwork]);

  const applyPitch = (mode: "relief" | "plan") => {
    setPitchMode(mode);
    const map = mapRef.current;
    if (!map) return;
    const duration = ui.reducedMotion ? 0 : 420;
    map.easeTo({
      pitch: mode === "relief" ? COSTA_RICA_VIEW.pitch : 0,
      bearing: mode === "relief" ? COSTA_RICA_VIEW.bearing : 0,
      duration
    });
    if (map.getLayer("dosel-fragments-extrusion")) {
      map.setPaintProperty(
        "dosel-fragments-extrusion",
        "fill-extrusion-height",
        mode === "relief" ? ["get", "heightMeters"] : 0
      );
    }
  };

  const resetCenter = () => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      center: COSTA_RICA_VIEW.center,
      zoom: COSTA_RICA_VIEW.zoom,
      pitch: pitchMode === "relief" ? COSTA_RICA_VIEW.pitch : 0,
      bearing: pitchMode === "relief" ? COSTA_RICA_VIEW.bearing : 0,
      duration: ui.reducedMotion ? 0 : 420
    });
  };

  const largest = derived.evaluation.largest;
  const blockOwnerLabel =
    derived.role === "field"
      ? `Propuesta de referencia ${derived.viewingSaved?.id ?? ""}`
      : derived.isGuest
        ? "Exploración aislada"
        : `Borrador de ${derived.user?.name ?? ""}`;

  return (
    <div className="viewer" id="visor" tabIndex={-1}>
      {/* Aviso de carga o fallo del mapa base (sin tapar el lienzo) */}
      {ui.basemapStatus === "loading" && !showNetwork && (
        <div className="map-status-banner" role="status" aria-live="polite">
          <span>Cargando mapa base de Costa Rica (OpenFreeMap · Positron)…</span>
          <button type="button" className="btn xs" onClick={() => actions.setMapDisplayMode("network")}>
            Usar vista de red
          </button>
        </div>
      )}

      {ui.basemapStatus === "error" && (
        <div className="map-status-banner is-error" role="alert">
          <div>
            <b>Mapa base no disponible.</b>{" "}
            <span>
              {ui.basemapErrorReason ?? "Sin conexión con el servidor de mapas."} Continúa el recorrido completo con la vista de
              red esquemática.
            </span>
          </div>
          <button type="button" className="btn xs primary" onClick={actions.retryBasemap}>
            Reintentar mapa base
          </button>
        </div>
      )}

      <div className="viewer-canvas">
        {/* Controles superiores izquierda */}
        <div className="viewer-tools">
          <div className="seg" role="group" aria-label="Modo de visualización">
            <button
              type="button"
              aria-pressed={!showNetwork}
              onClick={() => {
                if (ui.basemapStatus === "error") {
                  actions.retryBasemap();
                } else {
                  actions.setMapDisplayMode("map");
                }
              }}
            >
              Mapa base
            </button>
            <button
              type="button"
              aria-pressed={showNetwork}
              onClick={() => actions.setMapDisplayMode("network")}
            >
              Vista de red
            </button>
          </div>

          {!showNetwork && ui.basemapStatus === "ready" && (
            <div className="seg" role="group" aria-label="Perspectiva del mapa">
              <button type="button" aria-pressed={pitchMode === "relief"} onClick={() => applyPitch("relief")}>
                Relieve
              </button>
              <button type="button" aria-pressed={pitchMode === "plan"} onClick={() => applyPitch("plan")}>
                Planta
              </button>
              <button type="button" onClick={resetCenter} title="Centrar en Pacífico Sur de Costa Rica">
                Centrar
              </button>
            </div>
          )}
        </div>

        {/* Lectura en vivo del mayor bloque */}
        <div className="viewer-block" aria-live="polite">
          <p className="vb-label">{blockOwnerLabel}</p>
          <p className="vb-main">
            <span className="sw sw-block" aria-hidden="true" />
            Mayor bloque <b>{largest.order.join(" + ")}</b>{" "}
            <span className="num" key={ui.pulseToken}>
              {largest.ha}
            </span>{" "}
            ha
          </p>
          {derived.usesExcluded.length > 0 && (
            <p className="vb-warn">Usa {derived.usesExcluded.join(", ")} (excluido)</p>
          )}
        </div>

        {/* Contenedor MapLibre GL JS */}
        <div
          ref={containerRef}
          className={`maplibre-host${showNetwork ? " is-hidden" : ""}`}
          aria-label="Mapa base real del Pacífico Sur de Costa Rica con capa GeoJSON simulada de fragmentos y puentes"
        />

        {/* Vista de red / respaldo interactivo */}
        {showNetwork && (
          <div className="network-host">
            <NetworkFallbackView store={store} />
          </div>
        )}
      </div>

      {/* Barra técnica inferior: identificación de capa simulada + leyenda */}
      <div className="viewer-legend" aria-label="Leyenda del mapa">
        <span
          className="sim-pill"
          title="Los polígonos y sitios de esta capa son ilustrativos del escenario sintético, no mediciones reales ni ubicaciones validadas."
        >
          Capa GeoJSON simulada (ilustrativa)
        </span>
        <span>
          <i className="sw sw-block" />
          Mayor bloque
        </span>
        <span>
          <i className="sw sw-link" />
          Enlace
        </span>
        <span>
          <i className="sw sw-iso" />
          Aislado
        </span>
        <span>
          <i className="ln ln-sel" />
          Puente elegido
        </span>
        <span>
          <i className="ln ln-cand" />
          Candidato
        </span>
        <span>
          <i className="ln ln-ex" />
          Excluido
        </span>
      </div>
    </div>
  );
}
