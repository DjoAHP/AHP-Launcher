import "@testing-library/jest-dom/vitest";

// jsdom n'implémente pas le rendu canvas : `getContext` lève une erreur
// « Not implemented » à chaque appel. On renvoie `null` (aucun contexte
// graphique) — c'est la vérité en environnement de test — pour garder des logs
// lisibles. Les composants WebGL détectent ce `null` et ne montent pas de canvas.
HTMLCanvasElement.prototype.getContext = () => null;
