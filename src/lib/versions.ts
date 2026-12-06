/**
 * Approximation UI du versionnage — mode mock / navigateur uniquement.
 *
 * ⚠️ L'implémentation normative est le crate Rust `semver` (voir
 * `src-tauri/src/version.rs`) : c'est lui qui décide réellement d'une
 * installation ou d'une mise à jour. Ce module ne sert qu'à l'affichage
 * optimiste et au mock.
 *
 * Les tolérances ci-dessous sont des choix d'affichage, PAS un contrat :
 * - préfixe `v` et suffixe pré-release ignorés (`1.0.0-beta` == `1.0.0`) ;
 * - segments manquants complétés par zéro (`1.2` == `1.2.0`) ;
 * - segments au-delà du troisième ignorés (`1.0.0.1` == `1.0.0`), parce que
 *   le registre Windows expose des versions en 4 segments alors que les tags
 *   GitHub n'en ont que trois.
 */
import type { AppStatus } from "../types/launcher";

/** Nombre de segments significatifs : major.minor.patch. */
const SEGMENTS = 3;

function parse(version: string): number[] {
  const core = version.trim().replace(/^v/i, "").split("-")[0];
  return core
    .split(".")
    .slice(0, SEGMENTS)
    .map((part) => {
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
