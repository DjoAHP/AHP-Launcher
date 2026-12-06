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
      className="grid size-[40px] shrink-0 place-items-center text-strong transition-[filter] enabled:hover:brightness-[1.15] disabled:opacity-40"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <GithubIcon className="size-full" />
    </button>
  );
}
