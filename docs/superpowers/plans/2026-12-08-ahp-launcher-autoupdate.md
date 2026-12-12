# Auto-mise à jour du launcher — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permettre à AHP Launcher de détecter une nouvelle release de lui-même (bandeau discret + bouton « Mettre à jour »), de la télécharger, d'en vérifier la signature, de l'installer et de se relancer.

**Architecture:** Le plugin officiel `tauri-plugin-updater` vit **côté Rust uniquement**. Le webview ne reçoit **aucune** permission `updater:*` : il appelle deux commandes Tauri typées (`check_launcher_update`, `install_launcher_update`) et s'abonne à l'événement `launcher://update-progress`, exactement comme il le fait déjà pour l'installation des logiciels.

**Tech Stack :** Tauri 2, `tauri-plugin-updater` 2, React 19, TypeScript strict, Vite, Tailwind CSS 4, Vitest + React Testing Library, Rust (serde, tauri).

**Spec de référence :** `docs/superpowers/specs/2026-12-08-ahp-launcher-autoupdate-design.md`

**Spec parente (itération 1, inchangée) :** `docs/superpowers/specs/2026-12-06-ahp-launcher-design.md`

---

## Rappels non négociables (extraits d'`AGENTS.md`)

1. **Couleurs** : uniquement `bg-bg`, `text-strong`, `text-soft`, `text-accent`, `border-soft`, `bg-strong`, `text-bg`. Aucun hex ni `[...]` coloré dans le JSX. Hover = `brightness` uniquement.
2. **Boutons** : fond `strong`, texte `bg`, bordure `2px` `soft`, `border-radius: 0`, police monospace. État désactivé : `disabled:cursor-default disabled:opacity-70`.
3. **Erreurs Rust** : `code` stable + `message` français ; le front affiche via `messageOf(error)`.
4. **Textes français avec accents corrects.**
5. **WSL** : `npm run typecheck`, `npm test`, `npm run build` uniquement. **`cargo test` et `npm run tauri dev` se lancent sous Windows (PowerShell)**, jamais en WSL.
6. **Un commit par tâche**, message conventionnel au présent (`feat:`, `test:`, `docs:`, `chore:`).
7. **Ne pas lancer `npm install` depuis WSL.**

---

## Structure des fichiers

| Fichier | Création / Modification | Responsabilité |
|---|---|---|
| `src/types/launcher.ts` | Modifier | Ajouter le contrat IPC `LauncherUpdate`, `UpdateProgress`, `UpdatePhase` |
| `src/services/mock.ts` | Modifier | Simuler la mise à jour (`?update=1`), progression, abonnement |
| `src/services/mock.test.ts` | Créer | Tests du mock de mise à jour |
| `src/services/launcher.ts` | Modifier | Méthodes `checkLauncherUpdate`, `installLauncherUpdate`, `onUpdateProgress` |
| `src/services/launcher.test.ts` | Modifier | Tests des méthodes en mode mock |
| `src/hooks/useLauncherUpdate.ts` | Créer | État de mise à jour (vérif au montage, install, dismiss, check) |
| `src/hooks/useLauncherUpdate.test.tsx` | Créer | Tests du hook |
| `src/components/UpdateBanner.tsx` | Créer | Bandeau « mise à jour disponible » |
| `src/components/UpdateBanner.test.tsx` | Créer | Tests du bandeau |
| `src/App.tsx` | Modifier | Monter le hook + afficher le bandeau |
| `src/App.test.tsx` | Modifier | Ajouter les mocks + test du bandeau |
| `src/components/SettingsPanel.tsx` | Modifier | Bouton manuel « Vérifier les mises à jour du launcher » |
| `src/components/SettingsPanel.test.tsx` | Modifier | Prop ajoutée + test du bouton manuel |
| `src/lib/latestJson.ts` | Créer | Construction pure du manifeste `latest.json` |
| `src/lib/latestJson.test.ts` | Créer | Tests du manifeste |
| `scripts/make-latest-json.ts` | Créer | CLI qui lit les `.sig` et écrit `latest.json` |
| `src-tauri/Cargo.toml` | Modifier | Dépendance `tauri-plugin-updater` |
| `src-tauri/src/error.rs` | Modifier | Variantes `UpdateCheckFailed`, `UpdateFailed` |
| `src-tauri/src/commands.rs` | Modifier | Types + commandes `check_launcher_update`, `install_launcher_update` |
| `src-tauri/src/lib.rs` | Modifier | Enregistrer le plugin + les commandes |
| `src-tauri/tauri.conf.json` | Modifier | `plugins.updater`, `bundle.targets`, `createUpdaterArtifacts` |
| `.gitignore` | Modifier | Ignorer `*.key` |
| `docs/releasing.md` | Créer | Procédure de release (clés, signature, `latest.json`) |
| `docs/windows-validation.md` | Modifier | Étape de validation de l'auto-update |
| `AGENTS.md` | Modifier | Section auto-update + clé de signature |

---

## Task 1 : Contrat de types + mock de mise à jour

**Files:**
- Modify: `src/types/launcher.ts`
- Modify: `src/services/mock.ts`
- Test: `src/services/mock.test.ts` (créé)

- [ ] **Step 1 : Écrire le test qui échoue**

Créer `src/services/mock.test.ts` :

```ts
import { afterEach, describe, expect, it } from "vitest";
import { mockCheckLauncherUpdate } from "./mock";

/** Remplace la query string sans recharger la page (jsdom). */
function setSearch(search: string): void {
  window.history.replaceState({}, "", search === "" ? "/" : `/${search}`);
}

afterEach(() => setSearch(""));

describe("mockCheckLauncherUpdate", () => {
  it("ne propose rien sans le paramètre ?update=1", () => {
    setSearch("");
    expect(mockCheckLauncherUpdate()).toBeNull();
  });

  it("propose une mise à jour quand l'URL contient ?update=1", () => {
    setSearch("?update=1");
    expect(mockCheckLauncherUpdate()).toEqual({
      currentVersion: "0.1.0",
      version: "0.2.0",
      notes: null,
    });
  });
});
```

- [ ] **Step 2 : Lancer le test et vérifier qu'il échoue**

