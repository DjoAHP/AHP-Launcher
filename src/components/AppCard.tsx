import { APP_LOGOS } from "../assets/logos";
import type { AppInfo, CardRuntime } from "../types/launcher";
import { DownloadButton } from "./DownloadButton";
import { GithubLink } from "./GithubLink";

interface AppCardProps {
  app: AppInfo;
  loading: boolean;
  runtime: CardRuntime;
  onInstall: () => void;
  onLaunch: () => void;
  onOpenRepo: () => void;
}

interface ButtonState {
  label: string;
  ariaLabel: string;
  disabled: boolean;
}

function resolveButton(app: AppInfo, runtime: CardRuntime, loading: boolean): ButtonState {
  const name = `${app.namePrefix}${app.nameSuffix}`;

  if (loading) {
    return { label: "Chargement…", ariaLabel: "Chargement en cours", disabled: true };
  }
  if (runtime.phase === "downloading") {
    return {
      label: `${runtime.percent} %`,
      ariaLabel: `Téléchargement ${runtime.percent} %`,
      disabled: true,
    };
  }
  if (runtime.phase === "verifying") {
    return { label: "Vérification…", ariaLabel: "Vérification en cours", disabled: true };
  }
  if (runtime.phase === "installing") {
    return { label: "Installation…", ariaLabel: "Installation en cours", disabled: true };
  }
  if (app.status === "installed") {
    return { label: "Lancer", ariaLabel: `Lancer ${name}`, disabled: false };
  }
  if (app.status === "update-available") {
    return { label: "Mettre à jour", ariaLabel: `Mettre à jour ${name}`, disabled: false };
  }
  return { label: "Télécharger", ariaLabel: `Télécharger ${name}`, disabled: false };
}

export function AppCard({ app, loading, runtime, onInstall, onLaunch, onOpenRepo }: AppCardProps) {
  const name = `${app.namePrefix}${app.nameSuffix}`;
  const button = resolveButton(app, runtime, loading);
  const isBusy = loading || runtime.phase !== "idle";
  const logo = APP_LOGOS[app.slug];

  function handleAction() {
    if (app.status === "installed" && runtime.phase === "idle") {
      onLaunch();
      return;
    }
    onInstall();
  }

  return (
    <article className="@container relative flex min-h-[360px] flex-col rounded-xl border border-soft bg-bg min-[1100px]:h-[360px]">
      <header className="flex h-[68px] shrink-0 items-center justify-between gap-4 border-b border-soft px-6">
        <span className="font-sans font-light leading-none text-accent text-[clamp(22px,5.51cqw,32px)]">
          v{app.latestVersion ?? "—"}
        </span>
        {app.installedVersion ? (
          <span className="text-[18px] leading-none text-soft">Installé v{app.installedVersion}</span>
        ) : null}
      </header>

      <div className="flex flex-1 gap-[clamp(20px,4.8cqw,28px)] px-[clamp(20px,5.2cqw,30px)] pt-6">
        <img
          alt=""
          className="size-[clamp(52px,12.4cqw,72px)] shrink-0 select-none object-contain"
          draggable={false}
          src={logo}
        />
        <div className="min-w-0">
          <h2 className="font-sans font-light leading-[1.25] text-strong text-[clamp(24px,5.51cqw,32px)]">
            {app.namePrefix}
            <span className="text-accent">{app.nameSuffix}</span>
          </h2>
          <p className="mt-2 line-clamp-3 text-[clamp(17px,4.13cqw,24px)] font-light leading-[1.25] text-soft">
            {app.description}
          </p>
          {runtime.message ? (
            <p className="mt-2 text-[18px] leading-tight text-soft">{runtime.message}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-[clamp(20px,4.8cqw,28px)] px-[18px] pb-[18px]">
        <DownloadButton
          ariaLabel={button.ariaLabel}
          disabled={button.disabled || isBusy}
          label={button.label}
          onClick={handleAction}
        />
        <GithubLink appName={name} disabled={isBusy} onClick={onOpenRepo} />
      </div>

      {runtime.phase === "downloading" ? (
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-[2px] bg-accent"
          style={{ width: `${runtime.percent}%` }}
        />
      ) : null}
    </article>
  );
}
