import { afterEach, describe, expect, it } from "vitest";
import { hasTauriInternals, launcher, messageOf } from "./launcher";

function setSearch(search: string): void {
  window.history.replaceState({}, "", search === "" ? "/" : `/${search}`);
}

afterEach(() => setSearch(""));

describe("messageOf", () => {
  it("lit la forme sérialisée d'une erreur Tauri", () => {
    expect(messageOf({ code: "HASH_MISMATCH", message: "Fichier corrompu." })).toBe(
      "Fichier corrompu.",
    );
  });

  it("lit une Error native", () => {
    expect(messageOf(new Error("Échec réseau"))).toBe("Échec réseau");
  });

  it("accepte une chaîne brute", () => {
    expect(messageOf("Impossible de joindre GitHub.")).toBe("Impossible de joindre GitHub.");
  });

  it("retombe sur un message français pour une forme inconnue", () => {
    expect(messageOf(undefined)).toBe("Une erreur inattendue est survenue.");
    expect(messageOf({ code: "UNEXPECTED" })).toBe("Une erreur inattendue est survenue.");
    expect(messageOf({ code: "UNEXPECTED", message: null })).toBe(
      "Une erreur inattendue est survenue.",
    );
  });
});

describe("launcher (mode mock, sans webview Tauri)", () => {
  it("ne détecte pas d'hôte Tauri en jsdom", () => {
    expect(hasTauriInternals()).toBe(false);
  });

  it("signale une mise à jour avec ?update=1", async () => {
    setSearch("?update=1");
    await expect(launcher.checkLauncherUpdate()).resolves.toEqual({
      currentVersion: "0.1.0",
      version: "0.2.0",
      notes: null,
    });
  });

  it("ne signale rien sans ?update=1", async () => {
    setSearch("");
    await expect(launcher.checkLauncherUpdate()).resolves.toBeNull();
  });

  it("renvoie un désabonnement synchrone pour la progression de mise à jour", () => {
    const stop = launcher.onUpdateProgress(() => {});
    expect(typeof stop).toBe("function");
    stop();
  });
});
