import { LocateFixed, Map as MapIcon, Mountain, Network, RotateCcw, Satellite } from "lucide-react";
import maplibregl from "maplibre-gl";
import { useEffect, useRef } from "react";
import {
  bridgeMidpointLngLat,
  buildBridgesGeoJSON,
  buildEndpointsGeoJSON,
  buildFragmentLabelsGeoJSON,
  buildFragmentsGeoJSON,
  COSTA_RICA_VIEW
} from "../domain/geojson";
import {
  AWS_TERRARIUM_DEM_SOURCE,
  type BasemapMode,
  EOX_SENTINEL2_SOURCE,
  MAP_CAMERA_PRESETS,
  OPENFREEMAP_POSITRON_STYLE
} from "../domain/mapSources";
import { BRIDGE_IDS, BRIDGE_LABELS, BRIDGE_MAP, SITE_STATE_SHORT } from "../domain/scenario";
import type { BridgeId } from "../domain/types";
import type { DoselStore } from "../state/useDoselStore";
import { NetworkFallbackView } from "./NetworkFallbackView";

interface TerritoryMapProps {
  store: DoselStore;
}

const DEM_SRC = "dosel-dem";
const SAT_SRC = "dosel-satellite";
const FRAG_SRC = "dosel-fragments";
const LABEL_SRC = "dosel-fragment-labels";
const BRIDGE_SRC = "dosel-bridges";
const ENDPOINT_SRC = "dosel-endpoints";

