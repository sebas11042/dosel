/// <reference types="vite/client" />
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { evaluateSelection } from "../domain/connectivity";
import { SCENARIO } from "../domain/scenario";
import type { ActivityEvent, BridgeId, ProjectSnapshot, SavedScenario, SiteStatus } from "../domain/types";
import { createSeedSnapshot } from "./localRepository";
import type { RecordInspectionInput, SaveProposalInput } from "./repository";

const url = import.meta.env.VITE_DOSEL_BACKEND_URL as string | undefined;
const key = import.meta.env.VITE_DOSEL_BACKEND_KEY as string | undefined;
const client = url && key ? createClient(url, key, {
  auth: { authMode: "token", sessionStore: "sessionStorage" }
}) : null;

export type Member = "ana" | "joel";
export type SharedState = { snapshot: ProjectSnapshot; revision: number };
type Row = {
  revision: number;
  kind: "plan" | "inspection";
  sites: BridgeId[] | null;
  site: BridgeId | null;
  available: boolean | null;
  reason: string | null;
  created_at: string;
  inspected_on: string | null;
  inspection_state: Exclude<SiteStatus["state"], "none"> | null;
};

export function projectEvents(rows: readonly Row[], member: Member): SharedState {
  const base = createSeedSnapshot(0, member);
  const statuses = { ...base.statuses };
  const saved: SavedScenario[] = [...base.saved];
  const events: ActivityEvent[] = [...base.events];
  let version = base.version;
  for (const row of rows) {
    const id = "A-" + row.revision;
    const at = Date.parse(row.created_at);
    if (row.kind === "plan" && row.sites) {
      const result = evaluateSelection(SCENARIO, row.sites);
      const plan: SavedScenario = {
        id: "S-" + String(saved.length + 1).padStart(2, "0"), sites: row.sites,
        ha: result.largest.ha, nodes: result.largest.order, baseVersion: version,
        author: "ana", at,
      };
      saved.push(plan);
      events.push({ id, type: "save", at, actor: "ana", version, saved: plan.id, sites: plan.sites, ha: plan.ha });
    } else if (row.kind === "inspection" && row.site) {
      const from = statuses[row.site];
      const to: SiteStatus = {
        state: row.inspection_state ?? (row.available ? "viable" : "excluded"),
        date: row.inspected_on ?? row.created_at.slice(0, 10), reason: row.reason ?? "",
        by: "joel", at, eventId: id,
      };
      statuses[row.site] = to;
      events.push({ id, type: "inspection", at, actor: "joel", versionFrom: version, versionTo: ++version, site: row.site, from, to });
    }
  }
  const latest = saved.at(-1)!;
  return {
    revision: rows.at(-1)?.revision ?? 0,
    snapshot: {
      ...base, version, statuses, saved, events,
      drafts: { ...base.drafts, ana: { sites: latest.sites, savedId: latest.id, baseVersion: latest.baseVersion } },
      counters: { ...base.counters, saved: saved.length, event: events.length },
    },
  };
}

function backend() {
  if (!client) throw new Error("El backend de Amplify no está configurado para esta ejecución.");
  return client;
}

export const amplifyRepository = {
  enabled: Boolean(client),
  async member(): Promise<Member | null> {
    const sdk = backend();
    const result = await sdk.auth.getSession();
    if (result.error) throw new Error(result.error.message);
    if (!result.data.session) return null;
    const membership = await sdk.from("dosel_members").select("role").maybeSingle();
    if (membership.error) throw new Error(membership.error.message);
    if (membership.data?.role === "planner") return "ana";
    if (membership.data?.role === "field") return "joel";
    throw new Error("Esta cuenta no tiene acceso al proyecto DOSEL.");
  },
  async signIn(email: string, password: string) {
    const result = await backend().auth.signIn.email({ email, password });
    if (result.error) throw new Error(result.error.message);
  },
  async signOut() {
    const result = await backend().auth.signOut();
    if (result.error) throw new Error(result.error.message);
  },
  async load(member: Member): Promise<SharedState> {
    const rows: Row[] = [];
    const fields = "revision,kind,sites,site,available,reason,created_at,inspection_state,inspected_on";
    for (;;) {
      const result = await backend().from("dosel_events").select(fields)
        .gt("revision", rows.at(-1)?.revision ?? 0).order("revision").limit(100);
      if (result.error) throw new Error(result.error.message);
      const page = result.data as Row[];
      rows.push(...page);
      if (page.length < 100) return projectEvents(rows, member);
    }
  },
  async save(input: SaveProposalInput, revision: number) {
    await insert({ kind: "plan", sites: [...input.sites] }, revision, input.retryKey);
  },
  async inspect(input: RecordInspectionInput, revision: number) {
    await insert({
      kind: "inspection", site: input.site, available: input.state !== "excluded",
      inspection_state: input.state, inspected_on: input.date, reason: input.reason || "Lugar disponible",
    }, revision, crypto.randomUUID());
  },
};

async function insert(fields: Record<string, unknown>, revision: number, requestId: string) {
  const events = backend().from("dosel_events");
  const { error } = await events.insert({ ...fields, expected_revision: revision, request_id: requestId });
  if (!error) return;
  const existing = await backend().from("dosel_events").select("request_id").eq("request_id", requestId).maybeSingle();
  if (!existing.data) throw new Error(error.message);
}
