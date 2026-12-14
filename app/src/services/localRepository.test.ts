import { describe, expect, it } from "vitest";
import { bestValidCombination, enumerateCombinations } from "../domain/connectivity";
import { SCENARIO } from "../domain/scenario";
import { LocalProjectRepository, type StorageLike } from "./localRepository";

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

describe("LocalProjectRepository — flujo completo DOSEL", () => {
  it("reproduce 59 -> 84 -> 59, historial inmutable, recarga, reapertura y conflicto de versión", () => {
    const storage = new MemoryStorage();
    let clock = 1_765_735_200_000;
    const repo = new LocalProjectRepository({ storage, now: () => (clock += 60_000) });

    // 1. Inicio: Ana tiene P01+P03 (59 ha)
    let snap = repo.load();
    expect(snap.version).toBe(1);
    expect(snap.drafts.ana.sites).toEqual(["P01", "P03"]);

    // 2. Ana elige P01+P02 (84 ha) y guarda S-02
    snap = repo.updateDraft(snap, "ana", ["P01", "P02"]);
    const save84 = repo.saveProposal(snap, {
      actor: "ana",
      sites: ["P01", "P02"],
      expectedVersion: 1,
      retryKey: "op-1"
    });
    expect(save84.ok).toBe(true);
    if (!save84.ok) return;
    snap = save84.data.snapshot;
    expect(save84.data.saved.id).toBe("S-02");
    expect(save84.data.saved.ha).toBe(84);

    // 3. Joel marca P02 como inviable -> v2
    const excl = repo.recordInspection(snap, {
      actor: "joel",
      site: "P02",
      state: "excluded",
      reason: "Sin punto de apoyo confirmado",
      date: "2026-12-14",
      expectedVersion: 1
    });
    expect(excl.ok).toBe(true);
    if (!excl.ok) return;
    snap = excl.data.snapshot;
    expect(snap.version).toBe(2);
    expect(snap.statuses.P02.state).toBe("excluded");

    // 4. Recarga simulada desde localStorage: conserva S-02 (84 ha) y P02 excluido
    const reloaded = repo.load();
    expect(reloaded.version).toBe(2);
    expect(reloaded.saved.find((s) => s.id === "S-02")?.ha).toBe(84);
    const combosAfter = enumerateCombinations(SCENARIO, { excluded: ["P02"] });
    expect(combosAfter.filter((c) => c.valid)).toHaveLength(6);
    expect(bestValidCombination(combosAfter)?.ha).toBe(59);

    // 5. Conflicto optimista si Ana intenta guardar S-01 (base v1) contra v2
    const conflict = repo.saveProposal(reloaded, {
      actor: "ana",
      sites: ["P01", "P03"],
      expectedVersion: 1,
      retryKey: "op-2"
    });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.error.code).toBe("VERSION_CONFLICT");

    // 6. Reapertura real de P02 por Joel -> v3 y vuelven 84 ha
    const reopen = repo.recordInspection(reloaded, {
      actor: "joel",
      site: "P02",
      state: "viable",
      reason: "Nuevo árbol de anclaje confirmado",
      date: "2026-12-14",
      expectedVersion: 2
    });
    expect(reopen.ok).toBe(true);
    if (!reopen.ok) return;
    expect(reopen.data.snapshot.version).toBe(3);
    expect(reopen.data.snapshot.statuses.P02.state).toBe("viable");
    expect(reopen.data.snapshot.events).toHaveLength(4);
  });

  it("bloquea permisos cruzados y mantiene idempotencia ante fallo de red", () => {
    const repo = new LocalProjectRepository({ storage: new MemoryStorage() });
    let snap = repo.load();

    // Invitado y Campo no pueden guardar propuestas
    expect(repo.saveProposal(snap, { actor: "guest", sites: ["P01", "P02"], expectedVersion: 1, retryKey: "k1" }).ok).toBe(false);
    expect(repo.saveProposal(snap, { actor: "joel", sites: ["P01", "P02"], expectedVersion: 1, retryKey: "k2" }).ok).toBe(false);

    // Planificación no puede registrar inspecciones
    expect(
      repo.recordInspection(snap, {
        actor: "ana",
        site: "P02",
        state: "excluded",
        reason: "Motivo",
        date: "2026-12-14",
        expectedVersion: 1
      }).ok
    ).toBe(false);

    // Fallo de red + reintento idempotente no duplica
    snap = repo.setFailNextSave(snap, true);
    const failed = repo.saveProposal(snap, { actor: "ana", sites: ["P01", "P02"], expectedVersion: 1, retryKey: "op-idem" });
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.error.code).toBe("NETWORK_ERROR");

    const loaded = repo.load();
    const ok1 = repo.saveProposal(loaded, { actor: "ana", sites: ["P01", "P02"], expectedVersion: 1, retryKey: "op-idem" });
    expect(ok1.ok).toBe(true);
    if (!ok1.ok) return;
    const ok2 = repo.saveProposal(ok1.data.snapshot, { actor: "ana", sites: ["P01", "P02"], expectedVersion: 1, retryKey: "op-idem" });
    expect(ok2.ok).toBe(true);
    if (!ok2.ok) return;
    expect(ok2.data.snapshot.saved).toHaveLength(2);
  });
});
