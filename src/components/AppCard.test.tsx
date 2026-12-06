import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppInfo, CardRuntime } from "../types/launcher";
import { IDLE_RUNTIME } from "../types/launcher";
import { AppCard } from "./AppCard";

const baseApp: AppInfo = {
  slug: "screencapt",
  namePrefix: "Screen",
  nameSuffix: "Capt",
  description: "Logiciel de capture d'écran Windows. Édite et exporte.",
  repoUrl: "https://github.com/DjoAHP/ScreenCapt",
  latestVersion: "0.2.1",
  installedVersion: null,
  status: "not-installed",
  executableFound: false,
};

function renderCard(overrides: Partial<AppInfo> = {}, runtime: CardRuntime = IDLE_RUNTIME, loading = false) {
  const actions = { onInstall: vi.fn(), onLaunch: vi.fn(), onOpenRepo: vi.fn() };
  render(
    <AppCard app={{ ...baseApp, ...overrides }} loading={loading} runtime={runtime} {...actions} />,
  );
  return actions;
}

describe("AppCard", () => {
  it("affiche la version, le nom en deux parties et la description", () => {
    renderCard();
    expect(screen.getByText("v0.2.1")).toBeInTheDocument();
    expect(screen.getByText("Screen")).toBeInTheDocument();
    expect(screen.getByText("Capt")).toBeInTheDocument();
    expect(screen.getByText(/capture d'écran/i)).toBeInTheDocument();
  });

  it("affiche Télécharger quand l'app est absente", () => {
    renderCard();
    expect(screen.getByRole("button", { name: "Télécharger ScreenCapt" })).toBeInTheDocument();
  });

  it("affiche Lancer et la version installée quand à jour", () => {
    renderCard({ status: "installed", installedVersion: "0.2.1" });
    expect(screen.getByRole("button", { name: "Lancer ScreenCapt" })).toBeInTheDocument();
    expect(screen.getByText("Installé v0.2.1")).toBeInTheDocument();
  });

  it("affiche Mettre à jour quand une version plus récente existe", () => {
    renderCard({ status: "update-available", installedVersion: "0.1.0" });
    expect(screen.getByRole("button", { name: "Mettre à jour ScreenCapt" })).toBeInTheDocument();
  });

  it("désactive le bouton pendant le téléchargement et affiche le pourcentage", () => {
    renderCard({}, { phase: "downloading", percent: 42, message: null });
    const button = screen.getByRole("button", { name: "Téléchargement 42 %" });
    expect(button).toBeDisabled();
  });

  it("affiche l'état de vérification", () => {
    renderCard({}, { phase: "verifying", percent: 100, message: null });
    expect(screen.getByRole("button", { name: "Vérification en cours" })).toBeDisabled();
  });

  it("affiche l'état d'installation", () => {
    renderCard({}, { phase: "installing", percent: 100, message: null });
    expect(screen.getByRole("button", { name: "Installation en cours" })).toBeDisabled();
  });

  it("affiche un message d'erreur sans bloquer l'action", () => {
    renderCard({ status: "installed", installedVersion: "0.2.1" }, { phase: "idle", percent: 0, message: "Quota GitHub atteint." });
    expect(screen.getByText("Quota GitHub atteint.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lancer ScreenCapt" })).toBeEnabled();
  });

  it("déclenche l'installation et l'ouverture du dépôt", async () => {
    const actions = renderCard();
    await userEvent.click(screen.getByRole("button", { name: "Télécharger ScreenCapt" }));
    await userEvent.click(screen.getByRole("button", { name: "Voir le dépôt GitHub de ScreenCapt" }));
    expect(actions.onInstall).toHaveBeenCalledTimes(1);
    expect(actions.onOpenRepo).toHaveBeenCalledTimes(1);
  });

  it("déclenche le lancement pour une app installée", async () => {
    const actions = renderCard({ status: "installed", installedVersion: "0.2.1" });
    await userEvent.click(screen.getByRole("button", { name: "Lancer ScreenCapt" }));
    expect(actions.onLaunch).toHaveBeenCalledTimes(1);
  });

  it("affiche Chargement… tant que le catalogue n'est pas prêt", () => {
    renderCard({}, IDLE_RUNTIME, true);
    expect(screen.getByRole("button", { name: "Chargement en cours" })).toBeDisabled();
  });
});
