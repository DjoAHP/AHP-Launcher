import { useEffect, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Indique si l'utilisateur a demandé à réduire les animations.
 *
 * La charte du projet neutralise déjà les animations CSS via `global.css`, mais
 * cette règle ne touche pas un canvas WebGL animé par la boucle de rendu : il
 * faut donc couper l'animation côté JavaScript. On lit la préférence système et
 * on s'abonne à ses changements à chaud.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia?.(QUERY).matches ?? false,
  );

  useEffect(() => {
    const media = window.matchMedia?.(QUERY);
    if (!media) {
      return;
    }
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return reduced;
}
