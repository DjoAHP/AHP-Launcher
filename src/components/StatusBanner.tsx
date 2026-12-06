interface StatusBannerProps {
  message: string;
  onRetry: () => void;
  onDismiss: () => void;
}

export function StatusBanner({ message, onRetry, onDismiss }: StatusBannerProps) {
  return (
    <div
      className="mb-6 flex items-center justify-between gap-4 border border-soft px-4 py-3"
      role="alert"
    >
      <p className="text-[14px] leading-tight text-soft">{message}</p>
      <div className="flex shrink-0 items-center gap-4">
        <button
          className="text-[14px] leading-none text-strong underline underline-offset-4 transition-[filter] hover:brightness-[1.15]"
          onClick={onRetry}
          type="button"
        >
          Réessayer
        </button>
        <button
          aria-label="Masquer le message"
          className="grid size-6 place-items-center text-strong transition-[filter] hover:brightness-[1.15]"
          onClick={onDismiss}
          type="button"
        >
          <svg aria-hidden="true" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
