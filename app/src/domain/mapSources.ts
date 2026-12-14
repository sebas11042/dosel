export type BasemapMode = "map" | "terrain" | "satellite";

export interface BasemapProviderSpec {
  readonly id: BasemapMode;
  readonly label: string;
  readonly shortHint: string;
  readonly requiresInternet: true;
  readonly apiKeyRequired: false;
  readonly license: string;
  readonly attribution: string;
}

/**
 * Fuentes cartográficas verificadas para la Península de Osa (Costa Rica).
 * Todas son públicas, gratuitas y operan sin claves API ni servicios de pago.
 */
export const OPENFREEMAP_POSITRON_STYLE = "https://tiles.openfreemap.org/styles/positron";

export const AWS_TERRARIUM_DEM_SOURCE = {
  type: "raster-dem" as const,
  tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
  tileSize: 256,
  maxzoom: 15,
  encoding: "terrarium" as const,
  attribution: "Elevación: AWS Open Data / Mapzen (SRTM, GMTED)"
};

export const EOX_SENTINEL2_SOURCE = {
  type: "raster" as const,
  tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"],
  tileSize: 256,
  maxzoom: 13,
  attribution: "Satélite: Sentinel-2 cloudless by EOX (Copernicus, CC BY 4.0)"
};

export const BASEMAP_MODES: readonly BasemapProviderSpec[] = [
  {
    id: "map",
    label: "Mapa",
    shortHint: "Cartografía limpia para planear",
    requiresInternet: true,
    apiKeyRequired: false,
    license: "MIT / CC BY 4.0 / ODbL",
    attribution: "OpenFreeMap · OpenMapTiles · OpenStreetMap · Capa DOSEL ficticia"
  },
  {
    id: "terrain",
    label: "Terreno",
    shortHint: "Relieve 3D real de la Península de Osa",
    requiresInternet: true,
    apiKeyRequired: false,
    license: "AWS Open Data / Mapzen (sin clave API)",
    attribution: "Elevación: AWS Open Data / Mapzen · OpenFreeMap · Capa DOSEL ficticia"
  },
  {
    id: "satellite",
    label: "Satélite",
    shortHint: "Imagen Sentinel-2 sin nubes sobre Osa",
    requiresInternet: true,
    apiKeyRequired: false,
    license: "CC BY 4.0 (EOX / Copernicus Sentinel-2)",
    attribution: "Sentinel-2 cloudless (EOX, CC BY 4.0) · Elevación AWS Open Data · Capa DOSEL ficticia"
  }
];

export const MAP_CAMERA_PRESETS: Readonly<
  Record<BasemapMode, { readonly pitch: number; readonly bearing: number; readonly zoomOffset: number }>
> = {
  map: { pitch: 0, bearing: 0, zoomOffset: 0 },
  terrain: { pitch: 48, bearing: -16, zoomOffset: 0.25 },
  satellite: { pitch: 26, bearing: -8, zoomOffset: -0.15 }
};

export function attributionForMode(mode: BasemapMode): string {
  const found = BASEMAP_MODES.find((m) => m.id === mode);
  return found ? found.attribution : BASEMAP_MODES[0]!.attribution;
}
