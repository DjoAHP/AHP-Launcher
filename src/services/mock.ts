import manifest from "../../src-tauri/resources/apps.json";
import { statusFor } from "../lib/versions";
import type {
  AppInfo,
  AppSlug,
  Catalog,
  InstallOutcome,
  InstallPhase,
  InstallProgress,
  LauncherUpdate,
  Settings,
  UpdatePhase,
  UpdateProgress,
  WebAppInfo,
  WebSlug,
} from "../types/launcher";

/** Dernière version publiée, par slug. La clé typée force l'alignement sur l'union. */
const LATEST: Record<AppSlug, string> = {
  screencapt: "0.2.1",
  tonelab: "2.9.14",
  vaultdev: "1.2.0",
  logassist: "3.5.2",
};

const STORAGE_KEY = "ahp-launcher:installed";
const SETTINGS_KEY = "ahp-launcher:settings";
const DOWNLOAD_DIR = "C:\\Users\\demo\\AppData\\Local\\AHP\\Launcher\\downloads";

/** Dossiers factices renvoyés en alternance par le sélecteur mock. */
const PICKED_DIRS = ["C:\\AHP\\Téléchargements", "C:\\AHP\\Installateurs"];

/** Forme sérialisée d'une erreur Tauri (`invoke` rejette un objet, pas une Error). */
const UNKNOWN_APP = { code: "MANIFEST_INVALID", message: "Logiciel inconnu." };

const listeners = new Set<(progress: InstallProgress) => void>();

let pickCount = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Paramètre d'URL pour déclencher un échec en mode navigateur :
 * `?fail=vaultdev`.
 */
function forcedFailure(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("fail");
  } catch {
    return null;
  }
}

/**
 * Paramètre d'URL pour déclencher une annulation : `?cancel=tonelab`.
 */
function forcedCancel(): string | null {
  try {
    return new URLSearchParams(window.location.search).get("cancel");
  } catch {
    return null;
  }
}

/** Version connue pour un slug arbitraire, ou `null` si le slug est inconnu. */
function latestFor(slug: string): string | null {
  return (LATEST as Record<string, string | undefined>)[slug] ?? null;
}

/**
 * Ne conserve que les entrées dont la valeur est une chaîne, sinon un
 * `{"screencapt": 5}` corrompu ferait planter `statusFor` (`version.trim`).
 */
function readInstalled(): Record<string, string> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as unknown;
    if (!raw || typeof raw !== "object") {
      return {};
    }
    const entries = Object.entries(raw as Record<string, unknown>).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    );
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

function writeInstalled(value: Record<string, string>): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
}

function readSettings(): Settings {
  try {
    const raw = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "{}") as unknown;
    if (raw && typeof raw === "object") {
      const { downloadDir } = raw as { downloadDir?: unknown };
      if (typeof downloadDir === "string" && downloadDir.trim() !== "") {
        return { downloadDir };
      }
    }
  } catch {
    // Stockage corrompu : on retombe silencieusement sur la valeur par défaut.
  }
  return { downloadDir: DOWNLOAD_DIR };
}

export function mockCatalog(): Catalog {
  const installed = readInstalled();
  const apps: AppInfo[] = manifest.apps.map((app) => {
    // Seul endroit où le JSON non typé rejoint l'union : cast local et explicite.
    const slug = app.slug as AppSlug;
    const latest = latestFor(slug);
    const installedVersion = installed[slug] ?? null;
    return {
      slug,
      namePrefix: app.namePrefix,
      nameSuffix: app.nameSuffix,
      description: app.description,
      descriptionLong: (app as { descriptionLong?: string }).descriptionLong ?? null,
      repoUrl: `https://github.com/${app.repo}`,
      latestVersion: latest,
      installedVersion,
      status: statusFor(installedVersion, latest),
      executableFound: installedVersion !== null,
    };
  });

  const webApps: WebAppInfo[] = manifest.webApps.map((app) => ({
    // Cast local, même principe que pour les logiciels.
    slug: app.slug as WebSlug,
    namePrefix: app.namePrefix,
    nameSuffix: app.nameSuffix,
    description: app.description,
    descriptionLong: (app as { descriptionLong?: string }).descriptionLong ?? null,
    repoUrl: `https://github.com/${app.repo}`,
    url: app.url,
  }));

  return {
    apps,
    webApps,
    checkedAt: new Date().toISOString(),
    fromCache: false,
    warning: null,
  };
}

