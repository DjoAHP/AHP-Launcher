import { useEffect, useRef, useState } from "react";
import { launcher, messageOf } from "../services/launcher";
import type { Settings } from "../types/launcher";

const SECONDARY_BUTTON =
  "h-10 border border-soft px-3 font-mono text-[18px] leading-none text-strong transition-[filter] hover:brightness-[1.15]";

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function SettingsPanel({ open, onClose, onRefresh }: SettingsPanelProps) {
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onMouseDown={onClose} role="presentation">
      <div className="flex-1 bg-bg opacity-60" />
      <aside
        aria-labelledby="settings-title"
        aria-modal="true"
        className="flex h-full w-[420px] flex-col border-l border-soft bg-bg"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="flex h-[68px] shrink-0 items-center justify-between border-b border-soft px-6">
          <h2 className="text-[24px] font-light leading-none text-strong" id="settings-title">
            Paramètres
          </h2>
          <button
            aria-label="Fermer les paramètres"
            className="grid size-11 place-items-center text-strong transition-[filter] hover:brightness-[1.15]"
            onClick={onClose}
            ref={closeRef}
            type="button"
          >
            <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="flex flex-col gap-8 px-6 py-6">
          <section className="flex flex-col gap-3">
            <h3 className="text-[18px] font-light uppercase tracking-[0.08em] text-soft">Téléchargements</h3>
            <p className="break-all font-mono text-[18px] leading-tight text-strong">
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
            <h3 className="text-[18px] font-light uppercase tracking-[0.08em] text-soft">Mises à jour</h3>
            <button className={SECONDARY_BUTTON} onClick={() => void checkUpdates()} type="button">
              Vérifier maintenant
            </button>
          </section>

          <section className="flex flex-col gap-3 border-t border-soft pt-6">
            <h3 className="text-[18px] font-light uppercase tracking-[0.08em] text-soft">À propos</h3>
            <p className="text-[18px] leading-tight text-soft">AHP Launcher {version || "—"}</p>
          </section>

          {note ? (
            <p aria-live="polite" className="text-[18px] leading-tight text-soft">
              {note}
            </p>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
