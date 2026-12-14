# DOSEL · Planificación de conectividad arbórea

Herramienta web para equipos de conservación que deben decidir dónde invertir un presupuesto limitado en **puentes arbóreos** para reconectar fragmentos de bosque, contrastar alternativas antes de priorizar salidas de campo y conservar trazabilidad cuando la inspección en sitio descarta un candidato.

> **Estado actual:** aplicación web funcional en **entorno local** (`app/`) con perfiles simulados y persistencia en el navegador (`localStorage`). La integración con AWS, el despliegue público y el video de presentación quedan pendientes para la siguiente etapa.
>
> - **Demo web en línea:** *pendiente de despliegue*
> - **Video de presentación (≤ 5 min):** *pendiente de grabación*

![DOSEL en escritorio (1440×900): mapa base del Pacífico Sur de Costa Rica con MapLibre GL JS, capa GeoJSON simulada y comparación de combinaciones alcanzando 84 ha](assets/dosel-escritorio.png)

---

## El problema que resuelve

En paisajes fragmentados por caminos y corredores humanos —como el contexto documentado en el Pacífico Sur de Costa Rica—, elegir el sitio con mayor ganancia individual rara vez produce el mejor resultado conjunto cuando el presupuesto solo alcanza para dos intervenciones.

DOSEL separa tres decisiones que suelen mezclarse en hojas de cálculo:

1. **Comparar todas las combinaciones factibles** bajo el presupuesto disponible usando un motor determinista de componentes conexos.
2. **Explicar por qué cambia el bloque mayor**, haciendo visible cuándo un fragmento pequeño actúa como **enlace** indispensable entre dos bosques mayores.
3. **Registrar evidencia de campo sin borrar la historia**, invalidando combinaciones bloqueadas, marcando para revisión las propuestas afectadas y permitiendo recalcular o reabrir sitios si cambian las condiciones.

---

## Recorrido de demostración (`59 → 84 → 59 ha`)

El escenario sintético incluido (`pacifico-sur-01`) modela **5 fragmentos** (`A = 42`, `B = 6`, `C = 36`, `D = 11`, `E = 5`; total `100 ha`), **5 sitios candidatos** (`P01`–`P05`, costo `1 u` cada uno) y un presupuesto de **2 unidades**:

1. **Plan inicial (`59 ha`) — Ana Vargas (Planificación):** abre el proyecto centrado en el Pacífico Sur de Costa Rica con `P01 + P03` seleccionados (`B + A + D = 59 ha`, guardado como `S-01`) y las **10 combinaciones** enumeradas en la tira inferior.
2. **Mejor combinación (`84 ha`, `+25 ha`) — Ana Vargas:** al seleccionar `P02` desde el mapa o la lista y sustituir `P03`, `P01 + P02` conectan `A + B + C = 84 ha` con el mismo presupuesto. La interfaz destaca el fragmento **B (`6 ha`)** como **enlace** porque une `A (42 ha)` y `C (36 ha)`. Ana guarda la propuesta (`S-02`, base `v1`).
3. **Inspección móvil de campo (`v1 → v2`) — Joel Solís (Campo):** al cambiar al perfil de Joel en ancho móvil (`390 px`), la ficha de campo pasa a ser la vista principal. Joel abre `P02`, lo marca como **Inviable** con el motivo *«Sin punto de apoyo confirmado»*, revisa el impacto anticipado (`10 → 6` válidas, `84 → 59 ha`) y confirma. Puede deshacer el registro o reabrir el sitio desde la misma ficha.
4. **Revisión, historial y reapertura (`59 ha` → `84 ha`) — Ana Vargas:** al regresar a planificación (incluso tras recargar el navegador), `S-02` permanece en **Versiones guardadas** marcada como **Requiere revisión** conservando sus `84 ha`, el historial inmutable atribuye el cambio a Joel, quedan **6 combinaciones válidas** y la mejor vuelve a ser **`59 ha`** (`P01 + P03`). Al comprobar la hipótesis (*«Comprobar con P02 disponible»*) o reabrir `P02` como Joel (`v2 → v3`), el plan de `84 ha` vuelve a quedar disponible conservando ambos eventos en el historial.

<p align="center">
  <img src="assets/dosel-movil.png" alt="Ficha móvil de inspección de campo de Joel Solís a 390×844 tras marcar P02 como inviable" width="320" />
</p>

También es posible probar desde el menú de perfil:
- **Fallo de carga del mapa base:** activa automáticamente la **Vista de red** interactiva para completar todo el recorrido sin conexión al servidor de mapas.
- **Conflicto de versión y fallo de red en guardado:** abrir `S-01` (`base v1`) estando en `v2` dispara el conflicto optimista conservando el borrador; el fallo de red simulado reutiliza la misma clave idempotente al reintentar.
- **Perfil Invitado:** explora una copia aislada del escenario sin modificar ni leer las versiones del proyecto.

---

## Instalación y ejecución local

Requisitos comprobados: **Node.js 22+** y **npm 10+**.

```bash
cd app
npm install
npm run dev
```

Abre la URL local que imprime Vite (por defecto `http://127.0.0.1:5173/`).

### Comprobaciones disponibles

