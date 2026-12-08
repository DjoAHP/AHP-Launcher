import { useCallback, useEffect, useState } from "react";
import { launcher, messageOf } from "../services/launcher";
import type { LauncherUpdate, UpdatePhase, UpdateProgress } from "../types/launcher";

export interface LauncherUpdateHook {
  update: LauncherUpdate | null;
  /** L'utilisateur a fermé le bandeau pour cette session. */
  dismissed: boolean;
  phase: "idle" | UpdatePhase;
  percent: number;
  installError: string | null;
  /** Vérification forcée (bouton manuel). Peut rejeter : à l'appelant de gérer. */
  check: () => Promise<LauncherUpdate | null>;
  install: () => Promise<void>;
  dismiss: () => void;
}

export function useLauncherUpdate(): LauncherUpdateHook {
  const [update, setUpdate] = useState<LauncherUpdate | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [phase, setPhase] = useState<"idle" | UpdatePhase>("idle");
  const [percent, setPercent] = useState(0);
  const [installError, setInstallError] = useState<string | null>(null);

  // Vérification au démarrage : silencieuse. Une erreur réseau ne doit rien
  // afficher, l'application reste pleinement utilisable hors ligne.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const found = await launcher.checkLauncherUpdate();
        if (!cancelled) {
          setUpdate(found);
        }
      } catch {
        // Silencieux : pas de bandeau, pas de log bloquant.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () =>
      launcher.onUpdateProgress((progress: UpdateProgress) => {
        setPhase(progress.phase);
        setPercent(progress.percent);
      }),
    [],
  );

  const check = useCallback(async () => {
    const found = await launcher.checkLauncherUpdate();
    setUpdate(found);
    setDismissed(false);
    return found;
  }, []);

  const install = useCallback(async () => {
    setInstallError(null);
    setPhase("downloading");
    setPercent(0);
    try {
      await launcher.installLauncherUpdate();
      // Sous Windows, le plugin termine le process : en pratique on ne
      // revient jamais ici.
      setPhase("idle");
    } catch (error) {
      setInstallError(messageOf(error));
      setPhase("idle");
      setPercent(0);
    }
  }, []);

  const dismiss = useCallback(() => setDismissed(true), []);

  return { update, dismissed, phase, percent, installError, check, install, dismiss };
}
