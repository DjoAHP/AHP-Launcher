interface DownloadButtonProps {
  label: string;
  ariaLabel: string;
  disabled: boolean;
  onClick: () => void;
}

export function DownloadButton({ label, ariaLabel, disabled, onClick }: DownloadButtonProps) {
  return (
    <button
      aria-label={ariaLabel}
      className="h-[42px] flex-1 border-2 border-soft bg-strong font-mono text-[clamp(13px,4.13cqw,18px)] leading-none text-bg transition-[filter] enabled:hover:brightness-[1.15] disabled:cursor-default disabled:opacity-70"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}
