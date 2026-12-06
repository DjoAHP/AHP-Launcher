import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TitleBar } from "./TitleBar";

vi.mock("../services/launcher", () => ({
  windowControls: {
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    close: vi.fn(),
  },
}));

import { windowControls } from "../services/launcher";

describe("TitleBar", () => {
  it("affiche le logo et le mot AHP", () => {
    render(<TitleBar onOpenSettings={() => {}} />);
    expect(screen.getByText("AHP")).toBeInTheDocument();
  });

  it("ouvre les paramètres au clic sur l'engrenage", async () => {
    const onOpenSettings = vi.fn();
    render(<TitleBar onOpenSettings={onOpenSettings} />);
    await userEvent.click(screen.getByRole("button", { name: "Ouvrir les paramètres" }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("pilote la fenêtre", async () => {
    render(<TitleBar onOpenSettings={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Réduire" }));
    await userEvent.click(screen.getByRole("button", { name: "Agrandir" }));
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(windowControls.minimize).toHaveBeenCalledTimes(1);
    expect(windowControls.toggleMaximize).toHaveBeenCalledTimes(1);
    expect(windowControls.close).toHaveBeenCalledTimes(1);
  });
});
