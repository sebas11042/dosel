import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { BASEMAP_MODES } from "../domain/mapSources";
import { REAL_CROSSING_MEDIA } from "../domain/references";
import { BRIDGE_IDS, BRIDGE_LABELS, BRIDGE_MAP, FRAGMENT_IDS, FRAGMENT_LABELS, SCENARIO } from "../domain/scenario";
import type { DoselStore } from "../state/useDoselStore";

interface MethodologyDialogProps {
  store: DoselStore;
}

export function MethodologyDialog({ store }: MethodologyDialogProps) {
  const { ui, actions } = store;

  return (
    <Dialog.Root open={ui.methodologyOpen} onOpenChange={actions.setMethodologyOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="dlg-overlay" />
        <Dialog.Content className="dlg-content method-dlg">
          <header className="dlg-head">
            <div>
              <p className="eyebrow">Guía rápida y alcance</p>
              <Dialog.Title className="dlg-title">Cómo se calcula el bosque conectado</Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="icon-close" aria-label="Cerrar">
                <X size={18} />
              </button>
            </Dialog.Close>
          </header>

          <div className="dlg-body">
            <section className="method-sec">
              <h3>Qué es un puente arbóreo</h3>
              <p>
                Es un cruce aéreo suspendido entre copas de árboles que permite a animales arborícolas cruzar caminos o claros sin
                bajar al suelo. Cuando el presupuesto solo alcanza para <b>dos puentes</b>, elegir bien dónde colocarlos cambia por
                completo cuánta superficie queda unida.
              </p>
            </section>

            <section className="method-sec">
              <h3>Cómo se suman las hectáreas</h3>
              <p>
                Cada puente conecta dos zonas de bosque en ambos sentidos. DOSEL agrupa las zonas que quedan unidas entre sí, suma
                cada zona una sola vez y reporta el tamaño del <b>bosque continuo más grande</b> (de un total de 100 hectáreas).
              </p>
              <div className="method-grid">
                <div>
                  <h4>Zonas de bosque (escenario ficticio)</h4>
                  <ul>
                    {FRAGMENT_IDS.map((id) => (
                      <li key={id}>
                        <b>{FRAGMENT_LABELS[id].name}</b> <span className="code">{id}</span> · {SCENARIO.patchesHa[id]} ha
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4>Lugares candidatos ({BRIDGE_IDS.length})</h4>
                  <ul>
                    {BRIDGE_IDS.map((id) => (
                      <li key={id}>
                        <b>{BRIDGE_LABELS[id].name}</b> <span className="code">{id}</span> ({BRIDGE_MAP[id].nodes.join(" ↔ ")})
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <section className="method-sec">
              <h3>Mapa real, datos ficticios y persistencia local</h3>
              <p>
                El mapa base de la <b>Península de Osa (Costa Rica)</b>, el relieve y la imagen satelital provienen de fuentes
                abiertas reales sin clave API. Sin embargo, los polígonos de bosque, las hectáreas, los cinco lugares y las cuentas
                de Ana Vargas y Joel Solís son un <b>escenario de demostración</b> con cambios {store.connected ? "compartidos en Amplify" : "guardados en este navegador"}. 
                Las hectáreas expresan conectividad teórica del modelo y no equivalen a mediciones de
                campo ni a uso observado por fauna.
              </p>
              <ul className="source-list">
                {BASEMAP_MODES.map((m) => (
                  <li key={m.id}>
                    <b>{m.label}:</b> {m.attribution} <span>({m.license})</span>
                  </li>
                ))}
                <li>
                  <b>Video de cruce real:</b>{" "}
                  <a href={REAL_CROSSING_MEDIA.videoUrl} target="_blank" rel="noopener noreferrer" className="link">
                    {REAL_CROSSING_MEDIA.videoTitle}
                  </a>{" "}
                  — {REAL_CROSSING_MEDIA.videoOrganization}.
                </li>
                <li>
                  <b>Miniatura del perezoso:</b>{" "}
                  <a href={REAL_CROSSING_MEDIA.thumbnailSourceUrl} target="_blank" rel="noopener noreferrer" className="link">
                    Wikimedia Commons
                  </a>{" "}
                  por {REAL_CROSSING_MEDIA.thumbnailAuthor} (
                  <a href={REAL_CROSSING_MEDIA.thumbnailLicenseUrl} target="_blank" rel="noopener noreferrer" className="link">
                    {REAL_CROSSING_MEDIA.thumbnailLicense}
                  </a>
                  , redimensionada para miniatura).
                </li>
              </ul>
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
