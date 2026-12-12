import { ShaderGradient, ShaderGradientCanvas } from "@shadergradient/react";
import type { GradientT } from "@shadergradient/react";
import { useMemo } from "react";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";

/**
 * Réglages du dégradé, repris tels quels de l'éditeur shadergradient.co.
 *
 * On ne conserve que les propriétés réellement lues par le rendu WebGL :
 * `destination`, `embedMode`, `format`, `frameRate`, `gizmoHelper`,
 * `axesHelper` et `bgColor1/2` n'existent que dans l'éditeur Framer/Build et
 * sont ignorés par le composant React. `pixelDensity` et `fov`, eux, relèvent
 * du `ShaderGradientCanvas` depuis l'API v2 (voir plus bas).
 *
 * Couleurs : ce sont celles choisies par l'utilisateur sur shadergradient.co
 * (noir / bleu pétrole) pour rester proches de la charte (--bg, --accent).
 * Comme ce ne sont pas des classes Tailwind, le contrôle anti-régression
 * `bg-[#…]` de la charte reste à zéro.
 *
 * `envPreset: "city"` est conservé par fidélité, mais il est inerte ici :
 * l'environnement HDR n'est chargé que pour `lightType: "env"`. Avec
 * `lightType: "3d"` (notre cas), aucun fichier n'est téléchargé — ce qui
 * respecte la CSP `default-src 'self'` et permet un fonctionnement hors ligne.
 */
const GRADIENT: GradientT = {
  type: "waterPlane",
  shader: "defaults",
  lightType: "3d",
  envPreset: "city",
  brightness: 1.1,
  cAzimuthAngle: 180,
  cPolarAngle: 115,
  cDistance: 3.9,
  cameraZoom: 1,
  color1: "#02090b",
  color2: "#0e151d",
  color3: "#000000",
  grain: "off",
  positionX: -0.5,
  positionY: 0.1,
  positionZ: 0,
  reflection: 0.1,
  rotationX: 0,
  rotationY: 0,
  rotationZ: 235,
  uAmplitude: 0,
  uDensity: 1.1,
  uFrequency: 5.5,
  uSpeed: 0.03,
  uStrength: 2.4,
  uTime: 0.2,
  wireframe: false,
  range: "disabled",
  rangeStart: 0,
  rangeEnd: 40,
};

/**
 * Le rendu WebGL échoue là où il n'y a pas de contexte graphique (jsdom dans
 * les tests, machine sans accélération). On le détecte avant de monter le
 * canvas : sans ça, un environnement sans WebGL ferait remonter une exception
 * qui casserait tout l'écran.
 */
function hasWebglSupport(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Arrière-plan animé plein écran, posé derrière tout le contenu de la fenêtre.
 * Décoratif : masqué aux lecteurs d'écran et transparent aux clics.
 */
export function BackgroundGradient() {
  const reducedMotion = usePrefersReducedMotion();
  const webglSupported = useMemo(hasWebglSupport, []);

  if (!webglSupported) {
    return null;
  }

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
      <ShaderGradientCanvas
        className="h-full w-full"
        fov={45}
        pixelDensity={1}
        pointerEvents="none"
      >
        {/* `prefers-reduced-motion` coupe l'animation (image figée) plutôt que
            de retirer le fond : on garde l'identité visuelle sans mouvement,
            comme le fait déjà `global.css` pour les animations CSS. */}
        <ShaderGradient animate={reducedMotion ? "off" : "on"} {...GRADIENT} />
      </ShaderGradientCanvas>
    </div>
  );
}
