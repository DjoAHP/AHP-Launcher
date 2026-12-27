import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WebAppInfo } from "../types/launcher";
import { WebAppCard } from "./WebAppCard";

const baseApp: WebAppInfo = {
  slug: "onstage",
  namePrefix: "On",
  nameSuffix: "Stage",
  description:
    "Gestion des concerts d'un musicien : agenda en timeline verticale, design glassmorphism sombre et animations fluides.",
  repoUrl: "https://github.com/DjoAHP/OnStage",
  url: "https://onstage-ahp.netlify.app/",
};

function renderCard(overrides: Partial<WebAppInfo> = {}, loading = false) {
  const actions = { onOpen: vi.fn(), onOpenRepo: vi.fn() };
  render(<WebAppCard app={{ ...baseApp, ...overrides }} loading={loading} {...actions} />);
  return actions;
}

describe("WebAppCard", () => {
  it("affiche le nom en deux parties et la description, sans version ni état installé", () => {
    renderCard();
    expect(screen.getByText("On")).toBeInTheDocument();
    expect(screen.getByText("Stage")).toBeInTheDocument();
    expect(screen.getByText(/gestion des concerts/i)).toBeInTheDocument();
    expect(screen.queryByText(/^v\d/)).not.toBeInTheDocument();
    expect(screen.queryByText(/installé/i)).not.toBeInTheDocument();
  });

  it("expose uniquement le bouton « Ouvrir l'application web » et l'icône GitHub", async () => {
    const actions = renderCard();
    const openButton = screen.getByRole("button", { name: "Ouvrir OnStage dans le navigateur" });
    expect(openButton).toHaveTextContent("Ouvrir l'application web");
    await userEvent.click(openButton);
    await userEvent.click(screen.getByRole("button", { name: "Voir le dépôt GitHub de OnStage" }));
    expect(actions.onOpen).toHaveBeenCalledTimes(1);
    expect(actions.onOpenRepo).toHaveBeenCalledTimes(1);
  });

  it("désactive les actions pendant le chargement", () => {
    renderCard({}, true);
    expect(screen.getByRole("button", { name: "Ouvrir OnStage dans le navigateur" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Voir le dépôt GitHub de OnStage" })).toBeDisabled();
  });

  it("affiche l'infobulle seulement quand descriptionLong existe", () => {
    renderCard({ descriptionLong: "Description longue de OnStage." });
    expect(screen.getByText("Description longue de OnStage.")).toBeInTheDocument();
  });
});
