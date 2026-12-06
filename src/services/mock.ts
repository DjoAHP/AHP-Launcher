import manifest from "../../src-tauri/resources/apps.json";
import { statusFor } from "../lib/versions";
import type {
  AppInfo,
  Catalog,
  InstallOutcome,
  InstallPhase,
  InstallProgress,
  Settings,
} from "../types/launcher";

const LATEST: Record<string, string> = {
  screencapt: "0.2.1",
  tonelab: "2.9.14",
  vaultdev: "1.2.0",
};

const STORAGE_KEY = "ahp-launcher:installed";
const DOWNLOAD_DIR = "C:\\Users\\demo\\AppData\\Local\\AHP\\Launcher\\downloads";

const listeners = new Set<(progress: InstallProgress) => void>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function readInstalled(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function writeInstalled(value: Record<string, string>): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
}

export function mockCatalog(): Catalog {
  const installed = readInstalled();
  const apps: AppInfo[] = manifest.apps.map((app) => {
    const latest = LATEST[app.slug] ?? null;
    const installedVersion = installed[app.slug] ?? null;
    return {
      slug: app.slug,
      namePrefix: app.namePrefix,
      nameSuffix: app.nameSuffix,
      description: app.description,
      repoUrl: `https://github.com/${app.repo}`,
      latestVersion: latest,
      installedVersion,
      status: statusFor(installedVersion, latest),
      executableFound: installedVersion !== null,
    };
  });

  return {
    apps,
    checkedAt: new Date().toISOString(),
    fromCache: false,
    warning: null,
  };
}

export function mockSettings(): Settings {
  return { downloadDir: DOWNLOAD_DIR };
}

export function mockListen(handler: (progress: InstallProgress) => void): () => void {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

function emit(slug: string, phase: InstallPhase, downloaded: number, total: number): void {
  const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
  listeners.forEach((listener) => listener({ slug, phase, downloaded, total, percent }));
}

export async function mockInstall(slug: string): Promise<InstallOutcome> {
  const total = 3_000_000;
  for (let step = 1; step <= 20; step += 1) {
    emit(slug, "downloading", Math.round((total * step) / 20), total);
    await sleep(60);
  }
  emit(slug, "verifying", total, total);
  await sleep(400);
  emit(slug, "installing", total, total);
  await sleep(900);
  const version = LATEST[slug] ?? "0.0.0";
  writeInstalled({ ...readInstalled(), [slug]: version });
  return { slug, installedVersion: version, cancelled: false };
}