Run : `npm test -- mock.test`
Attendu : ÉCHEC — « mockCheckLauncherUpdate is not a function » (la fonction n'existe pas encore).

- [ ] **Step 3 : Ajouter les types au contrat IPC**

À la fin de `src/types/launcher.ts` (après `IDLE_RUNTIME`) :

```ts
export type UpdatePhase = "downloading" | "installing";

export interface LauncherUpdate {
  currentVersion: string;
  version: string;
  notes: string | null;
}

export interface UpdateProgress {
  phase: UpdatePhase;
  downloaded: number;
  total: number;
  percent: number;
}
```

- [ ] **Step 4 : Ajouter les fonctions mock**

Dans `src/services/mock.ts`, compléter l'import de types existant pour y ajouter `LauncherUpdate` et `UpdateProgress` :

```ts
import type {
  AppInfo,
  AppSlug,
  Catalog,
  InstallOutcome,
  InstallPhase,
  InstallProgress,
  LauncherUpdate,
  Settings,
  UpdateProgress,
} from "../types/launcher";
```

Puis ajouter à la fin du fichier :

```ts
/** Abonnés au mode navigateur pour la progression de mise à jour. */
const updateListeners = new Set<(progress: UpdateProgress) => void>();

/** `?update=1` force le mode navigateur à simuler une mise à jour disponible. */
function wantsUpdate(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("update") === "1";
  } catch {
    return false;
  }
}

export function mockCheckLauncherUpdate(): LauncherUpdate | null {
  if (!wantsUpdate()) {
    return null;
  }
  return { currentVersion: "0.1.0", version: "0.2.0", notes: null };
}

export function mockListenUpdate(handler: (progress: UpdateProgress) => void): () => void {
  updateListeners.add(handler);
  return () => {
    updateListeners.delete(handler);
  };
}

function emitUpdate(phase: "downloading" | "installing", downloaded: number, total: number): void {
  const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
  updateListeners.forEach((listener) => listener({ phase, downloaded, total, percent }));
}

export async function mockInstallLauncherUpdate(): Promise<void> {
  const total = 2_000_000;
  for (let step = 1; step <= 10; step += 1) {
    emitUpdate("downloading", Math.round((total * step) / 10), total);
    await sleep(80);
  }
  emitUpdate("installing", total, total);
  await sleep(600);
}
```

> `sleep` existe déjà dans `mock.ts` (utilisé par `mockInstall`) : on le réutilise.

- [ ] **Step 5 : Lancer le test et vérifier qu'il passe**

Run : `npm test -- mock.test`
Attendu : PASS (2 tests).

- [ ] **Step 6 : Committer**

```bash
git add src/types/launcher.ts src/services/mock.ts src/services/mock.test.ts
git commit -m "feat(front): contrat IPC et mock de mise à jour du launcher"
```

> **Note d'exécution (revue qualité T1).** Trois retouches ont été appliquées
> dans le commit `5005ebc` (voir aussi Task 2) :
> 1. `mock.ts` : `emitUpdate(phase: UpdatePhase, …)` — on réutilise le type
>    exporté plutôt qu'une union littérale.
> 2. `mock.ts` : constante exportée `MOCK_LAUNCHER_VERSION = "0.1.0"`, utilisée
>    aussi par `getLauncherVersion` dans `launcher.ts` (plus de littéral dupliqué).
> 3. `mock.test.ts` : un 3ᵉ test couvre `mockListenUpdate` +
>    `mockInstallLauncherUpdate` (paliers `downloading` croissants → `installing`
>    à 100 %, silence après désabonnement). La suite de T1 compte donc **3 tests**,
>    pas 2.

---

## Task 2 : Méthodes de service (`launcher.ts`)

**Files:**
- Modify: `src/services/launcher.ts`
- Test: `src/services/launcher.test.ts`

- [ ] **Step 1 : Écrire le test qui échoue**

Remplacer l'intégralité de `src/services/launcher.test.ts` par :

```ts
import { afterEach, describe, expect, it } from "vitest";
import { hasTauriInternals, launcher, messageOf } from "./launcher";

function setSearch(search: string): void {
  window.history.replaceState({}, "", search === "" ? "/" : `/${search}`);
}

afterEach(() => setSearch(""));

describe("messageOf", () => {
  it("lit la forme sérialisée d'une erreur Tauri", () => {
    expect(messageOf({ code: "HASH_MISMATCH", message: "Fichier corrompu." })).toBe(
      "Fichier corrompu.",
    );
  });

  it("lit une Error native", () => {
    expect(messageOf(new Error("Échec réseau"))).toBe("Échec réseau");
  });

  it("accepte une chaîne brute", () => {
    expect(messageOf("Impossible de joindre GitHub.")).toBe("Impossible de joindre GitHub.");
  });

  it("retombe sur un message français pour une forme inconnue", () => {
    expect(messageOf(undefined)).toBe("Une erreur inattendue est survenue.");
    expect(messageOf({ code: "UNEXPECTED" })).toBe("Une erreur inattendue est survenue.");
    expect(messageOf({ code: "UNEXPECTED", message: null })).toBe(
      "Une erreur inattendue est survenue.",
    );
  });
});

describe("launcher (mode mock, sans webview Tauri)", () => {
  it("ne détecte pas d'hôte Tauri en jsdom", () => {
    expect(hasTauriInternals()).toBe(false);
  });

  it("signale une mise à jour avec ?update=1", async () => {
    setSearch("?update=1");
    await expect(launcher.checkLauncherUpdate()).resolves.toEqual({
      currentVersion: "0.1.0",
      version: "0.2.0",
      notes: null,
    });
  });

  it("ne signale rien sans ?update=1", async () => {
    setSearch("");
    await expect(launcher.checkLauncherUpdate()).resolves.toBeNull();
  });

  it("renvoie un désabonnement synchrone pour la progression de mise à jour", () => {
    const stop = launcher.onUpdateProgress(() => {});
    expect(typeof stop).toBe("function");
    stop();
  });
});
```

- [ ] **Step 2 : Lancer le test et vérifier qu'il échoue**

Run : `npm test -- launcher.test`
Attendu : ÉCHEC — `launcher.checkLauncherUpdate is not a function`.

- [ ] **Step 3 : Étendre l'interface et l'implémentation**

Dans `src/services/launcher.ts` :

a) Compléter l'import de types :

```ts
import type {
  Catalog,
  InstallOutcome,
  InstallProgress,
  LauncherUpdate,
  Settings,
  UpdateProgress,
} from "../types/launcher";
```

b) Compléter l'import des mocks :

```ts
import {
  mockCatalog,
  mockCheckLauncherUpdate,
  mockInstall,
  mockInstallLauncherUpdate,
  mockListen,
  mockListenUpdate,
  mockOpenRepo,
  mockPickDownloadDir,
  mockSetDownloadDir,
  mockSettings,
} from "./mock";
```

c) Ajouter les trois méthodes à l'interface `LauncherApi` (après `onInstallProgress`) :

```ts
  /** Vérifie l'existence d'une nouvelle version du launcher (null si à jour). */
  checkLauncherUpdate(): Promise<LauncherUpdate | null>;
  /** Télécharge, vérifie et installe la mise à jour, puis relance (Windows). */
  installLauncherUpdate(): Promise<void>;
  /** Abonnement aux progressions de mise à jour (désabonnement synchrone). */
  onUpdateProgress(handler: (progress: UpdateProgress) => void): () => void;
```

d) Ajouter l'implémentation dans l'objet `launcher`, juste après `onInstallProgress` :

```ts
  async checkLauncherUpdate() {
    if (!hasTauriInternals()) {
      return mockCheckLauncherUpdate();
    }
    return invoke<LauncherUpdate | null>("check_launcher_update");
  },

  async installLauncherUpdate() {
    if (!hasTauriInternals()) {
      return mockInstallLauncherUpdate();
    }
    return invoke<void>("install_launcher_update");
  },

  onUpdateProgress(handler) {
    if (!hasTauriInternals()) {
      return mockListenUpdate(handler);
    }

    let stop: (() => void) | null = null;
    let cancelled = false;

    const ready = listen<UpdateProgress>("launcher://update-progress", (event) =>
      handler(event.payload),
    );

    void ready.then(
      (dispose) => {
        if (cancelled) {
          dispose();
          return;
        }
        stop = dispose;
      },
      (error: unknown) => {
        console.error("Abonnement aux mises à jour impossible :", messageOf(error));
        cancelled = true;
      },
    );

    return () => {
      cancelled = true;
      stop?.();
    };
  },
```

- [ ] **Step 4 : Lancer le test et vérifier qu'il passe**

Run : `npm test -- launcher.test`
Attendu : PASS (8 tests).

- [ ] **Step 5 : Committer**

```bash
git add src/services/launcher.ts src/services/launcher.test.ts
git commit -m "feat(front): service de vérification et d'installation de mise à jour"
```

---

## Task 3 : Hook `useLauncherUpdate`

**Files:**
- Create: `src/hooks/useLauncherUpdate.ts`
- Test: `src/hooks/useLauncherUpdate.test.tsx` (créé)

- [ ] **Step 1 : Écrire le test qui échoue**

Créer `src/hooks/useLauncherUpdate.test.tsx` :

