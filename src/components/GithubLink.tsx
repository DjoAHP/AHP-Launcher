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
      className="group relative grid size-6 shrink-0 place-items-center text-soft transition-colors disabled:opacity-30 enabled:hover:text-strong"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <GithubIcon className="size-full opacity-70 transition-opacity group-hover:opacity-100" />
      <Tooltip label="Voir le dépôt" side="top" />
    </button>
  );
}
