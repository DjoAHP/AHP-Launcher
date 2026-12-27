import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  Catalog,
  InstallOutcome,
  InstallProgress,
  LauncherUpdate,
  Settings,
  UpdateProgress,
} from "../types/launcher";
import {
  MOCK_LAUNCHER_VERSION,
  mockCatalog,
  mockCheckLauncherUpdate,
  mockInstall,
  mockInstallLauncherUpdate,
  mockListen,
  mockListenUpdate,
  mockOpenRepo,
  mockOpenWebApp,
  mockPickDownloadDir,
  mockSetDownloadDir,
  mockSettings,
} from "./mock";

/**
 * Sommes-nous exécutés dans la webview Tauri (vs un navigateur) ?
 *
 * Exporté en fonction (et non en constante de module) pour que les tests
 * puissent simuler un hôte Tauri et pour que le résultat ne soit pas figé au
 * moment de l'évaluation du module.
 */
export function hasTauriInternals(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export interface LauncherApi {
  getCatalog(force?: boolean): Promise<Catalog>;
  refreshVersions(): Promise<Catalog>;
  installApp(slug: string): Promise<InstallOutcome>;
  launchApp(slug: string): Promise<void>;
  openRepo(slug: string): Promise<void>;
  openWebApp(slug: string): Promise<void>;
  getSettings(): Promise<Settings>;
  pickDownloadDir(): Promise<string | null>;
  setDownloadDir(path: string): Promise<Settings>;
  openDownloadDir(): Promise<void>;
  clearDownloads(): Promise<void>;
  getLauncherVersion(): Promise<string>;
  /**
   * Abonnement aux progressions d'installation.
   *
   * Renvoie le désabonnement de façon SYNCHRONE : en React 19 (StrictMode) ou
   * avec le HMR, le nettoyage peut survenir avant que `listen` n'ait résolu.
   * Si c'est le cas, le handler est retiré dès son enregistrement effectif.
   */
  onInstallProgress(handler: (progress: InstallProgress) => void): () => void;
  /** Vérifie l'existence d'une nouvelle version du launcher (null si à jour). */
  checkLauncherUpdate(): Promise<LauncherUpdate | null>;
  /** Télécharge, vérifie et installe la mise à jour, puis relance (Windows). */
  installLauncherUpdate(): Promise<void>;
  /** Abonnement aux progressions de mise à jour (désabonnement synchrone). */
  onUpdateProgress(handler: (progress: UpdateProgress) => void): () => void;
}

export const launcher: LauncherApi = {
  async getCatalog(force = false) {
    if (!hasTauriInternals()) {
      return mockCatalog();
    }
    return invoke<Catalog>("get_catalog", { force });
  },

  async refreshVersions() {
    if (!hasTauriInternals()) {
      return mockCatalog();
    }
    return invoke<Catalog>("refresh_versions");
  },

  async installApp(slug) {
    if (!hasTauriInternals()) {
      return mockInstall(slug);
    }
    return invoke<InstallOutcome>("install_app", { slug });
  },

  async launchApp(slug) {
    if (!hasTauriInternals()) {
      return;
    }
    return invoke<void>("launch_app", { slug });
  },

  async openRepo(slug) {
    if (!hasTauriInternals()) {
      mockOpenRepo(slug);
      return;
    }
    return invoke<void>("open_repo", { slug });
  },

  async openWebApp(slug) {
    if (!hasTauriInternals()) {
      mockOpenWebApp(slug);
      return;
    }
    return invoke<void>("open_web_app", { slug });
  },

  async getSettings() {
    if (!hasTauriInternals()) {
      return mockSettings();
    }
    return invoke<Settings>("get_settings");
  },

  async pickDownloadDir() {
    if (!hasTauriInternals()) {
      return mockPickDownloadDir();
    }
    return invoke<string | null>("pick_download_dir");
  },

  async setDownloadDir(path) {
    if (!hasTauriInternals()) {
      return mockSetDownloadDir(path);
    }
    return invoke<Settings>("set_download_dir", { path });
  },

  async openDownloadDir() {
    if (!hasTauriInternals()) {
      return;
    }
    return invoke<void>("open_download_dir");
  },

  async clearDownloads() {
    if (!hasTauriInternals()) {
      return;
    }
    return invoke<void>("clear_downloads");
  },

  async getLauncherVersion() {
    if (!hasTauriInternals()) {
      return MOCK_LAUNCHER_VERSION;
    }
    return invoke<string>("get_launcher_version");
  },

  onInstallProgress(handler) {
    // En mode mock, le désabonnement est déjà synchrone : le brancher
    // directement évite d'aller-retour par une promesse (sinon le premier
    // événement, émis avant la microtâche de nettoyage, serait délivré).
    if (!hasTauriInternals()) {
      return mockListen(handler);
    }

    let stop: (() => void) | null = null;
    let cancelled = false;

    const ready = listen<InstallProgress>("install://progress", (event) => handler(event.payload));

    void ready.then(
      (dispose) => {
        // Nettoyage déjà demandé avant la résolution de `listen` : on retire
        // le handler dès qu'il est enregistré, il ne recevra donc rien.
        if (cancelled) {
          dispose();
          return;
        }
        stop = dispose;
      },
      (error: unknown) => {
        // Un échec d'abonnement ne doit pas produire de rejet non géré.
        console.error("Abonnement aux progressions impossible :", messageOf(error));
        cancelled = true;
      },
    );

    return () => {
      cancelled = true;
      stop?.();
    };
  },

  async checkLauncherUpdate() {
    if (!hasTauriInternals()) {
      return mockCheckLauncherUpdate();
    }
    return invoke<LauncherUpdate | null>("check_launcher_update");
  },

  async installLauncherUpdate() {
    if (!hasTauriInternals()) {
      return mockInstallLauncherUpdate();
    }
    return invoke<void>("install_launcher_update");
  },

  onUpdateProgress(handler) {
    if (!hasTauriInternals()) {
      return mockListenUpdate(handler);
    }

    let stop: (() => void) | null = null;
    let cancelled = false;

    const ready = listen<UpdateProgress>("launcher://update-progress", (event) =>
      handler(event.payload),
    );

    void ready.then(
      (dispose) => {
        if (cancelled) {
          dispose();
          return;
        }
        stop = dispose;
      },
      (error: unknown) => {
        console.error("Abonnement aux mises à jour impossible :", messageOf(error));
        cancelled = true;
      },
    );

    return () => {
      cancelled = true;
      stop?.();
    };
  },
};

export const windowControls = {
  minimize: () => (hasTauriInternals() ? getCurrentWindow().minimize() : Promise.resolve()),
  toggleMaximize: () =>
    hasTauriInternals() ? getCurrentWindow().toggleMaximize() : Promise.resolve(),
  close: () => (hasTauriInternals() ? getCurrentWindow().close() : Promise.resolve()),
};

const UNEXPECTED_MESSAGE = "Une erreur inattendue est survenue.";

/**
 * Extrait un message lisible d'une erreur, quelle que soit sa forme :
 * `Error`, chaîne brute, ou objet sérialisé par Tauri (`{ code, message }`).
 */
export function messageOf(error: unknown): string {
  if (typeof error === "string") {
    return error.trim() === "" ? UNEXPECTED_MESSAGE : error;
  }
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === "string" && message.trim() !== "") {
      return message;
    }
  }
  return UNEXPECTED_MESSAGE;
}