```tsx
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LauncherUpdate, UpdateProgress } from "../types/launcher";

const api = vi.hoisted(() => {
  const handlers = new Set<(progress: UpdateProgress) => void>();
  return {
    handlers,
    checkLauncherUpdate: vi.fn(),
    installLauncherUpdate: vi.fn(),
    onUpdateProgress: vi.fn(),
  };
});

vi.mock("../services/launcher", () => ({
  launcher: {
    checkLauncherUpdate: api.checkLauncherUpdate,
    installLauncherUpdate: api.installLauncherUpdate,
    onUpdateProgress: api.onUpdateProgress,
  },
  messageOf: (error: unknown) =>
    error && typeof error === "object" && "message" in error
      ? String((error as { message: unknown }).message)
      : String(error),
}));

import { useLauncherUpdate } from "./useLauncherUpdate";

const update: LauncherUpdate = { currentVersion: "0.1.0", version: "0.2.0", notes: null };

beforeEach(() => {
  api.handlers.clear();
  api.checkLauncherUpdate.mockReset().mockResolvedValue(null);
  api.installLauncherUpdate.mockReset().mockResolvedValue(undefined);
  api.onUpdateProgress.mockReset().mockImplementation(
    (handler: (progress: UpdateProgress) => void) => {
      api.handlers.add(handler);
      return () => api.handlers.delete(handler);
    },
  );
});

describe("useLauncherUpdate", () => {
  it("ne signale rien au démarrage quand tout est à jour", async () => {
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(api.checkLauncherUpdate).toHaveBeenCalled());
    expect(result.current.update).toBeNull();
  });

  it("signale une mise à jour disponible", async () => {
    api.checkLauncherUpdate.mockResolvedValue(update);
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(result.current.update).toEqual(update));
  });

  it("ignore une erreur de vérification au démarrage", async () => {
    api.checkLauncherUpdate.mockRejectedValue(new Error("réseau indisponible"));
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(api.checkLauncherUpdate).toHaveBeenCalled());
    expect(result.current.update).toBeNull();
  });

  it("masque le bandeau sur dismiss", async () => {
    api.checkLauncherUpdate.mockResolvedValue(update);
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(result.current.update).not.toBeNull());
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.dismissed).toBe(true);
  });

  it("propage la progression de mise à jour", () => {
    const { result } = renderHook(() => useLauncherUpdate());
    act(() => {
      api.handlers.forEach((handler) =>
        handler({ phase: "downloading", downloaded: 50, total: 100, percent: 50 }),
      );
    });
    expect(result.current.phase).toBe("downloading");
    expect(result.current.percent).toBe(50);
  });

  it("remonte une erreur d'installation", async () => {
    api.installLauncherUpdate.mockRejectedValue({
      code: "UPDATE_FAILED",
      message: "La mise à jour a échoué.",
    });
    const { result } = renderHook(() => useLauncherUpdate());
    await act(async () => {
      await result.current.install();
    });
    expect(result.current.installError).toBe("La mise à jour a échoué.");
    expect(result.current.phase).toBe("idle");
  });

  it("renvoie le résultat de la vérification manuelle", async () => {
    api.checkLauncherUpdate.mockResolvedValue(update);
    const { result } = renderHook(() => useLauncherUpdate());
    await waitFor(() => expect(api.checkLauncherUpdate).toHaveBeenCalled());
    let found: LauncherUpdate | null = null;
    await act(async () => {
      found = await result.current.check();
    });
    expect(found).toEqual(update);
  });
});
```

- [ ] **Step 2 : Lancer le test et vérifier qu'il échoue**

Run : `npm test -- useLauncherUpdate`
Attendu : ÉCHEC — module `./useLauncherUpdate` introuvable.

- [ ] **Step 3 : Écrire le hook**

Créer `src/hooks/useLauncherUpdate.ts` :

```ts
import { useCallback, useEffect, useState } from "react";
import { launcher, messageOf } from "../services/launcher";
import type { LauncherUpdate, UpdatePhase, UpdateProgress } from "../types/launcher";

export interface LauncherUpdateHook {
  update: LauncherUpdate | null;
  /** L'utilisateur a fermé le bandeau pour cette session. */
  dismissed: boolean;
  phase: "idle" | UpdatePhase;
  percent: number;
  installError: string | null;
  /** Vérification forcée (bouton manuel). Peut rejeter : à l'appelant de gérer. */
  check: () => Promise<LauncherUpdate | null>;
  install: () => Promise<void>;
  dismiss: () => void;
}

export function useLauncherUpdate(): LauncherUpdateHook {
  const [update, setUpdate] = useState<LauncherUpdate | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [phase, setPhase] = useState<"idle" | UpdatePhase>("idle");
  const [percent, setPercent] = useState(0);
  const [installError, setInstallError] = useState<string | null>(null);

  // Vérification au démarrage : silencieuse. Une erreur réseau ne doit rien
  // afficher, l'application reste pleinement utilisable hors ligne.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const found = await launcher.checkLauncherUpdate();
        if (!cancelled) {
          setUpdate(found);
        }
      } catch {
        // Silencieux : pas de bandeau, pas de log bloquant.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () =>
      launcher.onUpdateProgress((progress: UpdateProgress) => {
        setPhase(progress.phase);
        setPercent(progress.percent);
      }),
    [],
  );

  const check = useCallback(async () => {
    const found = await launcher.checkLauncherUpdate();
    setUpdate(found);
    setDismissed(false);
    return found;
  }, []);

  const install = useCallback(async () => {
    setInstallError(null);
    setPhase("downloading");
    setPercent(0);
    try {
      await launcher.installLauncherUpdate();
      // Sous Windows, le plugin termine le process : en pratique on ne
      // revient jamais ici.
      setPhase("idle");
    } catch (error) {
      setInstallError(messageOf(error));
      setPhase("idle");
      setPercent(0);
    }
  }, []);

  const dismiss = useCallback(() => setDismissed(true), []);

  return { update, dismissed, phase, percent, installError, check, install, dismiss };
}
```

- [ ] **Step 4 : Lancer le test et vérifier qu'il passe**

Run : `npm test -- useLauncherUpdate`
Attendu : PASS (7 tests).

- [ ] **Step 5 : Committer**

```bash
git add src/hooks/useLauncherUpdate.ts src/hooks/useLauncherUpdate.test.tsx
git commit -m "feat(front): hook de mise à jour du launcher"
```

---

## Task 4 : Composant `UpdateBanner`

**Files:**
- Create: `src/components/UpdateBanner.tsx`
- Test: `src/components/UpdateBanner.test.tsx` (créé)

- [ ] **Step 1 : Écrire le test qui échoue**

Créer `src/components/UpdateBanner.test.tsx` :

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { LauncherUpdate } from "../types/launcher";
import { UpdateBanner } from "./UpdateBanner";

const update: LauncherUpdate = { currentVersion: "0.1.0", version: "0.2.0", notes: null };

