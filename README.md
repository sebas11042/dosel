<p align="left">
  <img src="assets/dosel-logo.svg" alt="DOSEL — Planificación de conectividad arbórea" height="48" />
</p>

# DOSEL · ¿Dónde pondrías dos puentes?

Herramienta cartográfica para equipos de conservación que deben decidir dónde invertir un presupuesto limitado en **puentes arbóreos** (cruces aéreos entre copas de árboles) para reconectar la mayor superficie continua de bosque, contrastar alternativas antes de salir al terreno y registrar cambios de campo sin perder el historial.

> **Estado actual:** aplicación web funcional en **entorno local** (`app/`) con perfiles ficticios y persistencia en el navegador (`localStorage`). La integración con AWS, el despliegue web y el video quedan para la siguiente fase.
>
> - **Demo web en línea:** *pendiente de despliegue*
> - **Video de presentación (≤ 5 min):** *pendiente de grabación*

![DOSEL en vista Terreno 3D sobre la Península de Osa (1440×900): pregunta inicial, 84 ha de bosque conectado y selección de dos puentes](assets/dosel-terreno.png)

---

## El problema en 10 segundos

Cuando caminos y claros fragmentan un bosque, colocar puentes donde cada cruce parece mayor por separado casi nunca produce la mayor superficie continua. DOSEL reduce la interfaz a lo esencial para decidir:

1. **Mapa protagonista de la Península de Osa (Costa Rica)** con tres vistas reales (**Mapa**, **Terreno 3D** con elevación real y **Satélite**), más un **Esquema** interactivo de respaldo si falla la conexión.
2. **Lenguaje cotidiano en el panel principal** (*zonas de bosque*, *lugares para un puente*, *bosque conectado*) mientras los códigos `P01`–`P05`, las 10 combinaciones y la metodología quedan accesibles en vistas secundarias (**Comparar opciones**, **Historial** y **Cómo se calcula**).
3. **Trabajo coordinado entre planificación y campo:** Ana Vargas compara y guarda planes; Joel Solís registra desde móvil si un lugar no se puede usar por ahora y el motivo; al volver a planificación, el plan guardado se conserva marcado para revisión junto a la nueva mejor opción y el registro de cambios.

![Comparador Tu plan vs. Mejor opción disponible (1440×900): paso de 59 a 84 hectáreas al unir los dos bosques grandes mediante el bosque pequeño](assets/dosel-escritorio.png)

---

## Guion de demo para video (75 segundos)

Recorrido reproducible con el escenario de demostración incluido (`100 ha` repartidas en cinco zonas de bosque y presupuesto para dos puentes):

| Tiempo | Paso en pantalla | Qué mostrar y explicar |
|---|---|---|
| **0:00 – 0:15** | Inicio (`Mapa` / `Terreno`) | Mostrar la pregunta *«¿Dónde pondrías dos puentes?»* en la Península de Osa. Con los dos puentes iniciales (`Cruce Oeste – Centro` y `Cruce Oeste – Sur`) quedan conectadas **59 hectáreas**. Cambiar brevemente a **Terreno** y **Satélite** para mostrar el relieve real de Osa. |
| **0:15 – 0:30** | **Comparar opciones** (`59 → 84 ha`) | Abrir **Comparar opciones**: enfrentar **Tu plan (59 ha)** contra **Mejor opción disponible (84 ha, +25 ha)**. Pulsar **Ver cambio en el mapa** y explicar en una frase que el **bosque pequeño (6 ha)** permite unir los dos bosques grandes (`42 ha` y `36 ha`). Aplicar el plan de **84 ha** y pulsar **Guardar plan** (`S-02`). |
| **0:30 – 0:50** | Perfil de campo (`Joel Solís`, `390 px`) | Cambiar a **Joel Solís (Campo)** en vista móvil. Con el mapa centrado en `Cruce Centro – Este (P02)`, marcar **No se puede usar por ahora**, elegir el motivo *«Sin punto de apoyo confirmado»* y confirmar en el diálogo que anticipa el impacto (`10 → 6` opciones, `84 → 59 ha`). |
| **0:50 – 1:05** | Regreso a planificación (`Ana Vargas`) | Volver a **Ana Vargas**: el aviso indica que el plan guardado de **84 ha** requiere revisión con el motivo de Joel y que la mejor opción disponible ahora es **59 ha**. Abrir **Historial** para mostrar `S-02` conservado y el registro de cambios atribuido. |
| **1:05 – 1:15** | Reapertura (`59 → 84 ha`) y cierre | Volver como **Joel**, reabrir `P02` como **Sí, disponible** y regresar como **Ana** para ver que vuelve el plan de **84 ha** conservando ambos eventos en el historial. Mencionar que los datos del ejercicio son ficticios y la integración en AWS será el siguiente paso. |

<p align="center">
  <img src="assets/dosel-movil.png" alt="Ficha móvil de campo de Joel Solís a 390×844 con el mapa de Osa visible arriba y el reporte de P02 abajo" width="320" />
</p>

---

## Instalación y ejecución local

Requisitos comprobados: **Node.js 22+** y **npm 10+**.

```bash
cd app
npm install
npm run dev
```

Abre la URL local que imprime Vite (`http://127.0.0.1:5173/`).

### Comprobaciones disponibles

```bash
cd app
npm run typecheck   # Verificación estricta de TypeScript (tsc -b --noEmit)
npm test            # Pruebas unitarias del motor, fuentes de mapa y repositorio local (Vitest)
npm run build       # Compilación de producción en app/dist/
npm run preview     # Previsualización local de la compilación (127.0.0.1:4173)
```

