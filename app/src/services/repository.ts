import type {
  BridgeId,
  ProfileId,
  ProjectSnapshot,
  RepositoryResult,
  SavedScenario,
  SiteInspectionState
} from "../domain/types";

export interface SaveProposalInput {
  readonly actor: ProfileId;
  readonly sites: readonly BridgeId[];
  readonly expectedVersion: number;
  readonly retryKey: string;
}

export interface RecordInspectionInput {
  readonly actor: ProfileId;
  readonly site: BridgeId;
  readonly state: Exclude<SiteInspectionState, "none">;
  readonly reason: string;
  readonly date: string;
  readonly expectedVersion: number;
}

export interface UndoInspectionInput {
  readonly actor: ProfileId;
  readonly eventId: string;
}

/**
 * Contrato de persistencia y sincronización de DOSEL.
 * Hoy lo implementa `LocalProjectRepository` sobre `localStorage`.
 * En la fase AWS puede sustituirse por un adaptador remoto (Amplify Gen 3 + PostgreSQL)
 * sin tocar el motor de conectividad ni los componentes de interfaz.
 */
export interface ProjectRepository {
  readonly kind: "local" | "remote";
  load(): ProjectSnapshot;
  persist(snapshot: ProjectSnapshot): void;
  setActiveUser(snapshot: ProjectSnapshot, user: ProfileId | null): ProjectSnapshot;
  updateDraft(snapshot: ProjectSnapshot, user: "ana" | "guest", sites: readonly BridgeId[], baseVersion?: number, savedId?: string | null): ProjectSnapshot;
  rebaseDraft(snapshot: ProjectSnapshot, user: "ana" | "guest"): ProjectSnapshot;
  markSeen(snapshot: ProjectSnapshot, user: "ana" | "joel"): ProjectSnapshot;
  setFailNextSave(snapshot: ProjectSnapshot, enabled: boolean): ProjectSnapshot;
  saveProposal(snapshot: ProjectSnapshot, input: SaveProposalInput): RepositoryResult<{ snapshot: ProjectSnapshot; saved: SavedScenario }>;
  recordInspection(snapshot: ProjectSnapshot, input: RecordInspectionInput): RepositoryResult<{ snapshot: ProjectSnapshot; eventId: string }>;
  undoInspection(snapshot: ProjectSnapshot, input: UndoInspectionInput): RepositoryResult<{ snapshot: ProjectSnapshot }>;
  reset(keepUser: ProfileId | null): ProjectSnapshot;
}
