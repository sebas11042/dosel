import { evaluateSelection } from "../domain/connectivity";
import { BRIDGE_IDS, createPristineStatuses, PROFILES, SCENARIO } from "../domain/scenario";
import type { ActivityEvent, BridgeId, ProfileId, ProjectSnapshot, RepositoryResult, SavedScenario } from "../domain/types";
import type { ProjectRepository, RecordInspectionInput, SaveProposalInput, UndoInspectionInput } from "./repository";

export const STORAGE_KEY = "dosel-app:v1";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function sameSiteSet(a: readonly BridgeId[], b: readonly BridgeId[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort().join(",");
  const sb = [...b].sort().join(",");
  return sa === sb;
}

export function createSeedSnapshot(now = Date.now(), activeUser: ProfileId | null = "ana"): ProjectSnapshot {
  const initial = [...SCENARIO.initial].sort() as BridgeId[];
  const evalInit = evaluateSelection(SCENARIO, initial);
  return {
    schema: 1,
    version: SCENARIO.version,
    statuses: createPristineStatuses(),
    saved: [
      {
        id: "S-01",
        sites: initial,
        ha: evalInit.largest.ha,
        nodes: evalInit.largest.order,
        baseVersion: SCENARIO.version,
        author: "system",
        at: now,
        note: "Plan inicial del escenario"
      }
    ],
    events: [
      {
        id: "E-01",
        type: "seed",
        at: now,
        actor: "system",
        version: SCENARIO.version
      }
    ],
    drafts: {
      ana: { sites: initial, baseVersion: SCENARIO.version, savedId: "S-01" },
      guest: { sites: initial, baseVersion: SCENARIO.version, savedId: null }
    },
    seen: { ana: 1, joel: 1 },
    activeUser,
    failNextSave: false,
    counters: { event: 1, saved: 1, op: 0 }
  };
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function lastAvailabilityEvent(events: readonly ActivityEvent[]): Extract<ActivityEvent, { type: "inspection" | "undo" }> | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = events[i];
    if (ev && (ev.type === "inspection" || ev.type === "undo")) return ev;
  }
  return null;
}

export class LocalProjectRepository implements ProjectRepository {
  readonly kind = "local" as const;
  private readonly storage: StorageLike | null;
  private readonly now: () => number;

  constructor(options?: { storage?: StorageLike | null; now?: () => number }) {
    this.storage = options && "storage" in options ? (options.storage ?? null) : defaultStorage();
    this.now = options?.now ?? (() => Date.now());
  }