```bash
cd app
npm run typecheck   # Verificación estricta de TypeScript (tsc -b --noEmit)
npm test            # Pruebas unitarias del motor de conectividad y repositorio local (Vitest)
npm run build       # Compilación de producción en app/dist/
npm run preview     # Previsualización local de la compilación (127.0.0.1:4173)
```

---

## Arquitectura

El cálculo de conectividad y las reglas del grafo viven en módulos puros de TypeScript (`app/src/domain/`), desacoplados tanto de React/MapLibre como del almacenamiento (`app/src/services/`). Esto permite sustituir `LocalProjectRepository` por un adaptador remoto en AWS sin reescribir el motor ni la interfaz.

```mermaid
flowchart LR
    subgraph Cliente["Aplicación web (app/ · React + TypeScript)"]
        UI["Interfaz sincronizada\n(Mapa MapLibre, Vista de red,\nComparador, Panel y Ficha móvil)"]
        STORE["Fuente única de estado\n(useDoselStore)"]
        DOMAIN["Motor puro de conectividad\n(connectivity.ts + geojson.ts)"]
        REPO["Interfaz ProjectRepository"]
        LOCAL["LocalProjectRepository\n(localStorage · actual)"]
    end

    subgraph Mapa["Mapa base externo (requiere Internet)"]
        OFM["OpenFreeMap · Positron\n(sin clave API)"]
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
    UI -. tiles vectoriales .-> OFM
    REPO -. adaptador remoto futuro .-> AMP
    AMP -.-> PG
    AMP -.-> S3
```

### Integración futura con AWS (fuera de esta fase)

La arquitectura prevista para la fase de nube contempla **AWS Amplify Gen 3** (plan Basic en `us-east-2`) con autenticación real por proyecto, rutas de servidor que ejecuten el mismo módulo puro de conectividad, **PostgreSQL administrado** con transacciones atómicas para el control optimista de versiones e historial inmutable, y opcionalmente **Amazon S3 privado** para evidencia fotográfica sintética de campo. En esta fase local no se ha configurado ningún servicio, credencial ni despliegue en AWS.

---

## Mapa base, fuentes y atribución

- **Motor de renderizado:** [MapLibre GL JS](https://maplibre.org/) (licencia BSD-3-Clause).
- **Mapa base vectorial:** [OpenFreeMap](https://openfreemap.org/) estilo **Positron** (`https://tiles.openfreemap.org/styles/positron`), de uso gratuito y sin clave API ni registro.
- **Atribución conservada en el mapa:** `© OpenFreeMap · © OpenMapTiles · Datos de OpenStreetMap contributors` (datos bajo ODbL; estilos bajo MIT / CC BY 4.0).
- **Conectividad:** el mapa base real requiere conexión a internet para descargar el estilo y los mosaicos vectoriales. Si no hay conexión o falla el servicio externo, DOSEL muestra el aviso correspondiente y cambia automáticamente a la **Vista de red** esquemática interactiva para completar todo el flujo sin interrupción.
- **Contexto ecológico de referencia:** la motivación del problema toma como contexto público el trabajo sobre puentes arbóreos en la Península de Osa ([Conservación Osa](https://osaconservation.org/es/database/)). DOSEL **no representa** a esa organización ni utiliza datos privados, coordenadas de especies ni fotografías ajenas.

---

## Límites de los datos simulados

- **Escenario y geometría sintéticos:** los cinco fragmentos (`A`–`E`, `100 ha`) y los cinco sitios candidatos (`P01`–`P05`) se muestran en una **capa GeoJSON claramente identificada como simulada** sobre el entorno general del Pacífico Sur de Costa Rica. Los polígonos son ilustrativos: **no son mediciones reales de superficie ni ubicaciones validadas para instalar puentes**. Todos los cálculos provienen exclusivamente de las áreas declaradas en el escenario (`app/src/domain/scenario.ts`).
- **Conectividad teórica vs. evidencia ecológica:** las hectáreas conectadas representan el tamaño del mayor componente conexo del grafo. No equivalen a uso real por fauna ni sustituyen estudios de especies objetivo, barreras, permisos ni verificación en campo.
- **Perfiles y persistencia locales:** Ana Vargas, Joel Solís, Invitado y la organización *Red Dosel Sur* son ficticios. El cambio de perfil es parte de la demostración local; no implementa autenticación real ni sincronización entre dispositivos distintos (los datos se guardan solo en el `localStorage` del mismo navegador).

---

## Estructura de la aplicación

```text
app/
├── src/
│   ├── domain/       # Tipos, escenario sintético, motor puro de conectividad, GeoJSON y tests
│   ├── services/     # Interfaz ProjectRepository, adaptador localStorage y tests de flujo
│   ├── state/        # Fuente única de estado React (useDoselStore)
│   ├── components/   # TopBar, LeftRail, TerritoryMap, NetworkFallbackView, ComparisonStrip,
│   │                 # DecisionPanel, FieldInspectionPanel, ConfirmInspectionModal, AccessOverlay, ToastBar
│   └── styles/       # Sistema visual responsive (1440 px / 390 px, foco visible, reduced-motion)
assets/
├── dosel-escritorio.png
└── dosel-movil.png
```
