import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mockCheckLauncherUpdate,
  mockInstallLauncherUpdate,
  mockListenUpdate,
  mockOpenRepo,
  mockOpenWebApp,
} from "./mock";
import type { UpdateProgress } from "../types/launcher";

/** Remplace la query string sans recharger la page (jsdom). */
function setSearch(search: string): void {
  window.history.replaceState({}, "", search === "" ? "/" : `/${search}`);
}

afterEach(() => setSearch(""));

describe("mockCheckLauncherUpdate", () => {
  it("ne propose rien sans le paramètre ?update=1", () => {
    setSearch("");
    expect(mockCheckLauncherUpdate()).toBeNull();
  });

  it("propose une mise à jour quand l'URL contient ?update=1", () => {
    setSearch("?update=1");
    expect(mockCheckLauncherUpdate()).toEqual({
      currentVersion: "0.1.0",
      version: "0.2.0",
      notes: null,
    });
  });
});

describe("mockInstallLauncherUpdate", () => {
  it("émet dix paliers croissants puis l'installation, et se tait après désabonnement", async () => {
    // `mockInstallLauncherUpdate` pilote sa cadence via `setTimeout` : les faux
    // timers rendent l'attente déterministe et instantanée.
    vi.useFakeTimers();

    const events: UpdateProgress[] = [];
    const stop = mockListenUpdate((progress) => events.push(progress));

    const running = mockInstallLauncherUpdate();
    // 10 paliers × 80 ms de téléchargement, puis 600 ms d'installation.
    await vi.advanceTimersByTimeAsync(10 * 80 + 600);
    await running;

    const downloading = events.filter((event) => event.phase === "downloading");
    expect(downloading).toHaveLength(10);
    // Pourcentage strictement croissant : 10, 20, … 100.
    downloading.forEach((event, index) => {
      expect(event.percent).toBe((index + 1) * 10);
    });

    expect(events).toHaveLength(11);
    expect(events[10]).toEqual({
      phase: "installing",
      downloaded: 2_000_000,
      total: 2_000_000,
      percent: 100,
    });

    // Après désabonnement, une nouvelle simulation ne doit plus rien délivrer.
    // On relance une mise à jour complète : si le listener n'était pas retiré,
    // ses émissions repasseraient dans `events`.
    stop();
    const delivered = events.length;
    const runningAgain = mockInstallLauncherUpdate();
    await vi.advanceTimersByTimeAsync(10 * 80 + 600);
    await runningAgain;
    expect(events).toHaveLength(delivered);

    vi.useRealTimers();
  });
});

describe("mockOpenWebApp", () => {
  it("ouvre l'URL de l'app web dans un nouvel onglet", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mockOpenWebApp("onstage");
    expect(open).toHaveBeenCalledWith(
      "https://onstage-ahp.netlify.app/",
      "_blank",
      "noopener,noreferrer",
    );
    open.mockRestore();
  });

  it("rejette un slug inconnu", () => {
    expect(() => mockOpenWebApp("inconnue")).toThrow();
  });

  it("mockOpenRepo résout aussi une app web", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mockOpenRepo("onstage");
    expect(open).toHaveBeenCalledWith(
      "https://github.com/DjoAHP/OnStage",
      "_blank",
      "noopener",
    );
    open.mockRestore();
  });
});