describe("UpdateBanner", () => {
  it("affiche les versions et déclenche l'installation", async () => {
    const onInstall = vi.fn();
    render(
      <UpdateBanner
        error={null}
        onDismiss={() => {}}
        onInstall={onInstall}
        percent={0}
        phase="idle"
        update={update}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Une mise à jour est disponible : v0.1.0 → v0.2.0",
    );
    await userEvent.click(screen.getByRole("button", { name: "Mettre à jour" }));
    expect(onInstall).toHaveBeenCalledTimes(1);
  });

  it("affiche le pourcentage pendant le téléchargement et désactive le bouton", () => {
    render(
      <UpdateBanner
        error={null}
        onDismiss={() => {}}
        onInstall={() => {}}
        percent={42}
        phase="downloading"
        update={update}
      />,
    );
    expect(screen.getByRole("button", { name: "42 %" })).toBeDisabled();
  });

  it("affiche Installation… pendant l'installation", () => {
    render(
      <UpdateBanner
        error={null}
        onDismiss={() => {}}
        onInstall={() => {}}
        percent={100}
        phase="installing"
        update={update}
      />,
    );
    expect(screen.getByRole("button", { name: "Installation…" })).toBeDisabled();
  });

  it("affiche l'erreur d'installation", () => {
    render(
      <UpdateBanner
        error="La mise à jour a échoué."
        onDismiss={() => {}}
        onInstall={() => {}}
        percent={0}
        phase="idle"
        update={update}
      />,
    );
    expect(screen.getByText("La mise à jour a échoué.")).toBeInTheDocument();
  });

  it("permet de fermer", async () => {
    const onDismiss = vi.fn();
    render(
      <UpdateBanner
        error={null}
        onDismiss={onDismiss}
        onInstall={() => {}}
        percent={0}
        phase="idle"
        update={update}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Masquer la mise à jour" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2 : Lancer le test et vérifier qu'il échoue**

Run : `npm test -- UpdateBanner`
Attendu : ÉCHEC — module `./UpdateBanner` introuvable.

- [ ] **Step 3 : Écrire le composant**

Créer `src/components/UpdateBanner.tsx` :

```tsx
import type { LauncherUpdate, UpdatePhase } from "../types/launcher";

interface UpdateBannerProps {
  update: LauncherUpdate;
  phase: "idle" | UpdatePhase;
  percent: number;
  error: string | null;
  onInstall: () => void;
  onDismiss: () => void;
}

const BUTTON =
  "h-8 shrink-0 border-2 border-soft bg-strong px-3 font-mono text-[14px] leading-none text-bg transition-[filter] enabled:hover:brightness-[1.15] disabled:cursor-default disabled:opacity-70";

function label(phase: "idle" | UpdatePhase, percent: number): string {
  if (phase === "downloading") {
    return `${percent} %`;
  }
  if (phase === "installing") {
    return "Installation…";
  }
  return "Mettre à jour";
}

export function UpdateBanner({
  update,
  phase,
  percent,
  error,
  onInstall,
  onDismiss,
}: UpdateBannerProps) {
  return (
    <div
      className="mb-6 flex items-center justify-between gap-4 border border-soft px-4 py-3"
      role="alert"
    >
      <div className="flex flex-col gap-1">
        <p className="text-[14px] leading-tight text-strong">
          {`Une mise à jour est disponible : v${update.currentVersion} → v${update.version}`}
        </p>
        {error ? <p className="text-[14px] leading-tight text-soft">{error}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <button
          className={BUTTON}
          disabled={phase !== "idle"}
          onClick={onInstall}
          type="button"
        >
          {label(phase, percent)}
        </button>
        <button
          aria-label="Masquer la mise à jour"
          className="grid size-6 place-items-center text-strong transition-[filter] hover:brightness-[1.15]"
          onClick={onDismiss}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="size-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            viewBox="0 0 24 24"
          >
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4 : Lancer le test et vérifier qu'il passe**

Run : `npm test -- UpdateBanner`
Attendu : PASS (5 tests).

- [ ] **Step 5 : Committer**

```bash
git add src/components/UpdateBanner.tsx src/components/UpdateBanner.test.tsx
git commit -m "feat(ui): bandeau de mise à jour du launcher"
```

---

## Task 5 : Intégration dans `App.tsx` et `SettingsPanel.tsx`

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/App.test.tsx`
- Modify: `src/components/SettingsPanel.tsx`
- Modify: `src/components/SettingsPanel.test.tsx`

- [ ] **Step 1 : Ajouter le test du bandeau dans `App.test.tsx`**

a) Dans `src/App.test.tsx`, compléter le bloc `vi.hoisted` :

```ts
const api = vi.hoisted(() => ({
  getCatalog: vi.fn(),
  refreshVersions: vi.fn(),
  installApp: vi.fn(),
  onInstallProgress: vi.fn(),
  checkLauncherUpdate: vi.fn(),
  onUpdateProgress: vi.fn(),
}));
```

b) Compléter le mock du module (ajouter les deux entrées) :

```ts
vi.mock("./services/launcher", () => ({
  launcher: {
    getCatalog: api.getCatalog,
    refreshVersions: api.refreshVersions,
    installApp: api.installApp,
    launchApp: vi.fn().mockResolvedValue(undefined),
    openRepo: vi.fn().mockResolvedValue(undefined),
    onInstallProgress: api.onInstallProgress,
    getSettings: vi.fn().mockResolvedValue({ downloadDir: "C:\\Downloads" }),
    getLauncherVersion: vi.fn().mockResolvedValue("0.1.0"),
    pickDownloadDir: vi.fn().mockResolvedValue(null),
    setDownloadDir: vi.fn().mockResolvedValue({ downloadDir: "C:\\Downloads" }),
    openDownloadDir: vi.fn().mockResolvedValue(undefined),
    clearDownloads: vi.fn().mockResolvedValue(undefined),
    checkLauncherUpdate: api.checkLauncherUpdate,
    installLauncherUpdate: vi.fn().mockResolvedValue(undefined),
    onUpdateProgress: api.onUpdateProgress,
  },
  messageOf: (error: unknown) => String(error),
  windowControls: {
    minimize: vi.fn().mockResolvedValue(undefined),
    toggleMaximize: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  },
}));
```

c) Dans `beforeEach`, initialiser les deux nouveaux mocks :

```ts
  api.onInstallProgress.mockReset().mockReturnValue(() => {});
  api.checkLauncherUpdate.mockReset().mockResolvedValue(null);
  api.onUpdateProgress.mockReset().mockReturnValue(() => {});
```

d) Ajouter un test à la fin du `describe("App", ...)` :

```tsx
  it("affiche le bandeau de mise à jour du launcher quand une version existe", async () => {
    api.checkLauncherUpdate.mockResolvedValue({
      currentVersion: "0.1.0",
      version: "0.2.0",
      notes: null,
    });
    render(<App />);
    expect(
      await screen.findByText("Une mise à jour est disponible : v0.1.0 → v0.2.0"),
    ).toBeInTheDocument();
  });
```

- [ ] **Step 2 : Lancer le test et vérifier qu'il échoue**

Run : `npm test -- App.test`
Attendu : ÉCHEC — le texte du bandeau n'est pas trouvé (le composant n'est pas encore monté).

- [ ] **Step 3 : Monter le hook et le bandeau dans `App.tsx`**

Remplacer le contenu de `src/App.tsx` par :

```tsx
import { useState } from "react";
import { AppCard } from "./components/AppCard";
import { SettingsPanel } from "./components/SettingsPanel";
import { StatusBanner } from "./components/StatusBanner";
import { TitleBar } from "./components/TitleBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { useCatalog } from "./hooks/useCatalog";
import { useLauncherUpdate } from "./hooks/useLauncherUpdate";
import { IDLE_RUNTIME } from "./types/launcher";

export default function App() {
  const {
    catalog,
    loading,
    banner,
    runtimes,
    refresh,
    dismissBanner,
    install,
    launch,
    openRepo,
  } = useCatalog();
  const launcherUpdate = useLauncherUpdate();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-bg font-sans text-strong">
      <TitleBar onOpenSettings={() => setSettingsOpen(true)} />

      <main className="flex-1 overflow-y-auto px-10 pt-10">
        {launcherUpdate.update && !launcherUpdate.dismissed ? (
          <UpdateBanner
            error={launcherUpdate.installError}
            onDismiss={launcherUpdate.dismiss}
            onInstall={() => void launcherUpdate.install()}
            percent={launcherUpdate.percent}
            phase={launcherUpdate.phase}
            update={launcherUpdate.update}
          />
        ) : null}

        {banner ? (
          <StatusBanner
            message={banner}
            onDismiss={dismissBanner}
            onRetry={() => void refresh()}
          />
        ) : null}

        <div className="grid grid-cols-1 gap-6 min-[760px]:grid-cols-2 min-[1100px]:grid-cols-4">
          {(catalog?.apps ?? []).map((app) => (
            <AppCard
              app={app}
              key={app.slug}
              loading={loading && catalog === null}
              onInstall={() => void install(app.slug)}
              onLaunch={() => void launch(app.slug)}
              onOpenRepo={() => void openRepo(app.slug)}
              runtime={runtimes[app.slug] ?? IDLE_RUNTIME}
            />
          ))}
        </div>
      </main>

      <SettingsPanel
        onCheckLauncherUpdate={launcherUpdate.check}
        onClose={() => setSettingsOpen(false)}
        onRefresh={refresh}
        open={settingsOpen}
      />
    </div>
  );
}
```

