import { describe, expect, it } from "vitest";
import { portableFileName } from "./portable";

describe("portableFileName", () => {
  it("inclut la version entre le nom et le suffixe portable", () => {
    expect(portableFileName("0.3.0")).toBe("AHP-Launcher-0.3.0-portable.exe");
  });

  it("suit exactement la version fournie", () => {
    expect(portableFileName("1.12.4")).toBe("AHP-Launcher-1.12.4-portable.exe");
  });
});
