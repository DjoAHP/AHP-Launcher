import { GithubIcon } from "./icons/GithubIcon";
import { Tooltip } from "./Tooltip";

interface GithubLinkProps {
  appName: string;
  disabled: boolean;
  onClick: () => void;
}

export function GithubLink({ appName, disabled, onClick }: GithubLinkProps) {
  return (
    <button
      aria-label={`Voir le dépôt GitHub de ${appName}`}
      className="group relative grid size-6 shrink-0 place-items-center text-soft transition-[filter] enabled:hover:brightness-[1.15] disabled:opacity-30"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <GithubIcon className="size-full opacity-70" />
      <Tooltip label="Voir le dépôt" side="top" />
    </button>
  );
}
