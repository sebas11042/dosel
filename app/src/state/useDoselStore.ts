import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  availableSitesCount,
  bestValidCombination,
  enumerateCombinations,
  evaluateSelection,
  swapOptions
} from "../domain/connectivity";
import { BRIDGE_IDS, BRIDGE_LABELS, BRIDGE_MAP, createPristineStatuses, PROFILES, SCENARIO, SITE_STATE_SHORT } from "../domain/scenario";
import type { BasemapMode } from "../domain/mapSources";
import type {
  ActivityEvent,
  BridgeId,
  CombinationEntry,
  EvaluationResult,
  ProfileId,
  ProjectSnapshot,
  RepositoryError,
  SavedScenario,
  SiteInspectionState,
  SiteStatus
} from "../domain/types";
import { isDraftDirty, lastAvailabilityEvent, LocalProjectRepository, STORAGE_KEY } from "../services/localRepository";
import { amplifyRepository } from "../services/amplifyRepository";
import type { Member, SharedState } from "../services/amplifyRepository";
import type { ProjectRepository } from "../services/repository";

export type BasemapStatus = "loading" | "ready" | "error";
export type MapDisplayMode = "map" | "network";
export type PanelViewMode = "plan" | "compare";

export interface PreviewInfo {
  readonly ha: number;
  readonly delta: number;
  readonly text: string;
}

export interface ToastMessage {
  readonly id: number;
  readonly text: string;
  readonly undoEventId?: string;
}

export interface FieldFormState {
  readonly site: BridgeId;
  readonly state: Exclude<SiteInspectionState, "none"> | null;
  readonly reason: string | null;
  readonly detail: string;
  readonly date: string;
  readonly error: string | null;
}

