import type { AppStatus } from "../types/launcher";

function parse(version: string): number[] {
  const core = version.trim().replace(/^v/i, "").split("-")[0];
  return core.split(".").map((part) => {
    const value = Number.parseInt(part, 10);
    return Number.isNaN(value) ? 0 : value;
  });
}

export function compareVersions(left: string, right: string): number {
  const a = parse(left);
  const b = parse(right);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) {
      return diff < 0 ? -1 : 1;
    }
  }
  return 0;
}

export function statusFor(installed: string | null, latest: string | null): AppStatus {
  if (!installed) {
    return "not-installed";
  }
  if (!latest) {
    return "installed";
  }
  return compareVersions(installed, latest) < 0 ? "update-available" : "installed";
}
