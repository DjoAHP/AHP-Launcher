import { APP_LOGOS } from "../assets/logos";
import type { AppInfo, CardRuntime } from "../types/launcher";
import { DownloadButton } from "./DownloadButton";
import { GithubLink } from "./GithubLink";
import { Tooltip } from "./Tooltip";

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
    <article className="@container relative flex min-h-[284px] flex-col rounded-xl border border-soft/50 bg-bg/80 transition-[border-color,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-soft min-[1100px]:h-[284px]">
      <header className="flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-soft px-4">
        <span className="font-sans font-light leading-none text-accent text-[clamp(16px,5.51cqw,24px)]">
          v{app.latestVersion ?? "—"}
        </span>
        <GithubLink appName={name} disabled={isBusy} onClick={onOpenRepo} />
      </header>

      <div className="flex flex-1 gap-[clamp(15px,4.8cqw,21px)] px-[clamp(15px,5.2cqw,22px)] pt-4">
        <img
          alt=""
          className="size-[clamp(38px,12.4cqw,54px)] shrink-0 select-none object-contain"
          draggable={false}
          src={logo}
        />
        <div className="min-w-0">
          <h2 className="font-sans font-light leading-[1.25] text-strong text-[clamp(18px,5.51cqw,24px)]">
            {app.namePrefix}
            <span className="text-accent">{app.nameSuffix}</span>
          </h2>
          {app.descriptionLong ? (
            <div className="group relative mt-2">
              <p className="line-clamp-3 text-[clamp(13px,4.13cqw,18px)] font-light leading-[1.25] text-soft">
                {app.description}
              </p>
              <Tooltip label={app.descriptionLong} multiline side="bottom" />
            </div>
          ) : (
            <p className="mt-2 line-clamp-3 text-[clamp(13px,4.13cqw,18px)] font-light leading-[1.25] text-soft">
              {app.description}
            </p>
          )}
          {runtime.message ? (
            <p className="mt-2 text-[14px] leading-tight text-soft">{runtime.message}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2 px-[14px] pb-[14px]">
        {app.installedVersion ? (
          <span className="text-[14px] leading-none text-soft">Installé v{app.installedVersion}</span>
        ) : null}
        <DownloadButton
          ariaLabel={button.ariaLabel}
          disabled={button.disabled || isBusy}
          label={button.label}
          onClick={handleAction}
        />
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