- [ ] **Step 4 : Lancer `App.test` et vérifier qu'il passe**

Run : `npm test -- App.test`
Attendu : PASS (3 tests).

- [ ] **Step 5 : Ajouter le test du bouton manuel dans `SettingsPanel.test.tsx`**

a) Dans `src/components/SettingsPanel.test.tsx`, toutes les occurrences de `render(<SettingsPanel ... />)` doivent recevoir la nouvelle prop. Remplacer chaque appel par la même forme, en ajoutant `onCheckLauncherUpdate={async () => null}`. Par exemple, remplacer :

```tsx
render(<SettingsPanel open={false} onClose={() => {}} onRefresh={async () => {}} />);
```

par :

```tsx
render(
  <SettingsPanel
    onCheckLauncherUpdate={async () => null}
    open={false}
    onClose={() => {}}
    onRefresh={async () => {}}
  />,
);
```

Appliquer ce même ajout de prop aux **6** appels existants.

b) Ajouter un test à la fin du `describe("SettingsPanel", ...)` :

```tsx
  it("vérifie les mises à jour du launcher", async () => {
    const onCheckLauncherUpdate = vi
      .fn()
      .mockResolvedValue({ currentVersion: "0.1.0", version: "0.2.0", notes: null });
    render(
      <SettingsPanel
        onCheckLauncherUpdate={onCheckLauncherUpdate}
        open
        onClose={() => {}}
        onRefresh={async () => {}}
      />,
    );
    await screen.findByText("C:\\Users\\demo\\Downloads");
    await userEvent.click(
      screen.getByRole("button", { name: "Vérifier les mises à jour du launcher" }),
    );
    expect(onCheckLauncherUpdate).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("Une mise à jour est disponible : v0.1.0 → v0.2.0."),
    ).toBeInTheDocument();
  });
```

- [ ] **Step 6 : Lancer le test et vérifier qu'il échoue**

Run : `npm test -- SettingsPanel`
Attendu : ÉCHEC — la prop n'existe pas / le bouton est introuvable.

- [ ] **Step 7 : Ajouter le bouton manuel dans `SettingsPanel.tsx`**

a) Compléter l'import de types et ajouter la prop :

```ts
import type { LauncherUpdate, Settings } from "../types/launcher";
```

```ts
interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onCheckLauncherUpdate: () => Promise<LauncherUpdate | null>;
}

export function SettingsPanel({
  open,
  onClose,
  onRefresh,
  onCheckLauncherUpdate,
}: SettingsPanelProps) {
```

b) Ajouter la fonction (après `checkUpdates`) :

```ts
  async function checkLauncherUpdates() {
    try {
      const found = await onCheckLauncherUpdate();
      setNote(
        found
          ? `Une mise à jour est disponible : v${found.currentVersion} → v${found.version}.`
          : "Vous utilisez la dernière version.",
      );
    } catch (error) {
      setNote(messageOf(error));
    }
  }
```

c) Dans la section « Mises à jour », sous le bouton « Vérifier maintenant » existant, ajouter :

```tsx
            <button className={SECONDARY_BUTTON} onClick={() => void checkLauncherUpdates()} type="button">
              Vérifier les mises à jour du launcher
            </button>
```

- [ ] **Step 8 : Lancer toute la suite front**

Run : `npm test`
Attendu : PASS (tous les tests, suite verte).

- [ ] **Step 9 : Vérifier les types et le build**

Run : `npm run typecheck && npm run build`
Attendu : aucune erreur TypeScript, build Vite réussi.

- [ ] **Step 10 : Committer**

```bash
git add src/App.tsx src/App.test.tsx src/components/SettingsPanel.tsx src/components/SettingsPanel.test.tsx
git commit -m "feat(ui): intègre le bandeau de mise à jour et le bouton manuel"
```

---

## Task 6 : Backend Rust — commandes et erreurs

> ⚠️ **Ces étapes ne sont PAS exécutables en WSL** (pas de toolchain Rust). Le code est écrit en WSL, puis **validé sous Windows** (PowerShell), voir Task 7 Step 6. Ne jamais annoncer « les tests Rust passent » avant de les avoir lancés là-bas.

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/src/error.rs`
- Modify: `src-tauri/src/commands.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1 : Ajouter la dépendance**

Dans `src-tauri/Cargo.toml`, section `[dependencies]`, après `tauri-plugin-dialog = "2"` :

```toml
tauri-plugin-updater = "2"
```

- [ ] **Step 2 : Ajouter les variantes d'erreur**

Dans `src-tauri/src/error.rs`, dans l'enum `AppError`, après `Unexpected` :

```rust
    #[error("Impossible de vérifier les mises à jour ({0}).")]
    UpdateCheckFailed(String),
    #[error("La mise à jour a échoué ({0}).")]
    UpdateFailed(String),
```

Et dans `code()`, après `Self::Unexpected(_) => "UNEXPECTED",` :

```rust
            Self::UpdateCheckFailed(_) => "UPDATE_CHECK_FAILED",
            Self::UpdateFailed(_) => "UPDATE_FAILED",
```

- [ ] **Step 3 : Ajouter les types, l'aide d'émission et les commandes**

Dans `src-tauri/src/commands.rs` :

a) Ajouter l'import (après les `use crate::...`) :

```rust
use tauri_plugin_updater::UpdaterExt;
```

b) Après la struct `InstallOutcome`, ajouter les types :

```rust
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherUpdate {
    pub current_version: String,
    pub version: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    pub phase: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}
```

c) Après `fn emit_progress(...)`, ajouter l'aide et le calcul de pourcentage :

```rust
fn emit_update_progress(app: &AppHandle, phase: &str, downloaded: u64, total: u64, percent: u8) {
    let _ = app.emit(
        "launcher://update-progress",
        UpdateProgress {
            phase: phase.to_string(),
            downloaded,
            total,
            percent,
        },
    );
}

/// Pourcentage borné à 100, 0 si la taille totale est inconnue.
pub(crate) fn update_percent(downloaded: u64, total: u64) -> u8 {
    if total == 0 {
        0
    } else {
        (((downloaded.min(total)) * 100) / total) as u8
    }
}
```

d) À la fin du fichier (après `get_launcher_version`), ajouter les commandes et les tests :

