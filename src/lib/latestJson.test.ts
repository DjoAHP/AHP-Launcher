import { describe, expect, it } from "vitest";
import { buildLatestJson } from "./latestJson";

describe("buildLatestJson", () => {
  const json = buildLatestJson({
    version: "0.2.0",
    pubDate: "2026-12-08T12:00:00Z",
    nsis: { filename: "AHP Launcher_0.2.0_x64-setup.exe", signature: "sig-nsis" },
    msi: { filename: "AHP Launcher_0.2.0_x64_en-US.msi", signature: "sig-msi" },
  });

  it("publie la version et la date", () => {
    expect(json.version).toBe("0.2.0");
    expect(json.pub_date).toBe("2026-12-08T12:00:00Z");
  });

  it("expose les trois clés de plateforme", () => {
    expect(Object.keys(json.platforms).sort()).toEqual([
      "windows-x86_64",
      "windows-x86_64-msi",
      "windows-x86_64-nsis",
    ]);
  });

  it("encode les espaces des noms de fichiers", () => {
    expect(json.platforms["windows-x86_64-nsis"].url).toBe(
      "https://github.com/DjoAHP/AHP-Launcher/releases/download/v0.2.0/AHP%20Launcher_0.2.0_x64-setup.exe",
    );
    expect(json.platforms["windows-x86_64-msi"].url).toBe(
      "https://github.com/DjoAHP/AHP-Launcher/releases/download/v0.2.0/AHP%20Launcher_0.2.0_x64_en-US.msi",
    );
  });

  it("fait pointer le repli générique sur l'installeur NSIS", () => {
    expect(json.platforms["windows-x86_64"]).toEqual(json.platforms["windows-x86_64-nsis"]);
  });
});
