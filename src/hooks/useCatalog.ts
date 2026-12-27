import { useCallback, useEffect, useState } from "react";
import { launcher, messageOf } from "../services/launcher";
import type { CardRuntime, Catalog, InstallProgress } from "../types/launcher";

interface CatalogHook {
  catalog: Catalog | null;
  loading: boolean;
  banner: string | null;
  runtimes: Record<string, CardRuntime>;
  refresh: () => Promise<void>;
  dismissBanner: () => void;
  install: (slug: string) => Promise<void>;
  launch: (slug: string) => Promise<void>;
  openRepo: (slug: string) => Promise<void>;
  openWebApp: (slug: string) => Promise<void>;
}

export function useCatalog(): CatalogHook {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [runtimes, setRuntimes] = useState<Record<string, CardRuntime>>({});

  const load = useCallback(async (force: boolean) => {
    setLoading(true);
    try {
      const next = force ? await launcher.refreshVersions() : await launcher.getCatalog(false);
      setCatalog(next);
      setBanner(next.warning ?? null);
    } catch (error) {
      setBanner(messageOf(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(
    () =>
      launcher.onInstallProgress((progress: InstallProgress) => {
        setRuntimes((previous) => ({
          ...previous,
          [progress.slug]: { phase: progress.phase, percent: progress.percent, message: null },
        }));
      }),
    [],
  );

  const install = useCallback(
    async (slug: string) => {
      setRuntimes((previous) => ({
        ...previous,
        [slug]: { phase: "downloading", percent: 0, message: null },
      }));
      // Le message d'échec est conservé hors du bloc : dans `finally`, `load`
      // recharge le catalogue et remet la bannière à zéro (`next.warning`).
      // On repose donc la bannière APRÈS le rechargement pour qu'elle survive.
      let failure: string | null = null;
      try {
        await launcher.installApp(slug);
      } catch (error) {
        failure = messageOf(error);
        setRuntimes((previous) => ({
          ...previous,
          [slug]: { phase: "idle", percent: 0, message: failure },
        }));
      } finally {
        await load(false);
        setRuntimes((previous) => ({
          ...previous,
          [slug]: { phase: "idle", percent: 0, message: previous[slug]?.message ?? null },
        }));
      }
      if (failure !== null) {
        setBanner(failure);
      }
    },
    [load],
  );

  const launch = useCallback(async (slug: string) => {
    try {
      await launcher.launchApp(slug);
    } catch (error) {
      setBanner(messageOf(error));
    }
  }, []);

  const openRepo = useCallback(async (slug: string) => {
    try {
      await launcher.openRepo(slug);
    } catch (error) {
      setBanner(messageOf(error));
    }
  }, []);

  const openWebApp = useCallback(async (slug: string) => {
    try {
      await launcher.openWebApp(slug);
    } catch (error) {
      setBanner(messageOf(error));
    }
  }, []);

  return {
    catalog,
    loading,
    banner,
    runtimes,
    refresh: () => load(true),
    dismissBanner: () => setBanner(null),
    install,
    launch,
    openRepo,
    openWebApp,
  };
}
