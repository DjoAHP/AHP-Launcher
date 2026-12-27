import { WEB_LOGOS } from "../assets/logos";
import type { WebAppInfo } from "../types/launcher";
import { DownloadButton } from "./DownloadButton";
import { GithubLink } from "./GithubLink";
import { Tooltip } from "./Tooltip";

interface WebAppCardProps {
  app: WebAppInfo;
  loading: boolean;
  onOpen: () => void;
  onOpenRepo: () => void;
}

/**
 * Carte d'une application web : même habillage que `AppCard`, mais sans
 * version, sans état installé et sans progression — le seul geste est
 * l'ouverture de l'URL dans le navigateur (côté Rust en mode Tauri).
 */
export function WebAppCard({ app, loading, onOpen, onOpenRepo }: WebAppCardProps) {
  const name = `${app.namePrefix}${app.nameSuffix}`;
  const logo = WEB_LOGOS[app.slug];

  return (
    <article className="@container relative flex min-h-[284px] flex-col rounded-xl border border-soft/50 bg-bg/80 transition-[border-color,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-soft min-[1100px]:h-[284px]">
      <header className="flex h-[52px] shrink-0 items-center justify-end gap-4 border-b border-soft px-4">
        <GithubLink appName={name} disabled={loading} onClick={onOpenRepo} />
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
        </div>
      </div>

      <div className="flex flex-col gap-2 px-[14px] pb-[14px]">
        <DownloadButton
          ariaLabel={`Ouvrir ${name} dans le navigateur`}
          disabled={loading}
          label="Ouvrir l'application web"
          onClick={onOpen}
        />
      </div>
    </article>
  );
}
