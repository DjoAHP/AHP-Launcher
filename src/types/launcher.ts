export type AppStatus = "not-installed" | "installed" | "update-available";

export type InstallPhase = "downloading" | "verifying" | "installing";

export type CardPhase = "idle" | InstallPhase;

export interface AppInfo {
  slug: string;
  namePrefix: string;
  nameSuffix: string;
  description: string;
  repoUrl: string;
  latestVersion: string | null;
  installedVersion: string | null;
  status: AppStatus;
  executableFound: boolean;
}

export interface Catalog {
  apps: AppInfo[];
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
