<p align="left">
  <img src="assets/dosel-logo.svg" alt="DOSEL — Planificación de conectividad arbórea" height="48" />
</p>

# DOSEL · Tienes presupuesto para dos puentes. ¿Dónde los pondrías?

Herramienta cartográfica para equipos de conservación que deben decidir dónde invertir un presupuesto limitado en **puentes arbóreos** —cruces aéreos que ayudan a los animales a cruzar entre árboles separados por carreteras— para reconectar la mayor superficie continua de bosque, contrastar alternativas antes de salir al terreno y registrar hallazgos de campo sin perder el historial.

> **Estado actual:** aplicación web funcional en **entorno local** (`app/`) con perfiles ficticios y persistencia en el navegador (`localStorage`). La integración con AWS, la IA real, el despliegue web y el video quedan para la siguiente fase.
>
> - **Demo web en línea:** *pendiente de despliegue*
> - **Video de presentación (≤ 5 min):** *pendiente de grabación*

![DOSEL en vista Terreno 3D sobre la Península de Osa (1440×900): pregunta inicial, miniatura «Ver un cruce real», 84 ha conectadas y selección de dos puentes](assets/dosel-terreno.png)

---

## El problema en 10 segundos

Cuando carreteras y claros dividen un bosque, los animales que viven en las copas quedan aislados. Colocar dos puentes donde cada cruce parece mayor por separado casi nunca logra la mayor superficie continua. DOSEL resuelve la decisión en tres momentos claros:

1. **Entender el propósito de un vistazo:** el mapa de la Península de Osa (Costa Rica) domina la pantalla con la pregunta *«Tienes presupuesto para dos puentes. ¿Dónde los pondrías?»*, una explicación de una línea y una miniatura discreta (**Ver un cruce real**) que enlaza sin reproducción automática al video oficial de [Conservación Osa](https://www.youtube.com/watch?v=DkmIH5n22WM). Incluye **Mapa**, **Terreno 3D**, **Satélite** y un **Esquema** de respaldo sin red.
2. **Ver por qué cambia la decisión:** el comparador enfrenta **Tu plan · 59 ha** contra **Mejor opción · 84 ha** y, al pulsar **Ver el cambio en el mapa**, mantiene fijo el encuadre mientras marca el puente sustituido, el puente nuevo y el bosque que se incorpora, explicando por qué el bosque pequeño (6 ha) une los dos grandes. Los códigos `P01`–`P05`, las 10 combinaciones y la metodología quedan en segundo nivel.
3. **Registrar hallazgos desde el teléfono sin perder decisiones:** Joel Solís abre el lugar en móvil, marca que no se puede usar por ahora con el motivo y confirma. Al volver como Ana Vargas, el plan guardado de **84 ha** se conserva marcado para revisión junto a la observación de Joel y la nueva mejor opción de **59 ha**; reabrir el lugar devuelve la opción de **84 ha**.

![Comparador Tu plan · 59 ha vs. Mejor opción · 84 ha con «Ver el cambio en el mapa» activo (1440×900): se resalta el puente sustituido, el nuevo puente y el bosque incorporado](assets/dosel-escritorio.png)

---

## Guion breve para la demo (60 – 75 segundos)

Recorrido narrativo desde el problema real hasta la decisión de Ana en el escenario de demostración (`100 ha` repartidas en cinco zonas de bosque y presupuesto para dos puentes):

1. **El problema (0:00 – 0:15):** mostrar la vista inicial sobre la Península de Osa y señalar la miniatura **Ver un cruce real** para explicar en diez segundos por qué un puente arbóreo permite a perezosos y monos cruzar carreteras sin bajar al suelo. Con el plan inicial quedan conectadas **59 hectáreas**.
2. **Por qué cambia la decisión (0:15 – 0:35):** abrir **Comparar opciones** (**Tu plan · 59 ha** vs. **Mejor opción · 84 ha**) y pulsar **Ver el cambio en el mapa**. Sin mover el encuadre, señalar el puente sustituido, el nuevo cruce y cómo el **bosque pequeño (6 ha)** une `Bosque Oeste (42 ha)` y `Bosque Este (36 ha)`. Aplicar **Usar plan de 84 ha**, mostrar brevemente **Terreno 3D** o **Satélite** y pulsar **Guardar plan** (`S-02`).
3. **Hallazgo desde el teléfono (0:35 – 0:50):** cambiar al perfil de **Joel Solís (Campo)** en vista móvil (`390 px`), marcar `Cruce Centro – Este (P02)` como **No se puede usar por ahora** con el motivo *«Sin punto de apoyo confirmado»* y confirmar viendo el impacto (`10 → 6` opciones, `84 → 59 ha`).
4. **La decisión de Ana (0:50 – 1:10):** regresar como **Ana Vargas**: el plan guardado de **84 ha** sigue intacto en el historial marcado para revisión con la nota de Joel, y Ana adopta la mejor opción disponible (**59 ha**). Si Joel reabre el sitio después, **84 ha** vuelve a quedar disponible y todo el ciclo **59 → 84 → 59 → 84** permanece trazable.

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
- **Video de referencia («Ver un cruce real»):** enlace externo sin reproducción automática a [*Wildlife Bridges Connect the Rainforest Canopy*](https://www.youtube.com/watch?v=DkmIH5n22WM), publicado oficialmente por [Conservación Osa](https://osaconservation.org/es/database/). DOSEL **no representa** a esa organización ni usa datos privados.
- **Miniatura de cruce real (`app/public/cruce-real-perezoso.jpg`):** versión redimensionada en JPEG de [*File:Sloth crossing wildlife bridge.png*](https://commons.wikimedia.org/wiki/File:Sloth_crossing_wildlife_bridge.png) en Wikimedia Commons — fotografía de un perezoso cruzando un puente arbóreo en Costa Rica por `Cfgf20` (The Sloth Conservation Foundation), bajo licencia **[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)** (se conserva atribución en la interfaz, en *Cómo se calcula* y en este README).

---

## Límites de los datos simulados

- **Mapa real, escenario ficticio:** el mapa base, la elevación y las imágenes satelitales de Osa son reales; en cambio, los polígonos de bosque (`42, 6, 36, 11 y 5 ha`), los cinco lugares candidatos (`P01`–`P05`) y los nombres cotidianos son un **escenario de demostración**. Los polígonos ilustrativos no constituyen mediciones reales de superficie ni lugares validados para instalar puentes.
- **Conectividad teórica:** las hectáreas mostradas miden el tamaño del mayor bloque continuo en el grafo del escenario; no sustituyen estudios de especies objetivo, permisos, barreras ni verificación ecológica en campo.
- **Perfiles y almacenamiento locales:** Ana Vargas, Joel Solís e Invitado son cuentas ficticias. El cambio de perfil es parte de la demostración y la persistencia ocurre únicamente en el `localStorage` del mismo navegador (sin autenticación real ni sincronización entre dispositivos distintos).
