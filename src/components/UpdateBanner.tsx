import type { LauncherUpdate, UpdatePhase } from "../types/launcher";

interface UpdateBannerProps {
  update: LauncherUpdate;
  phase: "idle" | UpdatePhase;
  percent: number;
  error: string | null;
  onInstall: () => void;
  onDismiss: () => void;
}

const BUTTON =
  "h-8 shrink-0 border-2 border-soft bg-strong px-3 font-mono text-[14px] leading-none text-bg transition-[filter] enabled:hover:brightness-[1.15] disabled:cursor-default disabled:opacity-70";

function label(phase: "idle" | UpdatePhase, percent: number): string {
  if (phase === "downloading") {
    return `${percent} %`;
  }
  if (phase === "installing") {
    return "Installation…";
  }
  return "Mettre à jour";
}

export function UpdateBanner({
  update,
  phase,
  percent,
  error,
  onInstall,
  onDismiss,
}: UpdateBannerProps) {
  return (
    <div
      className="mb-6 flex items-center justify-between gap-4 border border-soft px-4 py-3"
      role="alert"
    >
      <div className="flex flex-col gap-1">
        <p className="text-[14px] leading-tight text-strong">
          {`Une mise à jour est disponible : v${update.currentVersion} → v${update.version}`}
        </p>
        {error ? <p className="text-[14px] leading-tight text-soft">{error}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <button
          className={BUTTON}
          disabled={phase !== "idle"}
          onClick={onInstall}
          type="button"
        >
          {label(phase, percent)}
        </button>
        <button
          aria-label="Masquer la mise à jour"
          className="grid size-6 place-items-center text-strong transition-[filter] hover:brightness-[1.15]"
          onClick={onDismiss}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="size-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            viewBox="0 0 24 24"
          >
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
