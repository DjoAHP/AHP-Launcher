import type { ReactNode } from "react";
import { Tooltip } from "./Tooltip";

interface WindowButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
}

export function WindowButton({ label, onClick, children }: WindowButtonProps) {
  return (
    <button
      aria-label={label}
      className="group relative grid h-full w-[30px] place-items-center text-strong transition-[filter] hover:brightness-[1.15] focus-visible:outline-offset-[-2px]"
      onClick={onClick}
      type="button"
    >
      <span className="[&>svg]:size-[12px]">{children}</span>
      <Tooltip label={label} side="bottom" />
    </button>
  );
}
