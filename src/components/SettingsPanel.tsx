import { useEffect, useRef, useState } from "react";
import { launcher, messageOf } from "../services/launcher";
import type { LauncherUpdate, Settings } from "../types/launcher";
import { Tooltip } from "./Tooltip";

const SECONDARY_BUTTON =
  "h-8 border border-soft px-2.5 font-mono text-[14px] leading-none text-strong transition-[filter] hover:brightness-[1.15]";

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onCheckLauncherUpdate: () => Promise<LauncherUpdate | null>;
}

export function SettingsPanel({
  open,
  onClose,
  onRefresh,
  onCheckLauncherUpdate,
}: SettingsPanelProps) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [version, setVersion] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [nextSettings, nextVersion] = await Promise.all([
          launcher.getSettings(),
          launcher.getLauncherVersion(),
        ]);
        if (!cancelled) {
          setSettings(nextSettings);
          setVersion(nextVersion);
        }
      } catch (error) {
        if (!cancelled) {
          setNote(messageOf(error));
        }
      }
    })();
    closeRef.current?.focus();
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  async function changeDirectory() {
    try {
      const picked = await launcher.pickDownloadDir();
      if (!picked) {
        return;
      }
      setSettings(await launcher.setDownloadDir(picked));
      setNote("Dossier mis à jour.");
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function openDirectory() {
    try {
      await launcher.openDownloadDir();
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function clearDirectory() {
    try {
      await launcher.clearDownloads();
      setNote("Dossier vidé.");
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function checkUpdates() {
    try {
      await onRefresh();
      setNote("Vérification terminée.");
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function checkLauncherUpdates() {
    try {
      const found = await onCheckLauncherUpdate();
      setNote(
        found
          ? `Une mise à jour est disponible : v${found.currentVersion} → v${found.version}.`
          : "Vous utilisez la dernière version.",
      );
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onMouseDown={onClose} role="presentation">
      <div className="flex-1 animate-veil-in bg-bg opacity-60" />
      <aside
        aria-labelledby="settings-title"
        aria-modal="true"
        className="flex h-full w-[340px] animate-panel-in flex-col border-l border-soft bg-bg"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="flex h-[52px] shrink-0 items-center justify-between border-b border-soft px-4">
          <h2 className="text-[18px] font-light leading-none text-strong" id="settings-title">
            Paramètres
          </h2>
          <button
            aria-label="Fermer les paramètres"
            className="group relative grid size-9 place-items-center text-strong transition-[filter] hover:brightness-[1.15]"
            onClick={onClose}
            ref={closeRef}
            type="button"
          >
            <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
            <Tooltip label="Fermer" side="bottom" />
          </button>
        </header>

        <div className="flex flex-col gap-6 px-4 py-4">
          <section className="flex flex-col gap-3">
            <h3 className="text-[14px] font-light uppercase tracking-[0.08em] text-soft">Téléchargements</h3>
            <p className="break-all font-mono text-[14px] leading-tight text-strong">
              {settings?.downloadDir ?? "—"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button className={SECONDARY_BUTTON} onClick={() => void changeDirectory()} type="button">
                Changer…
              </button>
              <button className={SECONDARY_BUTTON} onClick={() => void openDirectory()} type="button">
                Ouvrir
              </button>
              <button className={SECONDARY_BUTTON} onClick={() => void clearDirectory()} type="button">
                Vider
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-[14px] font-light uppercase tracking-[0.08em] text-soft">Mises à jour</h3>
            <button className={SECONDARY_BUTTON} onClick={() => void checkUpdates()} type="button">
              Vérifier maintenant
            </button>
            <button className={SECONDARY_BUTTON} onClick={() => void checkLauncherUpdates()} type="button">
              Vérifier les mises à jour du launcher
            </button>
          </section>

          <section className="flex flex-col gap-3 border-t border-soft pt-6">
            <h3 className="text-[14px] font-light uppercase tracking-[0.08em] text-soft">À propos</h3>
            <p className="text-[14px] leading-tight text-soft">AHP Launcher {version || "—"}</p>
          </section>

          {note ? (
            <p aria-live="polite" className="text-[14px] leading-tight text-soft">
              {note}
            </p>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