export function TerritoryMap({ store }: TerritoryMapProps) {
  const { derived, ui, actions } = store;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const attribCtrlRef = useRef<maplibregl.AttributionControl | null>(null);
  const markersRef = useRef<
    Partial<Record<BridgeId, { marker: maplibregl.Marker; btn: HTMLButtonElement; badge: HTMLSpanElement; xMark: HTMLSpanElement }>>
  >({});
  const layersReadyRef = useRef(false);

  const latestRef = useRef({ derived, ui, actions });
  latestRef.current = { derived, ui, actions };

  const showNetwork = ui.mapDisplayMode === "network" || ui.basemapStatus === "error";

  const applyLayerTheme = (map: maplibregl.Map, mode: BasemapMode) => {
    if (!layersReadyRef.current) return;
    const isSat = mode === "satellite";
    const isTerrain = mode === "terrain";

    if (map.getLayer("dosel-satellite-layer")) {
      map.setLayoutProperty("dosel-satellite-layer", "visibility", isSat ? "visible" : "none");
    }
    if (map.getLayer("dosel-hillshade-layer")) {
      map.setLayoutProperty("dosel-hillshade-layer", "visibility", isTerrain || isSat ? "visible" : "none");
      map.setPaintProperty("dosel-hillshade-layer", "hillshade-exaggeration", isSat ? 0.32 : 0.62);
    }

    // Activar elevación real 3D en Terreno y relieve sutil en Satélite
    try {
      if (isTerrain) {
        map.setTerrain({ source: DEM_SRC, exaggeration: 1.65 });
      } else if (isSat) {
        map.setTerrain({ source: DEM_SRC, exaggeration: 1.2 });
      } else {
        map.setTerrain(null);
      }
    } catch {
      // Si el contexto WebGL no soporta setTerrain, conservar hillshade 2D limpio
    }

    // Contraste adaptado: verde helecho rico sobre mapa claro; velos nítidos de alto contraste sobre satélite
    const transMs = latestRef.current.ui.reducedMotion ? 0 : 260;
    if (map.getLayer("dosel-fragments-fill")) {
      map.setPaintProperty("dosel-fragments-fill", "fill-color-transition", { duration: transMs, delay: 0 });
      map.setPaintProperty("dosel-fragments-fill", "fill-opacity-transition", { duration: transMs, delay: 0 });
      map.setPaintProperty("dosel-fragments-fill", "fill-color", [
        "case",
        ["boolean", ["get", "isPreviewJoined"], false],
        isSat ? "#4ade80" : "#2f7a5a",
        ["boolean", ["get", "isPreviewLost"], false],
        isSat ? "#cbd5e1" : "#9db8ae",
        ["boolean", ["get", "isLink"], false],
        isSat ? "#4ade80" : "#347d5d",
        ["==", ["get", "roleState"], "block"],
        isSat ? "#22c55e" : "#266047",
        ["==", ["get", "roleState"], "group"],
        isSat ? "#93c5fd" : "#5e8f81",
        isSat ? "#e2e8f0" : "#b8cbc4"
      ]);
      map.setPaintProperty("dosel-fragments-fill", "fill-opacity", [
        "case",
        ["boolean", ["get", "isPreviewJoined"], false],
        isSat ? 0.42 : 0.84,
        ["boolean", ["get", "isPreviewLost"], false],
        isSat ? 0.16 : 0.42,
        ["==", ["get", "roleState"], "block"],
        isSat ? 0.28 : 0.78,
        ["==", ["get", "roleState"], "group"],
        isSat ? 0.22 : 0.64,
        isSat ? 0.16 : 0.56
      ]);
    }

    if (map.getLayer("dosel-fragments-outline")) {
      map.setPaintProperty("dosel-fragments-outline", "line-color-transition", { duration: transMs, delay: 0 });
      map.setPaintProperty("dosel-fragments-outline", "line-color", [
        "case",
        ["boolean", ["get", "isPreviewJoined"], false],
        "#f59e0b",
        ["boolean", ["get", "isPreviewLost"], false],
        isSat ? "#94a3b8" : "#64748b",
        ["boolean", ["get", "isEndpoint"], false],
        "#f59e0b",
        ["boolean", ["get", "isLink"], false],
        isSat ? "#bbf7d0" : "#0d2233",
        ["==", ["get", "roleState"], "block"],
        isSat ? "#d1fae5" : "#133a29",
        isSat ? "#e2e8f0" : "#6b847b"
      ]);
      map.setPaintProperty("dosel-fragments-outline", "line-width", [
        "case",
        ["boolean", ["get", "isPreviewJoined"], false],
        3.6,
        ["boolean", ["get", "isEndpoint"], false],
        3.2,
        ["boolean", ["get", "isLink"], false],
        2.5,
        isSat ? 2.2 : 1.5
      ]);
    }

    if (map.getLayer("dosel-fragment-labels")) {
      map.setPaintProperty("dosel-fragment-labels", "text-color", [
        "case",
        ["==", ["get", "roleState"], "iso"],
        isSat ? "#f8fafc" : "#153249",
        "#ffffff"
      ]);
      map.setPaintProperty("dosel-fragment-labels", "text-halo-color", [
        "case",
        ["==", ["get", "roleState"], "iso"],
        isSat ? "rgba(13,34,51,0.9)" : "rgba(246,248,247,0.92)",
        "rgba(13,34,51,0.86)"
      ]);
      map.setPaintProperty("dosel-fragment-labels", "text-halo-width", isSat ? 2.1 : 1.5);
    }

    // Atribución única: MapLibre añade automáticamente la de cada fuente activa (OpenFreeMap, AWS DEM, EOX Sentinel-2)
    if (attribCtrlRef.current) {
      map.removeControl(attribCtrlRef.current);
    }
    const isMobile = window.innerWidth <= 860;
    const nextAttrib = new maplibregl.AttributionControl({
      compact: isMobile,
      customAttribution: "Capa DOSEL ficticia"
    });
    map.addControl(nextAttrib, "bottom-right");
    attribCtrlRef.current = nextAttrib;
    if (isMobile) {
      // Colapsar por defecto la atribución compacta (i) para que nunca tape el zoom ni la brújula en 390 px
      window.requestAnimationFrame(() => {
        const el = containerRef.current?.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact-show");
        el?.classList.remove("maplibregl-compact-show");
        el?.removeAttribute("open");
      });
    }
  };

  const syncMapSources = () => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    const { derived: d, ui: u } = latestRef.current;
    const activeBridge = u.hoverBridge ?? (d.role === "field" ? u.fieldForm.site : u.focusBridge);
    const preview = u.previewSites;

    const fragSrc = map.getSource(FRAG_SRC) as maplibregl.GeoJSONSource | undefined;
    const labelSrc = map.getSource(LABEL_SRC) as maplibregl.GeoJSONSource | undefined;
    const bridgeSrc = map.getSource(BRIDGE_SRC) as maplibregl.GeoJSONSource | undefined;
    const endpointSrc = map.getSource(ENDPOINT_SRC) as maplibregl.GeoJSONSource | undefined;

    fragSrc?.setData(buildFragmentsGeoJSON(d.evaluation, activeBridge, preview));
    labelSrc?.setData(buildFragmentLabelsGeoJSON(d.evaluation, preview));
    bridgeSrc?.setData(buildBridgesGeoJSON(d.selection, d.statuses, activeBridge, u.movingBridge, preview));
    endpointSrc?.setData(buildEndpointsGeoJSON(d.selection, activeBridge, preview));

    for (const id of BRIDGE_IDS) {
      const entry = markersRef.current[id];
      if (!entry) continue;
      const st = d.statuses[id].state;
      const selected = d.selection.includes(id);
      const hasPreview = Boolean(preview && preview.length > 0);
      const previewed = hasPreview && Boolean(preview?.includes(id)) && !selected;
      const replaced = hasPreview && selected && !preview?.includes(id);
      const focused = (d.role === "field" ? u.fieldForm.site : u.focusBridge) === id;
      const hovered = u.hoverBridge === id;
      const moving = u.movingBridge === id;
      const pv = d.previews[id];
      const bridge = BRIDGE_MAP[id];

      entry.btn.className = [
        "map-pill",
        selected ? "is-selected" : "is-candidate",
        previewed ? "is-preview" : "",
        replaced ? "is-replaced" : "",
        st === "excluded" ? "is-excluded" : "",
        st === "inconclusive" ? "is-pending" : "",
        focused ? "is-focus" : "",
        hovered ? "is-hover" : "",
        moving ? "is-moving" : ""
      ]
        .filter(Boolean)
        .join(" ");

      const verb = d.role === "field" ? "Revisar en campo" : selected ? "Quitar" : "Elegir";
      const previewNote = previewed ? ", puente nuevo en la mejor opción" : replaced ? ", puente que se sustituye" : "";
      entry.btn.setAttribute(
        "aria-label",
        `${verb} ${BRIDGE_LABELS[id].name} (${id}), une ${bridge.nodes[0]} y ${bridge.nodes[1]}, ${
          selected ? "puente elegido" : "disponible"
        }, ${SITE_STATE_SHORT[st]}${previewNote}`
      );
      entry.btn.setAttribute("aria-pressed", String(d.role === "field" ? focused : selected));
      entry.xMark.hidden = st !== "excluded";

      if (previewed) {
        entry.badge.hidden = false;
        entry.badge.textContent = "Nuevo puente";
        entry.badge.className = "map-pill-badge is-up";
      } else if (replaced) {
        entry.badge.hidden = false;
        entry.badge.textContent = "Se sustituye";
        entry.badge.className = "map-pill-badge is-replaced";
      } else if (pv) {
        entry.badge.hidden = false;
        entry.badge.textContent = pv.text;
        entry.badge.className = `map-pill-badge${pv.delta > 0 ? " is-up" : ""}`;
      } else {
        entry.badge.hidden = true;
      }
    }
  };

  // Montaje inicial de MapLibre GL JS con OpenFreeMap Positron + AWS Terrarium DEM + EOX Sentinel-2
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
        const response = await fetch(OPENFREEMAP_POSITRON_STYLE, {
          method: "GET",
          mode: "cors",
          signal: abortCtrl.signal
        });
        window.clearTimeout(timeoutId);
        if (!response.ok) {
          throw new Error(`El servidor de mapa respondió HTTP ${response.status}`);
        }
        const styleJson = (await response.json()) as maplibregl.StyleSpecification;
        if (cancelled) return;

        const preset = MAP_CAMERA_PRESETS[latestRef.current.ui.basemapMode];
        map = new maplibregl.Map({
          container,
          style: styleJson,
          center: COSTA_RICA_VIEW.center,
          zoom: COSTA_RICA_VIEW.zoom + preset.zoomOffset,
          minZoom: COSTA_RICA_VIEW.minZoom,
          maxZoom: COSTA_RICA_VIEW.maxZoom,
          pitch: preset.pitch,
          bearing: preset.bearing,
          attributionControl: false
        });

        map.addControl(new maplibregl.NavigationControl({ showCompass: true, showZoom: true }), "bottom-left");

        map.on("error", (ev) => {
          if (!layersReadyRef.current && !cancelled) {
            const msg = ev.error?.message || "No se pudo inicializar el mapa base.";
            latestRef.current.actions.reportBasemapError(msg);
          }
        });

        map.on("load", () => {
          if (cancelled || !map) return;
          const { derived: d, ui: u } = latestRef.current;
          const activeBridge = u.hoverBridge ?? u.focusBridge;

          // 1. Fuentes de elevación real (AWS Open Data / Mapzen) y satélite real (EOX Sentinel-2 CC BY 4.0)
          map.addSource(DEM_SRC, AWS_TERRARIUM_DEM_SOURCE);
          map.addSource(SAT_SRC, EOX_SENTINEL2_SOURCE);

          // Insertar satélite y sombreado de relieve por debajo de las etiquetas de poblados del estilo base
          const firstSymbolId = map.getStyle().layers.find((l) => l.type === "symbol")?.id;

          map.addLayer(
            {
              id: "dosel-satellite-layer",
              type: "raster",
              source: SAT_SRC,
              layout: { visibility: "none" },
              paint: { "raster-opacity": 0.96, "raster-saturation": -0.08, "raster-contrast": 0.06 }
            },
            firstSymbolId
          );

          map.addLayer(
            {
              id: "dosel-hillshade-layer",
              type: "hillshade",
              source: DEM_SRC,
              layout: { visibility: "none" },
              paint: {
                "hillshade-shadow-color": "#0d2233",
                "hillshade-highlight-color": "#f6f8f7",
                "hillshade-accent-color": "#266047",
                "hillshade-exaggeration": 0.62
              }
            },
            firstSymbolId
          );

          // 2. Capa GeoJSON ficticia de zonas de bosque y sitios de puente
          map.addSource(FRAG_SRC, { type: "geojson", data: buildFragmentsGeoJSON(d.evaluation, activeBridge, u.previewSites) });
          map.addSource(LABEL_SRC, { type: "geojson", data: buildFragmentLabelsGeoJSON(d.evaluation, u.previewSites) });
          map.addSource(BRIDGE_SRC, {
            type: "geojson",
            data: buildBridgesGeoJSON(d.selection, d.statuses, activeBridge, u.movingBridge, u.previewSites)
          });
          map.addSource(ENDPOINT_SRC, { type: "geojson", data: buildEndpointsGeoJSON(d.selection, activeBridge, u.previewSites) });

          map.addLayer({
            id: "dosel-fragments-fill",
            type: "fill",
            source: FRAG_SRC,
            paint: {
              "fill-color": "#266047",
              "fill-opacity": 0.78
            }
          });

          map.addLayer({
            id: "dosel-fragments-outline",
            type: "line",
            source: FRAG_SRC,
            paint: {
              "line-color": "#133a29",
              "line-width": 1.6
            }
          });

          // Puentes: trazo de alto contraste (ámbar elegido, destacado si es nuevo, atenuado discontinuo si se sustituye)
          map.addLayer({
            id: "dosel-bridges-casing",
            type: "line",
            source: BRIDGE_SRC,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": [
                "case",
                ["all", ["boolean", ["get", "selected"], false], ["==", ["get", "fieldState"], "excluded"]],
                "#b8442a",
                ["boolean", ["get", "replaced"], false],
                "rgba(246,248,247,0.92)",
                ["boolean", ["get", "previewed"], false],
                "#0d2233",
                ["boolean", ["get", "selected"], false],
                "#0d2233",
                "rgba(246,248,247,0.94)"
              ],
              "line-width": [
                "case",
                ["boolean", ["get", "previewed"], false],
                9,
                ["boolean", ["get", "replaced"], false],
                6,
                ["boolean", ["get", "selected"], false],
                8,
                5
              ]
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
                "#b8442a",
                ["boolean", ["get", "replaced"], false],
                "#9a5c3c",
                ["boolean", ["get", "previewed"], false],
                "#fbbf24",
                ["boolean", ["get", "selected"], false],
                "#f59e0b",
                "#1d3b52"
              ],
              "line-width": [
                "case",
                ["boolean", ["get", "previewed"], false],
                4.4,
                ["boolean", ["get", "replaced"], false],
                2.5,
                ["boolean", ["get", "selected"], false],
                3.8,
                2.1
              ],
              "line-dasharray": [
                "case",
                ["boolean", ["get", "replaced"], false],
                ["literal", [1.6, 2.2]],
                ["boolean", ["get", "selected"], false],
                ["literal", [1, 0]],
                ["boolean", ["get", "previewed"], false],
                ["literal", [1, 0]],
                ["literal", [2.2, 2]]
              ]
            }
          });

          map.addLayer({
            id: "dosel-endpoints-ring",
            type: "circle",
            source: ENDPOINT_SRC,
            paint: {
              "circle-radius": ["case", ["boolean", ["get", "focused"], false], 11, 5],
              "circle-color": ["case", ["boolean", ["get", "focused"], false], "rgba(245,158,11,0.28)", "rgba(0,0,0,0)"],
              "circle-stroke-color": ["case", ["boolean", ["get", "focused"], false], "#f59e0b", "#0d2233"],
              "circle-stroke-width": ["case", ["boolean", ["get", "focused"], false], 2.2, 1.4]
            }
          });

          map.addLayer({
            id: "dosel-endpoints-dot",
            type: "circle",
            source: ENDPOINT_SRC,
            paint: {
              "circle-radius": 3.8,
              "circle-color": ["case", ["boolean", ["get", "selected"], false], "#f59e0b", "#ffffff"],
              "circle-stroke-color": "#0d2233",
              "circle-stroke-width": 1.6
            }
          });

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
              "text-color": "#ffffff",
              "text-halo-color": "rgba(13,34,51,0.85)",
              "text-halo-width": 1.5
            }
          });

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

          // Marcadores DOM accesibles por teclado (sin sobreescribir position:absolute de MapLibre)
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
          applyLayerTheme(map, latestRef.current.ui.basemapMode);
          syncMapSources();
          if (latestRef.current.derived.role === "field") {
            map.jumpTo({
              center: bridgeMidpointLngLat(latestRef.current.ui.fieldForm.site),
              zoom: Math.max(map.getZoom(), 12.9)
            });
          }
          latestRef.current.actions.reportBasemapReady();
        });
      } catch (err) {
        window.clearTimeout(timeoutId);
        if (!cancelled) {
          const reason =
            err instanceof Error && err.name === "AbortError"
              ? "Tiempo de espera agotado al cargar el mapa."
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
      attribCtrlRef.current = null;
    };
  }, [ui.basemapAttempt, ui.simulateBasemapFailure]);

  // Transición controlada al cambiar entre Mapa, Terreno y Satélite
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current) return;
    applyLayerTheme(map, ui.basemapMode);
    const preset = MAP_CAMERA_PRESETS[ui.basemapMode];
    map.easeTo({
      pitch: preset.pitch,
      bearing: preset.bearing,
      zoom: COSTA_RICA_VIEW.zoom + preset.zoomOffset,
      center: COSTA_RICA_VIEW.center,
      duration: ui.reducedMotion ? 0 : 480
    });
  }, [ui.basemapMode, ui.reducedMotion]);

  // Sincronizar capas GeoJSON y marcadores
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
    ui.fieldForm.site,
    ui.previewSites
  ]);

  // En vista de campo, encuadrar suavemente el sitio inspeccionado sin perder el contexto
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !layersReadyRef.current || derived.role !== "field") return;
    map.easeTo({
      center: bridgeMidpointLngLat(ui.fieldForm.site),
      zoom: Math.max(map.getZoom(), 12.9),
      duration: ui.reducedMotion ? 0 : 420
    });
  }, [derived.role, ui.fieldForm.site, ui.reducedMotion]);

  useEffect(() => {
    if (!showNetwork && mapRef.current) {
      window.requestAnimationFrame(() => mapRef.current?.resize());
    }
  }, [showNetwork]);

  const resetCenter = () => {
    const map = mapRef.current;
    if (!map) return;
    const preset = MAP_CAMERA_PRESETS[ui.basemapMode];
    map.easeTo({
      center: COSTA_RICA_VIEW.center,
      zoom: COSTA_RICA_VIEW.zoom + preset.zoomOffset,
      pitch: preset.pitch,
      bearing: preset.bearing,
      duration: ui.reducedMotion ? 0 : 420
    });
  };

  return (
    <div className="viewer" id="visor" tabIndex={-1}>
      {ui.basemapStatus === "loading" && !showNetwork && (
        <div className="map-status-banner" role="status" aria-live="polite">
          <span>Cargando mapa de la Península de Osa…</span>
          <button type="button" className="btn xs" onClick={() => actions.setMapDisplayMode("network")}>
            Usar esquema sin conexión
          </button>
        </div>
      )}

      {ui.basemapStatus === "error" && (
        <div className="map-status-banner is-error" role="alert">
          <div>
            <b>No se pudo cargar el mapa base.</b>{" "}
            <span>{ui.basemapErrorReason ?? "Sin conexión."} Puedes completar todo el recorrido en el esquema de red.</span>
          </div>
          <button type="button" className="btn xs primary" onClick={actions.retryBasemap}>
            <RotateCcw size={13} aria-hidden="true" />
            Reintentar mapa
          </button>
        </div>
      )}

      <div className="viewer-canvas">
        {/* Selector limpio de capas: Mapa · Terreno · Satélite + Esquema y Centrar */}
        <div className="viewer-tools">
          <div className="seg" role="group" aria-label="Estilo del mapa">
            <button
              type="button"
              aria-pressed={!showNetwork && ui.basemapMode === "map"}
              onClick={() => actions.selectBasemapMode("map")}
            >
              <MapIcon size={14} aria-hidden="true" />
              Mapa
            </button>
            <button
              type="button"
              aria-pressed={!showNetwork && ui.basemapMode === "terrain"}
              onClick={() => actions.selectBasemapMode("terrain")}
            >
              <Mountain size={14} aria-hidden="true" />
              Terreno
            </button>
            <button
              type="button"
              aria-pressed={!showNetwork && ui.basemapMode === "satellite"}
              onClick={() => actions.selectBasemapMode("satellite")}
            >
              <Satellite size={14} aria-hidden="true" />
              Satélite
            </button>
          </div>

          <div className="seg" role="group" aria-label="Herramientas del visor">
            <button
              type="button"
              aria-pressed={showNetwork}
              onClick={() => actions.setMapDisplayMode(showNetwork ? "map" : "network")}
              title="Alternar vista de esquema sin mapa base"
            >
              <Network size={14} aria-hidden="true" />
              Esquema
            </button>
            {!showNetwork && ui.basemapStatus === "ready" && (
              <button type="button" onClick={resetCenter} aria-label="Centrar en Península de Osa" title="Centrar mapa">
                <LocateFixed size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Contenedor MapLibre GL JS */}
        <div
          ref={containerRef}
          className={`maplibre-host${showNetwork ? " is-hidden" : ""}`}
          aria-label="Mapa de la Península de Osa con zonas de bosque y lugares candidatos para puentes arbóreos"
        />

        {/* Vista de respaldo interactiva */}
        {showNetwork && (
          <div className="network-host">
            <NetworkFallbackView store={store} />
          </div>
        )}
      </div>

      {/* Leyenda breve y limpia */}
      <div className="viewer-legend" aria-label="Leyenda del mapa">
        <span>
          <i className="sw sw-block" />
          Bosque conectado
        </span>
        <span>
          <i className="sw sw-iso" />
          Sin unir
        </span>
        <span>
          <i className="ln ln-sel" />
          Puente elegido
        </span>
        <span>
          <i className="ln ln-cand" />
          Disponible
        </span>
        <span>
          <i className="ln ln-ex" />
          No disponible
        </span>
        <span className="legend-meta">
          {showNetwork ? "Esquema sin conexión" : `Mapa base real · sitios ficticios`}
        </span>
      </div>
    </div>
  );
}
