import { describe, expect, it } from "vitest";
import { compareVersions, statusFor } from "./versions";

describe("compareVersions", () => {
  it("compare des versions simples", () => {
    expect(compareVersions("1.2.0", "1.3.0")).toBe(-1);
    expect(compareVersions("2.9.14", "2.9.14")).toBe(0);
    expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
  });

  it("ignore le préfixe v et les pré-releases", () => {
    expect(compareVersions("v0.2.1", "0.2.1")).toBe(0);
    expect(compareVersions("1.0.0-beta", "1.0.0")).toBe(0);
  });

  it("tolère les segments manquants", () => {
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
    expect(compareVersions("1.2", "1.2.1")).toBe(-1);
  });

  it("traite une version de registre en 4 segments", () => {
    expect(compareVersions("1.0.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("1.0.0.1", "1.0.0")).toBe(0);
    expect(statusFor("0.2.1.0", "0.2.1")).toBe("installed");
  });

  it("considère 1.2 comme antérieur à 1.2.1", () => {
    expect(statusFor("1.2", "1.2.1")).toBe("update-available");
  });
});

describe("statusFor", () => {
  it("signale l'absence d'installation", () => {
    expect(statusFor(null, "1.0.0")).toBe("not-installed");
  });

  it("signale une mise à jour disponible", () => {
    expect(statusFor("1.0.0", "1.1.0")).toBe("update-available");
  });

  it("considère installé quand à jour ou plus récent", () => {
    expect(statusFor("1.1.0", "1.1.0")).toBe("installed");
    expect(statusFor("2.0.0", "1.1.0")).toBe("installed");
    expect(statusFor("1.1.0", null)).toBe("installed");
  });
});
