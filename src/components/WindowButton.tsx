import type { ReactNode } from "react";

interface WindowButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
}

export function WindowButton({ label, onClick, children }: WindowButtonProps) {
  return (
    <button
      aria-label={label}
      className="grid h-full w-[38px] place-items-center text-strong transition-[filter] hover:brightness-[1.15] focus-visible:outline-offset-[-2px]"
      onClick={onClick}
      type="button"
    >
      <span className="[&>svg]:size-[15px]">{children}</span>
    </button>
  );
}
