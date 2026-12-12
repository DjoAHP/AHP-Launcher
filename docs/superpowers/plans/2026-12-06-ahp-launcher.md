# AHP Launcher — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Livrer un launcher Windows Tauri v2 fidèle au design fourni, capable de télécharger, vérifier, installer et lancer ScreenCapt, VaultDev et ToneLab depuis leurs releases GitHub.

**Architecture:** Frontend React 19 + Tailwind v4 purement présentationnel (états reçus par IPC). Backend Rust : API GitHub + cache disque, téléchargement streamé avec SHA-256, exécution de l'installeur, détection registre Windows, ouverture d'URL/dossier. Aucune permission système exposée au webview.

**Tech Stack:** Tauri 2, React 19, TypeScript, Vite, Tailwind CSS 4, Vitest + React Testing Library, Rust (reqwest, tokio, semver, glob, sha2, winreg, chrono, open, tauri-plugin-dialog).

**Spec de référence :** `docs/superpowers/specs/2026-12-06-ahp-launcher-design.md`

---

## Rappels non négociables

1. **Couleurs** : uniquement `bg-bg`, `text-strong`, `text-soft`, `text-accent`, `border-soft`. Aucun hex dans le JSX. Hover = `brightness` uniquement.
2. **Boutons** : `border-radius: 0`. Cartes : rayon 12 px.
3. **Police** : Bahnschrift non embarquée, graisse 300 partout (exception : mot « AHP » en 600).
4. **Texte** : français, accents corrects (« Télécharger », « Mettre à jour », « Vérification… »).
5. **WSL** : TypeScript, Vitest, build Vite uniquement. **Rust et Tauri se compilent sous Windows** (`C:\dev\12_AHP-Launcher\AHP-Launcher_app`), pas en WSL.
6. **`npm install` en WSL** : autorisé pour vérifier le front, puis `node_modules` supprimé avant le build Windows.
7. Un commit par tâche, message conventionnel (`feat:`, `test:`, `chore:`).

---

## Structure des fichiers

```
AHP-Launcher_app/
├─ index.html
├─ package.json
├─ tsconfig.json · tsconfig.app.json · tsconfig.node.json
├─ vite.config.ts · vitest.config.ts
├─ docs/superpowers/{specs,plans}/
├─ src/
│  ├─ main.tsx · App.tsx
│  ├─ styles/global.css
│  ├─ types/launcher.ts              # contrat IPC
│  ├─ lib/versions.ts                # comparaison de versions (mock + UI)
│  ├─ services/launcher.ts           # invoke/listen ou adaptateur mock
│  ├─ services/mock.ts               # catalogue et installation simulés
│  ├─ hooks/useCatalog.ts
│  ├─ assets/logos/{ahp,screencapt,vaultdev,tonelab}.svg
│  ├─ assets/logos/index.ts
│  ├─ components/
│  │  ├─ TitleBar.tsx · WindowButton.tsx
│  │  ├─ AppCard.tsx · DownloadButton.tsx · GithubLink.tsx
│  │  ├─ SettingsPanel.tsx · StatusBanner.tsx
│  │  └─ icons/{GearIcon,MinimizeIcon,MaximizeIcon,CloseIcon,GithubIcon}.tsx
│  └─ test/setup.ts
└─ src-tauri/
   ├─ Cargo.toml · build.rs · tauri.conf.json
   ├─ capabilities/default.json
   ├─ resources/apps.json
   ├─ icons/
   └─ src/
      ├─ main.rs · lib.rs
      ├─ commands.rs · error.rs · manifest.rs
      ├─ github.rs · asset.rs · installer.rs
      ├─ registry.rs · settings.rs · version.rs
```

---

## Task 1: Socle Vite + React + TypeScript + Tailwind

**Files:**
- Create: `package.json`, `index.html`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
- Create: `src/main.tsx`, `src/App.tsx`, `src/test/setup.ts`
- Create: `src/styles/global.css`

- [ ] **Step 1: Initialiser npm et installer les dépendances**

Run (dans `AHP-Launcher_app`) :

```bash
npm init -y
npm install react react-dom @tauri-apps/api
npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom \
  tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react \
  @testing-library/user-event @testing-library/jest-dom @tauri-apps/cli
```

- [ ] **Step 2: Écrire `package.json` (scripts et métadonnées)**

Remplacer le contenu par :

```json
{
  "name": "ahp-launcher",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "typecheck": "tsc -b",
    "test": "vitest run",
    "test:watch": "vitest",
    "tauri": "tauri"
  },
  "dependencies": {
    "@tauri-apps/api": "^2.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  },
  "devDependencies": {
    "@tailwindcss/vite": "^4.0.0",
    "@tauri-apps/cli": "^2.0.0",
    "@testing-library/jest-dom": "^6.0.0",
    "@testing-library/react": "^16.0.0",
    "@testing-library/user-event": "^14.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^5.0.0",
    "jsdom": "^26.0.0",
    "tailwindcss": "^4.0.0",
    "typescript": "^5.6.0",
    "vite": "^7.0.0",
    "vitest": "^3.0.0"
  }
}
```

Puis `npm install` pour aligner le lockfile.

- [ ] **Step 3: Écrire les configurations**

`vite.config.ts` :

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: { target: "chrome105" },
});
```

`vitest.config.ts` :

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
    passWithNoTests: true,
  },
});
```

`tsconfig.json` :

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" }
  ]
}
```

`tsconfig.app.json` :

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "moduleDetection": "force",
    "resolveJsonModule": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "isolatedModules": true,
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "types": ["vite/client", "vitest/globals"]
  },
  "include": ["src"]
}
```

`tsconfig.node.json` :

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
    "target": "ES2023",
    "lib": ["ES2023"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "strict": true,
    "types": ["node"]
  },
  "include": ["vite.config.ts", "vitest.config.ts"]
}
```

Installer les types Node : `npm install -D @types/node`.

`index.html` :

```html
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AHP Launcher</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 4: Écrire le CSS de base et les tokens**

`src/styles/global.css` :

```css
@import "tailwindcss";
/* Le plan et la spec contiennent des extraits de code : ne pas les scanner. */
@source not "../../docs";

:root {
  --bg: #09090b;
  --text-strong: #e6e6e6;
  --text-soft: #999999;
  --accent: #27a4c1;
}

@theme inline {
  /* Verrouille la palette : une cinquième couleur ne doit pas pouvoir compiler. */
  --color-*: initial;
  --shadow-*: initial;
  /* Spec §4.1 : transition du survol en 120 ms (Tailwind vaut 150 ms). */
  --default-transition-duration: 120ms;
  --color-bg: var(--bg);
  --color-strong: var(--text-strong);
  --color-soft: var(--text-soft);
  --color-accent: var(--accent);
  --font-sans: "Bahnschrift", "Bahnschrift Light", sans-serif;
  --font-mono: "Consolas", "JetBrains Mono", ui-monospace, monospace;
}

@layer base {
  html,
  body,
  #root {
    height: 100%;
  }

  html {
    color-scheme: dark;
  }

  body {
    margin: 0;
    background-color: var(--bg);
    color: var(--text-strong);
    font-family: var(--font-sans);
    font-weight: 300;
    -webkit-font-smoothing: antialiased;
    user-select: none;
  }

  button {
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    cursor: pointer;
  }

  /* Exception d'accessibilité prévue par la spec §4.1. */
  :focus-visible {
    outline: 1px solid var(--accent);
    outline-offset: 2px;
  }

  ::selection {
    background: var(--accent);
    color: var(--bg);
  }

  ::-webkit-scrollbar {
    width: 10px;
  }

  ::-webkit-scrollbar-track {
    background: var(--bg);
  }

  ::-webkit-scrollbar-thumb {
    background: var(--text-soft);
  }
}
```

- [ ] **Step 5: Écrire le point d'entrée minimal**

`src/main.tsx` :

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/global.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

`src/App.tsx` (temporaire, remplacé Task 8) :

```tsx
export default function App() {
  return <div className="flex h-full items-center justify-center text-accent">AHP Launcher</div>;
}
```

`src/test/setup.ts` :

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 6: Vérifier compilation et build**

Run: `npm run typecheck`
Expected: aucune sortie, code 0.

Run: `npm run build`
Expected: `✓ built in ...`, dossier `dist/` créé.

Run : `grep -c 'text-red-500\|from-fuchsia-500' dist/assets/*.css`
Expected: `0` — preuve que la palette par défaut est verrouillée (la seule couleur possible vient des quatre tokens).

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json index.html vite.config.ts vitest.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json src
git commit -m "chore: socle Vite, React, TypeScript et Tailwind v4"
```

---

## Task 2: Assets, icônes et composants de barre de titre

**Files:**
- Create: `src/assets/logos/{ahp,screencapt,vaultdev,tonelab}.svg`
- Create: `src/assets/logos/index.ts`
- Create: `src/components/icons/GearIcon.tsx`, `MinimizeIcon.tsx`, `MaximizeIcon.tsx`, `CloseIcon.tsx`, `GithubIcon.tsx`
- Create: `src/components/WindowButton.tsx`

- [ ] **Step 1: Copier les logos**

```bash
mkdir -p src/assets/logos
cp design/logos/ahp_logo.svg src/assets/logos/ahp.svg
cp design/logos/screencapt_logo.svg src/assets/logos/screencapt.svg
cp design/logos/vaultdev_logo.svg src/assets/logos/vaultdev.svg
cp design/logos/tonelab_logo.svg src/assets/logos/tonelab.svg
```

- [ ] **Step 2: Écrire la table des logos**

`src/assets/logos/index.ts` :

```ts
import ahp from "./ahp.svg";
import screencapt from "./screencapt.svg";
import tonelab from "./tonelab.svg";
import vaultdev from "./vaultdev.svg";

export const AHP_LOGO = ahp;

export const APP_LOGOS: Record<string, string> = {
  screencapt,
  tonelab,
  vaultdev,
};
```

- [ ] **Step 3: Écrire les icônes**

`src/components/icons/GearIcon.tsx` :

```tsx
interface IconProps {
  className?: string;
}

export function GearIcon({ className }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.6}
      viewBox="0 0 24 24"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
```

`src/components/icons/MinimizeIcon.tsx` :

```tsx
export function MinimizeIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="square"
      strokeWidth={2.4}
      viewBox="0 0 24 24"
    >
      <path d="M1.5 12h21" />
    </svg>
  );
}
```

`src/components/icons/MaximizeIcon.tsx` :

```tsx
export function MaximizeIcon({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      viewBox="0 0 24 24"
    >
      <rect height="20" width="20" x="2" y="2" />
    </svg>
  );
}
```

`src/components/icons/CloseIcon.tsx` :

```tsx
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
```

`src/components/icons/GithubIcon.tsx` :

```tsx
export function GithubIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="currentColor" viewBox="0 0 24 24">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}
```

- [ ] **Step 4: Écrire `WindowButton`**

`src/components/WindowButton.tsx` :

```tsx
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
      className="grid h-full w-11 place-items-center text-strong transition-[filter] hover:brightness-[1.15] focus-visible:outline-offset-[-2px]"
      onClick={onClick}
      type="button"
    >
      <span className="[&>svg]:size-5">{children}</span>
    </button>
  );
}
```

- [ ] **Step 5: Vérifier**

Run: `npm run typecheck && npm run build`
Expected: succès, aucune erreur.

- [ ] **Step 6: Commit**

```bash
git add src/assets src/components
git commit -m "feat: logos, icônes de barre de titre et bouton de fenêtre"
```

## Task 3: Contrat IPC, manifeste, comparaison de versions et service (mock + réel)

**Files:**
- Create: `src-tauri/resources/apps.json`
- Create: `src/types/launcher.ts`
- Create: `src/lib/versions.ts`
- Create: `src/lib/versions.test.ts`
- Create: `src/services/mock.ts`
- Create: `src/services/launcher.ts`

- [ ] **Step 1: Écrire le manifeste**

`src-tauri/resources/apps.json` :

```json
{
  "apps": [
    {
      "slug": "screencapt",
      "namePrefix": "Screen",
      "nameSuffix": "Capt",
      "description": "Logiciel de capture d'écran Windows. Édite et exporte.",
      "repo": "DjoAHP/ScreenCapt",
      "assetPatterns": ["*_x64_en-US.msi", "*_x64_portable.exe"],
      "detect": { "displayName": "ScreenCapt" },
      "executable": "ScreenCapt.exe"
    },
    {
      "slug": "vaultdev",
      "namePrefix": "Vault",
      "nameSuffix": "Dev",
      "description": "Coffre-fort local pour clés API et tokens de développeur. Application desktop Windows.",
      "repo": "DjoAHP/VaultDev",
      "assetPatterns": ["*_x64_en-US.msi", "*_x64-setup.exe"],
      "detect": { "displayName": "VaultDev" },
      "executable": "VaultDev.exe"
    },
    {
      "slug": "tonelab",
      "namePrefix": "Tone",
      "nameSuffix": "Lab",
      "description": "Cette application propose des outils dédiés à la recherche musicale, à l'analyse sonore et à l'expérimentation audio.",
      "repo": "DjoAHP/tone-lab-electron",
      "assetPatterns": ["*_windows.exe"],
      "detect": { "displayName": "ToneLab" },
      "executable": "ToneLab.exe"
    }
  ]
}
```

- [ ] **Step 2: Écrire les types**

`src/types/launcher.ts` :

```ts
export type AppStatus = "not-installed" | "installed" | "update-available";

export type InstallPhase = "downloading" | "verifying" | "installing";

export type CardPhase = "idle" | InstallPhase;

export interface AppInfo {
  slug: string;
  namePrefix: string;
  nameSuffix: string;
  description: string;
  repoUrl: string;
  latestVersion: string | null;
  installedVersion: string | null;
  status: AppStatus;
  executableFound: boolean;
}

export interface Catalog {
  apps: AppInfo[];
  checkedAt: string | null;
  fromCache: boolean;
  warning: string | null;
}

export interface Settings {
  downloadDir: string;
}

export interface InstallOutcome {
  slug: string;
  installedVersion: string | null;
  cancelled: boolean;
}

export interface InstallProgress {
  slug: string;
  phase: InstallPhase;
  downloaded: number;
  total: number;
  percent: number;
}

export interface CardRuntime {
  phase: CardPhase;
  percent: number;
  message: string | null;
}

export const IDLE_RUNTIME: CardRuntime = { phase: "idle", percent: 0, message: null };
```

- [ ] **Step 3: Écrire le test de comparaison de versions**

`src/lib/versions.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { compareVersions, statusFor } from "./versions";

describe("compareVersions", () => {
  it("compare des versions simples", () => {
    expect(compareVersions("1.2.0", "1.3.0")).toBe(-1);
    expect(compareVersions("2.9.14", "2.9.14")).toBe(0);
    expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
  });

  it("ignore le préfixe v et les pré-releases", () => {
    expect(compareVersions("v0.2.1", "0.2.1")).toBe(0);
    expect(compareVersions("1.0.0-beta", "1.0.0")).toBe(0);
  });

  it("tolère les segments manquants", () => {
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
    expect(compareVersions("1.2", "1.2.1")).toBe(-1);
  });
});

describe("statusFor", () => {
  it("signale l'absence d'installation", () => {
    expect(statusFor(null, "1.0.0")).toBe("not-installed");
  });

  it("signale une mise à jour disponible", () => {
    expect(statusFor("1.0.0", "1.1.0")).toBe("update-available");
  });

  it("considère installé quand à jour ou plus récent", () => {
    expect(statusFor("1.1.0", "1.1.0")).toBe("installed");
    expect(statusFor("2.0.0", "1.1.0")).toBe("installed");
    expect(statusFor("1.1.0", null)).toBe("installed");
  });
});
```

- [ ] **Step 4: Vérifier que le test échoue**

Run: `npm test -- src/lib/versions.test.ts`
Expected: FAIL — `Failed to resolve import "./versions"`.

- [ ] **Step 5: Implémenter `versions.ts`**

`src/lib/versions.ts` :

```ts
import type { AppStatus } from "../types/launcher";

