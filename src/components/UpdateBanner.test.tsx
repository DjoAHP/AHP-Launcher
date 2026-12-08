import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { LauncherUpdate } from "../types/launcher";
import { UpdateBanner } from "./UpdateBanner";

const update: LauncherUpdate = { currentVersion: "0.1.0", version: "0.2.0", notes: null };

describe("UpdateBanner", () => {
  it("affiche les versions et déclenche l'installation", async () => {
    const onInstall = vi.fn();
    render(
      <UpdateBanner
        error={null}
        onDismiss={() => {}}
        onInstall={onInstall}
        percent={0}
        phase="idle"
        update={update}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Une mise à jour est disponible : v0.1.0 → v0.2.0",
    );
    await userEvent.click(screen.getByRole("button", { name: "Mettre à jour" }));
    expect(onInstall).toHaveBeenCalledTimes(1);
  });

  it("affiche le pourcentage pendant le téléchargement et désactive le bouton", () => {
    render(
      <UpdateBanner
        error={null}
        onDismiss={() => {}}
        onInstall={() => {}}
        percent={42}
        phase="downloading"
        update={update}
      />,
    );
    expect(screen.getByRole("button", { name: "42 %" })).toBeDisabled();
  });

  it("affiche Installation… pendant l'installation", () => {
    render(
      <UpdateBanner
        error={null}
        onDismiss={() => {}}
        onInstall={() => {}}
        percent={100}
        phase="installing"
        update={update}
      />,
    );
    expect(screen.getByRole("button", { name: "Installation…" })).toBeDisabled();
  });

  it("affiche l'erreur d'installation", () => {
    render(
      <UpdateBanner
        error="La mise à jour a échoué."
        onDismiss={() => {}}
        onInstall={() => {}}
        percent={0}
        phase="idle"
        update={update}
      />,
    );
    expect(screen.getByText("La mise à jour a échoué.")).toBeInTheDocument();
  });

  it("permet de fermer", async () => {
    const onDismiss = vi.fn();
    render(
      <UpdateBanner
        error={null}
        onDismiss={onDismiss}
        onInstall={() => {}}
        percent={0}
        phase="idle"
        update={update}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Masquer la mise à jour" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
