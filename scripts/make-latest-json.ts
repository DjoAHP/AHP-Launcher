import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { buildLatestJson } from "../src/lib/latestJson";

/**
 * Renvoie l'unique fichier d'un dossier dont le nom finit par `suffix` **et**
 * contient la version cible. Le dossier `bundle` accumule les builds successifs
 * (v0.1.0, v0.2.0…) : filtrer sur `_${version}_` évite de confondre les versions.
 */
function findOne(dir: string, suffix: string, version: string): string {
  const matches = readdirSync(dir).filter(
    (name) => name.endsWith(suffix) && name.includes(`_${version}_`),
  );
  if (matches.length !== 1) {
    throw new Error(
      `Attendu 1 fichier « ${suffix} » pour la version ${version} dans ${dir}, trouvé ${matches.length}.`,
    );
  }
  return join(dir, matches[0]);
}

function read(path: string): string {
  return readFileSync(path, "utf8").trim();
}

const bundleDir = process.argv[2] ?? "src-tauri/target/release/bundle";
const version =
  process.argv[3] ??
  (JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")) as { version: string }).version;

const setupExe = findOne(join(bundleDir, "nsis"), "-setup.exe", version);
const msi = findOne(join(bundleDir, "msi"), ".msi", version);

const json = buildLatestJson({
  version,
  pubDate: new Date().toISOString(),
  nsis: { filename: basename(setupExe), signature: read(`${setupExe}.sig`) },
  msi: { filename: basename(msi), signature: read(`${msi}.sig`) },
});

writeFileSync("latest.json", `${JSON.stringify(json, null, 2)}\n`);
console.log(`latest.json écrit (version ${json.version}) :`);
console.log(JSON.stringify(json, null, 2));