function parse(version: string): number[] {
  const core = version.trim().replace(/^v/i, "").split("-")[0];
  return core.split(".").map((part) => {
    const value = Number.parseInt(part, 10);
    return Number.isNaN(value) ? 0 : value;
  });
}

export function compareVersions(left: string, right: string): number {
  const a = parse(left);
  const b = parse(right);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) {
      return diff < 0 ? -1 : 1;
    }
  }
  return 0;
}

export function statusFor(installed: string | null, latest: string | null): AppStatus {
  if (!installed) {
    return "not-installed";
  }
  if (!latest) {
    return "installed";
  }
  return compareVersions(installed, latest) < 0 ? "update-available" : "installed";
}
```

- [ ] **Step 6: Vérifier que le test passe**

Run: `npm test -- src/lib/versions.test.ts`
Expected: PASS, 6 tests.

- [ ] **Step 7: Écrire l'adaptateur mock**

`src/services/mock.ts` :

```ts
import manifest from "../../src-tauri/resources/apps.json";
import { statusFor } from "../lib/versions";
import type {
  AppInfo,
  Catalog,
  InstallOutcome,
  InstallPhase,
  InstallProgress,
  Settings,
} from "../types/launcher";

const LATEST: Record<string, string> = {
  screencapt: "0.2.1",
  tonelab: "2.9.14",
  vaultdev: "1.2.0",
};

const STORAGE_KEY = "ahp-launcher:installed";
const DOWNLOAD_DIR = "C:\\Users\\demo\\AppData\\Local\\AHP\\Launcher\\downloads";

const listeners = new Set<(progress: InstallProgress) => void>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function readInstalled(): Record<string, string> {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

function writeInstalled(value: Record<string, string>): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
}

export function mockCatalog(): Catalog {
  const installed = readInstalled();
  const apps: AppInfo[] = manifest.apps.map((app) => {
    const latest = LATEST[app.slug] ?? null;
    const installedVersion = installed[app.slug] ?? null;
    return {
      slug: app.slug,
      namePrefix: app.namePrefix,
      nameSuffix: app.nameSuffix,
      description: app.description,
      repoUrl: `https://github.com/${app.repo}`,
      latestVersion: latest,
      installedVersion,
      status: statusFor(installedVersion, latest),
      executableFound: installedVersion !== null,
    };
  });

  return {
    apps,
    checkedAt: new Date().toISOString(),
    fromCache: false,
    warning: null,
  };
}

export function mockSettings(): Settings {
  return { downloadDir: DOWNLOAD_DIR };
}

export function mockListen(handler: (progress: InstallProgress) => void): () => void {
  listeners.add(handler);
  return () => listeners.delete(handler);
}

function emit(slug: string, phase: InstallPhase, downloaded: number, total: number): void {
  const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;
  listeners.forEach((listener) => listener({ slug, phase, downloaded, total, percent }));
}

export async function mockInstall(slug: string): Promise<InstallOutcome> {
  const total = 3_000_000;
  for (let step = 1; step <= 20; step += 1) {
    emit(slug, "downloading", Math.round((total * step) / 20), total);
    await sleep(60);
  }
  emit(slug, "verifying", total, total);
  await sleep(400);
  emit(slug, "installing", total, total);
  await sleep(900);
  const version = LATEST[slug] ?? "0.0.0";
  writeInstalled({ ...readInstalled(), [slug]: version });
  return { slug, installedVersion: version, cancelled: false };
}
```

- [ ] **Step 8: Écrire le service réel**

`src/services/launcher.ts` :

> **Note (code livré).** Le bloc ci-dessous est la conception d'origine. Trois
> écarts ont été corrigés en revue et sont dans `src/services/launcher.ts`, qui
> fait foi :
> - `onInstallProgress` renvoie son désabonnement de façon **synchrone** (le
>   `Promise<() => void>` d'origine fuit sous StrictMode/HMR) ;
> - `isTauri` (constante de module) est devenu `hasTauriInternals()`, exporté
>   pour être testable ;
> - `messageOf` durcit les cas `""` et `{ message: null }` (jamais de `"null"`
>   à l'écran).
>
> De même, `src/services/mock.ts` a été durci (slug inconnu rejeté, stockage
> corrompu filtré, dossier persistant, `?fail=`/`?cancel=`) et
> `src/types/launcher.ts` expose l'union `AppSlug`.

```ts
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  Catalog,
  InstallOutcome,
  InstallProgress,
  Settings,
} from "../types/launcher";
import { mockCatalog, mockInstall, mockListen, mockSettings } from "./mock";

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface LauncherApi {
  getCatalog(force?: boolean): Promise<Catalog>;
  refreshVersions(): Promise<Catalog>;
  installApp(slug: string): Promise<InstallOutcome>;
  launchApp(slug: string): Promise<void>;
  openRepo(slug: string): Promise<void>;
  getSettings(): Promise<Settings>;
  pickDownloadDir(): Promise<string | null>;
  setDownloadDir(path: string): Promise<Settings>;
  openDownloadDir(): Promise<void>;
  clearDownloads(): Promise<void>;
  getLauncherVersion(): Promise<string>;
  // Renvoie son désabonnement de façon SYNCHRONE (voir la note et le bloc
  // ci-dessous : un `Promise<() => void>` fuit sous StrictMode/HMR).
  onInstallProgress(handler: (progress: InstallProgress) => void): () => void;
}

export const launcher: LauncherApi = {
  async getCatalog(force = false) {
    if (!isTauri) {
      return mockCatalog();
    }
    return invoke<Catalog>("get_catalog", { force });
  },

  async refreshVersions() {
    if (!isTauri) {
      return mockCatalog();
    }
    return invoke<Catalog>("refresh_versions");
  },

  async installApp(slug) {
    if (!isTauri) {
      return mockInstall(slug);
    }
    return invoke<InstallOutcome>("install_app", { slug });
  },

  async launchApp(slug) {
    if (!isTauri) {
      return;
    }
    return invoke<void>("launch_app", { slug });
  },

  async openRepo(slug) {
    if (!isTauri) {
      return;
    }
    return invoke<void>("open_repo", { slug });
  },

  async getSettings() {
    if (!isTauri) {
      return mockSettings();
    }
    return invoke<Settings>("get_settings");
  },

  async pickDownloadDir() {
    if (!isTauri) {
      return null;
    }
    return invoke<string | null>("pick_download_dir");
  },

  async setDownloadDir(path) {
    if (!isTauri) {
      return { downloadDir: path };
    }
    return invoke<Settings>("set_download_dir", { path });
  },

  async openDownloadDir() {
    if (!isTauri) {
      return;
    }
    return invoke<void>("open_download_dir");
  },

  async clearDownloads() {
    if (!isTauri) {
      return;
    }
    return invoke<void>("clear_downloads");
  },

  async getLauncherVersion() {
    if (!isTauri) {
      return "0.1.0";
    }
    return invoke<string>("get_launcher_version");
  },

  onInstallProgress(handler) {
    // Mode mock : le désabonnement est déjà synchrone, on le branche
    // directement (passer par une promesse livrerait le 1er événement).
    if (!hasTauriInternals()) {
      return mockListen(handler);
    }

    let stop: (() => void) | null = null;
    let cancelled = false;
    const ready = listen<InstallProgress>("install://progress", (event) => handler(event.payload));

    void ready.then(
      (dispose) => {
        if (cancelled) {
          dispose();
          return;
        }
        stop = dispose;
      },
      (error: unknown) => {
        console.error("Abonnement aux progressions impossible :", messageOf(error));
        cancelled = true;
      },
    );

    return () => {
      cancelled = true;
      stop?.();
    };
  },
};

export const windowControls = {
  minimize: () => (isTauri ? getCurrentWindow().minimize() : Promise.resolve()),
  toggleMaximize: () => (isTauri ? getCurrentWindow().toggleMaximize() : Promise.resolve()),
  close: () => (isTauri ? getCurrentWindow().close() : Promise.resolve()),
};

export function messageOf(error: unknown): string {
  if (typeof error === "string") {
    return error.trim() === "" ? "Une erreur inattendue est survenue." : error;
  }
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === "string" && message.trim() !== "") {
      return message;
    }
  }
  return "Une erreur inattendue est survenue.";
}
```

- [ ] **Step 9: Vérifier**

Run: `npm run typecheck && npm test`
Expected: typecheck OK, tests PASS.

- [ ] **Step 10: Commit**

```bash
git add src src-tauri/resources
git commit -m "feat: contrat IPC, manifeste et service launcher avec adaptateur mock"
```

---

## Task 4: Barre de titre

**Files:**
- Create: `src/components/TitleBar.tsx`
- Test: `src/components/TitleBar.test.tsx`

- [ ] **Step 1: Écrire le test**

`src/components/TitleBar.test.tsx` :

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TitleBar } from "./TitleBar";

vi.mock("../services/launcher", () => ({
  windowControls: {
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    close: vi.fn(),
  },
}));

import { windowControls } from "../services/launcher";

describe("TitleBar", () => {
  it("affiche le logo et le mot AHP", () => {
    render(<TitleBar onOpenSettings={() => {}} />);
    expect(screen.getByText("AHP")).toBeInTheDocument();
  });

  it("ouvre les paramètres au clic sur l'engrenage", async () => {
    const onOpenSettings = vi.fn();
    render(<TitleBar onOpenSettings={onOpenSettings} />);
    await userEvent.click(screen.getByRole("button", { name: "Ouvrir les paramètres" }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("pilote la fenêtre", async () => {
    render(<TitleBar onOpenSettings={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Réduire" }));
    await userEvent.click(screen.getByRole("button", { name: "Agrandir" }));
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(windowControls.minimize).toHaveBeenCalledTimes(1);
    expect(windowControls.toggleMaximize).toHaveBeenCalledTimes(1);
    expect(windowControls.close).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npm test -- src/components/TitleBar.test.tsx`
Expected: FAIL — module `./TitleBar` introuvable.

- [ ] **Step 3: Implémenter**

`src/components/TitleBar.tsx` :

```tsx
import { AHP_LOGO } from "../assets/logos";
import { windowControls } from "../services/launcher";
import { CloseIcon } from "./icons/CloseIcon";
import { GearIcon } from "./icons/GearIcon";
import { MaximizeIcon } from "./icons/MaximizeIcon";
import { MinimizeIcon } from "./icons/MinimizeIcon";
import { WindowButton } from "./WindowButton";

interface TitleBarProps {
  onOpenSettings: () => void;
}

export function TitleBar({ onOpenSettings }: TitleBarProps) {
  return (
    <header
      className="flex h-[60px] shrink-0 items-center border-b border-soft"
      data-tauri-drag-region
    >
      <div className="flex items-center gap-[26px] pl-[11px]">
        <img
          alt=""
          className="size-[37px] select-none"
          data-tauri-drag-region
          draggable={false}
          src={AHP_LOGO}
        />
        <span
          className="text-[40px] font-semibold leading-none tracking-[0.02em] text-strong select-none"
          data-tauri-drag-region
        >
          AHP
        </span>
      </div>

      <div className="ml-auto flex h-full items-center pr-3">
        <button
          aria-label="Ouvrir les paramètres"
          className="grid h-full w-[74px] place-items-center border-l border-soft transition-[filter] hover:brightness-[1.15] focus-visible:outline-offset-[-2px]"
          onClick={onOpenSettings}
          type="button"
        >
          <GearIcon className="size-8 text-strong" />
        </button>

        <div className="flex h-full items-center">
          <WindowButton label="Réduire" onClick={() => void windowControls.minimize()}>
            <MinimizeIcon />
          </WindowButton>
          <WindowButton label="Agrandir" onClick={() => void windowControls.toggleMaximize()}>
            <MaximizeIcon />
          </WindowButton>
          <WindowButton label="Fermer" onClick={() => void windowControls.close()}>
            <CloseIcon />
          </WindowButton>
        </div>
      </div>
    </header>
  );
}
```

- [ ] **Step 4: Vérifier**

Run: `npm test -- src/components/TitleBar.test.tsx`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add src/components/TitleBar.tsx src/components/TitleBar.test.tsx
git commit -m "feat: barre de titre custom avec contrôles de fenêtre"
```

---

## Task 5: Carte logiciel et bouton de téléchargement

**Files:**
- Create: `src/components/DownloadButton.tsx`
- Create: `src/components/GithubLink.tsx`
- Create: `src/components/AppCard.tsx`
- Test: `src/components/AppCard.test.tsx`

- [ ] **Step 1: Écrire le test**

`src/components/AppCard.test.tsx` :

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppInfo, CardRuntime } from "../types/launcher";
import { IDLE_RUNTIME } from "../types/launcher";
import { AppCard } from "./AppCard";

const baseApp: AppInfo = {
  slug: "screencapt",
  namePrefix: "Screen",
  nameSuffix: "Capt",
  description: "Logiciel de capture d'écran Windows. Édite et exporte.",
  repoUrl: "https://github.com/DjoAHP/ScreenCapt",
  latestVersion: "0.2.1",
  installedVersion: null,
  status: "not-installed",
  executableFound: false,
};

function renderCard(overrides: Partial<AppInfo> = {}, runtime: CardRuntime = IDLE_RUNTIME, loading = false) {
  const actions = { onInstall: vi.fn(), onLaunch: vi.fn(), onOpenRepo: vi.fn() };
  render(
    <AppCard app={{ ...baseApp, ...overrides }} loading={loading} runtime={runtime} {...actions} />,
  );
  return actions;
}

describe("AppCard", () => {
  it("affiche la version, le nom en deux parties et la description", () => {
    renderCard();
    expect(screen.getByText("v0.2.1")).toBeInTheDocument();
    expect(screen.getByText("Screen")).toBeInTheDocument();
    expect(screen.getByText("Capt")).toBeInTheDocument();
    expect(screen.getByText(/capture d'écran/i)).toBeInTheDocument();
  });

  it("affiche Télécharger quand l'app est absente", () => {
    renderCard();
    expect(screen.getByRole("button", { name: "Télécharger ScreenCapt" })).toBeInTheDocument();
  });

  it("affiche Lancer et la version installée quand à jour", () => {
    renderCard({ status: "installed", installedVersion: "0.2.1" });
    expect(screen.getByRole("button", { name: "Lancer ScreenCapt" })).toBeInTheDocument();
    expect(screen.getByText("Installé v0.2.1")).toBeInTheDocument();
  });

  it("affiche Mettre à jour quand une version plus récente existe", () => {
    renderCard({ status: "update-available", installedVersion: "0.1.0" });
    expect(screen.getByRole("button", { name: "Mettre à jour ScreenCapt" })).toBeInTheDocument();
  });

  it("désactive le bouton pendant le téléchargement et affiche le pourcentage", () => {
    renderCard({}, { phase: "downloading", percent: 42, message: null });
    const button = screen.getByRole("button", { name: "Téléchargement 42 %" });
    expect(button).toBeDisabled();
  });

  it("affiche l'état de vérification", () => {
    renderCard({}, { phase: "verifying", percent: 100, message: null });
    expect(screen.getByRole("button", { name: "Vérification en cours" })).toBeDisabled();
  });

  it("affiche l'état d'installation", () => {
    renderCard({}, { phase: "installing", percent: 100, message: null });
    expect(screen.getByRole("button", { name: "Installation en cours" })).toBeDisabled();
  });

  it("affiche un message d'erreur sans bloquer l'action", () => {
    renderCard({ status: "installed", installedVersion: "0.2.1" }, { phase: "idle", percent: 0, message: "Quota GitHub atteint." });
    expect(screen.getByText("Quota GitHub atteint.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lancer ScreenCapt" })).toBeEnabled();
  });

  it("déclenche l'installation et l'ouverture du dépôt", async () => {
    const actions = renderCard();
    await userEvent.click(screen.getByRole("button", { name: "Télécharger ScreenCapt" }));
    await userEvent.click(screen.getByRole("button", { name: "Voir le dépôt GitHub de ScreenCapt" }));
    expect(actions.onInstall).toHaveBeenCalledTimes(1);
    expect(actions.onOpenRepo).toHaveBeenCalledTimes(1);
  });

  it("déclenche le lancement pour une app installée", async () => {
    const actions = renderCard({ status: "installed", installedVersion: "0.2.1" });
    await userEvent.click(screen.getByRole("button", { name: "Lancer ScreenCapt" }));
    expect(actions.onLaunch).toHaveBeenCalledTimes(1);
  });

  it("affiche Chargement… tant que le catalogue n'est pas prêt", () => {
    renderCard({}, IDLE_RUNTIME, true);
    expect(screen.getByRole("button", { name: "Chargement en cours" })).toBeDisabled();
  });
});
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npm test -- src/components/AppCard.test.tsx`
Expected: FAIL — module `./AppCard` introuvable.

