import { afterEach, describe, expect, it } from "vitest";
import { mockCheckLauncherUpdate } from "./mock";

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
