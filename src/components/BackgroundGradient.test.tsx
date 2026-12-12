import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// On remplace le vrai rendu WebGL (three.js + R3F) par des balises inertes :
// jsdom n'a pas de contexte graphique, et l'on teste ici le comportement du
// conteneur (garde-fou, décoration), pas le shader lui-même.
vi.mock("@shadergradient/react", () => ({
  ShaderGradientCanvas: ({ children }: { children: ReactNode }) => (
    <div data-testid="shader-gradient-canvas">{children}</div>
  ),
  ShaderGradient: () => <div data-testid="shader-gradient" />,
}));

import { BackgroundGradient } from "./BackgroundGradient";

/** Force le résultat de `canvas.getContext` (jsdom renvoie `null` par défaut). */
function stubWebgl(result: unknown): void {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    result as never,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("BackgroundGradient", () => {
  it("ne monte rien quand le WebGL est indisponible", () => {
    stubWebgl(null);
    const { container } = render(<BackgroundGradient />);
    expect(container).toBeEmptyDOMElement();
  });

  it("monte le canvas décoratif quand le WebGL est disponible", () => {
    stubWebgl({});
    const { getByTestId } = render(<BackgroundGradient />);

    const canvas = getByTestId("shader-gradient-canvas");
    // Le parent est décoratif : masqué aux lecteurs d'écran, transparent aux clics.
    const wrapper = canvas.parentElement as HTMLElement;
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    expect(wrapper.className).toContain("pointer-events-none");
  });
});
