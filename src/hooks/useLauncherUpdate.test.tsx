import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LauncherUpdate, UpdateProgress } from "../types/launcher";

const api = vi.hoisted(() => {
  const handlers = new Set<(progress: UpdateProgress) => void>();
  return {
    handlers,
    checkLauncherUpdate: vi.fn(),
    installLauncherUpdate: vi.fn(),
    onUpdateProgress: vi.fn(),
  };
});

vi.mock("../services/launcher", () => ({
  launcher: {
    checkLauncherUpdate: api.checkLauncherUpdate,
    installLauncherUpdate: api.installLauncherUpdate,
    onUpdateProgress: api.onUpdateProgress,
  },
  messageOf: (error: unknown) =>
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : String(error),
}));

import { useLauncherUpdate } from "./useLauncherUpdate";

const update: LauncherUpdate = { currentVersion: "0.1.0", version: "0.2.0", notes: null };

beforeEach(() => {
  api.handlers.clear();
  api.checkLauncherUpdate.mockReset().mockResolvedValue(null);
  api.installLauncherUpdate.mockReset().mockResolvedValue(undefined);
  api.onUpdateProgress.mockReset().mockImplementation(
    (handler: (progress: UpdateProgress) => void) => {
      api.handlers.add(handler);
      return () => api.handlers.delete(handler);
    },
  );
});

describe("useLauncherUpdate", () => {
  it("ne signale rien au démarrage quand tout est à jour", async () => {
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(api.checkLauncherUpdate).toHaveBeenCalled());
    expect(result.current.update).toBeNull();
  });

  it("signale une mise à jour disponible", async () => {
    api.checkLauncherUpdate.mockResolvedValue(update);
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(result.current.update).toEqual(update));
  });

  it("ignore une erreur de vérification au démarrage", async () => {
    api.checkLauncherUpdate.mockRejectedValue(new Error("réseau indisponible"));
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(api.checkLauncherUpdate).toHaveBeenCalled());
    expect(result.current.update).toBeNull();
  });

  it("masque le bandeau sur dismiss", async () => {
    api.checkLauncherUpdate.mockResolvedValue(update);
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(result.current.update).not.toBeNull());
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.dismissed).toBe(true);
  });

  it("propage la progression de mise à jour", () => {
    const { result } = renderHook(() => useLauncherUpdate());
    act(() => {
      api.handlers.forEach((handler) =>
        handler({ phase: "downloading", downloaded: 50, total: 100, percent: 50 }),
      );
    });
    expect(result.current.phase).toBe("downloading");
    expect(result.current.percent).toBe(50);
  });

  it("remonte une erreur d'installation", async () => {
    api.installLauncherUpdate.mockRejectedValue({
      code: "UPDATE_FAILED",
      message: "La mise à jour a échoué.",
    });
    const { result } = renderHook(() => useLauncherUpdate());
    await act(async () => {
      await result.current.install();
    });
    expect(result.current.installError).toBe("La mise à jour a échoué.");
    expect(result.current.phase).toBe("idle");
  });

  it("renvoie le résultat de la vérification manuelle", async () => {
    api.checkLauncherUpdate.mockResolvedValue(update);
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(api.checkLauncherUpdate).toHaveBeenCalled());
    let found: LauncherUpdate | null = null;
    await act(async () => {
      found = await result.current.check();
    });
    expect(found).toEqual(update);
  });
});
