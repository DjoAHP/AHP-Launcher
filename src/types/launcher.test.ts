import manifest from "../../src-tauri/resources/apps.json";
import { describe, expect, it } from "vitest";
import { APP_SLUGS } from "./launcher";

describe("APP_SLUGS", () => {
  it("reste synchronisé avec le manifeste", () => {
    const manifestSlugs = manifest.apps.map((app) => app.slug).sort();
    expect(manifestSlugs).toEqual([...APP_SLUGS].sort());
  });
});