export function mockSettings(): Settings {
  return readSettings();
}

export function mockSetDownloadDir(path: string): Settings {
  const settings: Settings = { downloadDir: path };
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  return settings;
}

/** Alterne entre deux dossiers factices pour rendre le changement visible. */
export function mockPickDownloadDir(): string {
  const path = PICKED_DIRS[pickCount % PICKED_DIRS.length];
  pickCount += 1;
  return path;
}

export function mockOpenRepo(slug: string): void {
  const app = manifest.apps.find((entry) => entry.slug === slug);
  const web = manifest.webApps.find((entry) => entry.slug === slug);
  const repo = app?.repo ?? web?.repo;
  if (!repo) {
    throw UNKNOWN_APP;
  }
  window.open(`https://github.com/${repo}`, "_blank", "noopener");
}

export function mockOpenWebApp(slug: string): void {
  const app = manifest.webApps.find((entry) => entry.slug === slug);
  if (!app) {
    throw UNKNOWN_APP;
  }
  window.open(app.url, "_blank", "noopener,noreferrer");
}

export function mockListen(handler: (progress: InstallProgress) => void): () => void {
  listeners.add(handler);
  return () => {
    listeners.delete(handler);
  };
}

function emit(slug: string, phase: InstallPhase, downloaded: number, total: number): void {
  const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
  listeners.forEach((listener) => listener({ slug, phase, downloaded, total, percent }));
}

export async function mockInstall(slug: string): Promise<InstallOutcome> {
  // Un slug absent du manifeste doit rejeter : écrire `{"typo":"0.0.0"}` dans
  // le stockage masquerait une faute de frappe au lieu de la signaler.
  const version = latestFor(slug);
  if (!version) {
    throw UNKNOWN_APP;
  }

  const total = 3_000_000;
  for (let step = 1; step <= 20; step += 1) {
    emit(slug, "downloading", Math.round((total * step) / 20), total);
    await sleep(60);
  }
  emit(slug, "verifying", total, total);
  await sleep(400);
  emit(slug, "installing", total, total);
  await sleep(900);

  // Points de sortie manuels, pilotés par l'URL (?cancel= / ?fail=), off par défaut.
  if (forcedCancel() === slug) {
    return { slug, installedVersion: null, cancelled: true };
  }
  if (forcedFailure() === slug) {
    throw { code: "INSTALL_FAILED", message: "L'installation a échoué (code 1603)." };
  }

  writeInstalled({ ...readInstalled(), [slug]: version });
  return { slug, installedVersion: version, cancelled: false };
}

/** Abonnés au mode navigateur pour la progression de mise à jour. */
const updateListeners = new Set<(progress: UpdateProgress) => void>();

/**
 * Version simulée du launcher en mode navigateur.
 *
 * Partagée avec `getLauncherVersion` pour que le mock et le service annoncent
 * la même version : sinon un « à jour » / « mise à jour disponible » divergerait
 * entre la fenêtre et la navigation web.
 */
export const MOCK_LAUNCHER_VERSION = "0.1.0";

/** `?update=1` force le mode navigateur à simuler une mise à jour disponible. */
function wantsUpdate(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("update") === "1";
  } catch {
    return false;
  }
}

export function mockCheckLauncherUpdate(): LauncherUpdate | null {
  if (!wantsUpdate()) {
    return null;
  }
  return { currentVersion: MOCK_LAUNCHER_VERSION, version: "0.2.0", notes: null };
}

export function mockListenUpdate(handler: (progress: UpdateProgress) => void): () => void {
  updateListeners.add(handler);
  return () => {
    updateListeners.delete(handler);
  };
}

function emitUpdate(phase: UpdatePhase, downloaded: number, total: number): void {
  const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
  updateListeners.forEach((listener) => listener({ phase, downloaded, total, percent }));
}

export async function mockInstallLauncherUpdate(): Promise<void> {
  const total = 2_000_000;
  for (let step = 1; step <= 10; step += 1) {
    emitUpdate("downloading", Math.round((total * step) / 10), total);
    await sleep(80);
  }
  emitUpdate("installing", total, total);
  await sleep(600);
}