export interface SavedReviewInfo {
  readonly invalidSites: readonly BridgeId[];
  readonly requiresReview: boolean;
  readonly changedAfterSave: boolean;
  readonly lastAffecting?: Extract<ActivityEvent, { type: "inspection" | "undo" }>;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function signedDelta(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "±0";
}

export function pairLabel(sites: readonly BridgeId[]): string {
  return [...sites].sort().join(" + ");
}

export function pairHumanLabel(sites: readonly BridgeId[]): string {
  return [...sites]
    .sort()
    .map((id) => BRIDGE_LABELS[id].name)
    .join(" + ");
}

export function sameSiteSet(a: readonly BridgeId[], b: readonly BridgeId[]): boolean {
  if (a.length !== b.length) return false;
  return [...a].sort().join(",") === [...b].sort().join(",");
}

export function formatTime(ts: number): string {
  return new Intl.DateTimeFormat("es-CR", { hour: "2-digit", minute: "2-digit" }).format(new Date(ts));
}

export function formatDateISO(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat("es-CR", { day: "numeric", month: "short", year: "numeric" }).format(new Date(y, m - 1, d));
}

export function actorDisplayName(actor: ProfileId | "system"): string {
  if (actor === "system") return "Sistema";
  return PROFILES[actor].name;
}

function initialBasemapFailFlag(): boolean {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  return params.get("basemap") === "fail" || params.get("offlineMap") === "1";
}

export type ConnectedProject = { member: Member; initial: SharedState; logout(): Promise<void> };

export function useDoselStore(customRepo?: ProjectRepository, connected?: ConnectedProject) {
  const repoRef = useRef<ProjectRepository>(customRepo ?? new LocalProjectRepository(connected ? { storage: null } : undefined));
  const repo = repoRef.current;

  const [snapshot, setSnapshot] = useState<ProjectSnapshot>(() => connected?.initial.snapshot ?? repo.load());
  const [hoverBridge, setHoverBridge] = useState<BridgeId | null>(null);
  const [focusBridge, setFocusBridge] = useState<BridgeId | null>(null);
  const [movingBridge, setMovingBridge] = useState<BridgeId | null>(null);
  const [hypoOpen, setHypoOpen] = useState(false);
  const [saveError, setSaveError] = useState<RepositoryError | null>(null);
  const [pendingRetryKey, setPendingRetryKey] = useState<string | null>(null);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [noticeFrom, setNoticeFrom] = useState<number | null>(() => (snapshot.activeUser === "ana" ? snapshot.seen.ana : null));
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [fieldForm, setFieldForm] = useState<FieldFormState>(() => ({
    site: SCENARIO.incident.site,
    state: null,
    reason: null,
    detail: "",
    date: todayISO(),
    error: null
  }));
  const [basemapStatus, setBasemapStatus] = useState<BasemapStatus>(() => (initialBasemapFailFlag() ? "error" : "loading"));
  const [basemapErrorReason, setBasemapErrorReason] = useState<string | null>(() =>
    initialBasemapFailFlag() ? "Fallo del mapa base simulado por parámetro de prueba." : null
  );
  const [mapDisplayMode, setMapDisplayMode] = useState<MapDisplayMode>(() => (initialBasemapFailFlag() ? "network" : "map"));
  const [basemapMode, setBasemapMode] = useState<BasemapMode>("map");
  const [panelMode, setPanelMode] = useState<PanelViewMode>("plan");
  const [previewSites, setPreviewSites] = useState<readonly BridgeId[] | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [basemapAttempt, setBasemapAttempt] = useState(0);
  const [simulateBasemapFailure, setSimulateBasemapFailure] = useState<boolean>(() => initialBasemapFailFlag());
  const [pulseToken, setPulseToken] = useState(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : false
  );

  const revision = useRef(connected?.initial.revision ?? 0);
  const operation = useRef(false);
  const [syncing, setSyncing] = useState(false);

  const transact = useCallback(async (work: () => Promise<void>) => {
    if (operation.current) return;
    operation.current = true;
    setSyncing(true);
    try {
      await work();
    } finally {
      operation.current = false;
      setSyncing(false);
    }
  }, []);

  // Sincronizar cambios entre pestañas del mismo navegador
  useEffect(() => {
    if (connected) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setSnapshot(repo.load());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [repo, connected]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.undoEventId ? 10000 : 4500;
    const timer = window.setTimeout(() => {
      setToast((cur) => (cur && cur.id === toast.id ? null : cur));
    }, ms);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback((text: string, undoEventId?: string) => {
    setToast({ id: Date.now(), text, undoEventId });
  }, []);

  const readShared = useCallback(async (afterSave = false) => {
    if (!connected) return;
    const next = await amplifyRepository.load(connected.member);
    revision.current = next.revision;
    setSnapshot((previous) => ({
      ...next.snapshot,
      seen: previous.seen,
      drafts: !afterSave && isDraftDirty(previous, "ana")
        ? { ...next.snapshot.drafts, ana: previous.drafts.ana }
        : next.snapshot.drafts,
    }));
    return next.snapshot.saved.at(-1);
  }, [connected]);

  const refreshShared = useCallback(() => {
    void transact(async () => {
      try {
        await readShared();
        showToast("Proyecto actualizado desde Amplify.");
      } catch (error) {
        showToast(error instanceof Error ? error.message : "No se pudo actualizar el proyecto.");
      }
    });
  }, [transact, readShared, showToast]);

  const derived = useMemo(() => {
    const user = snapshot.activeUser ? PROFILES[snapshot.activeUser] : null;
    const role = user?.role ?? null;
    const isGuest = role === "guest";
    const statuses: Readonly<Record<BridgeId, SiteStatus>> = isGuest ? createPristineStatuses() : snapshot.statuses;
    const version = isGuest ? SCENARIO.version : snapshot.version;
    const excluded = BRIDGE_IDS.filter((id) => statuses[id].state === "excluded");
    const pending = BRIDGE_IDS.filter((id) => statuses[id].state === "inconclusive");
    const availableCount = availableSitesCount(SCENARIO, excluded);

    let draft = null as ProjectSnapshot["drafts"]["ana"] | null;
    let viewingSaved: SavedScenario | null = null;
    let selection: readonly BridgeId[];

    if (role === "field") {
      const anaSaved = snapshot.saved.filter((s) => s.author === "ana");
      viewingSaved = anaSaved[anaSaved.length - 1] ?? snapshot.saved[0] ?? null;
      selection = viewingSaved ? viewingSaved.sites : SCENARIO.initial;
    } else if (role === "planner") {
      draft = snapshot.drafts.ana;
      selection = draft.sites;
    } else if (role === "guest") {
      draft = snapshot.drafts.guest;
      selection = draft.sites;
    } else {
      selection = SCENARIO.initial;
    }

    const evaluation: EvaluationResult = evaluateSelection(SCENARIO, selection);
    const initialEvaluation: EvaluationResult = evaluateSelection(SCENARIO, SCENARIO.initial);
    const combos: CombinationEntry[] = enumerateCombinations(SCENARIO, { excluded });
    const shownCombos: CombinationEntry[] = hypoOpen && excluded.length > 0 ? enumerateCombinations(SCENARIO) : combos;
    const bestValid = bestValidCombination(combos);
    const bestShown = bestValidCombination(shownCombos);
    const usesExcluded = selection.filter((id) => excluded.includes(id));
    const stale = Boolean(draft && !isGuest && draft.baseVersion < version);
    const savedRecord = draft?.savedId ? snapshot.saved.find((s) => s.id === draft.savedId) ?? null : null;
    const dirty = role === "planner" ? isDraftDirty(snapshot, "ana") : false;
    const budgetFull = selection.length >= SCENARIO.budget;
    const canEdit = role === "planner" || role === "guest";
    const canSave = role === "planner";
    const canInspect = role === "field";
    const usedUnits = selection.reduce((sum, id) => sum + BRIDGE_MAP[id].cost, 0);

    // Previsualización de efecto al pasar cursor o mover un puente
    const previews: Partial<Record<BridgeId, PreviewInfo>> = {};
    if (canEdit) {
      const curHa = evaluation.largest.ha;
      const candidates = BRIDGE_IDS.filter((id) => !selection.includes(id));
      if (movingBridge) {
        for (const c of candidates) {
          const next = [...selection.filter((s) => s !== movingBridge), c];
          const ha = evaluateSelection(SCENARIO, next).largest.ha;
          previews[c] = { ha, delta: ha - curHa, text: `${ha} ha` };
        }
      } else if (hoverBridge && candidates.includes(hoverBridge)) {
        if (budgetFull) {
          const bestSwap = swapOptions(SCENARIO, selection, hoverBridge)[0];
          if (bestSwap) {
            previews[hoverBridge] = {
              ha: bestSwap.ha,
              delta: bestSwap.ha - curHa,
              text: `${signedDelta(bestSwap.ha - curHa)} ha`
            };
          }
        } else {
          const ha = evaluateSelection(SCENARIO, [...selection, hoverBridge]).largest.ha;
          previews[hoverBridge] = { ha, delta: ha - curHa, text: `${signedDelta(ha - curHa)} ha` };
        }
      }
    }

    const reviewBySavedId: Record<string, SavedReviewInfo> = {};
    for (const rec of snapshot.saved) {
      const invalidSites = rec.sites.filter((id) => excluded.includes(id));
      const affecting = snapshot.events.filter(
        (ev): ev is Extract<ActivityEvent, { type: "inspection" | "undo" }> =>
          (ev.type === "inspection" || ev.type === "undo") &&
          ev.versionTo > rec.baseVersion &&
          rec.sites.includes(ev.site) &&
          (["excluded", "inconclusive"].includes(ev.to.state) || ["excluded", "inconclusive"].includes(ev.from.state))
      );
      reviewBySavedId[rec.id] = {
        invalidSites,
        requiresReview: invalidSites.length > 0,
        changedAfterSave: invalidSites.length === 0 && affecting.length > 0,
        lastAffecting: affecting[affecting.length - 1]
      };
    }

    const lastAvail = lastAvailabilityEvent(snapshot.events);
    const unseenEvents =
      role === "planner" && noticeFrom !== null
        ? snapshot.events
            .slice(noticeFrom)
            .filter((ev): ev is Extract<ActivityEvent, { type: "inspection" | "undo" }> => ev.actor !== "ana" && ev.actor !== "system" && (ev.type === "inspection" || ev.type === "undo"))
        : [];

    const latestPlannerSaved = snapshot.saved.filter((s) => s.author === "ana").slice(-1)[0] ?? null;
    const flaggedSaved = snapshot.saved.find((s) => reviewBySavedId[s.id]?.requiresReview) ?? null;

    return {
      user,
      role,
      isGuest,
      statuses,
      version,
      excluded,
      pending,
      availableCount,
      draft,
      viewingSaved,
      latestPlannerSaved,
      flaggedSaved,
      selection,
      evaluation,
      initialEvaluation,
      combos,
      shownCombos,
      bestValid,
      bestShown,
      usesExcluded,
      stale,
      savedRecord,
      dirty,
      budgetFull,
      canEdit,
      canSave,
      canInspect,
      usedUnits,
      previews,
      reviewBySavedId,
      lastAvail,
      unseenEvents
    };
  }, [snapshot, hypoOpen, movingBridge, hoverBridge, noticeFrom]);

  const activeDraftOwner = (): "ana" | "guest" | null => {
    if (snapshot.activeUser === "ana") return "ana";
    if (snapshot.activeUser === "guest") return "guest";
    return null;
  };

  const applyDraftSites = useCallback(
    (sites: readonly BridgeId[], baseVersion?: number, savedId?: string | null) => {
      const owner = activeDraftOwner();
      if (!owner) {
        showToast("Sin permiso: el equipo de campo no modifica propuestas.");
        return;
      }
      setSnapshot((prev) => repo.updateDraft(prev, owner, sites, baseVersion, savedId));
      setPulseToken((t) => t + 1);
      setPendingRetryKey(null);
      setSaveError(null);
      setLastSavedId(null);
      setMovingBridge(null);
    },
    [repo, snapshot.activeUser, showToast]
  );

  const login = useCallback(
    (profileId: ProfileId) => {
      setSnapshot((prev) => repo.setActiveUser(prev, profileId));
      setNoticeFrom(profileId === "ana" ? snapshot.seen.ana : null);
      setHoverBridge(null);
      setFocusBridge(null);
      setMovingBridge(null);
      setSaveError(null);
      setLastSavedId(null);
      setMenuOpen(false);
      setConfirmOpen(false);
      setPreviewSites(null);
      setPanelMode("plan");
      if (profileId !== "ana") setHypoOpen(false);
      showToast(`Sesión activa: ${PROFILES[profileId].name} (${PROFILES[profileId].roleLabel})`);
    },
    [repo, snapshot.seen.ana, showToast]
  );

  const logout = useCallback(() => {
    if (connected) {
      void transact(async () => {
        try { await connected.logout(); }
        catch (error) { showToast(error instanceof Error ? error.message : "No se pudo cerrar sesión."); }
      });
      return;
    }
    setSnapshot((prev) => repo.setActiveUser(prev, null));
    setMenuOpen(false);
    setConfirmOpen(false);
  }, [repo, connected, transact, showToast]);

  const selectSite = useCallback(
    (id: BridgeId) => {
      if (derived.role === "field") {
        setFieldForm((cur) =>
          cur.site === id ? cur : { site: id, state: null, reason: null, detail: "", date: todayISO(), error: null }
        );
        setFocusBridge(id);
        return;
      }
      if (!derived.canEdit) return;
      setFocusBridge(id);

      if (movingBridge) {
        if (id === movingBridge) {
          setMovingBridge(null);
          return;
        }
        if (derived.selection.includes(id)) {
          setMovingBridge(id);
          return;
        }
        if (derived.statuses[id].state === "excluded" && !hypoOpen) return;
        applyDraftSites([...derived.selection.filter((s) => s !== movingBridge), id]);
        return;
      }

      if (derived.selection.includes(id)) {
        applyDraftSites(derived.selection.filter((s) => s !== id));
      } else if (derived.statuses[id].state === "excluded" && !hypoOpen) {
        // Abre el inspector sin añadir un sitio excluido al borrador.
      } else if (!derived.budgetFull) {
        applyDraftSites([...derived.selection, id]);
      }
    },
    [derived.role, derived.canEdit, derived.selection, derived.statuses, derived.budgetFull, movingBridge, hypoOpen, applyDraftSites]
  );

  const replaceBridge = useCallback(
    (outId: BridgeId, inId: BridgeId) => {
      if (!derived.canEdit) return;
      applyDraftSites([...derived.selection.filter((s) => s !== outId), inId]);
      setFocusBridge(inId);
    },
    [derived.canEdit, derived.selection, applyDraftSites]
  );

  const removeBridge = useCallback(
    (id: BridgeId) => {
      if (!derived.canEdit) return;
      applyDraftSites(derived.selection.filter((s) => s !== id));
      setFocusBridge(id);
    },
    [derived.canEdit, derived.selection, applyDraftSites]
  );

  const selectCombination = useCallback(
    (sites: readonly BridgeId[]) => {
      if (!derived.canEdit) return;
      applyDraftSites(sites);
      setFocusBridge(null);
    },
    [derived.canEdit, applyDraftSites]
  );

  const applyBestValid = useCallback(() => {
    if (!derived.bestValid || !derived.canEdit) return;
    applyDraftSites(derived.bestValid.sites, derived.version);
  }, [derived.bestValid, derived.canEdit, derived.version, applyDraftSites]);

  const rebaseDraft = useCallback(() => {
    const owner = activeDraftOwner();
    if (!owner) return;
    setSnapshot((prev) => repo.rebaseDraft(prev, owner));
    setSaveError(null);
    showToast(`Borrador recalculado con la disponibilidad v${derived.version}.`);
  }, [repo, snapshot.activeUser, derived.version, showToast]);

  const openSaved = useCallback(
    (savedId: string) => {
      if (!derived.canEdit) return;
      const rec = snapshot.saved.find((s) => s.id === savedId);
      if (!rec) return;
      applyDraftSites(rec.sites, rec.baseVersion, rec.id);
      setFocusBridge(null);
      showToast(`Abierta ${rec.id} (${pairLabel(rec.sites)}) con base v${rec.baseVersion}.`);
    },
    [derived.canEdit, snapshot.saved, applyDraftSites, showToast]
  );

  const saveProposal = useCallback(() => {
    if (!snapshot.activeUser) return;
    const key = pendingRetryKey ?? (connected ? crypto.randomUUID() : `op-${Date.now()}-${snapshot.counters.saved + 1}`);
    setPendingRetryKey(key);
    if (connected) {
      void transact(async () => {
        try {
          if (derived.draft && derived.draft.baseVersion < snapshot.version) {
            throw new Error("La disponibilidad cambió. Revisa y actualiza tu selección.");
          }
          await amplifyRepository.save({
            actor: connected.member, sites: derived.selection,
            expectedVersion: snapshot.version, retryKey: key,
          }, revision.current);
          const saved = await readShared(true);
          setPendingRetryKey(null);
          setSaveError(null);
          setLastSavedId(saved?.id ?? null);
          showToast("Propuesta guardada en el proyecto compartido.");
        } catch (error) {
          showToast(error instanceof Error ? error.message : "No se pudo guardar la propuesta.");
        }
      });
      return;
    }
    const result = repo.saveProposal(snapshot, {
      actor: snapshot.activeUser,
      sites: derived.selection,
      expectedVersion: derived.draft?.baseVersion ?? snapshot.version,
      retryKey: key
    });
    if (!result.ok) {
      // Si fue un fallo de red simulado, refrescar snapshot para limpiar failNextSave
      setSnapshot(repo.load());
      setSaveError(result.error);
      if (result.error.code === "FORBIDDEN") showToast(result.error.message);
      return;
    }
    setSnapshot(result.data.snapshot);
    setPendingRetryKey(null);
    setSaveError(null);
    setLastSavedId(result.data.saved.id);
    showToast(
      `Guardada ${result.data.saved.id} · ${pairLabel(result.data.saved.sites)} · ${result.data.saved.ha} ha · base v${result.data.saved.baseVersion}`
    );
  }, [repo, snapshot, derived.selection, derived.draft, pendingRetryKey, showToast, connected, transact, readShared]);

  const dismissNotice = useCallback(() => {
    setSnapshot((prev) => repo.markSeen(prev, "ana"));
    setNoticeFrom(null);
  }, [repo]);

  const toggleFailNextSave = useCallback(() => {
    setSnapshot((prev) => repo.setFailNextSave(prev, !prev.failNextSave));
  }, [repo]);

  const resetDemo = useCallback(() => {
    const keepUser = snapshot.activeUser ?? "ana";
    const fresh = repo.reset(keepUser);
    setSnapshot(fresh);
    setHoverBridge(null);
    setFocusBridge(null);
    setMovingBridge(null);
    setHypoOpen(false);
    setSaveError(null);
    setPendingRetryKey(null);
    setLastSavedId(null);
    setMenuOpen(false);
    setNoticeFrom(null);
    setConfirmOpen(false);
    setPanelMode("plan");
    setPreviewSites(null);
    setHistoryOpen(false);
    setFieldForm({ site: SCENARIO.incident.site, state: null, reason: null, detail: "", date: todayISO(), error: null });
    showToast("Escenario reiniciado al plan inicial de 59 ha.");
  }, [repo, snapshot.activeUser, showToast]);

  // Acciones de campo (Joel)
  const setFieldSite = useCallback((site: BridgeId) => {
    setFieldForm((cur) =>
      cur.site === site ? cur : { site, state: null, reason: null, detail: "", date: todayISO(), error: null }
    );
    setFocusBridge(site);
  }, []);

  const setFieldState = useCallback((state: Exclude<SiteInspectionState, "none">) => {
    setFieldForm((cur) => ({ ...cur, state, error: null }));
  }, []);

  const setFieldReason = useCallback((reason: string) => {
    setFieldForm((cur) => ({ ...cur, reason, error: null }));
  }, []);

  const setFieldDetail = useCallback((detail: string) => {
    setFieldForm((cur) => ({ ...cur, detail, error: null }));
  }, []);

  const setFieldDate = useCallback((date: string) => {
    setFieldForm((cur) => ({ ...cur, date, error: null }));
  }, []);

  const reviewFieldInspection = useCallback(() => {
    if (!derived.canInspect) {
      showToast("Sin permiso: solo el equipo de campo registra inspecciones.");
      return;
    }
    const curState = derived.statuses[fieldForm.site].state;
    if (!fieldForm.state) {
      setFieldForm((f) => ({ ...f, error: "Elige el resultado de la visita." }));
      return;
    }
    if (fieldForm.state === curState) {
      setFieldForm((f) => ({ ...f, error: "El sitio ya tiene ese estado." }));
      return;
    }
    if ((fieldForm.state === "excluded" || fieldForm.state === "inconclusive") && !fieldForm.reason && !fieldForm.detail.trim()) {
      setFieldForm((f) => ({ ...f, error: "Indica el motivo: es obligatorio para excluir o dejar pendiente." }));
      return;
    }
    if (!fieldForm.date) {
      setFieldForm((f) => ({ ...f, error: "Indica la fecha de la visita." }));
      return;
    }
    setConfirmOpen(true);
  }, [derived.canInspect, derived.statuses, fieldForm, showToast]);

  const confirmFieldInspection = useCallback(() => {
    if (!snapshot.activeUser || !fieldForm.state) return;
    const reasonText = [fieldForm.reason, fieldForm.detail.trim()].filter(Boolean).join(" · ");
    if (connected) {
      const state = fieldForm.state;
      void transact(async () => {
        try {
          await amplifyRepository.inspect({
            actor: connected.member, site: fieldForm.site, state, reason: reasonText,
            date: fieldForm.date, expectedVersion: snapshot.version,
          }, revision.current);
          await readShared();
          setConfirmOpen(false);
          setFieldForm((cur) => ({ site: cur.site, state: null, reason: null, detail: "", date: todayISO(), error: null }));
          showToast("Inspección guardada en el proyecto compartido.");
        } catch (error) {
          setConfirmOpen(false);
          setFieldForm((form) => ({ ...form, error: error instanceof Error ? error.message : "No se pudo guardar la inspección." }));
        }
      });
      return;
    }
    const result = repo.recordInspection(snapshot, {
      actor: snapshot.activeUser,
      site: fieldForm.site,
      state: fieldForm.state,
      reason: reasonText,
      date: fieldForm.date,
      expectedVersion: snapshot.version
    });
    if (!result.ok) {
      setConfirmOpen(false);
      setFieldForm((f) => ({ ...f, error: result.error.message }));
      return;
    }
    setSnapshot(result.data.snapshot);
    setConfirmOpen(false);
    setFieldForm((cur) => ({ site: cur.site, state: null, reason: null, detail: "", date: todayISO(), error: null }));
    showToast(
      `${fieldForm.site} registrado como ${SITE_STATE_SHORT[fieldForm.state].toLowerCase()} · disponibilidad v${result.data.snapshot.version}`,
      result.data.eventId
    );
  }, [repo, snapshot, fieldForm, showToast, connected, transact, readShared]);

  const undoInspection = useCallback(
    (eventId: string) => {
      if (!snapshot.activeUser) return;
      const result = repo.undoInspection(snapshot, { actor: snapshot.activeUser, eventId });
      if (!result.ok) {
        showToast(result.error.message);
        return;
      }
      setSnapshot(result.data.snapshot);
      showToast(
        `Registro anulado · disponibilidad v${result.data.snapshot.version}. El historial conserva ambos eventos.`
      );
    },
    [repo, snapshot, showToast]
  );

  // Gestión del mapa base y fallback
  const reportBasemapReady = useCallback(() => {
    setBasemapStatus("ready");
    setBasemapErrorReason(null);
  }, []);

  const reportBasemapError = useCallback((reason: string) => {
    setBasemapStatus("error");
    setBasemapErrorReason(reason);
    setMapDisplayMode("network");
  }, []);

  const retryBasemap = useCallback(() => {
    setSimulateBasemapFailure(false);
    setBasemapStatus("loading");
    setBasemapErrorReason(null);
    setMapDisplayMode("map");
    setBasemapAttempt((n) => n + 1);
  }, []);

  const toggleSimulateBasemapFailure = useCallback(() => {
    setSimulateBasemapFailure((prev) => {
      const next = !prev;
      if (next) {
        setBasemapStatus("error");
        setBasemapErrorReason("Fallo de carga del mapa base simulado para probar la vista de respaldo.");
        setMapDisplayMode("network");
      } else {
        setBasemapStatus("loading");
        setBasemapErrorReason(null);
        setMapDisplayMode("map");
        setBasemapAttempt((n) => n + 1);
      }
      return next;
    });
  }, []);

  const selectBasemapMode = useCallback((mode: BasemapMode) => {
    setBasemapMode(mode);
    setMapDisplayMode("map");
    if (basemapStatus === "error") {
      setSimulateBasemapFailure(false);
      setBasemapStatus("loading");
      setBasemapErrorReason(null);
      setBasemapAttempt((n) => n + 1);
    }
  }, [basemapStatus]);

  return {
    connected: Boolean(connected),
    syncing,
    snapshot,
    derived,
    ui: {
      hoverBridge,
      focusBridge,
      movingBridge,
      hypoOpen,
      saveError,
      lastSavedId,
      menuOpen,
      noticeFrom,
      toast,
      confirmOpen,
      fieldForm,
      basemapStatus,
      basemapErrorReason,
      mapDisplayMode,
      basemapMode,
      panelMode,
      previewSites,
      historyOpen,
      methodologyOpen,
      sheetExpanded,
      basemapAttempt,
      simulateBasemapFailure,
      pulseToken,
      reducedMotion
    },
    actions: {
      login,
      logout,
      refreshShared,
      selectSite,
      replaceBridge,
      removeBridge,
      selectCombination,
      applyBestValid,
      rebaseDraft,
      openSaved,
      saveProposal,
      dismissNotice,
      toggleFailNextSave,
      resetDemo,
      setHoverBridge,
      setFocusBridge,
      setMovingBridge,
      toggleHypo: () => setHypoOpen((v) => !v),
      setMenuOpen,
      dismissToast: () => setToast(null),
      setConfirmOpen,
      setFieldSite,
      setFieldState,
      setFieldReason,
      setFieldDetail,
      setFieldDate,
      reviewFieldInspection,
      confirmFieldInspection,
      undoInspection,
      setMapDisplayMode,
      selectBasemapMode,
      setPanelMode,
      setPreviewSites,
      setHistoryOpen,
      setMethodologyOpen,
      setSheetExpanded,
      reportBasemapReady,
      reportBasemapError,
      retryBasemap,
      toggleSimulateBasemapFailure
    }
  };
}

export type DoselStore = ReturnType<typeof useDoselStore>;
