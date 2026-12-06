import { GithubIcon } from "./icons/GithubIcon";

interface GithubLinkProps {
  appName: string;
  disabled: boolean;
  onClick: () => void;
}

export function GithubLink({ appName, disabled, onClick }: GithubLinkProps) {
  return (
    <button
      aria-label={`Voir le dépôt GitHub de ${appName}`}
      className="grid size-7 shrink-0 place-items-center text-soft opacity-70 transition-[filter] enabled:hover:brightness-[1.15] disabled:opacity-30"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <GithubIcon className="size-full" />
    </button>
  );
}