  load(): ProjectSnapshot {
    if (this.storage) {
      try {
        const raw = this.storage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<ProjectSnapshot>;
          if (parsed && parsed.schema === 1 && parsed.statuses && parsed.drafts && parsed.saved && parsed.events) {
            return parsed as ProjectSnapshot;
          }
        }
      } catch {
        // Fallback a escenario inicial limpio si localStorage está corrupto o bloqueado
      }
    }
    return createSeedSnapshot(this.now(), "ana");
  }

  persist(snapshot: ProjectSnapshot): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Sin persistencia disponible (modo privado restrictivo o cuota agotada)
    }
  }

  setActiveUser(snapshot: ProjectSnapshot, user: ProfileId | null): ProjectSnapshot {
    const next: ProjectSnapshot = { ...snapshot, activeUser: user };
    this.persist(next);
    return next;
  }

  updateDraft(
    snapshot: ProjectSnapshot,
    user: "ana" | "guest",
    sites: readonly BridgeId[],
    baseVersion?: number,
    savedId?: string | null
  ): ProjectSnapshot {
    const prev = snapshot.drafts[user];
    const next: ProjectSnapshot = {
      ...snapshot,
      drafts: {
        ...snapshot.drafts,
        [user]: {
          sites: [...new Set(sites)].sort() as BridgeId[],
          baseVersion: baseVersion ?? prev.baseVersion,
          savedId: savedId === undefined ? prev.savedId : savedId
        }
      }
    };
    this.persist(next);
    return next;
  }

  rebaseDraft(snapshot: ProjectSnapshot, user: "ana" | "guest"): ProjectSnapshot {
    const prev = snapshot.drafts[user];
    const next: ProjectSnapshot = {
      ...snapshot,
      drafts: {
        ...snapshot.drafts,
        [user]: {
          ...prev,
          baseVersion: user === "guest" ? SCENARIO.version : snapshot.version
        }
      }
    };
    this.persist(next);
    return next;
  }

  markSeen(snapshot: ProjectSnapshot, user: "ana" | "joel"): ProjectSnapshot {
    const next: ProjectSnapshot = {
      ...snapshot,
      seen: {
        ...snapshot.seen,
        [user]: snapshot.events.length
      }
    };
    this.persist(next);
    return next;
  }

  setFailNextSave(snapshot: ProjectSnapshot, enabled: boolean): ProjectSnapshot {
    const next: ProjectSnapshot = { ...snapshot, failNextSave: enabled };
    this.persist(next);
    return next;
  }

  saveProposal(
    snapshot: ProjectSnapshot,
    input: SaveProposalInput
  ): RepositoryResult<{ snapshot: ProjectSnapshot; saved: SavedScenario }> {
    const profile = PROFILES[input.actor];
    if (profile.role !== "planner") {
      return {
        ok: false,
        error: {
          code: "FORBIDDEN",
          message:
            profile.role === "guest"
              ? "El perfil invitado trabaja en una copia aislada y no guarda propuestas en el proyecto."
              : "Solo el equipo de planificación puede guardar propuestas."
        }
      };
    }

    const uniqueSites = [...new Set(input.sites)].sort() as BridgeId[];
    if (uniqueSites.length !== SCENARIO.budget) {
      return {
        ok: false,
        error: {
          code: "INVALID_SELECTION",
          message: `Debes elegir exactamente ${SCENARIO.budget} sitios distintos antes de guardar.`
        }
      };
    }

    const blocked = uniqueSites.filter((id) => snapshot.statuses[id].state === "excluded");
    if (blocked.length > 0) {
      return {
        ok: false,
        error: {
          code: "SITE_EXCLUDED",
          message: `No se puede guardar porque ${blocked.join(", ")} está excluido en la disponibilidad v${snapshot.version}.`
        }
      };
    }

    if (input.expectedVersion !== snapshot.version) {
      return {
        ok: false,
        error: {
          code: "VERSION_CONFLICT",
          message: `La disponibilidad cambió de v${input.expectedVersion} a v${snapshot.version} mientras editabas. El borrador se conservó.`,
          fromVersion: input.expectedVersion,
          toVersion: snapshot.version
        }
      };
    }

    if (snapshot.failNextSave) {
      const next = { ...snapshot, failNextSave: false };
      this.persist(next);
      return {
        ok: false,
        error: {
          code: "NETWORK_ERROR",
          message: "No se pudo guardar (fallo de red simulado). Reintentar reutiliza la misma clave y no duplica el registro.",
          retryKey: input.retryKey
        }
      };
    }

    // Idempotencia: una segunda solicitud con la misma retryKey devuelve el registro existente sin duplicar.
    const existing = snapshot.saved.find((s) => s.opKey === input.retryKey);
    if (existing) {
      const synced = this.updateDraft(snapshot, "ana", existing.sites, existing.baseVersion, existing.id);
      return { ok: true, data: { snapshot: synced, saved: existing } };
    }

    const evaluation = evaluateSelection(SCENARIO, uniqueSites);
    const savedCounter = snapshot.counters.saved + 1;
    const eventCounter = snapshot.counters.event + 1;
    const at = this.now();
    const saved: SavedScenario = {
      id: `S-${String(savedCounter).padStart(2, "0")}`,
      sites: uniqueSites,
      ha: evaluation.largest.ha,
      nodes: evaluation.largest.order,
      baseVersion: snapshot.version,
      author: input.actor,
      at,
      opKey: input.retryKey
    };

    const event: ActivityEvent = {
      id: `E-${String(eventCounter).padStart(2, "0")}`,
      type: "save",
      at,
      actor: input.actor,
      version: snapshot.version,
      saved: saved.id,
      sites: saved.sites,
      ha: saved.ha
    };

    const next: ProjectSnapshot = {
      ...snapshot,
      saved: [...snapshot.saved, saved],
      events: [...snapshot.events, event],
      drafts: {
        ...snapshot.drafts,
        ana: {
          sites: saved.sites,
          baseVersion: snapshot.version,
          savedId: saved.id
        }
      },
      seen: {
        ...snapshot.seen,
        ana: snapshot.events.length + 1
      },
      counters: {
        ...snapshot.counters,
        saved: savedCounter,
        event: eventCounter
      }
    };
    this.persist(next);
    return { ok: true, data: { snapshot: next, saved } };
  }

  recordInspection(
    snapshot: ProjectSnapshot,
    input: RecordInspectionInput
  ): RepositoryResult<{ snapshot: ProjectSnapshot; eventId: string }> {
    const profile = PROFILES[input.actor];
    if (profile.role !== "field") {
      return {
        ok: false,
        error: {
          code: "FORBIDDEN",
          message: "Solo el equipo de campo puede registrar inspecciones de sitio."
        }
      };
    }

    if (!BRIDGE_IDS.includes(input.site)) {
      return {
        ok: false,
        error: { code: "INVALID_INSPECTION", message: "Sitio no reconocido." }
      };
    }

    const current = snapshot.statuses[input.site];
    if (current.state === input.state) {
      return {
        ok: false,
        error: { code: "INVALID_INSPECTION", message: "El sitio ya tiene ese estado." }
      };
    }

    if ((input.state === "excluded" || input.state === "inconclusive") && !input.reason.trim()) {
      return {
        ok: false,
        error: {
          code: "INVALID_INSPECTION",
          message: "Indica el motivo: es obligatorio para excluir o dejar una inspección pendiente."
        }
      };
    }

    if (!input.date.trim()) {
      return {
        ok: false,
        error: { code: "INVALID_INSPECTION", message: "Indica la fecha de la visita." }
      };
    }

    if (input.expectedVersion !== snapshot.version) {
      return {
        ok: false,
        error: {
          code: "VERSION_CONFLICT",
          message: `La disponibilidad cambió a v${snapshot.version}. Actualiza antes de registrar.`,
          fromVersion: input.expectedVersion,
          toVersion: snapshot.version
        }
      };
    }

    const at = this.now();
    const eventCounter = snapshot.counters.event + 1;
    const eventId = `E-${String(eventCounter).padStart(2, "0")}`;
    const versionTo = snapshot.version + 1;
    const nextStatus = {
      state: input.state,
      reason: input.reason.trim(),
      date: input.date,
      by: input.actor,
      at,
      eventId
    };

    const event: ActivityEvent = {
      id: eventId,
      type: "inspection",
      at,
      actor: input.actor,
      site: input.site,
      from: current,
      to: nextStatus,
      versionFrom: snapshot.version,
      versionTo
    };

    const next: ProjectSnapshot = {
      ...snapshot,
      version: versionTo,
      statuses: {
        ...snapshot.statuses,
        [input.site]: nextStatus
      },
      events: [...snapshot.events, event],
      seen: {
        ...snapshot.seen,
        joel: snapshot.events.length + 1
      },
      counters: {
        ...snapshot.counters,
        event: eventCounter
      }
    };
    this.persist(next);
    return { ok: true, data: { snapshot: next, eventId } };
  }

  undoInspection(snapshot: ProjectSnapshot, input: UndoInspectionInput): RepositoryResult<{ snapshot: ProjectSnapshot }> {
    const profile = PROFILES[input.actor];
    if (profile.role !== "field") {
      return {
        ok: false,
        error: { code: "FORBIDDEN", message: "Solo el equipo de campo puede deshacer un registro de inspección." }
      };
    }

    const last = lastAvailabilityEvent(snapshot.events);
    if (!last || last.type !== "inspection" || last.id !== input.eventId || last.actor !== input.actor) {
      return {
        ok: false,
        error: {
          code: "CANNOT_UNDO",
          message: "No se puede deshacer: existen cambios posteriores o el evento pertenece a otra persona."
        }
      };
    }

    const at = this.now();
    const eventCounter = snapshot.counters.event + 1;
    const versionTo = snapshot.version + 1;
    const event: ActivityEvent = {
      id: `E-${String(eventCounter).padStart(2, "0")}`,
      type: "undo",
      at,
      actor: input.actor,
      site: last.site,
      ref: last.id,
      from: last.to,
      to: last.from,
      versionFrom: snapshot.version,
      versionTo
    };

    const next: ProjectSnapshot = {
      ...snapshot,
      version: versionTo,
      statuses: {
        ...snapshot.statuses,
        [last.site]: { ...last.from }
      },
      events: [...snapshot.events, event],
      seen: {
        ...snapshot.seen,
        joel: snapshot.events.length + 1
      },
      counters: {
        ...snapshot.counters,
        event: eventCounter
      }
    };
    this.persist(next);
    return { ok: true, data: { snapshot: next } };
  }

  reset(keepUser: ProfileId | null): ProjectSnapshot {
    if (this.storage) {
      try {
        this.storage.removeItem(STORAGE_KEY);
      } catch {
        // Ignorar si no hay almacenamiento
      }
    }
    const fresh = createSeedSnapshot(this.now(), keepUser);
    this.persist(fresh);
    return fresh;
  }
}

export function isDraftDirty(snapshot: ProjectSnapshot, user: "ana" | "guest"): boolean {
  const draft = snapshot.drafts[user];
  if (user === "guest") return false;
  const saved = draft.savedId ? snapshot.saved.find((s) => s.id === draft.savedId) : null;
  if (!saved) return true;
  return !sameSiteSet(saved.sites, draft.sites) || saved.baseVersion !== draft.baseVersion;
}
