/// <reference types="vite/client" />
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { enumerateCombinations } from "./domain/connectivity";
import { createPristineStatuses, SCENARIO } from "./domain/scenario";
import type { BridgeId, SiteStatus } from "./domain/types";

type Role = "planner" | "field";
type Event = {
  revision: number;
  kind: "plan" | "inspection";
  sites: BridgeId[] | null;
  site: BridgeId | null;
  available: boolean | null;
  reason: string | null;
};
type EventInput = Pick<Event, "kind" | "sites" | "site" | "available" | "reason">;

const endpoint = import.meta.env.VITE_DOSEL_BACKEND_URL as string | undefined;
const key = import.meta.env.VITE_DOSEL_BACKEND_KEY as string | undefined;
const backend = endpoint && key ? createClient(endpoint, key, {
  auth: { authMode: "token", sessionStore: "sessionStorage" },
}) : null;

export function SharedWorkspace() {
  const [role, setRole] = useState<Role | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [site, setSite] = useState<BridgeId>("P02");
  const [available, setAvailable] = useState(false);
  const [reason, setReason] = useState("");

  const refresh = useCallback(async () => {
    if (!backend) return;
    const { data: { session } } = await backend.auth.getSession();
    if (!session) {
      setRole(null);
      setEvents([]);
      return;
    }
    const membership = await backend.from("dosel_members").select("role").maybeSingle();
    if (membership.error || !membership.data) {
      setRole(null);
      setEvents([]);
      throw new Error("Esta cuenta no tiene acceso al proyecto DOSEL.");
    }
    const activity = await backend.from("dosel_events")
      .select("revision,kind,sites,site,available,reason").order("revision");
    if (activity.error) throw new Error(activity.error.message);
    setEvents(activity.data as Event[]);
    setRole(membership.data.role as Role);
  }, []);

  useEffect(() => {
    void refresh().catch((error: Error) => setMessage(error.message));
  }, [refresh]);

  const statuses: Record<BridgeId, SiteStatus> = { ...createPristineStatuses() };
  for (const event of events) {
    if (event.kind === "inspection" && event.site) {
      statuses[event.site] = { state: event.available ? "viable" : "excluded" };
    }
  }
  const excluded = SCENARIO.bridges.filter(({ id }) => statuses[id].state === "excluded").map(({ id }) => id);
  const best = enumerateCombinations(SCENARIO, { excluded }).find((plan) => plan.valid);
  const latestPlan = events.filter((event) => event.kind === "plan").at(-1);
  const revision = events.at(-1)?.revision ?? 0;
  const needsReview = latestPlan?.sites?.some((id) => statuses[id].state === "excluded");

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    await run(async () => {
      const result = await backend?.auth.signIn.email({
        email: String(data.get("email")).trim(),
        password: String(data.get("password")),
      });
      form.reset();
      if (result?.error) throw new Error("Verifica el correo y la contraseña de la cuenta local.");
      await refresh();
    });
  }

  async function write(input: EventInput) {
    await run(async () => {
      const event = await backend?.from("dosel_events").insert({
        ...input,
        expected_revision: revision,
        request_id: crypto.randomUUID(),
      });
      if (event?.error) throw new Error(event.error.message);
      await refresh();
    });
  }

  return (
    <main style={{ maxWidth: 680, margin: "32px auto", padding: 20 }}>
      <p><a href="./">Volver al mapa de DOSEL</a></p>
      <h1>Proyecto compartido de DOSEL</h1>
      <p>Prueba local con Amplify y el escenario de Osa.</p>
      {!backend ? <p>Inicia DOSEL con <code>aws amplifygen3 local run</code>.</p> : !role ? (
        <form onSubmit={login} aria-label="Inicio de sesión local">
          <p><label>Correo <input type="email" name="email" autoComplete="username" required /></label></p>
          <p><label>Contraseña <input type="password" name="password" autoComplete="current-password" required /></label></p>
          <button disabled={busy}>Entrar</button>
        </form>
      ) : (
        <section>
          <h2>{role === "planner" ? "Ana · Planificación" : "Joel · Campo"}</h2>
          <p>
            <button disabled={busy} onClick={() => void run(refresh)}>Actualizar proyecto</button>{" "}
            <button disabled={busy} onClick={() => void run(async () => {
              const result = await backend.auth.signOut();
              if (result.error) throw new Error(result.error.message);
              setRole(null);
              setEvents([]);
            })}>Cerrar sesión</button>
          </p>
          <p>Mejor opción disponible: <strong>{best ? best.ha + " hectáreas" : "Sin combinación disponible"}</strong></p>
          {latestPlan?.sites && <p>Último plan: {latestPlan.sites.join(" + ")}{needsReview && " · Requiere revisión"}</p>}
          {role === "planner" && best && (
            <button disabled={busy} onClick={() => void write({
              kind: "plan", sites: [...best.sites], site: null, available: null, reason: null,
            })}>Guardar este plan</button>
          )}
          {role === "field" && (
            <form onSubmit={(event) => {
              event.preventDefault();
              void write({ kind: "inspection", sites: null, site, available, reason: reason.trim() });
            }}>
              <p><label>Sitio <select value={site} onChange={(event) => setSite(event.target.value as BridgeId)}>
                {SCENARIO.bridges.map((bridge) => <option key={bridge.id}>{bridge.id}</option>)}
              </select></label></p>
              <p><label><input type="checkbox" checked={available} onChange={(event) => setAvailable(event.target.checked)} /> Disponible</label></p>
              <p><label>Motivo <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} required /></label></p>
              <button disabled={busy || !reason.trim()}>Guardar inspección</button>
            </form>
          )}
          <h2>Historial compartido</h2>
          <ol>{events.map((event) => <li key={event.revision}>
            {event.kind === "plan"
              ? "Ana guardó " + event.sites?.join(" + ")
              : "Joel marcó " + event.site + (event.available ? " como disponible. " : " como no disponible. ") + event.reason}
          </li>)}</ol>
        </section>
      )}
      {message && <p role="alert">{message}</p>}
    </main>
  );
}
