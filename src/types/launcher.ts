export type AppStatus = "not-installed" | "installed" | "update-available";

export type InstallPhase = "downloading" | "verifying" | "installing";

export type CardPhase = "idle" | InstallPhase;

/** Source de vérité unique des slugs connus (doit rester alignée sur apps.json). */
export const APP_SLUGS = ["screencapt", "vaultdev", "tonelab", "logassist"] as const;

export type AppSlug = (typeof APP_SLUGS)[number];

/** Source de vérité unique des slugs d'applications web (alignée sur apps.json). */
export const WEB_SLUGS = ["onstage", "pdftoimage", "setlab"] as const;

export type WebSlug = (typeof WEB_SLUGS)[number];

/** Application web / PWA : pas de version, pas d'installation, juste une URL. */
export interface WebAppInfo {
  slug: WebSlug;
  namePrefix: string;
  nameSuffix: string;
  description: string;
  descriptionLong?: string | null;
  repoUrl: string;
  url: string;
}

export interface AppInfo {
  slug: AppSlug;
  namePrefix: string;
  nameSuffix: string;
  description: string;
  /** Texte long affiché en infobulle au survol de la description (barre de titre). */
  descriptionLong?: string | null;
  repoUrl: string;
  latestVersion: string | null;
  installedVersion: string | null;
  status: AppStatus;
  executableFound: boolean;
}

export interface Catalog {
  apps: AppInfo[];
  webApps: WebAppInfo[];
  checkedAt: string | null;
  fromCache: boolean;
  warning: string | null;
}

export interface Settings {
  downloadDir: string;
}

export interface InstallOutcome {
  slug: string;
  installedVersion: string | null;
  cancelled: boolean;
}

export interface InstallProgress {
  slug: string;
  phase: InstallPhase;
  downloaded: number;
  total: number;
  percent: number;
}

export interface CardRuntime {
  phase: CardPhase;
  percent: number;
  message: string | null;
}

export const IDLE_RUNTIME: CardRuntime = { phase: "idle", percent: 0, message: null };

export type UpdatePhase = "downloading" | "installing";

export interface LauncherUpdate {
  currentVersion: string;
  version: string;
  notes: string | null;
}

export interface UpdateProgress {
  phase: UpdatePhase;
  downloaded: number;
  total: number;
  percent: number;
}