```rust
#[tauri::command]
pub async fn check_launcher_update(app: AppHandle) -> Result<Option<LauncherUpdate>, AppError> {
    let updater = app
        .updater()
        .map_err(|error| AppError::UpdateCheckFailed(error.to_string()))?;
    let update = updater
        .check()
        .await
        .map_err(|error| AppError::UpdateCheckFailed(error.to_string()))?;
    Ok(update.map(|update| LauncherUpdate {
        current_version: update.current_version,
        version: update.version,
        notes: update.body,
    }))
}

#[tauri::command]
pub async fn install_launcher_update(app: AppHandle) -> Result<(), AppError> {
    let updater = app
        .updater()
        .map_err(|error| AppError::UpdateFailed(error.to_string()))?;
    let update = updater
        .check()
        .await
        .map_err(|error| AppError::UpdateFailed(error.to_string()))?
        .ok_or_else(|| AppError::UpdateFailed("aucune mise à jour disponible".into()))?;

    let mut last_emit = Instant::now() - Duration::from_millis(200);
    let chunk_handle = app.clone();
    let on_chunk = move |chunk: usize, total: Option<u64>| {
        if last_emit.elapsed() >= Duration::from_millis(100) {
            last_emit = Instant::now();
            let total = total.unwrap_or(0);
            let downloaded = chunk as u64;
            emit_update_progress(
                &chunk_handle,
                "downloading",
                downloaded,
                total,
                update_percent(downloaded, total),
            );
        }
    };

    let finish_handle = app.clone();
    let on_finish = move || {
        emit_update_progress(&finish_handle, "installing", 0, 0, 100);
    };

    // Sous Windows, `download_and_install` termine le process après avoir
    // lancé l'installeur : on ne repasse donc pas forcément par le `Ok(())`.
    update
        .download_and_install(on_chunk, on_finish)
        .await
        .map_err(|error| AppError::UpdateFailed(error.to_string()))?;
    Ok(())
}

#[cfg(test)]
mod update_tests {
    use super::*;

    #[test]
    fn update_percent_bornes() {
        assert_eq!(update_percent(0, 0), 0);
        assert_eq!(update_percent(50, 100), 50);
        assert_eq!(update_percent(100, 100), 100);
        // Un dépassement ne doit jamais sortir de [0, 100].
        assert_eq!(update_percent(200, 100), 100);
    }

    #[test]
    fn serialise_launcher_update_en_camel_case() {
        let value = serde_json::to_value(LauncherUpdate {
            current_version: "0.1.0".into(),
            version: "0.2.0".into(),
            notes: Some("corrections".into()),
        })
        .unwrap();
        assert_eq!(value["currentVersion"], "0.1.0");
        assert_eq!(value["version"], "0.2.0");
        assert_eq!(value["notes"], "corrections");
    }
}
```

- [ ] **Step 4 : Enregistrer le plugin et les commandes**

Dans `src-tauri/src/lib.rs` :

a) Enregistrer le plugin (après `tauri_plugin_dialog::init()`) :

```rust
        .plugin(tauri_plugin_updater::Builder::new().build())
```

b) Ajouter les deux commandes à `invoke_handler`, après `commands::get_launcher_version` :

```rust
            commands::check_launcher_update,
            commands::install_launcher_update,
```

- [ ] **Step 5 : Vérification syntaxique partielle en WSL (facultative)**

En WSL, il n'y a pas de `cargo` : cette étape est **impossible ici**. On se contente d'un contrôle visuel (imports présents, virgules, accolades). La compilation réelle a lieu sous Windows (Task 7 Step 6).

- [ ] **Step 6 : Committer**

```bash
git add src-tauri/Cargo.toml src-tauri/src/error.rs src-tauri/src/commands.rs src-tauri/src/lib.rs
git commit -m "feat(rust): commandes de vérification et d'installation de mise à jour"
```

---

## Task 7 : Configuration Tauri, capacités et clés de signature

> ⚠️ La génération de clés et le moindre `cargo`/`tauri` s'exécutent **sous Windows**. La copie de la clé publique dans la config se fait en WSL (édition de fichier).

**Files:**
- Modify: `src-tauri/tauri.conf.json`
- Modify: `.gitignore`
- Verify: `src-tauri/capabilities/default.json` (doit rester **inchangé**)

- [ ] **Step 1 : Ajouter la config du plugin et le bundle d'updater**

Modifier `src-tauri/tauri.conf.json` : ajouter un bloc `plugins` (au même niveau que `app` et `bundle`) :

```json
  "plugins": {
    "updater": {
      "endpoints": [
        "https://github.com/DjoAHP/AHP-Launcher/releases/latest/download/latest.json"
      ],
      "pubkey": "REMPLACER_PAR_LA_CLE_PUBLIQUE",
      "windows": { "installMode": "passive" }
    }
  },
```

Et dans `bundle`, passer `targets` à `["nsis", "msi"]` et ajouter `createUpdaterArtifacts` :

```json
  "bundle": {
    "active": true,
    "targets": ["nsis", "msi"],
    "createUpdaterArtifacts": true,
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ]
  }
```

> ⚠️ Tant que `pubkey` vaut `REMPLACER_PAR_LA_CLE_PUBLIQUE`, une vérification de mise à jour échouera (silencieusement au démarrage). C'est attendu jusqu'à l'étape 3.

- [ ] **Step 2 : Ignorer les clés privées**

Dans `.gitignore`, ajouter à la fin :

```
*.key
```

- [ ] **Step 3 : Générer la paire de clés (Windows/PowerShell, une seule fois)**

```powershell
npx tauri signer generate -w $HOME\.tauri\ahp-launcher.key
```

