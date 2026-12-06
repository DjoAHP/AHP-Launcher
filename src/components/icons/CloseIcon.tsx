export function CloseIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth={2.4}
      viewBox="0 0 24 24"
    >
      <path d="M1.7 1.7l20.6 20.6M22.3 1.7L1.7 22.3" />
    </svg>
  );
}