- [ ] **Step 3: Implémenter `DownloadButton`**

`src/components/DownloadButton.tsx` :

```tsx
interface DownloadButtonProps {
  label: string;
  ariaLabel: string;
  disabled: boolean;
  onClick: () => void;
}

export function DownloadButton({ label, ariaLabel, disabled, onClick }: DownloadButtonProps) {
  return (
    <button
      aria-label={ariaLabel}
      className="h-[52px] flex-1 border-2 border-soft bg-strong font-mono text-[clamp(17px,4.13cqw,24px)] leading-none text-bg transition-[filter] enabled:hover:brightness-[1.15] disabled:cursor-default disabled:opacity-70"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}
```

- [ ] **Step 4: Implémenter `GithubLink`**

`src/components/GithubLink.tsx` :

```tsx
import { GithubIcon } from "./icons/GithubIcon";

interface GithubLinkProps {
  appName: string;
  disabled: boolean;
  onClick: () => void;
}

export function GithubLink({ appName, disabled, onClick }: GithubLinkProps) {
  return (
    <button
      aria-label={`Voir le dépôt GitHub de ${appName}`}
      className="grid size-[51px] shrink-0 place-items-center text-strong transition-[filter] enabled:hover:brightness-[1.15] disabled:opacity-40"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <GithubIcon className="size-full" />
    </button>
  );
}
```

- [ ] **Step 5: Implémenter `AppCard`**

`src/components/AppCard.tsx` :

```tsx
import { APP_LOGOS } from "../assets/logos";
import type { AppInfo, CardRuntime } from "../types/launcher";
import { DownloadButton } from "./DownloadButton";
import { GithubLink } from "./GithubLink";

interface AppCardProps {
  app: AppInfo;
  loading: boolean;
  runtime: CardRuntime;
  onInstall: () => void;
  onLaunch: () => void;
  onOpenRepo: () => void;
}

interface ButtonState {
  label: string;
  ariaLabel: string;
  disabled: boolean;
}

function resolveButton(app: AppInfo, runtime: CardRuntime, loading: boolean): ButtonState {
  const name = `${app.namePrefix}${app.nameSuffix}`;

  if (loading) {
    return { label: "Chargement…", ariaLabel: "Chargement en cours", disabled: true };
  }
  if (runtime.phase === "downloading") {
    return {
      label: `${runtime.percent} %`,
      ariaLabel: `Téléchargement ${runtime.percent} %`,
      disabled: true,
    };
  }
  if (runtime.phase === "verifying") {
    return { label: "Vérification…", ariaLabel: "Vérification en cours", disabled: true };
  }
  if (runtime.phase === "installing") {
    return { label: "Installation…", ariaLabel: "Installation en cours", disabled: true };
  }
  if (app.status === "installed") {
    return { label: "Lancer", ariaLabel: `Lancer ${name}`, disabled: false };
  }
  if (app.status === "update-available") {
    return { label: "Mettre à jour", ariaLabel: `Mettre à jour ${name}`, disabled: false };
  }
  return { label: "Télécharger", ariaLabel: `Télécharger ${name}`, disabled: false };
}

export function AppCard({ app, loading, runtime, onInstall, onLaunch, onOpenRepo }: AppCardProps) {
  const name = `${app.namePrefix}${app.nameSuffix}`;
  const button = resolveButton(app, runtime, loading);
  const isBusy = loading || runtime.phase !== "idle";
  const logo = APP_LOGOS[app.slug];

  function handleAction() {
    if (app.status === "installed" && runtime.phase === "idle") {
      onLaunch();
      return;
    }
    onInstall();
  }

  return (
    <article className="@container relative flex min-h-[360px] flex-col rounded-xl border border-soft bg-bg min-[1100px]:h-[360px]">
      <header className="flex h-[68px] shrink-0 items-center justify-between gap-4 border-b border-soft px-6">
        <span className="font-sans font-light leading-none text-accent text-[clamp(22px,5.51cqw,32px)]">
          v{app.latestVersion ?? "—"}
        </span>
        {app.installedVersion ? (
          <span className="text-[18px] leading-none text-soft">Installé v{app.installedVersion}</span>
        ) : null}
      </header>

      <div className="flex flex-1 gap-[clamp(20px,4.8cqw,28px)] px-[clamp(20px,5.2cqw,30px)] pt-6">
        <img
          alt=""
          className="size-[clamp(52px,12.4cqw,72px)] shrink-0 select-none object-contain"
          draggable={false}
          src={logo}
        />
        <div className="min-w-0">
          <h2 className="font-sans font-light leading-[1.25] text-strong text-[clamp(24px,5.51cqw,32px)]">
            {app.namePrefix}
            <span className="text-accent">{app.nameSuffix}</span>
          </h2>
          <p className="mt-2 line-clamp-3 text-[clamp(17px,4.13cqw,24px)] font-light leading-[1.25] text-soft">
            {app.description}
          </p>
          {runtime.message ? (
            <p className="mt-2 text-[18px] leading-tight text-soft">{runtime.message}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-[clamp(20px,4.8cqw,28px)] px-[18px] pb-[18px]">
        <DownloadButton
          ariaLabel={button.ariaLabel}
          disabled={button.disabled || isBusy}
          label={button.label}
          onClick={handleAction}
        />
        <GithubLink appName={name} disabled={isBusy} onClick={onOpenRepo} />
      </div>

      {runtime.phase === "downloading" ? (
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-[2px] bg-accent"
          style={{ width: `${runtime.percent}%` }}
        />
      ) : null}
    </article>
  );
}
```

- [ ] **Step 6: Vérifier**

Run: `npm test -- src/components/AppCard.test.tsx`
Expected: PASS, 11 tests.

- [ ] **Step 7: Commit**

```bash
git add src/components/AppCard.tsx src/components/AppCard.test.tsx src/components/DownloadButton.tsx src/components/GithubLink.tsx
git commit -m "feat: carte logiciel avec états de téléchargement et lien GitHub"
```

## Task 6: Hook de catalogue

**Files:**
- Create: `src/hooks/useCatalog.ts`
- Test: `src/hooks/useCatalog.test.tsx`

- [ ] **Step 1: Écrire le test**

`src/hooks/useCatalog.test.tsx` :

```tsx
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Catalog, InstallProgress } from "../types/launcher";

const api = vi.hoisted(() => {
  const handlers = new Set<(progress: InstallProgress) => void>();
  return {
    handlers,
    getCatalog: vi.fn(),
    refreshVersions: vi.fn(),
    installApp: vi.fn(),
    launchApp: vi.fn(),
    openRepo: vi.fn(),
    onInstallProgress: vi.fn(),
  };
});

vi.mock("../services/launcher", () => ({
  launcher: {
    getCatalog: api.getCatalog,
    refreshVersions: api.refreshVersions,
    installApp: api.installApp,
    launchApp: api.launchApp,
    openRepo: api.openRepo,
    onInstallProgress: api.onInstallProgress,
  },
  messageOf: (error: unknown) => {
    if (error && typeof error === "object" && "message" in error) {
      return String((error as { message: unknown }).message);
    }
    return String(error);
  },
}));

import { useCatalog } from "./useCatalog";

const catalog: Catalog = {
  apps: [
    {
      slug: "screencapt",
      namePrefix: "Screen",
      nameSuffix: "Capt",
      description: "Logiciel de capture d'écran Windows. Édite et exporte.",
      repoUrl: "https://github.com/DjoAHP/ScreenCapt",
      latestVersion: "0.2.1",
      installedVersion: null,
      status: "not-installed",
      executableFound: false,
    },
  ],
  checkedAt: null,
  fromCache: false,
  warning: null,
};

beforeEach(() => {
  api.handlers.clear();
  api.getCatalog.mockReset().mockResolvedValue(catalog);
  api.refreshVersions.mockReset().mockResolvedValue(catalog);
  api.installApp.mockReset().mockResolvedValue({
    slug: "screencapt",
    installedVersion: "0.2.1",
    cancelled: false,
  });
  api.launchApp.mockReset().mockResolvedValue(undefined);
  api.openRepo.mockReset().mockResolvedValue(undefined);
  api.onInstallProgress.mockReset().mockImplementation(
    (handler: (progress: InstallProgress) => void) => {
      api.handlers.add(handler);
      return () => api.handlers.delete(handler);
    },
  );
});

describe("useCatalog", () => {
  it("charge le catalogue au montage", async () => {
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog?.apps).toHaveLength(1));
    expect(result.current.loading).toBe(false);
    expect(api.getCatalog).toHaveBeenCalledWith(false);
  });

  it("expose une bannière quand le chargement échoue", async () => {
    api.getCatalog.mockRejectedValueOnce({
      code: "GH_UNREACHABLE",
      message: "Impossible de joindre GitHub.",
    });
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.banner).toBe("Impossible de joindre GitHub."));
  });

  it("propage la progression d'installation", async () => {
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    act(() => {
      api.handlers.forEach((handler) =>
        handler({
          slug: "screencapt",
          phase: "downloading",
          downloaded: 50,
          total: 100,
          percent: 50,
        }),
      );
    });

    expect(result.current.runtimes.screencapt?.percent).toBe(50);
  });

  it("installe puis recharge le catalogue", async () => {
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    await act(async () => {
      await result.current.install("screencapt");
    });

    expect(api.installApp).toHaveBeenCalledWith("screencapt");
    expect(api.getCatalog).toHaveBeenCalledTimes(2);
    expect(result.current.runtimes.screencapt?.phase).toBe("idle");
  });

  it("affiche l'erreur d'installation sur la carte et dans la bannière", async () => {
    api.installApp.mockRejectedValueOnce({ code: "INSTALL_FAILED", message: "L'installation a échoué (1603)." });
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    await act(async () => {
      await result.current.install("screencapt");
    });

    expect(result.current.banner).toBe("L'installation a échoué (1603).");
    expect(result.current.runtimes.screencapt?.message).toBe("L'installation a échoué (1603).");
  });

  it("remonte l'erreur de lancement dans la bannière", async () => {
    api.launchApp.mockRejectedValueOnce({ code: "EXE_NOT_FOUND", message: "Impossible de localiser l'exécutable." });
    const { result } = renderHook(() => useCatalog());
    await waitFor(() => expect(result.current.catalog).not.toBeNull());

    await act(async () => {
      await result.current.launch("screencapt");
    });

    expect(result.current.banner).toBe("Impossible de localiser l'exécutable.");
  });
});
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npm test -- src/hooks/useCatalog.test.tsx`
Expected: FAIL — module `./useCatalog` introuvable.

- [ ] **Step 3: Implémenter**

`src/hooks/useCatalog.ts` :

```ts
import { useCallback, useEffect, useState } from "react";
import { launcher, messageOf } from "../services/launcher";
import type { CardRuntime, Catalog, InstallProgress } from "../types/launcher";

interface CatalogHook {
  catalog: Catalog | null;
  loading: boolean;
  banner: string | null;
  runtimes: Record<string, CardRuntime>;
  refresh: () => Promise<void>;
  dismissBanner: () => void;
  install: (slug: string) => Promise<void>;
  launch: (slug: string) => Promise<void>;
  openRepo: (slug: string) => Promise<void>;
}

export function useCatalog(): CatalogHook {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [runtimes, setRuntimes] = useState<Record<string, CardRuntime>>({});

  const load = useCallback(async (force: boolean) => {
    setLoading(true);
    try {
      const next = force ? await launcher.refreshVersions() : await launcher.getCatalog(false);
      setCatalog(next);
      setBanner(next.warning ?? null);
    } catch (error) {
      setBanner(messageOf(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(
    () =>
      launcher.onInstallProgress((progress: InstallProgress) => {
        setRuntimes((previous) => ({
          ...previous,
          [progress.slug]: { phase: progress.phase, percent: progress.percent, message: null },
        }));
      }),
    [],
  );

  const install = useCallback(
    async (slug: string) => {
      setRuntimes((previous) => ({
        ...previous,
        [slug]: { phase: "downloading", percent: 0, message: null },
      }));
      // La bannière d'échec doit être reposée APRÈS `load` : `load` remet la
      // bannière à `next.warning ?? null` dans son `finally`, donc la poser
      // dans le `catch` la ferait effacer juste après.
      let failure: string | null = null;
      try {
        await launcher.installApp(slug);
      } catch (error) {
        failure = messageOf(error);
        setRuntimes((previous) => ({
          ...previous,
          [slug]: { phase: "idle", percent: 0, message: failure },
        }));
      } finally {
        await load(false);
        setRuntimes((previous) => ({
          ...previous,
          [slug]: { phase: "idle", percent: 0, message: previous[slug]?.message ?? null },
        }));
      }
      if (failure !== null) {
        setBanner(failure);
      }
    },
    [load],
  );

  const launch = useCallback(async (slug: string) => {
    try {
      await launcher.launchApp(slug);
    } catch (error) {
      setBanner(messageOf(error));
    }
  }, []);

  const openRepo = useCallback(async (slug: string) => {
    try {
      await launcher.openRepo(slug);
    } catch (error) {
      setBanner(messageOf(error));
    }
  }, []);

  return {
    catalog,
    loading,
    banner,
    runtimes,
    refresh: () => load(true),
    dismissBanner: () => setBanner(null),
    install,
    launch,
    openRepo,
  };
}
```

- [ ] **Step 4: Vérifier**

Run: `npm test -- src/hooks/useCatalog.test.tsx`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add src/hooks
git commit -m "feat: hook de catalogue avec progression et bannière d'erreur"
```

---

## Task 7: Panneau Paramètres

**Files:**
- Create: `src/components/SettingsPanel.tsx`
- Test: `src/components/SettingsPanel.test.tsx`

- [ ] **Step 1: Écrire le test**

`src/components/SettingsPanel.test.tsx` :

```tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getSettings: vi.fn(),
  setDownloadDir: vi.fn(),
  pickDownloadDir: vi.fn(),
  openDownloadDir: vi.fn(),
  clearDownloads: vi.fn(),
  getLauncherVersion: vi.fn(),
}));