---

## Arquitectura

El motor de conectividad y las definiciones de fuentes viven en TypeScript puro (`app/src/domain/`), separados de los componentes React/MapLibre y de la persistencia (`app/src/services/`). Esto permite reemplazar `LocalProjectRepository` por un adaptador remoto en AWS sin alterar los cálculos ni la interfaz.

```mermaid
flowchart LR
    subgraph Cliente["Aplicación web (app/ · React + TypeScript + Motion + Radix UI)"]
        UI["Interfaz centrada en el mapa\n(Mapa · Terreno 3D · Satélite · Esquema,\nComparador, Ficha móvil, Historial)"]
        STORE["Fuente única de estado\n(useDoselStore)"]
        DOMAIN["Motor puro de conectividad\n(connectivity.ts + geojson.ts + mapSources.ts)"]
        REPO["Interfaz ProjectRepository"]
        LOCAL["LocalProjectRepository\n(localStorage · actual)"]
    end

    subgraph Mapas["Proveedores cartográficos públicos (requieren Internet, sin clave API)"]
        OFM["OpenFreeMap · Positron"]
        DEM["AWS Open Data / Mapzen\n(Terrarium DEM 3D)"]
        EOX["EOX Sentinel-2 Cloudless\n(CC BY 4.0)"]
    end

    subgraph Futuro["Integración futura planificada en AWS"]
        AMP["AWS Amplify Gen 3\n(Hosting + rutas de servidor + Auth)"]
        PG[("PostgreSQL administrado\n(versiones, historial, RLS)")]
        S3["Amazon S3 privado\n(evidencia de campo opcional)"]
    end

    UI <--> STORE
    STORE --> DOMAIN
    STORE --> REPO
    REPO --> LOCAL
    UI -. vectores .-> OFM
    UI -. elevación .-> DEM
    UI -. satélite .-> EOX
    REPO -. adaptador remoto futuro .-> AMP
    AMP -.-> PG
    AMP -.-> S3
```

### Integración futura con AWS (fuera de esta fase)

La fase de nube prevista empleará **AWS Amplify Gen 3** (plan Basic en `us-east-2`) con autenticación por proyecto, rutas de servidor que reutilicen `app/src/domain/connectivity.ts`, **PostgreSQL administrado** para persistencia multiusuario e historial inmutable con control optimista de versiones, y **Amazon S3 privado** opcional para adjuntar evidencia sintética de campo. En esta fase local no se ha habilitado ningún servicio ni credencial de AWS.

---

## Mapa base, elevación, satélite y atribución

Todas las capas cartográficas utilizan proveedores públicos verificados sobre la Península de Osa, **sin claves API ni servicios de pago**, conservando su atribución visible en el mapa:

| Vista | Fuente | Condiciones / licencia | Atribución visible |
|---|---|---|---|
| **Mapa** | [OpenFreeMap](https://openfreemap.org/) estilo **Positron** | Gratuito, sin clave API; estilos MIT / CC BY 4.0 y datos OpenStreetMap ODbL | `OpenFreeMap © OpenMapTiles Data from OpenStreetMap` |
| **Terreno** | [AWS Open Data / Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (`terrarium` PNG) | Dataset público abierto en AWS S3 con CORS habilitado, sin clave API | `Elevación: AWS Open Data / Mapzen (SRTM, GMTED)` |
| **Satélite** | [EOX Sentinel-2 Cloudless](https://s2maps.eu/) (mosaico 2016, zoom nativo hasta 13) | **CC BY 4.0** (libre con atribución para uso comercial y no comercial), sin clave API | `Satélite: Sentinel-2 cloudless by EOX (Copernicus, CC BY 4.0)` |
| **Esquema (respaldo)** | SVG interactivo local sin red | Funciona completamente sin conexión | `Esquema sin conexión` |

- **Motor cartográfico:** [MapLibre GL JS](https://maplibre.org/) (BSD-3-Clause).
- **Conexión y respaldo:** las vistas **Mapa**, **Terreno** y **Satélite** requieren conexión a internet. Si la red o el servidor fallan (o se prueba con *Simular fallo de carga del mapa* en el menú de perfil o `?basemap=fail`), DOSEL cambia automáticamente al **Esquema** interactivo para completar todo el recorrido y ofrece un botón para reintentar el mapa.
- **Contexto de referencia:** la problemática toma inspiración pública del monitoreo de puentes arbóreos en la Península de Osa ([Conservación Osa](https://osaconservation.org/es/database/)). DOSEL **no representa** a esa entidad ni usa datos privados, ubicaciones de fauna ni fotografías ajenas.

---

## Límites de los datos simulados

- **Mapa real, escenario ficticio:** el mapa base, la elevación y las imágenes satelitales de Osa son reales; en cambio, los polígonos de bosque (`42, 6, 36, 11 y 5 ha`), los cinco lugares candidatos (`P01`–`P05`) y los nombres cotidianos son un **escenario de demostración**. Los polígonos ilustrativos no constituyen mediciones reales de superficie ni lugares validados para instalar puentes.
- **Conectividad teórica:** las hectáreas mostradas miden el tamaño del mayor bloque continuo en el grafo del escenario; no sustituyen estudios de especies objetivo, permisos, barreras ni verificación ecológica en campo.
- **Perfiles y almacenamiento locales:** Ana Vargas, Joel Solís e Invitado son cuentas ficticias. El cambio de perfil es parte de la demostración y la persistencia ocurre únicamente en el `localStorage` del mismo navegador (sin autenticación real ni sincronización entre dispositivos distintos).
