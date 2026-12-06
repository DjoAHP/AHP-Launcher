import { describe, expect, it } from "vitest";
import { messageOf } from "./launcher";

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
