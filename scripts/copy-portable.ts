import { existsSync, mkdirSync, readdirSync, readFileSync, copyFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { portableFileName } from "../src/lib/portable";

/**
 * Copie le binaire brut de Tauri (frontend embarqué, aucune installation)
 * dans `portable/` sous le nom `AHP-Launcher-<version>-portable.exe`.
 *
 * À lancer APRÈS `npm run tauri build` (sous Windows, pour obtenir un exe
 * Windows valide). La version fait foi dans `tauri.conf.json` ; on vérifie
 * aussi `package.json` et `Cargo.toml` pour attraper un oubli de bump.
 */
function readVersion(path: string): string {
  if (path.endsWith(".json")) {
    return (JSON.parse(readFileSync(path, "utf8")) as { version: string }).version;
  }
  const raw = readFileSync(path, "utf8");
  const match = raw.match(/^\s*version\s*=\s*"([^"]+)"/m);
  if (!match) {
    throw new Error(`Version introuvable dans ${path}`);
  }
  return match[1];
}

const version = readVersion("src-tauri/tauri.conf.json");
const versions = {
  "tauri.conf.json": version,
  "package.json": readVersion("package.json"),
  "Cargo.toml": readVersion("src-tauri/Cargo.toml"),
};
for (const [file, found] of Object.entries(versions)) {
  if (found !== version) {
    throw new Error(
      `Versions désynchronisées : tauri.conf.json=${version}, ${file}=${found}. Aligne-les avant de publier le portable.`,
    );
  }
}

const source = join("src-tauri", "target", "release", "ahp-launcher.exe");
if (!existsSync(source)) {
  throw new Error(
    `Introuvable : ${source}. Lance d'abord « npm run tauri build » sous Windows (PowerShell).`,
  );
}

const outDir = "portable";
mkdirSync(outDir, { recursive: true });

// Un seul portable à la fois : les anciennes versions dans `portable/`
// prêteraient à confusion sur la version réellement copiée sur la clé.
for (const name of readdirSync(outDir)) {
  if (/^AHP-Launcher-.*-portable\.exe$/.test(name)) {
    rmSync(join(outDir, name));
  }
}

const destination = join(outDir, portableFileName(version));
copyFileSync(source, destination);

const sizeMb = (statSync(destination).size / (1024 * 1024)).toFixed(1);
console.log(`Portable prêt : ${destination} (${sizeMb} Mo, version ${version})`);