vi.mock("../services/launcher", () => ({
  launcher: {
    getSettings: api.getSettings,
    setDownloadDir: api.setDownloadDir,
    pickDownloadDir: api.pickDownloadDir,
    openDownloadDir: api.openDownloadDir,
    clearDownloads: api.clearDownloads,
    getLauncherVersion: api.getLauncherVersion,
  },
  messageOf: (error: unknown) => {
    if (error && typeof error === "object" && "message" in error) {
      return String((error as { message: unknown }).message);
    }
    return String(error);
  },
}));

import { SettingsPanel } from "./SettingsPanel";

beforeEach(() => {
  api.getSettings.mockReset().mockResolvedValue({ downloadDir: "C:\\Users\\demo\\Downloads" });
  api.getLauncherVersion.mockReset().mockResolvedValue("0.1.0");
  api.pickDownloadDir.mockReset().mockResolvedValue("D:\\Installateurs");
  api.setDownloadDir.mockReset().mockResolvedValue({ downloadDir: "D:\\Installateurs" });
  api.openDownloadDir.mockReset().mockResolvedValue(undefined);
  api.clearDownloads.mockReset().mockResolvedValue(undefined);
});

describe("SettingsPanel", () => {
  it("ne rend rien quand fermé", () => {
    render(<SettingsPanel open={false} onClose={() => {}} onRefresh={async () => {}} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("affiche le dossier et la version", async () => {
    render(<SettingsPanel open onClose={() => {}} onRefresh={async () => {}} />);
    expect(await screen.findByText("C:\\Users\\demo\\Downloads")).toBeInTheDocument();
    expect(await screen.findByText("AHP Launcher 0.1.0")).toBeInTheDocument();
  });

  it("se ferme avec Échap", async () => {
    const onClose = vi.fn();
    render(<SettingsPanel open onClose={onClose} onRefresh={async () => {}} />);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("change le dossier de téléchargement", async () => {
    render(<SettingsPanel open onClose={() => {}} onRefresh={async () => {}} />);
    await screen.findByText("C:\\Users\\demo\\Downloads");
    await userEvent.click(screen.getByRole("button", { name: "Changer…" }));
    await waitFor(() => expect(api.setDownloadDir).toHaveBeenCalledWith("D:\\Installateurs"));
    expect(await screen.findByText("D:\\Installateurs")).toBeInTheDocument();
  });

  it("ouvre et vide le dossier", async () => {
    render(<SettingsPanel open onClose={() => {}} onRefresh={async () => {}} />);
    await screen.findByText("C:\\Users\\demo\\Downloads");
    await userEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
    await userEvent.click(screen.getByRole("button", { name: "Vider" }));
    expect(api.openDownloadDir).toHaveBeenCalledTimes(1);
    expect(api.clearDownloads).toHaveBeenCalledTimes(1);
  });

  it("force la vérification des mises à jour", async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(<SettingsPanel open onClose={() => {}} onRefresh={onRefresh} />);
    await screen.findByText("C:\\Users\\demo\\Downloads");
    await userEvent.click(screen.getByRole("button", { name: "Vérifier maintenant" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Vérification terminée.")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npm test -- src/components/SettingsPanel.test.tsx`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter**

`src/components/SettingsPanel.tsx` :

```tsx
import { useEffect, useRef, useState } from "react";
import { launcher, messageOf } from "../services/launcher";
import type { Settings } from "../types/launcher";

const SECONDARY_BUTTON =
  "h-10 border border-soft px-3 font-mono text-[18px] leading-none text-strong transition-[filter] hover:brightness-[1.15]";

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

export function SettingsPanel({ open, onClose, onRefresh }: SettingsPanelProps) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [version, setVersion] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [nextSettings, nextVersion] = await Promise.all([
          launcher.getSettings(),
          launcher.getLauncherVersion(),
        ]);
        if (!cancelled) {
          setSettings(nextSettings);
          setVersion(nextVersion);
        }
      } catch (error) {
        if (!cancelled) {
          setNote(messageOf(error));
        }
      }
    })();
    closeRef.current?.focus();
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  async function changeDirectory() {
    try {
      const picked = await launcher.pickDownloadDir();
      if (!picked) {
        return;
      }
      setSettings(await launcher.setDownloadDir(picked));
      setNote("Dossier mis à jour.");
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function openDirectory() {
    try {
      await launcher.openDownloadDir();
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function clearDirectory() {
    try {
      await launcher.clearDownloads();
      setNote("Dossier vidé.");
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  async function checkUpdates() {
    try {
      await onRefresh();
      setNote("Vérification terminée.");
    } catch (error) {
      setNote(messageOf(error));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" onMouseDown={onClose} role="presentation">
      <div className="flex-1 bg-bg opacity-60" />
      <aside
        aria-labelledby="settings-title"
        aria-modal="true"
        className="flex h-full w-[420px] flex-col border-l border-soft bg-bg"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="flex h-[68px] shrink-0 items-center justify-between border-b border-soft px-6">
          <h2 className="text-[24px] font-light leading-none text-strong" id="settings-title">
            Paramètres
          </h2>
          <button
            aria-label="Fermer les paramètres"
            className="grid size-11 place-items-center text-strong transition-[filter] hover:brightness-[1.15]"
            onClick={onClose}
            ref={closeRef}
            type="button"
          >
            <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="flex flex-col gap-8 px-6 py-6">
          <section className="flex flex-col gap-3">
            <h3 className="text-[18px] font-light uppercase tracking-[0.08em] text-soft">Téléchargements</h3>
            <p className="break-all font-mono text-[18px] leading-tight text-strong">
              {settings?.downloadDir ?? "—"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button className={SECONDARY_BUTTON} onClick={() => void changeDirectory()} type="button">
                Changer…
              </button>
              <button className={SECONDARY_BUTTON} onClick={() => void openDirectory()} type="button">
                Ouvrir
              </button>
              <button className={SECONDARY_BUTTON} onClick={() => void clearDirectory()} type="button">
                Vider
              </button>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-[18px] font-light uppercase tracking-[0.08em] text-soft">Mises à jour</h3>
            <button className={SECONDARY_BUTTON} onClick={() => void checkUpdates()} type="button">
              Vérifier maintenant
            </button>
          </section>

          <section className="flex flex-col gap-3 border-t border-soft pt-6">
            <h3 className="text-[18px] font-light uppercase tracking-[0.08em] text-soft">À propos</h3>
            <p className="text-[18px] leading-tight text-soft">AHP Launcher {version || "—"}</p>
          </section>

          {note ? (
            <p aria-live="polite" className="text-[18px] leading-tight text-soft">
              {note}
            </p>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
```

- [ ] **Step 4: Vérifier**

Run: `npm test -- src/components/SettingsPanel.test.tsx`
Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add src/components/SettingsPanel.tsx src/components/SettingsPanel.test.tsx
git commit -m "feat: panneau de paramètres fonctionnel"
```

---

## Task 8: Bannière d'erreur et assemblage de l'écran

**Files:**
- Create: `src/components/StatusBanner.tsx`
- Test: `src/components/StatusBanner.test.tsx`
- Test: `src/App.test.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Écrire le test de la bannière**

`src/components/StatusBanner.test.tsx` :

```tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StatusBanner } from "./StatusBanner";

describe("StatusBanner", () => {
  it("affiche le message et déclenche Réessayer", async () => {
    const onRetry = vi.fn();
    render(<StatusBanner message="Quota GitHub atteint." onDismiss={() => {}} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Quota GitHub atteint.");
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("permet de fermer", async () => {
    const onDismiss = vi.fn();
    render(<StatusBanner message="Erreur" onDismiss={onDismiss} onRetry={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Masquer le message" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Vérifier l'échec**

Run: `npm test -- src/components/StatusBanner.test.tsx`
Expected: FAIL — module introuvable.

- [ ] **Step 3: Implémenter la bannière**

`src/components/StatusBanner.tsx` :

```tsx
interface StatusBannerProps {
  message: string;
  onRetry: () => void;
  onDismiss: () => void;
}

export function StatusBanner({ message, onRetry, onDismiss }: StatusBannerProps) {
  return (
    <div
      className="mb-8 flex items-center justify-between gap-4 border border-soft px-4 py-3"
      role="alert"
    >
      <p className="text-[18px] leading-tight text-soft">{message}</p>
      <div className="flex shrink-0 items-center gap-4">
        <button
          className="text-[18px] leading-none text-strong underline underline-offset-4 transition-[filter] hover:brightness-[1.15]"
          onClick={onRetry}
          type="button"
        >
          Réessayer
        </button>
        <button
          aria-label="Masquer le message"
          className="grid size-8 place-items-center text-strong transition-[filter] hover:brightness-[1.15]"
          onClick={onDismiss}
          type="button"
        >
          <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Vérifier que le test passe**

Run: `npm test -- src/components/StatusBanner.test.tsx`
Expected: PASS, 2 tests.

- [ ] **Step 5: Écrire le test d'assemblage**

`src/App.test.tsx` :

```tsx
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getCatalog: vi.fn(),
  refreshVersions: vi.fn(),
  installApp: vi.fn(),
  onInstallProgress: vi.fn(),
}));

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
  },
  messageOf: (error: unknown) => String(error),
  windowControls: {
    minimize: vi.fn().mockResolvedValue(undefined),
    toggleMaximize: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  },
}));

import App from "./App";

beforeEach(() => {
  api.getCatalog.mockReset().mockResolvedValue({
    apps: [
      {
        slug: "screencapt",
        namePrefix: "Screen",
        nameSuffix: "Capt",
        description: "Logiciel de capture d'écran Windows. Édite et exporte.",
        repoUrl: "https://github.com/DjoAHP/ScreenCapt",
        latestVersion: "0.2.1",
        installedVersion: null,
        status: "not-installed",
        executableFound: false,
      },
      {
        slug: "vaultdev",
        namePrefix: "Vault",
        nameSuffix: "Dev",
        description: "Coffre-fort local.",
        repoUrl: "https://github.com/DjoAHP/VaultDev",
        latestVersion: "1.2.0",
        installedVersion: "1.2.0",
        status: "installed",
        executableFound: true,
      },
      {
        slug: "tonelab",
        namePrefix: "Tone",
        nameSuffix: "Lab",
        description: "Outils audio.",
        repoUrl: "https://github.com/DjoAHP/tone-lab-electron",
        latestVersion: "2.9.14",
        installedVersion: "2.9.0",
        status: "update-available",
        executableFound: true,
      },
    ],
    checkedAt: "2026-12-06T10:00:00Z",
    fromCache: false,
    warning: null,
  });
  api.onInstallProgress.mockReset().mockReturnValue(() => {});
});

describe("App", () => {
  it("affiche les trois cartes avec leurs états", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: "Télécharger ScreenCapt" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lancer VaultDev" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mettre à jour ToneLab" })).toBeInTheDocument();
    expect(screen.getByText("AHP")).toBeInTheDocument();
  });

  it("ouvre et ferme les paramètres", async () => {
    render(<App />);
    await waitFor(() => expect(api.getCatalog).toHaveBeenCalled());
    const settingsButton = screen.getByRole("button", { name: "Ouvrir les paramètres" });
    await userEvent.click(settingsButton);
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
```

- [ ] **Step 6: Vérifier l'échec**

Run: `npm test -- src/App.test.tsx`
Expected: FAIL — les boutons n'existent pas (App temporaire).

- [ ] **Step 7: Écrire `App.tsx`**

`src/App.tsx` :

```tsx
import { useState } from "react";
import { AppCard } from "./components/AppCard";
import { SettingsPanel } from "./components/SettingsPanel";
import { StatusBanner } from "./components/StatusBanner";
import { TitleBar } from "./components/TitleBar";
import { useCatalog } from "./hooks/useCatalog";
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
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-bg font-sans text-strong">
      <TitleBar onOpenSettings={() => setSettingsOpen(true)} />

      <main className="flex-1 overflow-y-auto px-16 pt-16">
        {banner ? (
          <StatusBanner
            message={banner}
            onDismiss={dismissBanner}
            onRetry={() => void refresh()}
          />
        ) : null}

        <div className="grid grid-cols-1 gap-8 min-[760px]:grid-cols-2 min-[1100px]:grid-cols-3">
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
        onClose={() => setSettingsOpen(false)}
        onRefresh={refresh}
        open={settingsOpen}
      />
    </div>
  );
}
```

- [ ] **Step 8: Vérifier l'ensemble**

Run: `npm run typecheck && npm test`
Expected: typecheck OK, tous les tests PASS.

- [ ] **Step 9: Commit**

```bash
git add src/App.tsx src/App.test.tsx src/components/StatusBanner.tsx src/components/StatusBanner.test.tsx
git commit -m "feat: écran principal, bannière d'erreur et ouverture des paramètres"
```

## Task 9: Socle Tauri v2

**Files:**
- Create: `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`
- Create: `src-tauri/capabilities/default.json`
- Create: `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`
- Generate: `src-tauri/icons/*`

- [ ] **Step 1: Écrire `Cargo.toml`**

`src-tauri/Cargo.toml` :

```toml
[package]
name = "ahp-launcher"
version = "0.1.0"
description = "Lanceur des applications AHP"
edition = "2021"
rust-version = "1.77.2"

[lib]
name = "ahp_launcher_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = [] }
tauri-plugin-dialog = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
reqwest = { version = "0.12", default-features = false, features = ["rustls-tls", "stream", "json"] }
tokio = { version = "1", features = ["macros", "rt-multi-thread", "fs", "time", "sync"] }
semver = "1"
glob = "0.3"
sha2 = "0.10"
hex = "0.4"
thiserror = "2"
chrono = { version = "0.4", default-features = false, features = ["clock", "std"] }
futures-util = "0.3"
open = "5"

[target.'cfg(windows)'.dependencies]
winreg = "0.56"

[profile.release]
codegen-units = 1
lto = true
opt-level = "s"
strip = true
```

- [ ] **Step 2: Écrire les fichiers Tauri**

`src-tauri/build.rs` :

```rust
fn main() {
    tauri_build::build()
}
```

`src-tauri/tauri.conf.json` :

```json
{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "AHP Launcher",
  "version": "0.1.0",
  "identifier": "com.ahp.launcher",
  "build": {
    "beforeDevCommand": "npm run dev",
    "devUrl": "http://localhost:1420",
    "beforeBuildCommand": "npm run build",
    "frontendDist": "../dist"
  },
  "app": {
    "windows": [
      {
        "label": "main",
        "title": "AHP Launcher",
        "width": 1280,
        "height": 800,
        "minWidth": 760,
        "minHeight": 560,
        "decorations": false,
        "resizable": true,
        "center": true,
        "shadow": true
      }
    ],
    "security": {
      "csp": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'"
    }
  },
  "bundle": {
    "active": true,
    "targets": ["nsis"],
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ]
  }
}
```

`src-tauri/capabilities/default.json` :

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Capacités de la fenêtre principale",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "core:window:allow-minimize",
    "core:window:allow-toggle-maximize",
    "core:window:allow-close",
    "core:window:allow-start-dragging"
  ]
}
```

`src-tauri/src/main.rs` :

```rust
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    ahp_launcher_lib::run();
}
```

`src-tauri/src/lib.rs` (version minimale, complétée aux tasks suivantes) :

```rust
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
```

- [ ] **Step 3: Générer les icônes**

Run: `npx tauri icon design/logos/ahp_logo.svg`
Expected: `src-tauri/icons/` contient `32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`, `icon.icns`.

- [ ] **Step 4: Vérifier sous Windows**

Depuis PowerShell dans `C:\dev\12_AHP-Launcher\AHP-Launcher_app` :

```powershell
npm install
npm run tauri dev
```

Expected: fenêtre 1280×800 sans décoration native, fond `#09090b`, texte « AHP Launcher » centré (écran temporaire), boutons réduire/agrandir/fermer fonctionnels via la barre custom absente pour l'instant — la fenêtre doit au moins s'ouvrir et se fermer par Alt+F4.

**Note :** `cargo check` sous WSL est impossible (pas de toolchain Rust, cibles Windows). Toute erreur Rust est corrigée ici, sous Windows.

- [ ] **Step 5: Commit**

```bash
git add src-tauri
git commit -m "chore: socle Tauri v2, configuration fenêtre et capacités minimales"
```

---

## Task 10: Erreurs, versions et sélection d'asset (Rust)

**Files:**
- Create: `src-tauri/src/error.rs`
- Create: `src-tauri/src/version.rs`
- Create: `src-tauri/src/asset.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Écrire les tests de versions**

`src-tauri/src/version.rs` (tests inclus, implémentation à l'étape suivante) :

```rust
use semver::Version;

/// Normalise une version brute : tag GitHub (`v1.2.0`) ou `DisplayVersion` du
/// registre Windows.
///
/// Deux pièges réels, tous deux alignés sur `src/lib/versions.ts` :
/// - le registre MSI/WiX écrit souvent quatre segments (`1.0.0.0`), or
///   `semver` n'en accepte que trois : on tronque le surplus, sinon toute
///   application installée serait détectée comme « non installée » ;
/// - on ignore le suffixe pré-release (`1.0.0-rc.1` == `1.0.0`) et on complète
///   les segments manquants (`1.2` == `1.2.0`), comme l'UI.
pub fn normalize(raw: &str) -> Option<Version> {
    let trimmed = raw.trim();
    let without_prefix = trimmed
        .strip_prefix('v')
        .or_else(|| trimmed.strip_prefix('V'))
        .unwrap_or(trimmed);
    let core = without_prefix
        .split(['-', '+'])
        .next()
        .unwrap_or(without_prefix);
    let mut parts: Vec<&str> = core.split('.').collect();
    parts.truncate(3);
    while parts.len() < 3 {
        parts.push("0");
    }
    Version::parse(&parts.join(".")).ok()
}

pub fn is_newer(installed: Option<&Version>, latest: Option<&Version>) -> bool {
    match (installed, latest) {
        (Some(current), Some(available)) => available > current,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_prefixes() {
        assert_eq!(normalize("v1.2.0").unwrap().to_string(), "1.2.0");
        assert_eq!(normalize(" 2.9.14 ").unwrap().to_string(), "2.9.14");
        assert_eq!(normalize("V0.2.1").unwrap().to_string(), "0.2.1");
    }

    #[test]
    fn normalizes_registry_four_segment_versions() {
        assert_eq!(normalize("1.0.0.0").unwrap().to_string(), "1.0.0");
        assert_eq!(normalize("0.2.1.0").unwrap().to_string(), "0.2.1");
        assert_eq!(normalize("1.2").unwrap().to_string(), "1.2.0");
    }

    #[test]
    fn ignores_prerelease_suffixes() {
        assert_eq!(normalize("1.0.0-rc.1").unwrap().to_string(), "1.0.0");
    }

    #[test]
    fn rejects_invalid_versions() {
        assert!(normalize("latest").is_none());
        assert!(normalize("").is_none());
    }

    #[test]
    fn compares_versions() {
        let installed = normalize("1.0.0").unwrap();
        let latest = normalize("1.1.0").unwrap();
        assert!(is_newer(Some(&installed), Some(&latest)));
        assert!(!is_newer(Some(&latest), Some(&installed)));
        assert!(!is_newer(None, Some(&latest)));
    }
}
```

- [ ] **Step 2: Écrire les tests d'asset**

`src-tauri/src/asset.rs` :

```rust
use glob::Pattern;

#[derive(Debug, PartialEq)]
pub enum PickError {
    NotFound,
    Ambiguous(String),
    InvalidPattern(String),
}

pub fn pick<'a>(assets: &'a [String], patterns: &[String]) -> Result<&'a str, PickError> {
    for pattern in patterns {
        let compiled = Pattern::new(pattern)
            .map_err(|_| PickError::InvalidPattern(pattern.clone()))?;
        let found: Vec<&String> = assets
            .iter()
            .filter(|name| compiled.matches(name))
            .collect();
        match found.len() {
            0 => continue,
            1 => return Ok(found[0].as_str()),
            _ => return Err(PickError::Ambiguous(pattern.clone())),
        }
    }
    Err(PickError::NotFound)
}

pub fn safe_filename(raw: &str) -> Option<String> {
    let name = raw.trim();
    if name.is_empty() || name.len() > 200 {
        return None;
    }
    if name == "." || name == ".." {
        return None;
    }
    if name
        .chars()
        .any(|character| matches!(character, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
    {
        return None;
    }
    Some(name.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn assets() -> Vec<String> {
        vec![
            "VaultDev_1.2.0_x64-setup.exe".to_string(),
            "VaultDev_1.2.0_x64_en-US.msi".to_string(),
            "VaultDev_1.2.0_x64.dmg".to_string(),
        ]
    }

    #[test]
    fn picks_first_matching_pattern() {
        let patterns = vec![
            "*_x64_en-US.msi".to_string(),
            "*_x64-setup.exe".to_string(),
        ];
        assert_eq!(pick(&assets(), &patterns).unwrap(), "VaultDev_1.2.0_x64_en-US.msi");
    }

    #[test]
    fn falls_back_to_next_pattern() {
        let patterns = vec!["*_arm64.msi".to_string(), "*_x64-setup.exe".to_string()];
        assert_eq!(pick(&assets(), &patterns).unwrap(), "VaultDev_1.2.0_x64-setup.exe");
    }

    #[test]
    fn reports_missing_asset() {
        let patterns = vec!["*_arm64.msi".to_string()];
        assert_eq!(pick(&assets(), &patterns), Err(PickError::NotFound));
    }

    #[test]
    fn reports_ambiguous_pattern() {
        // Le motif doit correspondre à plusieurs fichiers : la fixture ne
        // contient qu'un `.exe`, donc `*.exe` serait ambigu à tort.
        let patterns = vec!["VaultDev*".to_string(), "*_x64-setup.exe".to_string()];
        assert!(matches!(
            pick(&assets(), &patterns),
            Err(PickError::Ambiguous(_))
        ));
    }

    #[test]
    fn picks_real_tonelab_asset() {
        // Noms réels de la release courante (`releases/latest`), figés ici pour
        // verrouiller la convention actuelle : le motif doit ignorer le `.deb`
        // Linux et ne retenir que l'installeur Windows.
        let assets = vec![
            "ToneLab-2.9.14_linux.deb".to_string(),
            "ToneLab-2.9.14_windows.exe".to_string(),
        ];
        let patterns = vec!["*_windows.exe".to_string()];
        assert_eq!(pick(&assets, &patterns).unwrap(), "ToneLab-2.9.14_windows.exe");
    }

    #[test]
    fn sanitizes_file_names() {
        assert_eq!(safe_filename("setup.exe").unwrap(), "setup.exe");
        assert!(safe_filename("../evil.exe").is_none());
        assert!(safe_filename("dossier/evil.exe").is_none());
        assert!(safe_filename("C:evil.exe").is_none());
        assert!(safe_filename("   ").is_none());
    }
}
```

- [ ] **Step 3: Écrire `error.rs`**

```rust
use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Impossible de joindre GitHub. Vérifie ta connexion.")]
    GhUnreachable,
    #[error("Quota GitHub atteint. Réessaie {0}.")]
    GhRateLimit(String),
    #[error("Aucune version publiée pour {0}.")]
    GhNoRelease(String),
    #[error("Aucun fichier Windows correspondant dans la version {0}.")]
    AssetNotFound(String),
    #[error("Plusieurs fichiers correspondent à {0}.")]
    AssetAmbiguous(String),
    #[error("Téléchargement interrompu ({0}).")]
    DownloadFailed(String),
    #[error("Fichier corrompu (empreinte invalide). Il a été supprimé.")]
    HashMismatch,
    #[error("L'installation a échoué (code {0}).")]
    InstallFailed(i32),
    #[error("Installation terminée mais introuvable dans le registre. Relance le launcher.")]
    DetectNotFound,
    #[error("Impossible de localiser l'exécutable. Lance l'application depuis le menu Démarrer.")]
    ExeNotFound,
    #[error("Impossible de lancer {0}.")]
    LaunchFailed(String),
    #[error("Ce dossier n'est pas accessible en écriture.")]
    SettingsInvalidDir,
    #[error("Catalogue interne invalide : {0}.")]
    ManifestInvalid(String),
    #[error("Erreur interne : {0}.")]
    Unexpected(String),
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::GhUnreachable => "GH_UNREACHABLE",
            Self::GhRateLimit(_) => "GH_RATE_LIMIT",
            Self::GhNoRelease(_) => "GH_NO_RELEASE",
            Self::AssetNotFound(_) => "ASSET_NOT_FOUND",
            Self::AssetAmbiguous(_) => "ASSET_AMBIGUOUS",
            Self::DownloadFailed(_) => "DOWNLOAD_FAILED",
            Self::HashMismatch => "HASH_MISMATCH",
            Self::InstallFailed(_) => "INSTALL_FAILED",
            Self::DetectNotFound => "DETECT_NOT_FOUND",
            Self::ExeNotFound => "EXE_NOT_FOUND",
            Self::LaunchFailed(_) => "LAUNCH_FAILED",
            Self::SettingsInvalidDir => "SETTINGS_INVALID_DIR",
            Self::ManifestInvalid(_) => "MANIFEST_INVALID",
            Self::Unexpected(_) => "UNEXPECTED",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let mut state = serializer.serialize_struct("AppError", 2)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", &self.to_string())?;
        state.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_message() {
        let value = serde_json::to_value(AppError::HashMismatch).unwrap();
        assert_eq!(value["code"], "HASH_MISMATCH");
        assert_eq!(
            value["message"],
            "Fichier corrompu (empreinte invalide). Il a été supprimé."
        );
    }

    #[test]
    fn serializes_dynamic_messages() {
        let value = serde_json::to_value(AppError::InstallFailed(1603)).unwrap();
        assert_eq!(value["code"], "INSTALL_FAILED");
        assert_eq!(value["message"], "L'installation a échoué (code 1603).");
    }
}
```

- [ ] **Step 4: Déclarer les modules dans `lib.rs`**

`src-tauri/src/lib.rs` :

```rust
mod asset;
mod error;
mod version;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
```

- [ ] **Step 5: Vérifier sous Windows**

```powershell
cd src-tauri
cargo test
cargo fmt --check
```

Expected: 12 tests PASS (5 version, 5 asset, 2 error), aucun avertissement de format.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src
git commit -m "feat(rust): erreurs sérialisées, versions semver et sélection d'asset vérifiée"
```

---

## Task 11: Manifeste et paramètres (Rust)

**Files:**
- Create: `src-tauri/src/manifest.rs`
- Create: `src-tauri/src/settings.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Écrire `manifest.rs` avec tests**

```rust
use serde::Deserialize;

use crate::error::AppError;

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub apps: Vec<AppConfig>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub slug: String,
    pub name_prefix: String,
    pub name_suffix: String,
    pub description: String,
    pub repo: String,
    pub asset_patterns: Vec<String>,
    pub detect: DetectConfig,
    pub executable: String,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DetectConfig {
    pub display_name: String,
}

impl AppConfig {
    pub fn display_name(&self) -> String {
        format!("{}{}", self.name_prefix, self.name_suffix)
    }
}

pub fn load() -> Result<Vec<AppConfig>, AppError> {
    let manifest: Manifest = serde_json::from_str(include_str!("../resources/apps.json"))
        .map_err(|error| AppError::ManifestInvalid(error.to_string()))?;
    validate(&manifest.apps)?;
    Ok(manifest.apps)
}

pub(crate) fn validate(apps: &[AppConfig]) -> Result<(), AppError> {
    if apps.is_empty() {
        return Err(AppError::ManifestInvalid("aucun logiciel".into()));
    }
    let mut seen: Vec<&str> = Vec::new();
    for app in apps {
        let fields = [
            app.slug.as_str(),
            app.name_prefix.as_str(),
            app.name_suffix.as_str(),
            app.description.as_str(),
            app.repo.as_str(),
            app.detect.display_name.as_str(),
            app.executable.as_str(),
        ];
        if fields.iter().any(|field| field.trim().is_empty()) {
            return Err(AppError::ManifestInvalid(format!(
                "champ vide pour {}",
                app.slug
            )));
        }
        if app.asset_patterns.is_empty()
            || app
                .asset_patterns
                .iter()
                .any(|pattern| pattern.trim().is_empty())
        {
            return Err(AppError::ManifestInvalid(format!(
                "motif d'asset manquant pour {}",
                app.slug
            )));
        }
        if !app.repo.contains('/') {
            return Err(AppError::ManifestInvalid(format!(
                "dépôt invalide pour {}",
                app.slug
            )));
        }
        if seen.contains(&app.slug.as_str()) {
            return Err(AppError::ManifestInvalid(format!(
                "slug dupliqué : {}",
                app.slug
            )));
        }
        seen.push(app.slug.as_str());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> AppConfig {
        AppConfig {
            slug: "screencapt".into(),
            name_prefix: "Screen".into(),
            name_suffix: "Capt".into(),
            description: "Capture d'écran".into(),
            repo: "DjoAHP/ScreenCapt".into(),
            asset_patterns: vec!["*.msi".into()],
            detect: DetectConfig {
                display_name: "ScreenCapt".into(),
            },
            executable: "ScreenCapt.exe".into(),
        }
    }

    #[test]
    fn loads_embedded_manifest() {
        let apps = load().unwrap();
        assert_eq!(apps.len(), 3);
        assert_eq!(apps[0].slug, "screencapt");
        assert_eq!(apps[2].repo, "DjoAHP/tone-lab-electron");
    }

    #[test]
    fn builds_display_name() {
        assert_eq!(sample().display_name(), "ScreenCapt");
    }

    #[test]
    fn rejects_duplicate_slugs() {
        let apps = vec![sample(), sample()];
        assert!(matches!(validate(&apps), Err(AppError::ManifestInvalid(_))));
    }

    #[test]
    fn rejects_empty_patterns() {
        let mut app = sample();
        app.asset_patterns = vec![];
        assert!(matches!(
            validate(&[app]),
            Err(AppError::ManifestInvalid(_))
        ));
    }
}
```

- [ ] **Step 2: Écrire `settings.rs` avec tests**

```rust
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::Manager;

use crate::error::AppError;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub download_dir: PathBuf,
}

impl Settings {
    pub fn default_for(app: &tauri::AppHandle) -> Result<Self, AppError> {
        // `local_data_dir` (et non `data_dir`, qui pointe vers Roaming) :
        // le dossier de téléchargement doit vivre sous `AppData\Local`.
        let base = app
            .path()
            .local_data_dir()
            .map_err(|error| AppError::Unexpected(error.to_string()))?;
        Ok(Self {
            download_dir: base.join("AHP").join("Launcher").join("downloads"),
        })
    }
}

fn config_dir(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|error| AppError::Unexpected(error.to_string()))?;
    std::fs::create_dir_all(&dir).map_err(|error| AppError::Unexpected(error.to_string()))?;
    Ok(dir)
}

pub fn load_or_init(app: &tauri::AppHandle) -> Result<Settings, AppError> {
    let file = config_dir(app)?.join("settings.json");
    let settings = match std::fs::read_to_string(&file) {
        Ok(raw) => serde_json::from_str::<Settings>(&raw).unwrap_or(Settings::default_for(app)?),
        Err(_) => Settings::default_for(app)?,
    };
    let _ = std::fs::create_dir_all(&settings.download_dir);
    write_json(&file, &settings)?;
    Ok(settings)
}

pub fn save(app: &tauri::AppHandle, settings: &Settings) -> Result<(), AppError> {
    write_json(&config_dir(app)?.join("settings.json"), settings)
}

pub fn read_json<T: serde::de::DeserializeOwned>(
    app: &tauri::AppHandle,
    file_name: &str,
) -> Option<T> {
    let raw = std::fs::read_to_string(config_dir(app).ok()?.join(file_name)).ok()?;
    serde_json::from_str(&raw).ok()
}

pub fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), AppError> {
    let raw = serde_json::to_string_pretty(value)
        .map_err(|error| AppError::Unexpected(error.to_string()))?;
    std::fs::write(path, raw).map_err(|_| AppError::SettingsInvalidDir)
}

pub fn cache_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    Ok(config_dir(app)?.join("cache.json"))
}

pub fn is_protected_root(dir: &Path) -> bool {
    let Some(text) = dir.to_str() else {
        return true;
    };
    let trimmed = text.trim_end_matches(['\\', '/']);
    if trimmed.len() <= 2 {
        return true;
    }
    if let Ok(home) = std::env::var("USERPROFILE") {
        if trimmed.eq_ignore_ascii_case(home.trim_end_matches(['\\', '/'])) {
            return true;
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protects_volume_roots() {
        assert!(is_protected_root(Path::new("C:\\")));
        assert!(is_protected_root(Path::new("C:/")));
        assert!(is_protected_root(Path::new("\\\\")));
        assert!(!is_protected_root(Path::new("C:\\AHP\\downloads")));
    }

    #[test]
    fn serializes_download_dir_as_string() {
        let settings = Settings {
            download_dir: PathBuf::from("C:\\AHP\\downloads"),
        };
        let value = serde_json::to_value(&settings).unwrap();
        assert_eq!(value["downloadDir"], "C:\\AHP\\downloads");
    }
}
```

- [ ] **Step 3: Déclarer les modules**

`src-tauri/src/lib.rs` :

```rust
mod asset;
mod error;
mod manifest;
mod settings;
mod version;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
```

- [ ] **Step 4: Vérifier sous Windows**

```powershell
cd src-tauri
cargo test
```

Expected: 16 tests PASS (10 des tasks précédentes + 6 nouveaux).

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src
git commit -m "feat(rust): chargement et validation du manifeste, persistance des paramètres"
```

## Task 12: Détection registre et résolution d'exécutable (Rust)

**Files:**
- Create: `src-tauri/src/registry.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Écrire `registry.rs` avec tests**

```rust
use std::path::{Path, PathBuf};

use semver::Version;

use crate::manifest::AppConfig;
use crate::version;

#[derive(Debug, Clone)]
pub struct InstalledApp {
    pub version: Option<Version>,
    pub display_icon: Option<PathBuf>,
    pub install_location: Option<PathBuf>,
}

/// 2 = correspondance exacte, 1 = préfixe, 0 = aucune.
pub fn matches_display_name(display: &str, wanted: &str) -> u8 {
    let display = display.trim();
    let wanted = wanted.trim();
    if display.eq_ignore_ascii_case(wanted) {
        2
    } else if display.to_lowercase().starts_with(&wanted.to_lowercase()) {
        1
    } else {
        0
    }
}

#[cfg(windows)]
const UNINSTALL_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";

#[cfg(windows)]
pub fn find_installed(wanted: &str) -> Option<InstalledApp> {
    use winreg::enums::{
        HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WOW64_32KEY, KEY_WOW64_64KEY,
    };
    use winreg::RegKey;

    let mut best: Option<(u8, Version, InstalledApp)> = None;
    let roots = [
        (HKEY_CURRENT_USER, KEY_WOW64_64KEY),
        (HKEY_CURRENT_USER, KEY_WOW64_32KEY),
        (HKEY_LOCAL_MACHINE, KEY_WOW64_64KEY),
        (HKEY_LOCAL_MACHINE, KEY_WOW64_32KEY),
    ];

    for (hive, view) in roots {
        let Ok(root) = RegKey::predef(hive).open_subkey_with_flags(UNINSTALL_KEY, KEY_READ | view)
        else {
            continue;
        };
        for key_name in root.enum_keys().flatten() {
            let Ok(entry) = root.open_subkey_with_flags(&key_name, KEY_READ | view) else {
                continue;
            };
            let Ok(display_name) = entry.get_value::<String, _>("DisplayName") else {
                continue;
            };
            let score = matches_display_name(&display_name, wanted);
            if score == 0 {
                continue;
            }
            let raw_version = entry
                .get_value::<String, _>("DisplayVersion")
                .unwrap_or_default();
            let Some(parsed) = version::normalize(&raw_version) else {
                continue;
            };
            let candidate = InstalledApp {
                version: Some(parsed.clone()),
                display_icon: entry
                    .get_value::<String, _>("DisplayIcon")
                    .ok()
                    .map(PathBuf::from),
                install_location: entry
                    .get_value::<String, _>("InstallLocation")
                    .ok()
                    .filter(|value| !value.trim().is_empty())
                    .map(PathBuf::from),
            };
            let is_better = match &best {
                None => true,
                Some((best_score, best_version, _)) => {
                    score > *best_score || (score == *best_score && parsed > *best_version)
                }
            };
            if is_better {
                best = Some((score, parsed, candidate));
            }
        }
    }

    best.map(|(_, _, app)| app)
}

#[cfg(not(windows))]
pub fn find_installed(_wanted: &str) -> Option<InstalledApp> {
    None
}

/// Un exécutable Windows se reconnaît à son extension `.exe`. `DisplayIcon`
/// pointe fréquemment vers l'**icône** (`*.ico`) : c'est cette vérification qui
/// l'écarte, faute de quoi on tenterait d'« ouvrir » le `.ico` dans le shell.
fn is_executable(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.eq_ignore_ascii_case("exe"))
        .unwrap_or(false)
}

pub fn resolve_executable(app: &AppConfig, installed: &InstalledApp) -> Option<PathBuf> {
    if let Some(icon) = &installed.display_icon {
        let raw = icon.to_string_lossy();
        let first = raw.split(',').next().unwrap_or("").trim().trim_matches('"');
        let candidate = PathBuf::from(first);
        // `DisplayIcon` vaut souvent `...\app.ico` : on n'accepte que `.exe`.
        if candidate.is_file() && is_executable(&candidate) {
            return Some(candidate);
        }
    }

    if let Some(location) = &installed.install_location {
        let direct = location.join(&app.executable);
        if direct.is_file() {
            return Some(direct);
        }
        if let Ok(entries) = std::fs::read_dir(location) {
            let wanted = app.display_name().to_lowercase();
            let mut fallback: Option<PathBuf> = None;
            for entry in entries.flatten() {
                let path = entry.path();
                if !is_executable(&path) {
                    continue;
                }
                let name = path
                    .file_name()
                    .and_then(|value| value.to_str())
                    .unwrap_or("")
                    .to_lowercase();
                // Binaires de service : jamais l'application elle-même.
                if name == "update.exe" || name.starts_with("unins") || name.contains("uninstall")
                {
                    continue;
                }
                // Priorité à l'exécutable nommé d'après l'app : certains
                // installeurs (Electron/Squirrel, ex. ToneLab) y insèrent la
                // version — `ToneLab-v2.9.14.exe` — donc un nom fixe ne suffit pas.
                if !wanted.is_empty() && name.starts_with(&wanted) {
                    return Some(path);
                }
                if fallback.is_none() {
                    fallback = Some(path);
                }
            }
            if let Some(path) = fallback {
                return Some(path);
            }
        }
    }

    for variable in ["ProgramFiles", "ProgramFiles(x86)"] {
        if let Ok(base) = std::env::var(variable) {
            let candidate = PathBuf::from(base)
                .join(app.display_name())
                .join(&app.executable);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::manifest::DetectConfig;

    fn sample_app() -> AppConfig {
        AppConfig {
            slug: "screencapt".into(),
            name_prefix: "Screen".into(),
            name_suffix: "Capt".into(),
            description: "Capture".into(),
            repo: "DjoAHP/ScreenCapt".into(),
            asset_patterns: vec!["*.msi".into()],
            detect: DetectConfig {
                display_name: "ScreenCapt".into(),
            },
            executable: "ScreenCapt.exe".into(),
        }
    }

    #[test]
    fn matches_exact_before_prefix() {
        assert_eq!(matches_display_name("ScreenCapt", "ScreenCapt"), 2);
        assert_eq!(matches_display_name("  screencapt  ", "ScreenCapt"), 2);
        assert_eq!(matches_display_name("ScreenCapt 0.2.1", "ScreenCapt"), 1);
        assert_eq!(matches_display_name("VaultDev", "ScreenCapt"), 0);
    }

    #[test]
    fn ignores_non_executable_display_icon() {
        // Reproduit le bug réel : un installeur (Electron/NSIS, comme ToneLab)
        // enregistre un `DisplayIcon` en `.ico`. Ce fichier ne doit JAMAIS être
        // lancé ; l'exécutable se trouve via `InstallLocation`.
        let dir = std::env::temp_dir().join("ahp-launcher-ico-regression");
        std::fs::create_dir_all(&dir).unwrap();
        let icon = dir.join("ToneLab.ico");
        std::fs::write(&icon, b"icone").unwrap();
        let exe = dir.join("ScreenCapt.exe");
        std::fs::write(&exe, b"stub").unwrap();

        let installed = InstalledApp {
            version: None,
            display_icon: Some(PathBuf::from(format!("{},0", icon.display()))),
            install_location: Some(dir.clone()),
        };

        // Sans la garde `.exe`, ceci renverrait `ToneLab.ico` → boîte de
        // dialogue Windows « Ouvrir avec… ».
        assert_eq!(resolve_executable(&sample_app(), &installed), Some(exe));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn prefers_named_executable_and_skips_updaters() {
        // Installeur type Electron/Squirrel : l'exécutable porte la version
        // (`ScreenCapt-v9.9.9.exe`) et le dossier contient aussi `Update.exe`
        // et le désinstalleur. Le scan doit choisir l'application, pas un
        // binaire de service — et ce quel que soit l'ordre du dossier.
        let dir = std::env::temp_dir().join("ahp-launcher-named-exe");
        std::fs::create_dir_all(&dir).unwrap();
        for name in [
            "Update.exe",
            "Uninstall ScreenCapt.exe",
            "ScreenCapt-v9.9.9.exe",
            "unins000.exe",
        ] {
            std::fs::write(dir.join(name), b"stub").unwrap();
        }

        let installed = InstalledApp {
            version: None,
            display_icon: None,
            install_location: Some(dir.clone()),
        };

        assert_eq!(
            resolve_executable(&sample_app(), &installed),
            Some(dir.join("ScreenCapt-v9.9.9.exe"))
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolves_from_install_location() {
        let dir = std::env::temp_dir().join("ahp-launcher-resolve-test");
        std::fs::create_dir_all(&dir).unwrap();
        let executable = dir.join("ScreenCapt.exe");
        std::fs::write(&executable, b"stub").unwrap();

        let installed = InstalledApp {
            version: None,
            display_icon: None,
            install_location: Some(dir.clone()),
        };

        assert_eq!(resolve_executable(&sample_app(), &installed), Some(executable));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn returns_none_without_candidate() {
        // Nom volontairement absent du disque : la recherche de repli sonde
        // `%ProgramFiles%\<nom>\<exe>`, qui existe pour une vraie app installée.
        let app = AppConfig {
            slug: "absent".into(),
            name_prefix: "Introuvable".into(),
            name_suffix: "Zzz".into(),
            description: "Absent".into(),
            repo: "DjoAHP/Absent".into(),
            asset_patterns: vec!["*.msi".into()],
            detect: DetectConfig {
                display_name: "IntrouvableZzz".into(),
            },
            executable: "IntrouvableZzz.exe".into(),
        };
        let installed = InstalledApp {
            version: None,
            display_icon: Some(PathBuf::from("C:\\absent\\app.exe,0")),
            install_location: None,
        };
        assert_eq!(resolve_executable(&app, &installed), None);
    }
}
```

- [ ] **Step 2: Déclarer le module**

Ajouter `mod registry;` dans `src-tauri/src/lib.rs` (ordre alphabétique).

- [ ] **Step 3: Vérifier sous Windows**

```powershell
cd src-tauri
cargo test registry
```

Expected: 3 tests PASS.

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src
git commit -m "feat(rust): détection registre Windows et résolution de l'exécutable"
```

---

## Task 13: Client GitHub, cache et sélection d'asset (Rust)

**Files:**
- Create: `src-tauri/src/github.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Écrire `github.rs` avec tests**

```rust
use std::time::Duration;

use chrono::{DateTime, Local, Utc};
use serde::{Deserialize, Serialize};

use crate::asset::{self, PickError};
use crate::error::AppError;
use crate::manifest::AppConfig;
use crate::version;

const CACHE_TTL_SECONDS: i64 = 900;

#[derive(Debug, Deserialize)]
pub struct GhAsset {
    pub name: String,
    pub browser_download_url: String,
    pub size: u64,
    pub digest: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct GhRelease {
    pub tag_name: String,
    pub html_url: String,
    pub assets: Vec<GhAsset>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CachedApp {
    pub repo: String,
    pub tag: String,
    pub version: String,
    pub asset_name: String,
    pub asset_url: String,
    pub asset_size: u64,
    pub asset_digest: Option<String>,
    pub repo_url: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cache {
    pub checked_at: Option<String>,
    #[serde(default)]
    pub apps: Vec<CachedApp>,
}

impl Cache {
    pub fn is_fresh(&self) -> bool {
        self.checked_at
            .as_deref()
            .and_then(|raw| DateTime::parse_from_rfc3339(raw).ok())
            .map(|moment| {
                Utc::now()
                    .signed_duration_since(moment.with_timezone(&Utc))
                    .num_seconds()
                    < CACHE_TTL_SECONDS
            })
            .unwrap_or(false)
    }
}

#[derive(Debug, Clone)]
pub struct ReleaseInfo {
    pub version: String,
    pub tag: String,
    pub asset_name: String,
    pub asset_url: String,
    pub asset_size: u64,
    pub digest: Option<String>,
    pub repo_url: String,
}

#[derive(Debug, Default)]
pub struct FetchOutcome {
    pub apps: Vec<CachedApp>,
    pub warnings: Vec<String>,
}

pub async fn fetch_all(
    client: &reqwest::Client,
    apps: &[AppConfig],
    user_agent: &str,
) -> FetchOutcome {
    let mut outcome = FetchOutcome::default();
    for app in apps {
        match fetch_release(client, app, user_agent).await {
            Ok(release) => outcome.apps.push(CachedApp {
                repo: app.repo.clone(),
                tag: release.tag,
                version: release.version,
                asset_name: release.asset_name,
                asset_url: release.asset_url,
                asset_size: release.asset_size,
                asset_digest: release.digest,
                repo_url: release.repo_url,
            }),
            Err(error) => outcome.warnings.push(error.to_string()),
        }
    }
    outcome
}

pub async fn fetch_release(
    client: &reqwest::Client,
    app: &AppConfig,
    user_agent: &str,
) -> Result<ReleaseInfo, AppError> {
    let url = format!("https://api.github.com/repos/{}/releases/latest", app.repo);
    let response = client
        .get(url)
        .header("User-Agent", user_agent)
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .timeout(Duration::from_secs(10))
        .send()
        .await
        .map_err(|_| AppError::GhUnreachable)?;

    let status = response.status();
    if status == reqwest::StatusCode::NOT_FOUND {
        return Err(AppError::GhNoRelease(app.display_name()));
    }
    if status == reqwest::StatusCode::FORBIDDEN || status == reqwest::StatusCode::TOO_MANY_REQUESTS {
        let reset = response
            .headers()
            .get("x-ratelimit-reset")
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.parse::<i64>().ok());
        return Err(AppError::GhRateLimit(reset_label(reset)));
    }
    if !status.is_success() {
        return Err(AppError::GhUnreachable);
    }

    let release: GhRelease = response.json().await.map_err(|_| AppError::GhUnreachable)?;
    let normalized =
        version::normalize(&release.tag_name).ok_or_else(|| AppError::GhNoRelease(app.display_name()))?;

    let names: Vec<String> = release.assets.iter().map(|asset| asset.name.clone()).collect();
    let chosen_name = asset::pick(&names, &app.asset_patterns).map_err(|error| match error {
        PickError::NotFound => AppError::AssetNotFound(release.tag_name.clone()),
        PickError::Ambiguous(pattern) => AppError::AssetAmbiguous(pattern),
        PickError::InvalidPattern(pattern) => {
            AppError::ManifestInvalid(format!("motif invalide : {pattern}"))
        }
    })?;

    let chosen = release
        .assets
        .iter()
        .find(|asset| asset.name == chosen_name)
        .ok_or_else(|| AppError::AssetNotFound(release.tag_name.clone()))?;

    Ok(ReleaseInfo {
        version: normalized.to_string(),
        tag: release.tag_name,
        asset_name: chosen.name.clone(),
        asset_url: chosen.browser_download_url.clone(),
        asset_size: chosen.size,
        digest: chosen.digest.clone(),
        repo_url: release.html_url,
    })
}

fn reset_label(epoch: Option<i64>) -> String {
    epoch
        .and_then(|seconds| DateTime::<Utc>::from_timestamp(seconds, 0))
        .map(|moment| format!("à {}", moment.with_timezone(&Local).format("%H:%M")))
        .unwrap_or_else(|| "plus tard".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cache_is_fresh_when_recent() {
        let cache = Cache {
            checked_at: Some(Utc::now().to_rfc3339()),
            apps: vec![],
        };
        assert!(cache.is_fresh());
    }

    #[test]
    fn cache_is_stale_when_old_or_missing() {
        let old = Cache {
            checked_at: Some("2020-01-01T00:00:00Z".into()),
            apps: vec![],
        };
        assert!(!old.is_fresh());
        assert!(!Cache::default().is_fresh());
    }

    #[test]
    fn deserializes_release_fixture() {
        let raw = r#"{
            "tag_name": "v1.2.0",
            "html_url": "https://github.com/DjoAHP/VaultDev/releases/tag/v1.2.0",
            "assets": [
                {"name": "VaultDev_1.2.0_x64_en-US.msi", "browser_download_url": "https://example/msi", "size": 10, "digest": "sha256:abc"},
                {"name": "VaultDev_1.2.0_x64-setup.exe", "browser_download_url": "https://example/exe", "size": 20, "digest": null}
            ]
        }"#;
        let release: GhRelease = serde_json::from_str(raw).unwrap();
        assert_eq!(release.tag_name, "v1.2.0");
        assert_eq!(release.assets.len(), 2);
        let names: Vec<String> = release.assets.iter().map(|asset| asset.name.clone()).collect();
        let chosen = asset::pick(&names, &["*_x64-setup.exe".to_string()]).unwrap();
        assert_eq!(chosen, "VaultDev_1.2.0_x64-setup.exe");
    }

    #[test]
    fn formats_rate_limit_label() {
        assert_eq!(reset_label(Some(1_800_000_000)), "à 23:33");
        assert_eq!(reset_label(None), "plus tard");
    }
}
```

**Attention :** l'assertion de `formats_rate_limit_label` dépend du fuseau horaire. La remplacer par une vérification non horaire :

```rust
    #[test]
    fn formats_rate_limit_label() {
        assert!(reset_label(Some(1_800_000_000)).starts_with("à "));
        assert_eq!(reset_label(None), "plus tard");
    }
```

- [ ] **Step 2: Déclarer le module**

Ajouter `mod github;` dans `src-tauri/src/lib.rs`.

- [ ] **Step 3: Vérifier sous Windows**

```powershell
cd src-tauri
cargo test github
```

Expected: 4 tests PASS.

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src
git commit -m "feat(rust): client GitHub, cache 15 minutes et résolution d'asset"
```

---

## Task 14: Téléchargement vérifié et exécution d'installeur (Rust)

**Files:**
- Create: `src-tauri/src/installer.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Écrire `installer.rs` avec tests**

```rust
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use futures_util::StreamExt;
use sha2::{Digest, Sha256};
use tokio::io::AsyncWriteExt;

use crate::error::AppError;

fn part_path(destination: &Path) -> PathBuf {
    let mut raw: OsString = destination.as_os_str().to_os_string();
    raw.push(".part");
    PathBuf::from(raw)
}

pub async fn download<F>(
    client: &reqwest::Client,
    url: &str,
    destination: &Path,
    expected_size: u64,
    expected_digest: Option<&str>,
    mut on_progress: F,
) -> Result<PathBuf, AppError>
where
    F: FnMut(u64, u64) + Send,
{
    let temporary = part_path(destination);
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|error| AppError::DownloadFailed(error.to_string()))?;

    if !response.status().is_success() {
        return Err(AppError::DownloadFailed(format!(
            "HTTP {}",
            response.status()
        )));
    }

    let total = if expected_size > 0 {
        expected_size
    } else {
        response.content_length().unwrap_or(0)
    };

    let mut file = tokio::fs::File::create(&temporary)
        .await
        .map_err(|error| AppError::DownloadFailed(error.to_string()))?;
    let mut hasher = Sha256::new();
    let mut downloaded: u64 = 0;
    let mut stream = response.bytes_stream();

    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|error| AppError::DownloadFailed(error.to_string()))?;
        hasher.update(&chunk);
        file.write_all(&chunk)
            .await
            .map_err(|error| AppError::DownloadFailed(error.to_string()))?;
        downloaded += chunk.len() as u64;
        on_progress(downloaded, total);
    }

    file.flush()
        .await
        .map_err(|error| AppError::DownloadFailed(error.to_string()))?;
    drop(file);

    let actual = hex::encode(hasher.finalize());
    let expected = expected_digest
        .and_then(|digest| digest.strip_prefix("sha256:"))
        .unwrap_or("");

    if expected.is_empty() || !actual.eq_ignore_ascii_case(expected) {
        let _ = tokio::fs::remove_file(&temporary).await;
        return Err(AppError::HashMismatch);
    }

    if destination.exists() {
        let _ = tokio::fs::remove_file(destination).await;
    }
    tokio::fs::rename(&temporary, destination)
        .await
        .map_err(|error| AppError::DownloadFailed(error.to_string()))?;

    Ok(destination.to_path_buf())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RunOutcome {
    Success,
    RebootRequired,
    Cancelled,
}

pub fn run_installer(path: &Path) -> Result<RunOutcome, AppError> {
    let is_msi = path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.eq_ignore_ascii_case("msi"))
        .unwrap_or(false);

    let status = if is_msi {
        std::process::Command::new("msiexec")
            .arg("/i")
            .arg(path)
            .status()
    } else {
        std::process::Command::new(path).status()
    }
    .map_err(|error| AppError::DownloadFailed(error.to_string()))?;

    match status.code().unwrap_or(-1) {
        0 => Ok(RunOutcome::Success),
        3010 => Ok(RunOutcome::RebootRequired),
        1 | 1602 => Ok(RunOutcome::Cancelled),
        other => Err(AppError::InstallFailed(other)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn appends_part_suffix() {
        let path = PathBuf::from("C:\\AHP\\VaultDev_1.2.0_x64-setup.exe");
        assert_eq!(
            part_path(&path),
            PathBuf::from("C:\\AHP\\VaultDev_1.2.0_x64-setup.exe.part")
        );
    }
}
```

- [ ] **Step 2: Déclarer le module**

Ajouter `mod installer;` dans `src-tauri/src/lib.rs`.

- [ ] **Step 3: Vérifier sous Windows**

```powershell
cd src-tauri
cargo test installer
```

Expected: 1 test PASS.

- [ ] **Step 4: Commit**

```bash
git add src-tauri/src
git commit -m "feat(rust): téléchargement streamé avec SHA-256 et exécution d'installeur"
```

## Task 15: Commandes Tauri et câblage complet

**Files:**
- Create: `src-tauri/src/commands.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Écrire `commands.rs`**

```rust
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use chrono::Utc;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::asset;
use crate::error::AppError;
use crate::github::{self, Cache};
use crate::installer::{self, RunOutcome};
use crate::manifest::{self, AppConfig};
use crate::registry::{self, InstalledApp};
use crate::settings::{self, Settings};
use crate::version;

pub struct AppState {
    pub apps: Vec<AppConfig>,
    pub http: reqwest::Client,
    pub settings: Mutex<Settings>,
    pub cache: Mutex<Cache>,
    pub version: String,
}

impl AppState {
    pub fn new(app: &AppHandle) -> Result<Self, AppError> {
        let http = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .build()
            .map_err(|error| AppError::Unexpected(error.to_string()))?;
        Ok(Self {
            apps: manifest::load()?,
            http,
            settings: Mutex::new(settings::load_or_init(app)?),
            cache: Mutex::new(settings::read_json::<Cache>(app, "cache.json").unwrap_or_default()),
            version: env!("CARGO_PKG_VERSION").to_string(),
        })
    }
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Status {
    NotInstalled,
    Installed,
    UpdateAvailable,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub slug: String,
    pub name_prefix: String,
    pub name_suffix: String,
    pub description: String,
    pub repo_url: String,
    pub latest_version: Option<String>,
    pub installed_version: Option<String>,
    pub status: Status,
    pub executable_found: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub apps: Vec<AppInfo>,
    pub checked_at: Option<String>,
    pub from_cache: bool,
    pub warning: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct InstallProgress {
    pub slug: String,
    pub phase: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallOutcome {
    pub slug: String,
    pub installed_version: Option<String>,
    pub cancelled: bool,
}

fn lock_error<T>(_: T) -> AppError {
    AppError::Unexpected("état verrouillé".into())
}

fn emit_progress(
    app: &AppHandle,
    slug: &str,
    phase: &str,
    downloaded: u64,
    total: u64,
    percent: u8,
) {
    let _ = app.emit(
        "install://progress",
        InstallProgress {
            slug: slug.to_string(),
            phase: phase.to_string(),
            downloaded,
            total,
            percent,
        },
    );
}

async fn scan_installed(apps: &[AppConfig]) -> Result<Vec<(String, Option<InstalledApp>)>, AppError> {
    let configs = apps.to_vec();
    tokio::task::spawn_blocking(move || {
        configs
            .iter()
            .map(|config| {
                (
                    config.slug.clone(),
                    registry::find_installed(&config.detect.display_name),
                )
            })
            .collect()
    })
    .await
    .map_err(|error| AppError::Unexpected(error.to_string()))
}

async fn build_catalog(
    app: &AppHandle,
    state: &AppState,
    force: bool,
) -> Result<Catalog, AppError> {
    let cached = { state.cache.lock().map_err(lock_error)?.clone() };
    let mut entries = cached.apps.clone();
    let mut warnings: Vec<String> = Vec::new();
    let mut fetched = false;

    if force || !cached.is_fresh() {
        let outcome = github::fetch_all(&state.http, &state.apps, &state.version).await;
        for fresh in outcome.apps {
            entries.retain(|entry| entry.repo != fresh.repo);
            entries.push(fresh);
            fetched = true;
        }
        warnings = outcome.warnings;
    }

    if entries.is_empty() {
        return Err(AppError::GhUnreachable);
    }

    let checked_at = if fetched {
        let value = Some(Utc::now().to_rfc3339());
        let cache = Cache {
            checked_at: value.clone(),
            apps: entries.clone(),
        };
        if let Ok(path) = settings::cache_path(app) {
            let _ = settings::write_json(&path, &cache);
        }
        *state.cache.lock().map_err(lock_error)? = cache;
        value
    } else {
        cached.checked_at.clone()
    };

    let installed = scan_installed(&state.apps).await?;
    let mut apps = Vec::with_capacity(state.apps.len());

    for config in &state.apps {
        let entry = entries.iter().find(|entry| entry.repo == config.repo);
        let latest = entry.and_then(|entry| version::normalize(&entry.version));
        let installed_app = installed
            .iter()
            .find(|(slug, _)| slug == &config.slug)
            .and_then(|(_, installed)| installed.as_ref());
        let installed_version = installed_app.and_then(|installed| installed.version.clone());

        let status = if installed_version.is_none() {
            Status::NotInstalled
        } else if version::is_newer(installed_version.as_ref(), latest.as_ref()) {
            Status::UpdateAvailable
        } else {
            Status::Installed
        };

        let executable_found = installed_app
            .map(|installed| registry::resolve_executable(config, installed).is_some())
            .unwrap_or(false);

        apps.push(AppInfo {
            slug: config.slug.clone(),
            name_prefix: config.name_prefix.clone(),
            name_suffix: config.name_suffix.clone(),
            description: config.description.clone(),
            repo_url: entry
                .map(|entry| entry.repo_url.clone())
                .unwrap_or_else(|| format!("https://github.com/{}", config.repo)),
            latest_version: latest.map(|value| value.to_string()),
            installed_version: installed_version.map(|value| value.to_string()),
            status,
            executable_found,
        });
    }

    Ok(Catalog {
        apps,
        checked_at,
        from_cache: !fetched || !warnings.is_empty(),
        warning: if warnings.is_empty() {
            None
        } else {
            Some(warnings.join(" · "))
        },
    })
}

#[tauri::command]
pub async fn get_catalog(
    app: AppHandle,
    state: State<'_, AppState>,
    force: bool,
) -> Result<Catalog, AppError> {
    build_catalog(&app, &state, force).await
}

#[tauri::command]
pub async fn refresh_versions(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Catalog, AppError> {
    build_catalog(&app, &state, true).await
}

#[tauri::command]
pub async fn install_app(
    app: AppHandle,
    state: State<'_, AppState>,
    slug: String,
) -> Result<InstallOutcome, AppError> {
    let config = state
        .apps
        .iter()
        .find(|item| item.slug == slug)
        .cloned()
        .ok_or_else(|| AppError::ManifestInvalid(format!("logiciel inconnu : {slug}")))?;

    let release = github::fetch_release(&state.http, &config, &state.version).await?;
    let settings = { state.settings.lock().map_err(lock_error)?.clone() };
    std::fs::create_dir_all(&settings.download_dir).map_err(|_| AppError::SettingsInvalidDir)?;

    let filename = asset::safe_filename(&release.asset_name)
        .ok_or_else(|| AppError::DownloadFailed("nom de fichier invalide".into()))?;
    let destination = settings.download_dir.join(filename);

    emit_progress(&app, &slug, "downloading", 0, release.asset_size, 0);
    let mut last_emit = Instant::now() - Duration::from_millis(200);
    let progress_handle = app.clone();
    let progress_slug = slug.clone();
    let path = installer::download(
        &state.http,
        &release.asset_url,
        &destination,
        release.asset_size,
        release.digest.as_deref(),
        move |downloaded, total| {
            if last_emit.elapsed() >= Duration::from_millis(100) || downloaded >= total {
                last_emit = Instant::now();
                let percent = if total > 0 {
                    ((downloaded * 100) / total).min(100) as u8
                } else {
                    0
                };
                emit_progress(
                    &progress_handle,
                    &progress_slug,
                    "downloading",
                    downloaded,
                    total,
                    percent,
                );
            }
        },
    )
    .await?;

    emit_progress(&app, &slug, "verifying", release.asset_size, release.asset_size, 100);
    emit_progress(&app, &slug, "installing", release.asset_size, release.asset_size, 100);

    let window = app.get_webview_window("main");
    if let Some(handle) = &window {
        let _ = handle.minimize();
    }

    let install_path = path.clone();
    let outcome = tokio::task::spawn_blocking(move || installer::run_installer(&install_path))
        .await
        .map_err(|error| AppError::Unexpected(error.to_string()))??;

    if let Some(handle) = &window {
        let _ = handle.unminimize();
        let _ = handle.set_focus();
    }

    if outcome == RunOutcome::Cancelled {
        let _ = std::fs::remove_file(&path);
        return Ok(InstallOutcome {
            slug,
            installed_version: None,
            cancelled: true,
        });
    }

    let mut detected: Option<String> = None;
    for _ in 0..5 {
        let wanted = config.detect.display_name.clone();
        let found = tokio::task::spawn_blocking(move || registry::find_installed(&wanted))
            .await
            .map_err(|error| AppError::Unexpected(error.to_string()))?;
        if let Some(found) = found {
            detected = found.version.map(|value| value.to_string());
            break;
        }
        tokio::time::sleep(Duration::from_millis(1000)).await;
    }

    let _ = std::fs::remove_file(&path);
    let result = InstallOutcome {
        slug: slug.clone(),
        installed_version: detected,
        cancelled: false,
    };
    let _ = app.emit("install://done", &result);
    Ok(result)
}

#[tauri::command]
pub async fn launch_app(state: State<'_, AppState>, slug: String) -> Result<(), AppError> {
    let config = state
        .apps
        .iter()
        .find(|item| item.slug == slug)
        .cloned()
        .ok_or_else(|| AppError::ManifestInvalid(format!("logiciel inconnu : {slug}")))?;

    let wanted = config.detect.display_name.clone();
    let found = tokio::task::spawn_blocking(move || registry::find_installed(&wanted))
        .await
        .map_err(|error| AppError::Unexpected(error.to_string()))?;
    let installed = found.ok_or(AppError::DetectNotFound)?;
    let executable = registry::resolve_executable(&config, &installed).ok_or(AppError::ExeNotFound)?;

    open::that(&executable).map_err(|_| AppError::LaunchFailed(config.display_name()))
}

#[tauri::command]
pub fn open_repo(state: State<'_, AppState>, slug: String) -> Result<(), AppError> {
    let config = state
        .apps
        .iter()
        .find(|item| item.slug == slug)
        .ok_or_else(|| AppError::ManifestInvalid(format!("logiciel inconnu : {slug}")))?;

    let url = format!("https://github.com/{}", config.repo);
    open::that(url).map_err(|_| AppError::LaunchFailed(config.display_name()))
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<Settings, AppError> {
    Ok(state.settings.lock().map_err(lock_error)?.clone())
}

#[tauri::command]
pub async fn pick_download_dir(app: AppHandle) -> Result<Option<String>, AppError> {
    use tauri_plugin_dialog::DialogExt;

    let (sender, receiver) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |folder| {
        let picked = folder
            .and_then(|file_path| file_path.into_path().ok())
            .map(|path| path.to_string_lossy().to_string());
        let _ = sender.send(picked);
    });
    receiver
        .await
        .map_err(|error| AppError::Unexpected(error.to_string()))
}

#[tauri::command]
pub fn set_download_dir(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<Settings, AppError> {
    let directory = PathBuf::from(&path);
    if !directory.is_dir() {
        return Err(AppError::SettingsInvalidDir);
    }
    let probe = directory.join(".ahp-write-test");
    std::fs::write(&probe, b"ok").map_err(|_| AppError::SettingsInvalidDir)?;
    let _ = std::fs::remove_file(&probe);

    let settings = Settings {
        download_dir: directory,
    };
    settings::save(&app, &settings)?;
    *state.settings.lock().map_err(lock_error)? = settings.clone();
    Ok(settings)
}

#[tauri::command]
pub fn open_download_dir(state: State<'_, AppState>) -> Result<(), AppError> {
    let directory = state.settings.lock().map_err(lock_error)?.download_dir.clone();
    open::that(directory).map_err(|error| AppError::Unexpected(error.to_string()))
}

#[tauri::command]
pub fn clear_downloads(state: State<'_, AppState>) -> Result<(), AppError> {
    let directory = state.settings.lock().map_err(lock_error)?.download_dir.clone();
    if settings::is_protected_root(&directory) {
        return Err(AppError::SettingsInvalidDir);
    }
    let entries =
        std::fs::read_dir(&directory).map_err(|_| AppError::SettingsInvalidDir)?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let _ = std::fs::remove_dir_all(&path);
        } else {
            let _ = std::fs::remove_file(&path);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn get_launcher_version(state: State<'_, AppState>) -> Result<String, AppError> {
    Ok(state.version.clone())
}
```

- [ ] **Step 2: Écrire le `lib.rs` final**

```rust
mod asset;
mod commands;
mod error;
mod github;
mod installer;
mod manifest;
mod registry;
mod settings;
mod version;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let state = commands::AppState::new(app.handle())?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_catalog,
            commands::refresh_versions,
            commands::install_app,
            commands::launch_app,
            commands::open_repo,
            commands::get_settings,
            commands::pick_download_dir,
            commands::set_download_dir,
            commands::open_download_dir,
            commands::clear_downloads,
            commands::get_launcher_version,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
```

- [ ] **Step 3: Vérifier sous Windows**

```powershell
cd src-tauri
cargo test
cargo build
```

Expected: 21 tests PASS, build sans erreur.

- [ ] **Step 4: Lancer l'application réelle**

```powershell
cd C:\dev\12_AHP-Launcher\AHP-Launcher_app
npm run tauri dev
```

Vérifier manuellement :

1. Les trois cartes affichent les dernières versions GitHub réelles.
2. Le bouton engrenage ouvre le panneau, Échap le ferme.
3. Sur VaultDev, cliquer `Télécharger` : la fenêtre se réduit, l'installeur apparaît, la fenêtre revient, le bouton devient `Lancer`.
4. Clic sur l'icône GitHub de ScreenCapt : le navigateur ouvre `https://github.com/DjoAHP/ScreenCapt`.
5. Fermer et relancer : VaultDev reste `Lancer` (lecture registre).
6. Couper le Wi-Fi puis relancer : bannière d'erreur, cartes utilisables avec le cache.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src
git commit -m "feat(rust): commandes Tauri, catalogue, installation et paramètres"
```

---

## Task 16: Vérification visuelle automatisée (WSL)

**Files:**
- Create: `scripts/screenshots.mjs`

- [ ] **Step 1: Installer Playwright**

```bash
npm install -D playwright
npx playwright install chromium
```

- [ ] **Step 2: Écrire le script**

`scripts/screenshots.mjs` :

```js
import { chromium } from "playwright";

const VIEWPORTS = [
  ["wide", 1920, 975],
  ["default", 1280, 800],
  ["narrow", 760, 600],
];

const browser = await chromium.launch();

for (const [name, width, height] of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "ahp-launcher:installed",
      JSON.stringify({ vaultdev: "1.2.0", tonelab: "2.9.0" }),
    );
  });
  await page.goto("http://localhost:1420", { waitUntil: "networkidle" });
  await page.screenshot({ path: `/tmp/opencode/ahp-${name}.png` });
  await page.close();
}

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto("http://localhost:1420", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Ouvrir les paramètres" }).click();
await page.screenshot({ path: "/tmp/opencode/ahp-settings.png" });
await page.close();

await browser.close();
console.log("Captures écrites dans /tmp/opencode");
```

- [ ] **Step 3: Lancer le serveur et les captures**

```bash
npm run dev &
sleep 3
node scripts/screenshots.mjs
```

Expected: quatre fichiers `ahp-wide.png`, `ahp-default.png`, `ahp-narrow.png`, `ahp-settings.png`.

- [ ] **Step 4: Comparer au design**

Lire `ahp-wide.png` et `design/launcher.png`. Vérifier :

1. Barre de titre 60 px, logo 37 px, « AHP » aligné, engrenage entre deux traits, contrôles à droite.
2. Cartes alignées à 64 px des bords, gap 32 px, hauteur 360 px.
3. Version en accent en haut à gauche, nom coupé avec suffixe accentué.
4. Bouton pleine largeur, bordure 2 px, sans rayon, libellé monospace.
5. Icône GitHub alignée à droite du bouton.

Vérifier `ahp-narrow.png` : une colonne, aucun débordement horizontal, bouton toujours lisible.
Vérifier `ahp-settings.png` : tiroir 420 px, voile, fermeture.

**Note :** Bahnschrift est absente sous Linux ; le rendu des glyphes diffère, mais les métriques (positions, tailles, couleurs) restent vérifiables. Confirmer avec `fc-list | grep -i bahnschrift` (aucun résultat attendu).

- [ ] **Step 5: Commit**

```bash
git add scripts/screenshots.mjs package.json package-lock.json
git commit -m "test: captures Playwright pour la vérification visuelle"
```

---

## Task 17: Documentation et validation finale

**Files:**
- Create: `README.md`
- Modify: `docs/superpowers/specs/2026-12-06-ahp-launcher-design.md` (si les écarts constatés doivent être documentés)

- [ ] **Step 1: Écrire le README**

`README.md` :

```markdown
# AHP Launcher

Lanceur Windows des applications AHP : ScreenCapt, VaultDev et ToneLab.

## Stack

- Tauri 2 (Rust) + React 19 + TypeScript + Tailwind CSS 4
- Téléchargement GitHub Releases, vérification SHA-256, installation et détection registre

## Développement

```bash
npm install
npm run dev        # interface seule (mode mock) : http://localhost:1420
npm run tauri dev  # application complète (Windows)
```

## Vérifications

```bash
npm run typecheck
npm test
npm run build
npm run tauri build   # Windows, génère l'installeur NSIS
```

## Règles d'architecture

- Le frontend ne fait aucun appel réseau et n'exécute rien : tout passe par des commandes Tauri typées.
- Le catalogue vit dans `src-tauri/resources/apps.json` (embarqué à la compilation).
- Aucun secret, aucune permission `shell`/`fs`/`opener`/`dialog` côté webview.
- Les seuls exécutables lancés sont ceux téléchargés par le launcher, dans le dossier configuré, avec empreinte validée.

## Environnement

Le code s'édite sous WSL ; **Tauri et Rust se compilent sous Windows** (`C:\dev\12_AHP-Launcher\AHP-Launcher_app`).
Après un `npm install` en WSL, supprimer `node_modules` puis réinstaller sous PowerShell avant `npm run tauri dev`.
```

- [ ] **Step 2: Vérification finale complète**

WSL :

```bash
npm run typecheck
npm test
npm run build
```

Expected: typecheck OK, tous les tests PASS, build réussi.

Windows :

```powershell
Remove-Item -Recurse -Force node_modules, package-lock.json -ErrorAction SilentlyContinue
npm install
npx tauri build
```

Expected: installeur `src-tauri/target/release/bundle/nsis/AHP Launcher_0.1.0_x64-setup.exe`.

- [ ] **Step 3: Repasser les critères d'acceptation**

Cocher un par un les 9 critères de la section 12.4 de la spec. Tout critère non coché devient une tâche de correction avant commit final.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: README, commandes de build et règles d'architecture"
```

---

## Auto-relecture du plan

**Couverture de la spec :**

| Section de la spec | Tâche |
|---|---|
| §3 décisions techniques | 1, 9 |
| §4 design system | 1, 2, 4, 5 |
| §4.4 fenêtre Tauri | 9 |
| §5 composants et états | 4, 5, 7, 8 |
| §6 manifeste | 3, 11 |
| §7 modules Rust | 10–15 |
| §8 contrat IPC | 3, 15 |
| §9 flux | 13, 14, 15 |
| §10 sécurité | 9, 15 |
| §11 erreurs | 10 |
| §12 tests et critères | toutes + 16, 17 |
| §13 build | 1, 9, 17 |

**Écarts assumés par rapport à la spec, déjà reportés dans le document de spec :**

1. `Catalog` gagne un champ `warning: string | null` (§8).
2. Le manifeste est embarqué par `include_str!` et non par `bundle.resources` (§6) : même résultat, zéro résolution de chemin au runtime.
3. `settings::default_for` utilise `app.path().local_data_dir()` et non `data_local_dir()` (T11) : Tauri 2.13 n'expose pas ce dernier nom. Attention, la suggestion du compilateur (`data_dir()`) est **trompeuse** — elle pointe vers `AppData\Roaming` ; il faut `local_data_dir()` (`AppData\Local`).
4. Test `asset::reports_ambiguous_pattern` (T10) : le motif `*.exe` ne correspondait qu'à un seul fichier de la fixture (donc `Ok`, pas `Ambiguous`). Remplacé par `VaultDev*`, qui en correspond trois.
5. Test `registry::returns_none_without_candidate` (T12) : non hermétique — le repli `%ProgramFiles%\<Nom>\<exe>` renvoyait un vrai ScreenCapt installé sur la machine. Le test construit désormais un `AppConfig` au nom absent du disque.
6. `commands::build_catalog` (T15) utilise `version::is_newer` au lieu d'une comparaison en ligne, ce qui supprime l'avertissement `dead_code` (la fonction et son test existaient déjà pour cet usage).
7. **Itération design (post-build)** : après la validation Windows, l'UI a été retouchée sans toucher à l'architecture — échelle ≈ 0,75, grille 4 colonnes ≥ 1100 px, mot-symbole « AHP » en Syne 700 embarquée, puis réduction de la barre de titre de 48 → 38 px. Les blocs de code front de ce plan (`T5`, `T6`…) reflètent la **version initiale** ; la **source de vérité des valeurs design est §4 de la spec** (`docs/superpowers/specs/2026-12-06-ahp-launcher-design.md`). Les tests front, eux, sont comportementaux (rôles/états), donc indépendants des pixels et toujours verts.

**Cohérence des noms :** `get_catalog`, `refresh_versions`, `install_app`, `launch_app`, `open_repo`, `get_settings`, `pick_download_dir`, `set_download_dir`, `open_download_dir`, `clear_downloads`, `get_launcher_version` sont identiques dans la spec, le service TypeScript et `commands.rs`. Les payloads utilisent `camelCase` côté Rust via `serde(rename_all = "camelCase")`.

---

## Passation

Plan complet : `docs/superpowers/plans/2026-12-06-ahp-launcher.md` (17 tâches, TDD, code complet).
Spec de référence : `docs/superpowers/specs/2026-12-06-ahp-launcher-design.md`.

**Découpage d'exécution recommandé**

| Bloc | Tâches | Environnement | Vérification |
|---|---|---|---|
| Front | 1–8 | WSL | `npm run typecheck`, `npm test`, `npm run build` |
| Rust | 9–15 | Windows | `cargo test`, `cargo build`, `npm run tauri dev` |
| Validation | 16–17 | WSL + Windows | captures Playwright, `npx tauri build` |

**Point de rupture connu :** les tâches 1–8 s'exécutent et se vérifient intégralement en WSL. Les tâches 9–15 ne peuvent être ni compilées ni testées en WSL (pas de toolchain Rust, cibles Windows) : elles s'écrivent en WSL mais se valident obligatoirement sous PowerShell dans `C:\dev\12_AHP-Launcher\AHP-Launcher_app`. Avant ce passage, supprimer `node_modules` et `package-lock.json` puis réinstaller sous Windows.
