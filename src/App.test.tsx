import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCatalog: vi.fn(),
  refreshVersions: vi.fn(),
  installApp: vi.fn(),
  openWebApp: vi.fn(),
  onInstallProgress: vi.fn(),
  checkLauncherUpdate: vi.fn(),
  onUpdateProgress: vi.fn(),
}));

vi.mock("./services/launcher", () => ({
  launcher: {
    getCatalog: api.getCatalog,
    refreshVersions: api.refreshVersions,
    installApp: api.installApp,
    launchApp: vi.fn().mockResolvedValue(undefined),
    openRepo: vi.fn().mockResolvedValue(undefined),
    openWebApp: api.openWebApp,
    onInstallProgress: api.onInstallProgress,
    getSettings: vi.fn().mockResolvedValue({ downloadDir: "C:\\Downloads" }),
    getLauncherVersion: vi.fn().mockResolvedValue("0.1.0"),
    pickDownloadDir: vi.fn().mockResolvedValue(null),
    setDownloadDir: vi.fn().mockResolvedValue({ downloadDir: "C:\\Downloads" }),
    openDownloadDir: vi.fn().mockResolvedValue(undefined),
    clearDownloads: vi.fn().mockResolvedValue(undefined),
    checkLauncherUpdate: api.checkLauncherUpdate,
    installLauncherUpdate: vi.fn().mockResolvedValue(undefined),
    onUpdateProgress: api.onUpdateProgress,
  },
  messageOf: (error: unknown) => String(error),
  windowControls: {
    minimize: vi.fn().mockResolvedValue(undefined),
    toggleMaximize: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  },
}));

import App from "./App";

beforeEach(() => {
  api.getCatalog.mockReset().mockResolvedValue({
    apps: [
      {
        slug: "screencapt",
        namePrefix: "Screen",
        nameSuffix: "Capt",
        description: "Logiciel de capture d'écran Windows. Édite et exporte.",
        repoUrl: "https://github.com/DjoAHP/ScreenCapt",
        latestVersion: "0.2.1",
        installedVersion: null,
        status: "not-installed",
        executableFound: false,
      },
      {
        slug: "vaultdev",
        namePrefix: "Vault",
        nameSuffix: "Dev",
        description: "Coffre-fort local.",
        repoUrl: "https://github.com/DjoAHP/VaultDev",
        latestVersion: "1.2.0",
        installedVersion: "1.2.0",
        status: "installed",
        executableFound: true,
      },
      {
        slug: "tonelab",
        namePrefix: "Tone",
        nameSuffix: "Lab",
        description: "Outils audio.",
        repoUrl: "https://github.com/DjoAHP/tone-lab-electron",
        latestVersion: "2.9.14",
        installedVersion: "2.9.0",
        status: "update-available",
        executableFound: true,
      },
    ],
    webApps: [
      {
        slug: "onstage",
        namePrefix: "On",
        nameSuffix: "Stage",
        description:
          "Gestion des concerts d'un musicien : agenda en timeline verticale, design glassmorphism sombre et animations fluides.",
        repoUrl: "https://github.com/DjoAHP/OnStage",
        url: "https://onstage-ahp.netlify.app/",
      },
    ],
    checkedAt: "2026-12-06T10:00:00Z",
    fromCache: false,
    warning: null,
  });
  api.openWebApp.mockReset().mockResolvedValue(undefined);
  api.onInstallProgress.mockReset().mockReturnValue(() => {});
  api.checkLauncherUpdate.mockReset().mockResolvedValue(null);
  api.onUpdateProgress.mockReset().mockReturnValue(() => {});
});

describe("App", () => {
  it("affiche les cartes avec leurs états", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: "Télécharger ScreenCapt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lancer VaultDev" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mettre à jour ToneLab" })).toBeInTheDocument();
    expect(screen.getByText("AHP")).toBeInTheDocument();
  });

  it("ouvre et ferme les paramètres", async () => {
    render(<App />);
    await waitFor(() => expect(api.getCatalog).toHaveBeenCalled());
    const settingsButton = screen.getByRole("button", { name: "Ouvrir les paramètres" });
    await userEvent.click(settingsButton);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("affiche le bandeau de mise à jour du launcher quand une version existe", async () => {
    api.checkLauncherUpdate.mockResolvedValue({
      currentVersion: "0.1.0",
      version: "0.2.0",
      notes: null,
    });
    render(<App />);
    expect(
      await screen.findByText("Une mise à jour est disponible : v0.1.0 → v0.2.0"),
    ).toBeInTheDocument();
  });

  it("affiche les catégories Logiciels et Applications Web séparées par un filet", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Logiciels" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Applications Web" })).toBeInTheDocument();
    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(await screen.findByText("On")).toBeInTheDocument();
    expect(screen.getByText("Stage")).toBeInTheDocument();
  });

  it("ouvre l'application web depuis sa carte", async () => {
    render(<App />);
    const button = await screen.findByRole("button", {
      name: "Ouvrir OnStage dans le navigateur",
    });
    await userEvent.click(button);
    expect(api.openWebApp).toHaveBeenCalledWith("onstage");
  });

  it("masque la section Applications Web quand il n'y en a aucune", async () => {
    api.getCatalog.mockResolvedValueOnce({
      apps: [
        {
          slug: "screencapt",
          namePrefix: "Screen",
          nameSuffix: "Capt",
          description: "Logiciel de capture d'écran Windows. Édite et exporte.",
          repoUrl: "https://github.com/DjoAHP/ScreenCapt",
          latestVersion: "0.2.1",
          installedVersion: null,
          status: "not-installed",
          executableFound: false,
        },
      ],
      webApps: [],
      checkedAt: null,
      fromCache: false,
      warning: null,
    });
    render(<App />);
    expect(
      await screen.findByRole("button", { name: "Télécharger ScreenCapt" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Applications Web" })).not.toBeInTheDocument();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });
});
