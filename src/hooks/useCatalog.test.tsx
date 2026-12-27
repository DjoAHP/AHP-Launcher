import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Catalog, InstallProgress } from "../types/launcher";

const api = vi.hoisted(() => {
  const handlers = new Set<(progress: InstallProgress) => void>();
  return {
    handlers,
    getCatalog: vi.fn(),
    refreshVersions: vi.fn(),
    installApp: vi.fn(),
    launchApp: vi.fn(),
    openRepo: vi.fn(),
    openWebApp: vi.fn(),
    onInstallProgress: vi.fn(),
  };
});

vi.mock("../services/launcher", () => ({
  launcher: {
    getCatalog: api.getCatalog,
    refreshVersions: api.refreshVersions,
    installApp: api.installApp,
    launchApp: api.launchApp,
    openRepo: api.openRepo,
    openWebApp: api.openWebApp,
    onInstallProgress: api.onInstallProgress,
  },
  messageOf: (error: unknown) => {
    if (error && typeof error === "object" && "message" in error) {
      return String((error as { message: unknown }).message);
    }
    return String(error);
  },
}));

import { useCatalog } from "./useCatalog";

const catalog: Catalog = {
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
};

beforeEach(() => {
  api.handlers.clear();
  api.getCatalog.mockReset().mockResolvedValue(catalog);
  api.refreshVersions.mockReset().mockResolvedValue(catalog);
  api.installApp.mockReset().mockResolvedValue({
    slug: "screencapt",
    installedVersion: "0.2.1",
    cancelled: false,
  });
  api.launchApp.mockReset().mockResolvedValue(undefined);
  api.openRepo.mockReset().mockResolvedValue(undefined);
  api.openWebApp.mockReset().mockResolvedValue(undefined);
  api.onInstallProgress.mockReset().mockImplementation(
    (handler: (progress: InstallProgress) => void) => {
      api.handlers.add(handler);
      return () => api.handlers.delete(handler);
    },
  );
});

describe("useCatalog", () => {
  it("charge le catalogue au montage", async () => {
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog?.apps).toHaveLength(1));
    expect(result.current.loading).toBe(false);
    expect(api.getCatalog).toHaveBeenCalledWith(false);
  });

  it("expose une bannière quand le chargement échoue", async () => {
    api.getCatalog.mockRejectedValueOnce({
      code: "GH_UNREACHABLE",
      message: "Impossible de joindre GitHub.",
    });
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.banner).toBe("Impossible de joindre GitHub."));
  });

  it("propage la progression d'installation", async () => {
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    act(() => {
      api.handlers.forEach((handler) =>
        handler({
          slug: "screencapt",
          phase: "downloading",
          downloaded: 50,
          total: 100,
          percent: 50,
        }),
      );
    });

    expect(result.current.runtimes.screencapt?.percent).toBe(50);
  });

  it("installe puis recharge le catalogue", async () => {
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    await act(async () => {
      await result.current.install("screencapt");
    });

    expect(api.installApp).toHaveBeenCalledWith("screencapt");
    expect(api.getCatalog).toHaveBeenCalledTimes(2);
    expect(result.current.runtimes.screencapt?.phase).toBe("idle");
  });

  it("affiche l'erreur d'installation sur la carte et dans la bannière", async () => {
    api.installApp.mockRejectedValueOnce({ code: "INSTALL_FAILED", message: "L'installation a échoué (1603)." });
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    await act(async () => {
      await result.current.install("screencapt");
    });

    expect(result.current.banner).toBe("L'installation a échoué (1603).");
    expect(result.current.runtimes.screencapt?.message).toBe("L'installation a échoué (1603).");
  });

  it("remonte l'erreur de lancement dans la bannière", async () => {
    api.launchApp.mockRejectedValueOnce({ code: "EXE_NOT_FOUND", message: "Impossible de localiser l'exécutable." });
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    await act(async () => {
      await result.current.launch("screencapt");
    });

    expect(result.current.banner).toBe("Impossible de localiser l'exécutable.");
  });

  it("ouvre une application web et remonte une erreur dans la bannière", async () => {
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    await act(async () => {
      await result.current.openWebApp("onstage");
    });
    expect(api.openWebApp).toHaveBeenCalledWith("onstage");

    api.openWebApp.mockRejectedValueOnce({
      code: "LAUNCH_FAILED",
      message: "Impossible de lancer OnStage.",
    });
    await act(async () => {
      await result.current.openWebApp("onstage");
    });
    expect(result.current.banner).toBe("Impossible de lancer OnStage.");
  });
});
