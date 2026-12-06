interface TooltipProps {
  label: string;
  side?: "top" | "bottom";
}

/**
 * Bulle d'aide purement CSS : apparaît au survol **et** au focus clavier de
 * l'élément porteur, à condition que celui-ci porte la classe `group relative`.
 *
 * Décorative (`aria-hidden`) : le texte accessible reste porté par l'`aria-label`
 * du bouton hôte, jamais dupliqué pour les lecteurs d'écran.
 */
export function Tooltip({ label, side = "top" }: TooltipProps) {
  const position = side === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5";

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 whitespace-nowrap border border-soft/60 bg-bg px-2 py-1 text-[12px] leading-none text-soft opacity-0 transition-opacity delay-100 duration-100 group-hover:opacity-100 group-focus-visible:opacity-100 ${position}`}
    >
      {label}
    </span>
  );
}