- [ ] La commande affiche une ligne `Public: <chaîne>`. **Copier cette chaîne** (c'est la clé publique).
- [ ] Ne **jamais** committer le fichier `.key` (clé privée). Le sauvegarder hors du dépôt.

- [ ] **Step 4 : Coller la clé publique**

En WSL, remplacer `REMPLACER_PAR_LA_CLE_PUBLIQUE` dans `src-tauri/tauri.conf.json` par la chaîne copiée à l'étape 3.

- [ ] **Step 5 : Vérifier qu'aucune permission updater n'est exposée**

Run : `grep -n "updater" src-tauri/capabilities/default.json`
Attendu : **aucune ligne** (sortie vide). Le fichier `capabilities/default.json` reste strictement inchangé.

- [ ] **Step 6 : Valider sous Windows (PowerShell) — OBLIGATOIRE**

```powershell
cd C:\dev\12_AHP-Launcher\AHP-Launcher_app
rustup update            # le plugin exige un Rust récent
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

- [ ] `rustup update` se termine sans erreur (toolchain récente).
- [ ] `cargo test` : la suite passe (**31 tests** attendus : 29 de l'itération 1 + 2 nouveaux dans `commands`).
- [ ] `npm run tauri dev` ouvre la fenêtre sans erreur (le plugin updater est enregistré).

- [ ] **Step 7 : Committer**

```bash
git add src-tauri/tauri.conf.json .gitignore
git commit -m "chore(config): active tauri-plugin-updater (nsis+msi, mode passif)"
```

> La clé publique est un secret « public » : il est normal qu'elle soit committée. La clé privée, non.

---

## Task 8 : Génération du manifeste `latest.json`

**Files:**
- Create: `src/lib/latestJson.ts`
- Test: `src/lib/latestJson.test.ts` (créé)
- Create: `scripts/make-latest-json.ts`

- [ ] **Step 1 : Écrire le test qui échoue**

Créer `src/lib/latestJson.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { buildLatestJson } from "./latestJson";

describe("buildLatestJson", () => {
  const json = buildLatestJson({
    version: "0.2.0",
    pubDate: "2026-12-08T12:00:00Z",
    nsis: { filename: "AHP Launcher_0.2.0_x64-setup.exe", signature: "sig-nsis" },
    msi: { filename: "AHP Launcher_0.2.0_x64_en-US.msi", signature: "sig-msi" },
  });

  it("publie la version et la date", () => {
    expect(json.version).toBe("0.2.0");
    expect(json.pub_date).toBe("2026-12-08T12:00:00Z");
  });

  it("expose les trois clés de plateforme", () => {
    expect(Object.keys(json.platforms).sort()).toEqual([
      "windows-x86_64",
      "windows-x86_64-msi",
      "windows-x86_64-nsis",
    ]);
  });

  it("vise le nom d'asset GitHub (espaces → points)", () => {
    // GitHub refuse l'espace dans un asset : il le remplace par un point.
    expect(json.platforms["windows-x86_64-nsis"].url).toBe(
      "https://github.com/DjoAHP/AHP-Launcher/releases/download/v0.2.0/AHP.Launcher_0.2.0_x64-setup.exe",
    );
    expect(json.platforms["windows-x86_64-msi"].url).toBe(
      "https://github.com/DjoAHP/AHP-Launcher/releases/download/v0.2.0/AHP.Launcher_0.2.0_x64_en-US.msi",
    );
  });

  it("n'altère pas un nom sans espace", () => {
    const sansEspace = buildLatestJson({
      version: "1.0.0",
      pubDate: "2026-12-08T12:00:00Z",
      nsis: { filename: "AHPLanceur_1.0.0_x64-setup.exe", signature: "s" },
      msi: { filename: "AHPLanceur_1.0.0_x64_en-US.msi", signature: "s" },
    });
    expect(sansEspace.platforms["windows-x86_64-nsis"].url).toBe(
      "https://github.com/DjoAHP/AHP-Launcher/releases/download/v1.0.0/AHPLanceur_1.0.0_x64-setup.exe",
    );
  });

  it("fait pointer le repli générique sur l'installeur NSIS", () => {
    expect(json.platforms["windows-x86_64"]).toEqual(json.platforms["windows-x86_64-nsis"]);
  });
});
```

- [ ] **Step 2 : Lancer le test et vérifier qu'il échoue**

Run : `npm test -- latestJson`
Attendu : ÉCHEC — module `./latestJson` introuvable.

- [ ] **Step 3 : Écrire le générateur pur**

Créer `src/lib/latestJson.ts` :

```ts
export interface LatestAsset {
  filename: string;
  signature: string;
}

export interface LatestInput {
  version: string;
  pubDate: string;
  /** Dépôt GitHub hébergeant le launcher (défaut : DjoAHP/AHP-Launcher). */
  repo?: string;
  /** Tag de la release (défaut : `v{version}`). */
  tag?: string;
  nsis: LatestAsset;
  msi: LatestAsset;
}

export interface LatestJson {
  version: string;
  notes: string;
  pub_date: string;
  platforms: Record<string, { signature: string; url: string }>;
}

/**
 * Nom sous lequel GitHub stocke réellement un asset de release.
 *
 * GitHub **refuse l'espace** dans le nom d'un asset : il le remplace par un
 * point (constaté via l'API, y compris au renommage). Le fichier produit par
 * Tauri contient un espace (`productName` = « AHP Launcher ») → l'URL du
 * manifeste doit viser ce nom-là, sinon le téléchargement renvoie 404.
 */
export function githubAssetName(filename: string): string {
  return filename.replaceAll(" ", ".");
}

/**
 * Construit le manifeste de mise à jour lu par `tauri-plugin-updater`.
 *
 * Les clés `windows-x86_64-nsis` / `windows-x86_64-msi` correspondent au mode
 * d'installation de l'app ; `windows-x86_64` sert de repli (dev, mode inconnu).
 */
export function buildLatestJson(input: LatestInput): LatestJson {
  const { version, pubDate, repo = "DjoAHP/AHP-Launcher", tag = `v${version}`, nsis, msi } = input;
  const base = `https://github.com/${repo}/releases/download/${tag}`;
  const entry = (asset: LatestAsset) => ({
    signature: asset.signature,
    url: `${base}/${encodeURIComponent(githubAssetName(asset.filename))}`,
  });
  const nsisEntry = entry(nsis);
  return {
    version,
    notes: "",
    pub_date: pubDate,
    platforms: {
      "windows-x86_64-nsis": nsisEntry,
      "windows-x86_64-msi": entry(msi),
      "windows-x86_64": nsisEntry,
    },
  };
}
```

- [ ] **Step 4 : Lancer le test et vérifier qu'il passe**

Run : `npm test -- latestJson`
Attendu : PASS (5 tests).

- [ ] **Step 5 : Écrire le CLI**

Créer `scripts/make-latest-json.ts` :

```ts
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { buildLatestJson } from "../src/lib/latestJson";

/**
 * Renvoie l'unique fichier d'un dossier dont le nom finit par `suffix` **et**
 * contient la version cible. Le dossier `bundle` accumule les builds successifs
 * (v0.1.0, v0.2.0…) : filtrer sur `_${version}_` évite de confondre les versions.
 */
function findOne(dir: string, suffix: string, version: string): string {
  const matches = readdirSync(dir).filter(
    (name) => name.endsWith(suffix) && name.includes(`_${version}_`),
  );
  if (matches.length !== 1) {
    throw new Error(
      `Attendu 1 fichier « ${suffix} » pour la version ${version} dans ${dir}, trouvé ${matches.length}.`,
    );
  }
  return join(dir, matches[0]);
}

function read(path: string): string {
  return readFileSync(path, "utf8").trim();
}

const bundleDir = process.argv[2] ?? "src-tauri/target/release/bundle";
const version =
  process.argv[3] ??
  (JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")) as { version: string }).version;

const setupExe = findOne(join(bundleDir, "nsis"), "-setup.exe", version);
const msi = findOne(join(bundleDir, "msi"), ".msi", version);

const json = buildLatestJson({
  version,
  pubDate: new Date().toISOString(),
  nsis: { filename: basename(setupExe), signature: read(`${setupExe}.sig`) },
  msi: { filename: basename(msi), signature: read(`${msi}.sig`) },
});

writeFileSync("latest.json", `${JSON.stringify(json, null, 2)}\n`);
console.log(`latest.json écrit (version ${json.version}) :`);
console.log(JSON.stringify(json, null, 2));
```

> Le CLI n'est pas couvert par `tsc -b` (`tsconfig.app.json` n'inclut que `src/`). Il s'exécute avec `vite-node`.

- [ ] **Step 6 : Lancer test + typecheck**

Run : `npm test -- latestJson && npm run typecheck`
Attendu : PASS et aucune erreur TypeScript.

- [ ] **Step 7 : Committer**

```bash
git add src/lib/latestJson.ts src/lib/latestJson.test.ts scripts/make-latest-json.ts
git commit -m "feat(build): génération du manifeste latest.json"
```

---

## Task 9 : Documentation

**Files:**
- Create: `docs/releasing.md`
- Modify: `docs/windows-validation.md`
- Modify: `AGENTS.md`

- [ ] **Step 1 : Créer `docs/releasing.md`**

Créer `docs/releasing.md` :

````markdown
# Publier une release d'AHP Launcher

La mise à jour s'appuie sur le plugin officiel `tauri-plugin-updater` : chaque
release doit fournir les installeurs **et leurs signatures** ainsi qu'un
manifeste `latest.json`.

> ⚠️ La signature est **obligatoire** et ne peut pas être désactivée.
> **Perdre la clé privée = ne plus jamais pouvoir publier de mise à jour**
> pour les versions déjà installées. Sauvegarde la clé hors du dépôt.

## 1. Une seule fois — générer la paire de clés

```powershell
npx tauri signer generate -w $HOME\.tauri\ahp-launcher.key
```

- Colle la clé publique affichée dans `src-tauri/tauri.conf.json`
  → `plugins.updater.pubkey`.
- `*.key` est ignoré par git (jamais committé).

## 2. Build de release (PowerShell)

```powershell
cd C:\dev\12_AHP-Launcher\AHP-Launcher_app
$env:TAURI_SIGNING_PRIVATE_KEY = "$HOME\.tauri\ahp-launcher.key"
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""   # si un mot de passe a été défini
npm run tauri build
```

`createUpdaterArtifacts: true` produit, dans `src-tauri/target/release/bundle/` :

- `nsis/AHP Launcher_<version>_x64-setup.exe` + `.sig`
- `msi/AHP Launcher_<version>_x64_en-US.msi` + `.sig`

## 3. Générer le manifeste

```powershell
npx vite-node scripts/make-latest-json.ts
```

Écrit `latest.json` à la racine du projet, avec les deux cibles et le repli
générique.

## 4. Publier sur GitHub

Dépôt public `DjoAHP/AHP-Launcher`, tag `v<version>`, release avec :

- `AHP Launcher_<version>_x64-setup.exe` + `.sig`
- `AHP Launcher_<version>_x64_en-US.msi` + `.sig`
- `latest.json`

L'endpoint `.../releases/latest/download/latest.json` lit le manifeste de la
release la plus récente.

## 5. Vérifier

Installe la version précédente, publie la nouvelle, relance : le bandeau doit
apparaître (voir `docs/windows-validation.md`).
````

- [ ] **Step 2 : Ajouter l'étape de validation dans `docs/windows-validation.md`**

Dans `docs/windows-validation.md`, après l'« Étape 3bis », insérer :

````markdown
---

## Étape 3ter — Auto-mise à jour du launcher

Objectif : vérifier bout en bout que le launcher met **lui-même** à jour.

**Prérequis** : la clé publique est renseignée dans `plugins.updater.pubkey`, et
une release `v0.1.0` a été publiée **avec** `latest.json` (voir `docs/releasing.md`).

1. Installer le launcher **v0.1.0** via son installeur (`-setup.exe` ou `.msi`)
   — l'updater s'appuie sur le mode d'installation réel.
2. Publier une release **v0.2.0** (mêmes procédure et assets).
3. Lancer le launcher **v0.1.0** installé.

- [ ] Un bandeau en haut affiche « Une mise à jour est disponible : v0.1.0 → v0.2.0 ».
- [ ] Clic « Mettre à jour » : le bouton défile `%` puis « Installation… ».
- [ ] L'installeur s'exécute (mode passif + UAC) ; le launcher se ferme.
- [ ] La **v0.2.0** se relance ; le bandeau a disparu.
- [ ] Hors ligne (Wi-Fi coupé) : **aucun** bandeau, l'app reste utilisable.
- [ ] Paramètres → « Vérifier les mises à jour du launcher » : « Vous utilisez la dernière version. »

> En mode `npm run tauri dev`, l'app n'est pas « installée » : la mise à jour
> réelle doit se tester depuis une version installée.
````

- [ ] **Step 3 : Mettre à jour le décompte de tests (Windows)**

Dans `docs/windows-validation.md`, section « Étape 2 », mettre à jour le tableau des
tests Rust : ajouter une ligne `commands` avec **2** tests et porter le total à **31**.
Mettre aussi à jour, dans la section finale « Rappel », le nombre de tests Vitest
après avoir lancé `npm test` (noter le total affiché).

- [ ] **Step 4 : Ajouter la section auto-update dans `AGENTS.md`**

Dans `AGENTS.md`, après la section sur les pièges (§6), ajouter :

````markdown
## 6bis. Auto-mise à jour du launcher

- Mécanisme : `tauri-plugin-updater` (officiel), piloté **côté Rust** via les
  commandes `check_launcher_update` / `install_launcher_update` et l'événement
  `launcher://update-progress`. Le webview **n'a aucune permission `updater:*`**.
- Endpoint : `https://github.com/DjoAHP/AHP-Launcher/releases/latest/download/latest.json`.
- Chaque release doit publier les installeurs **+ leurs `.sig`** + `latest.json`
  (voir `docs/releasing.md`). La clé privée de signature (`*.key`) ne se committe
  jamais. Sa perte rend toute future mise à jour impossible.
- Mode d'installation Windows : `passive` (petite fenêtre de progression, UAC).
````

- [ ] **Step 5 : Committer**

```bash
git add docs/releasing.md docs/windows-validation.md AGENTS.md
git commit -m "docs: procédure de release et validation de l'auto-mise à jour"
```

---

## Task 10 : Vérification finale (WSL puis Windows)

- [x] **Step 1 : Suite complète et garde-fous en WSL**

Run :

```bash
npm run typecheck
npm test
npm run build
grep -rnoE '(bg|text|border)-\[#[0-9a-fA-F]{3,8}\]' src/ | wc -l
```

Attendu : typecheck vert, tous les tests verts, build réussi, et le `grep`
renvoie **0** (aucune couleur hors palette).
→ **Validé** : typecheck vert, **69** tests verts, build réussi, `grep` = **0**.

- [x] **Step 2 : Contrôle visuel (Playwright, optionnel)**

Run : `node scripts/screenshots.mjs` (avec un serveur Vite sur le port dédié, voir
`AGENTS.md` §7) en ouvrant `http://localhost:5199/?update=1` pour capturer le bandeau.
→ Non requis : le bandeau a été validé sur la version **installée** (Step 4).

- [x] **Step 3 : Validation Rust/tauri sous Windows**

Run (PowerShell) : `cargo test --manifest-path src-tauri/Cargo.toml` puis
`npm run tauri dev`. Attendu : 31 tests verts, fenêtre ouverte.
→ **Validé** par l'utilisateur sous PowerShell.

- [x] **Step 4 : Protocole réel de mise à jour**

Suivre l'« Étape 3ter » de `docs/windows-validation.md` : publier v0.1.0, puis
v0.2.0, et vérifier le bandeau, l'installation et la relance.
→ **Validé** : les 6 cases de l'Étape 3ter sont vertes (bandeau, installation,
relance, hors ligne, bouton manuel).

- [x] **Step 5 : Créer le dépôt et publier**

```bash
gh repo create DjoAHP/AHP-Launcher --public --source=. --remote=origin
git push -u origin main           # branche par défaut = main
```

Puis créer les releases `v0.1.0` **et** `v0.2.0` avec les artefacts
(2 installeurs + 2 `.sig` + `latest.json`, voir `docs/releasing.md`).
→ **Validé** : dépôt public, `main` par défaut, `v0.2.0` en *Latest*.

---

## Critères d'acceptation (rappel de la spec §10.5)

1. ✅ `npm run typecheck`, `npm test`, `npm run build` passent en WSL.
2. ✅ Sous Windows, `cargo test` passe (29 + 2 tests = **31**).
3. ✅ `capabilities/default.json` ne contient **aucune** permission `updater:*`.
4. ✅ Releases `v0.1.0` **et** `v0.2.0` publiées : 2 installeurs + 2 `.sig` + `latest.json` chacune.
5. ✅ Avec `v0.2.0` : le bandeau affiche « v0.1.0 → v0.2.0 » au lancement.
6. ✅ Clic « Mettre à jour » → progression → installeur passif → fermeture → relance.
7. ✅ Hors ligne : aucun bandeau.
8. ✅ Paramètres → « Vérifier les mises à jour du launcher » affiche le bon état.

---

## Statut de validation

**Toutes les tâches sont exécutées et validées (2026-12-08).**

- WSL : `typecheck`, **69** tests Vitest, `build`, palette hors charte = 0.
- Windows (PowerShell) : `cargo test` (**31** tests), `npm run tauri dev`.
- Publique : `DjoAHP/AHP-Launcher`, branche par défaut `main`, releases `v0.1.0`
  et `v0.2.0` (Latest).
- Crypto : signatures minisign des binaires `v0.2.0` **vérifiées** contre la clé
  publique de `tauri.conf.json` (Ed25519 / BLAKE2b-512).
- Protocole réel de mise à jour : **validé** (Étape 3ter de `docs/windows-validation.md`).

### Écarts code ↔ plan constatés à l'exécution

1. **GitHub refuse l'espace dans un nom d'asset** → remplacé par un point.
   `githubAssetName()` (commit `22f8501`) aligne les URLs du manifeste. Sans lui,
   les URLs `%20` renvoyaient **404**.
2. **`findOne()` échouait dès la 2ᵉ release** (le dossier `bundle` accumule les
   versions) → filtrage sur `_<version>_` (commit `66a3693`).
