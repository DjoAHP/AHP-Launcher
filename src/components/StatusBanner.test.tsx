import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StatusBanner } from "./StatusBanner";

describe("StatusBanner", () => {
  it("affiche le message et déclenche Réessayer", async () => {
    const onRetry = vi.fn();
    render(<StatusBanner message="Quota GitHub atteint." onDismiss={() => {}} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Quota GitHub atteint.");
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("permet de fermer", async () => {
    const onDismiss = vi.fn();
    render(<StatusBanner message="Erreur" onDismiss={onDismiss} onRetry={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Masquer le message" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
