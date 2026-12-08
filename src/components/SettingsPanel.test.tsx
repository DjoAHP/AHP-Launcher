import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getSettings: vi.fn(),
  setDownloadDir: vi.fn(),
  pickDownloadDir: vi.fn(),
  openDownloadDir: vi.fn(),
  clearDownloads: vi.fn(),
  getLauncherVersion: vi.fn(),
}));

vi.mock("../services/launcher", () => ({
  launcher: {
    getSettings: api.getSettings,
    setDownloadDir: api.setDownloadDir,
    pickDownloadDir: api.pickDownloadDir,
    openDownloadDir: api.openDownloadDir,
    clearDownloads: api.clearDownloads,
    getLauncherVersion: api.getLauncherVersion,
  },
  messageOf: (error: unknown) => {
    if (error && typeof error === "object" && "message" in error) {
      return String((error as { message: unknown }).message);
    }
    return String(error);
  },
}));

import { SettingsPanel } from "./SettingsPanel";

beforeEach(() => {
  api.getSettings.mockReset().mockResolvedValue({ downloadDir: "C:\\Users\\demo\\Downloads" });
  api.getLauncherVersion.mockReset().mockResolvedValue("0.1.0");
  api.pickDownloadDir.mockReset().mockResolvedValue("D:\\Installateurs");
  api.setDownloadDir.mockReset().mockResolvedValue({ downloadDir: "D:\\Installateurs" });
  api.openDownloadDir.mockReset().mockResolvedValue(undefined);
  api.clearDownloads.mockReset().mockResolvedValue(undefined);
});

describe("SettingsPanel", () => {
  it("ne rend rien quand fermé", () => {
    render(
      <SettingsPanel
        onCheckLauncherUpdate={async () => null}
        open={false}
        onClose={() => {}}
        onRefresh={async () => {}}
      />,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("affiche le dossier et la version", async () => {
    render(<SettingsPanel open onClose={() => {}} onRefresh={async () => {}} onCheckLauncherUpdate={async () => null} />);
    expect(await screen.findByText("C:\\Users\\demo\\Downloads")).toBeInTheDocument();
    expect(await screen.findByText("AHP Launcher 0.1.0")).toBeInTheDocument();
  });

  it("se ferme avec Échap", async () => {
    const onClose = vi.fn();
    render(<SettingsPanel open onClose={onClose} onRefresh={async () => {}} onCheckLauncherUpdate={async () => null} />);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("change le dossier de téléchargement", async () => {
    render(<SettingsPanel open onClose={() => {}} onRefresh={async () => {}} onCheckLauncherUpdate={async () => null} />);
    await screen.findByText("C:\\Users\\demo\\Downloads");
    await userEvent.click(screen.getByRole("button", { name: "Changer…" }));
    await waitFor(() => expect(api.setDownloadDir).toHaveBeenCalledWith("D:\\Installateurs"));
    expect(await screen.findByText("D:\\Installateurs")).toBeInTheDocument();
  });

  it("ouvre et vide le dossier", async () => {
    render(<SettingsPanel open onClose={() => {}} onRefresh={async () => {}} onCheckLauncherUpdate={async () => null} />);
    await screen.findByText("C:\\Users\\demo\\Downloads");
    await userEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
    await userEvent.click(screen.getByRole("button", { name: "Vider" }));
    expect(api.openDownloadDir).toHaveBeenCalledTimes(1);
    expect(api.clearDownloads).toHaveBeenCalledTimes(1);
  });

  it("force la vérification des mises à jour", async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(<SettingsPanel open onClose={() => {}} onRefresh={onRefresh} onCheckLauncherUpdate={async () => null} />);
    await screen.findByText("C:\\Users\\demo\\Downloads");
    await userEvent.click(screen.getByRole("button", { name: "Vérifier maintenant" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Vérification terminée.")).toBeInTheDocument();
  });

  it("vérifie les mises à jour du launcher", async () => {
    const onCheckLauncherUpdate = vi
      .fn()
      .mockResolvedValue({ currentVersion: "0.1.0", version: "0.2.0", notes: null });
    render(
      <SettingsPanel
        onCheckLauncherUpdate={onCheckLauncherUpdate}
        open
        onClose={() => {}}
        onRefresh={async () => {}}
      />,
    );
    await screen.findByText("C:\\Users\\demo\\Downloads");
    await userEvent.click(
      screen.getByRole("button", { name: "Vérifier les mises à jour du launcher" }),
    );
    expect(onCheckLauncherUpdate).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("Une mise à jour est disponible : v0.1.0 → v0.2.0."),
    ).toBeInTheDocument();
  });
});
