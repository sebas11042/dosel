export type FragmentId = "A" | "B" | "C" | "D" | "E";
export type BridgeId = "P01" | "P02" | "P03" | "P04" | "P05";
export type RoleId = "planner" | "field" | "guest";
export type ProfileId = "ana" | "joel" | "guest";
export type SiteInspectionState = "none" | "viable" | "inconclusive" | "excluded";

export interface BridgeSpec {
  readonly id: BridgeId;
  readonly nodes: readonly [FragmentId, FragmentId];
  readonly cost: number;
}

export interface ScenarioSpec {
  readonly synthetic: true;
  readonly id: string;
  readonly version: number;
  readonly budget: number;
  readonly patchesHa: Readonly<Record<FragmentId, number>>;
  readonly bridges: readonly BridgeSpec[];
  readonly profiles: readonly { readonly name: string; readonly role: "planner" | "field" }[];
  readonly initial: readonly BridgeId[];
  readonly incident: {
    readonly site: BridgeId;
    readonly reason: string;
    readonly excluded: boolean;
  };
  readonly expected: {
    readonly baselineHa: number;
    readonly initialHa: number;
    readonly pairs: number;
    readonly best: readonly BridgeId[];
    readonly bestHa: number;
    readonly afterExclusion: {
      readonly pairs: number;
      readonly bestHa: number;
    };
  };
}

export interface ProfileSpec {
  readonly id: ProfileId;
  readonly name: string;
  readonly initials: string;
  readonly role: RoleId;
  readonly roleLabel: string;
  readonly team: string;
  readonly permissionsSummary: string;
}

export interface SiteStatus {
  readonly state: SiteInspectionState;
  readonly reason?: string;
  readonly date?: string;
  readonly by?: ProfileId;
  readonly at?: number;
  readonly eventId?: string;
}

export interface SavedScenario {
  readonly id: string;
  readonly sites: readonly BridgeId[];
  readonly ha: number;
  readonly nodes: readonly FragmentId[];
  readonly baseVersion: number;
  readonly author: ProfileId | "system";
  readonly at: number;
  readonly note?: string;
  readonly opKey?: string;
}

export type ActivityEvent =
  | {
      readonly id: string;
      readonly type: "seed";
      readonly at: number;
      readonly actor: "system";
      readonly version: number;
    }
  | {
      readonly id: string;
      readonly type: "save";
      readonly at: number;
      readonly actor: ProfileId;
      readonly version: number;
      readonly saved: string;
      readonly sites: readonly BridgeId[];
      readonly ha: number;
    }
  | {
      readonly id: string;
      readonly type: "inspection";
      readonly at: number;
      readonly actor: ProfileId;
      readonly site: BridgeId;
      readonly from: SiteStatus;
      readonly to: SiteStatus;
      readonly versionFrom: number;
      readonly versionTo: number;
    }
  | {
      readonly id: string;
      readonly type: "undo";
      readonly at: number;
      readonly actor: ProfileId;
      readonly site: BridgeId;
      readonly ref: string;
      readonly from: SiteStatus;
      readonly to: SiteStatus;
      readonly versionFrom: number;
      readonly versionTo: number;
    };

export interface DraftState {
  readonly sites: readonly BridgeId[];
  readonly baseVersion: number;
  readonly savedId: string | null;
}

export interface ProjectSnapshot {
  readonly schema: 1;
  readonly version: number;
  readonly statuses: Readonly<Record<BridgeId, SiteStatus>>;
  readonly saved: readonly SavedScenario[];
  readonly events: readonly ActivityEvent[];
  readonly drafts: Readonly<Record<"ana" | "guest", DraftState>>;
  readonly seen: Readonly<Record<"ana" | "joel", number>>;
  readonly activeUser: ProfileId | null;
  readonly failNextSave: boolean;
  readonly counters: {
    readonly event: number;
    readonly saved: number;
    readonly op: number;
  };
}

export interface ConnectedComponent {
  readonly nodes: readonly FragmentId[];
  readonly order: readonly FragmentId[];
  readonly ha: number;
  readonly bridges: readonly BridgeId[];
  readonly links: readonly FragmentId[];
}

export interface EvaluationResult {
  readonly sites: readonly BridgeId[];
  readonly cost: number;
  readonly budget: number;
  readonly overBudget: boolean;
  readonly components: readonly ConnectedComponent[];
  readonly componentOf: Readonly<Record<FragmentId, number>>;
  readonly largest: ConnectedComponent;
  readonly outside: readonly FragmentId[];
  readonly totalHa: number;
}

export interface CombinationEntry {
  readonly key: string;
  readonly sites: readonly [BridgeId, BridgeId];
  readonly result: EvaluationResult;
  readonly ha: number;
  readonly valid: boolean;
  readonly blockedBy: readonly BridgeId[];
}

export interface SwapOption {
  readonly out: BridgeId;
  readonly sites: readonly BridgeId[];
  readonly ha: number;
}

export type RepositoryErrorCode =
  | "FORBIDDEN"
  | "INVALID_SELECTION"
  | "SITE_EXCLUDED"
  | "VERSION_CONFLICT"
  | "NETWORK_ERROR"
  | "CANNOT_UNDO"
  | "INVALID_INSPECTION";

export interface RepositoryError {
  readonly code: RepositoryErrorCode;
  readonly message: string;
  readonly fromVersion?: number;
  readonly toVersion?: number;
  readonly retryKey?: string;
}

export type RepositoryResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: RepositoryError };
