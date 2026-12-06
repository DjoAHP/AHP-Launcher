import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  Catalog,
  InstallOutcome,
  InstallProgress,
  Settings,
} from "../types/launcher";
import { mockCatalog, mockInstall, mockListen, mockSettings } from "./mock";

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface LauncherApi {
  getCatalog(force?: boolean): Promise<Catalog>;
  refreshVersions(): Promise<Catalog>;
  installApp(slug: string): Promise<InstallOutcome>;
  launchApp(slug: string): Promise<void>;
  openRepo(slug: string): Promise<void>;
  getSettings(): Promise<Settings>;
  pickDownloadDir(): Promise<string | null>;
  setDownloadDir(path: string): Promise<Settings>;
  openDownloadDir(): Promise<void>;
  clearDownloads(): Promise<void>;
  getLauncherVersion(): Promise<string>;
  onInstallProgress(handler: (progress: InstallProgress) => void): Promise<() => void>;
}

export const launcher: LauncherApi = {
  async getCatalog(force = false) {
    if (!isTauri) {
      return mockCatalog();
    }
    return invoke<Catalog>("get_catalog", { force });
  },

  async refreshVersions() {
    if (!isTauri) {
      return mockCatalog();
    }
    return invoke<Catalog>("refresh_versions");
  },

  async installApp(slug) {
    if (!isTauri) {
      return mockInstall(slug);
    }
    return invoke<InstallOutcome>("install_app", { slug });
  },

  async launchApp(slug) {
    if (!isTauri) {
      return;
    }
    return invoke<void>("launch_app", { slug });
  },

  async openRepo(slug) {
    if (!isTauri) {
      return;
    }
    return invoke<void>("open_repo", { slug });
  },

  async getSettings() {
    if (!isTauri) {
      return mockSettings();
    }
    return invoke<Settings>("get_settings");
  },

  async pickDownloadDir() {
    if (!isTauri) {
      return null;
    }
    return invoke<string | null>("pick_download_dir");
  },

  async setDownloadDir(path) {
    if (!isTauri) {
      return { downloadDir: path };
    }
    return invoke<Settings>("set_download_dir", { path });
  },

  async openDownloadDir() {
    if (!isTauri) {
      return;
    }
    return invoke<void>("open_download_dir");
  },

  async clearDownloads() {
    if (!isTauri) {
      return;
    }
    return invoke<void>("clear_downloads");
  },

  async getLauncherVersion() {
    if (!isTauri) {
      return "0.1.0";
    }
    return invoke<string>("get_launcher_version");
  },

  async onInstallProgress(handler) {
    if (!isTauri) {
      return mockListen(handler);
    }
    return listen<InstallProgress>("install://progress", (event) => handler(event.payload));
  },
};

export const windowControls = {
  minimize: () => (isTauri ? getCurrentWindow().minimize() : Promise.resolve()),
  toggleMaximize: () => (isTauri ? getCurrentWindow().toggleMaximize() : Promise.resolve()),
  close: () => (isTauri ? getCurrentWindow().close() : Promise.resolve()),
};

export function messageOf(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Une erreur inattendue est survenue.";
}
