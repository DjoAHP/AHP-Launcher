# AHP Launcher — Spécification de conception

- **Date** : 2026-12-06
- **Statut** : validé par l'utilisateur (design), en attente de relecture de la spec
- **Périmètre** : première itération fonctionnelle (UI fidèle + téléchargement, installation, lancement réels)
- **Cible** : Windows 10/11 x64 uniquement

---

## 1. Contexte et objectif

AHP Launcher est une application de bureau Windows qui centralise le téléchargement, l'installation et le lancement des logiciels maison :

| Slug | Nom affiché | Dépôt | Dernière release au moment de la spec |
|---|---|---|---|
| `screencapt` | ScreenCapt | `DjoAHP/ScreenCapt` | v0.2.1 |
| `vaultdev` | VaultDev | `DjoAHP/VaultDev` | v1.2.0 |
| `tonelab` | ToneLab | `DjoAHP/tone-lab-electron` | v2.9.14 |
| `logassist` | LogAssist | `DjoAHP/LogAssist` | v3.5.2 |

Depuis le 2026-12-27, le launcher présente aussi une catégorie **Applications Web** :
des applications web / PWA ouvertes dans le navigateur par défaut, sans
téléchargement, installation ni lancement d'exécutable.

| Slug | Nom affiché | URL | Dépôt |
|---|---|---|---|
| `onstage` | OnStage | `https://onstage-ahp.netlify.app/` | `DjoAHP/OnStage` |
| `pdftoimage` | PdfToImage | `https://pdftoimages.netlify.app/` | `DjoAHP/pdf-to-images-app` |
| `setlab` | SetLab | `https://setlab-saas.netlify.app/app` | `DjoAHP/setlab-saas` |

Le catalogue est fixé par un manifeste embarqué. Les versions affichées proviennent de l'API GitHub, les versions installées du registre Windows.

### Objectifs

1. Reproduire fidèlement le design fourni (`design/launcher.png`, `design/carte.png`).
2. Télécharger le bon installeur Windows de chaque release GitHub, vérifier son intégrité, l'exécuter, détecter l'installation.
3. Permettre de lancer une application installée et de signaler une mise à jour disponible.
4. Rester sobre : aucune dépendance superflue, aucun accès système exposé au webview.

### Non-objectifs (itération 1)

- Support macOS / Linux.
- Catalogue dynamique (ajout d'un logiciel sans rebuild).
- Auto-update du launcher lui-même.
- Comptes utilisateurs, télémétrie, thème clair.
- Signature de code des installeurs.
- Mode portable.

---

## 2. Sources de vérité

| Sujet | Source | Règle |
|---|---|---|
| Couleurs, typographie | Consigne « Style global » de l'utilisateur | **Prioritaire** sur le mockup en cas de conflit |
| Géométrie, proportions | `design/launcher.png`, `design/carte.png` | Mesurée, voir §4 |
| Logos | `design/logos/*.svg` | Copiés dans `src/assets/logos/` |
| Catalogue | `src-tauri/resources/apps.json` | Embarqué, validé au démarrage |

### Conflits tranchés

| Élément | Mockup | Spec retenue |
|---|---|---|
| Cyan | `#00c9ff` | `--accent: #27a4c1` |
| Bordure de carte | `#515152` | `--text-soft: #999999` à 1 px |
| Ligne d'en-tête de carte | `#2d2d2f` | `--text-soft: #999999` à 1 px |
| Icônes de barre de titre | `#808080` | `--text-strong: #e6e6e6` |
| Nom, 1re partie | `#cccccc` | `--text-strong: #e6e6e6` |
| Texte du bouton | `#1a1a1a` | `--bg: #09090b` |

Conséquence : le rendu sera légèrement plus contrasté que le mockup. C'est volontaire et conforme à la consigne « valeurs exactes, ne pas les modifier ».

---

## 3. Décisions techniques

| Décision | Choix | Justification |
|---|---|---|
| Socle | Tauri v2 + React 19 + TypeScript + Vite | Fenêtre native légère, barre de titre custom, backend Rust pour les tâches système |
| Style | Tailwind CSS v4 (`@tailwindcss/vite`) + variables CSS | Tokens uniques, aucune couleur littérale dans le JSX |
| Répartition | **Rust-first** : API GitHub, cache, téléchargement, hash, exécution, registre, ouverture d'URL/dossier | Pas de CORS, aucune permission `shell`/`fs`/`opener` exposée, progression fiable |
| État front | React `useReducer` + service typé | 3 cartes : pas besoin de Zustand ou TanStack Query |
| HTTP | `reqwest` (rustls, `stream`) | Pas d'OpenSSL sous Windows |
| Comparaison de versions | `semver` | Gère `v1.2.0` → `1.2.0`, pré-releases, tri |
| Sélection d'asset | `glob` (`Pattern::matches`) | Motifs `*_x64-setup.exe` lisibles dans le manifeste |
| Registre | `winreg` | Détection fiable + résolution de l'exécutable |
| Ouverture URL/dossier | crate `open` via commande Rust dédiée | Évite d'accorder `opener:allow-open-url` au webview |
| Sélecteur de dossier | `tauri-plugin-dialog`, appelé **uniquement depuis Rust** | Aucune permission dialog côté front |
| Tests | Vitest + React Testing Library ; `cargo test` | Unitaire front et pur Rust |

---

## 4. Design system

### 4.1 Tokens

```css
/* src/styles/global.css */
:root {
  --bg: #09090b;
  --text-strong: #e6e6e6;
  --text-soft: #999999;
  --accent: #27a4c1;
}

@theme inline {
  --color-bg: var(--bg);
  --color-strong: var(--text-strong);
  --color-soft: var(--text-soft);
  --color-accent: var(--accent);
  --font-sans: "Bahnschrift", "Bahnschrift Light", sans-serif;
  --font-mono: "Consolas", "JetBrains Mono", ui-monospace, monospace;
  --font-logo: "Syne", "Bahnschrift", sans-serif;
}

/* src/assets/fonts/syne-700.woff2 (licence OFL, pack latin) */
@font-face {
  font-family: "Syne";
  font-style: normal;
  font-weight: 700;
  src: url("../assets/fonts/syne-700.woff2") format("woff2");
}
```

Règles d'usage :

- Fond de fenêtre : `bg-bg`.
- Versions et 2e partie des noms : `text-accent`.
- 1re partie des noms, « AHP », icônes de la barre de titre : `text-strong`.
- Descriptions, bordures 1 px, lignes de séparation : `text-soft` / `border-soft`.
- Bouton : fond `strong`, texte `bg`, bordure 2 px `soft`, `border-radius: 0`.
- Interactif : `transition: filter 120ms`, hover `brightness(1.15)` **uniquement**. Aucune autre couleur.
- Focus clavier : `outline: 1px solid var(--accent); outline-offset: 2px`. Seule exception au « hover only », justifiée par l'accessibilité.
- Infobulles : bulles CSS pures (`group-hover` / `group-focus-visible`) sur les contrôles **icône seule**. Fond `bg`, bordure 1 px `soft` à 60 %, texte `soft` 12 px, sans rayon, apparition après 100 ms puis fondu 100 ms. Décoratives (`aria-hidden`) : le sens reste porté par l'`aria-label` du bouton hôte.
- Animations : uniquement des transitions discrètes d'opacité, de `filter`, de `border-color` et de `translate`. Durées 120–200 ms, courbe `ease-out`. Le survol d'une carte éclaircit sa bordure (`soft/50` → `soft`) avec un léger soulèvement de 2 px. Sous `prefers-reduced-motion: reduce`, transitions et animations sont neutralisées, jamais supprimées (états finaux identiques).

Police : Bahnschrift n'est **pas** embarquée (licence Microsoft, Windows-only). Graisse globale 300. Le mot-symbole « AHP » utilise **Syne 700** (`font-logo`), embarquée localement (OFL, pack `latin` ≈ 14 Ko) pour fonctionner hors-ligne ; c'est le seul élément non-Bahnschrift. Syne est volontairement plus aérée et légèrement aplatie, conformément à l'intention du mockup.

### 4.2 Géométrie de référence

Valeurs à 1920 px de large. Toutes les dimensions de carte utilisent `clamp()` + `cqw` pour se réduire proportionnellement.

Échelle d'itération : l'ensemble a été réduit d'un facteur ≈ 0,75 (barre 60→48, carte 360→300, contenu 64→40, glyphes de carte ÷1,33) et la grille passe à **4 colonnes ≥ 1100 px**.

| Élément | Valeur |
|---|---|
| Barre de titre | hauteur 38 px ; ligne basse 1 px `soft` à 60 % d'opacité |
| Logo AHP | 22 × 22 px, marge gauche 6 px |
| Marque « AHP Launcher » | « AHP » 22 px / Syne 700 (strong) suivi de « Launcher » 13 px soft, écart 6 px ; espace 14 px après le logo |
| Cellule engrenage | 44 px de large, 2 traits verticaux 1 px `soft` à 60 %, icône 20 px |
| Contrôles fenêtre | 3 boutons de 30 × 38 px, glyphes ~12 px d'encre (trait 2 px), marge droite 12 px |
| Contenu | padding 40 px (haut, gauche, droite) |
| Grille | gap 24 px ; 4 colonnes ≥ 1100 px, 2 ≥ 760 px, 1 sinon |
| Carte | ≈ 425 × 284 px, bordure 1 px soft, rayon 12 px |
| En-tête de carte | 52 px, padding horizontal 16 px, version ≤ 24 px à gauche, icône GitHub 24 px (soft, 70 %) à droite ; au survol elle passe en `strong` (100 %) avec une transition de couleur |
| Corps | padding 16 px haut / 22 px gauche / 14 px droite, tuile ≤ 54 px, gap ≤ 21 px |
| Nom | ≤ 24 px, interligne 1,25 |
| Description | ≤ 18 px, interligne 1,25, marge haute 8 px, max 3 lignes (`line-clamp`) |
| Pied | colonne : « Installé vX » (14 px soft) au-dessus du bouton ; bouton 42 px de haut, pleine largeur, bordure 2 px |
| Étiquette bouton | ≤ 18 px monospace |

### 4.3 Comportement responsive

La carte est un conteneur CSS (`container-type: inline-size`). Les tailles internes suivent :

- version / nom : `clamp(16px, 5.51cqw, 24px)`
- description : `clamp(13px, 4.13cqw, 18px)` avec interligne `1.25`
- tuile logo : `clamp(38px, 12.4cqw, 54px)`
- padding et gap : `clamp(15px, 5.2cqw, 22px)` / `clamp(15px, 4.8cqw, 21px)`

Un `cqw` étant relatif à la largeur de la carte, passer à 4 colonnes réduit les cartes **et** leur contenu typographique du même facteur : les valeurs ci-dessus redescendent donc automatiquement quand la fenêtre est étroite. La hauteur de carte est `284px` de 4 colonnes et plus, `min-height: 284px` en dessous : le pied reste collé en bas.

### 4.4 Fenêtre

| Paramètre | Valeur |
|---|---|
| Taille par défaut | 1280 × 800 |
| Taille minimale | 760 × 560 |
| Redimensionnable | oui |
| Décorations natives | non (`decorations: false`) |
| Ombre | oui |
| Centrée au démarrage | oui |
| Fond | `#09090b` |
| Identifiant | `com.ahp.launcher` |
| Produit | `AHP Launcher` |
| Icône d'application | Générée depuis `design/logos/ahp_logo.svg` via `npx tauri icon` (PNG + `.ico` dans `src-tauri/icons/`) |

La barre de titre est la zone de drag (`data-tauri-drag-region`) sur ses éléments non interactifs ; un double-clic bascule l'agrandissement. Le double-clic est traité **nativement par Tauri** (`internal_toggle_maximize` sur `e.detail === 2`) : aucun handler React ne doit être ajouté, sinon deux basculements s'annulent. L'attribut nu n'agit que sur les clics **directs** sur l'élément porteur : il est donc posé sur le `<header>` lui-même (et sur le logo et le mot « AHP »), sinon la zone vide de la barre ne se déplace pas. Les enfants interactifs (engrenage, boutons) bloquent le drag.

---

## 5. Composants et états

### 5.1 Arborescence front

```
src/
├─ main.tsx
├─ App.tsx
├─ styles/global.css
├─ types/launcher.ts
├─ assets/logos/{ahp,screencapt,vaultdev,tonelab,pdftoimage,setlab}.svg + onstage.png
├─ services/launcher.ts
├─ hooks/useCatalog.ts
└─ components/
   ├─ TitleBar.tsx
   ├─ AppCard.tsx
   ├─ WebAppCard.tsx
   ├─ DownloadButton.tsx
   ├─ GithubLink.tsx
   ├─ SettingsPanel.tsx
   ├─ StatusBanner.tsx
   ├─ Tooltip.tsx
   └─ icons/{GearIcon,MinimizeIcon,MaximizeIcon,CloseIcon,GithubIcon}.tsx
```

### 5.2 Carte

Structure :

```
article.app-card
├─ header      → version (accent) + icône GitHub discrète (soft, opacité 70 %) à droite
├─ div.body    → tuile logo · (nom en 2 parties + description)
└─ footer      → « Installé vX » (soft, 14px) au-dessus du bouton pleine largeur
```

États, calculés côté Rust puis affichés tels quels :

| État | Version en en-tête | Pied (au-dessus du bouton) | Bouton | Action |
|---|---|---|---|---|
| `loading` | `—` | — | `Chargement…` désactivé | — |
| `not-installed` | dernière release | — | `Télécharger` | `install_app` |
| `installed` | dernière release | `Installé v{version}` | `Lancer` | `launch_app` |
| `update-available` | dernière release | `Installé v{version}` | `Mettre à jour` | `install_app` |
| `downloading` | inchangée | inchangé | `{n} %` désactivé + jauge 2 px accent en bas de carte | — |
| `verifying` | inchangée | inchangé | `Vérification…` désactivé | — |
| `installing` | inchangée | inchangé | `Installation…` désactivé | — |
| `error` | dernière connue | message d'erreur 14 px soft | état précédent rétabli | selon état |

Règles :

- Le bouton conserve **toujours** le même style (fond strong, texte bg, bordure 2 px soft, sans rayon) : seul le libellé change.
- L'icône GitHub ouvre « Voir le dépôt » ; elle est désactivée si l'URL est absente du manifeste. Au survol, elle s'éclaircit de `soft` (gris) vers `strong` (blanc), opacité 70 % → 100 %.
- Aucune boîte de dialogue native : erreurs et succès sont rendus dans l'interface.
- La jauge de progression est un trait de 2 px en `--accent` collé au bas de la carte, largeur = pourcentage.

### 5.3 Barre de titre

- Logo + marque « AHP » (Syne 700) suivi de « Launcher » (gris, 13 px) à gauche.
- Engrenage dans une cellule encadrée : ouvre le panneau Paramètres.
- Réduire / Agrandir / Fermer : commandes Tauri réelles, `aria-label` explicites, infobulle au survol/focus.
- L'engrenage porte l'infobulle « Paramètres ».
- Double-clic sur une zone de drag : `toggleMaximize`.
- Icône d'agrandissement statique (carré) ; le comportement reste un basculement.

### 5.4 Panneau Paramètres

Tiroir de droite, largeur 340 px, hauteur totale, fond `bg`, bordure gauche 1 px soft, animation d'entrée 180 ms (glissement `translateX(100%)` → 0). Le voile se fond simultanément (0 → opacité 0.6) : c'est un `background-color: var(--bg)` à `opacity: 0.6`, aucune couleur hors palette. Fermeture : bouton croix (infobulle « Fermer »), `Échap`, clic sur le voile.

Contenu :

1. **Téléchargements** — chemin courant (monospace 14 px, tronqué au milieu), boutons `Changer…`, `Ouvrir`, `Vider`.
2. **Mises à jour** — dernière vérification (date/heure locale) + bouton `Verifier maintenant`.
3. **À propos** — `AHP Launcher {version}` et version de Tauri.

Boutons secondaires : fond transparent, bordure 1 px soft, texte strong, sans rayon, 14 px monospace.

Messages de confirmation (« Dossier vidé ») en 14 px soft, sans toast.

### 5.5 Bannière d'erreur

Pleine largeur du contenu, au-dessus de la grille : bordure 1 px soft, padding 12/16, texte 14 px soft, action `Réessayer` en strong souligné. Une seule bannière à la fois, priorité à l'erreur la plus récente.

---

## 6. Manifeste

`src-tauri/resources/apps.json`, embarqué à la compilation via `include_str!` (aucune résolution de chemin au runtime, donc pas d'entrée `bundle.resources`).

```json
{
  "apps": [
    {
      "slug": "screencapt",
      "namePrefix": "Screen",
      "nameSuffix": "Capt",
      "description": "Logiciel de capture d'écran Windows. Édite et exporte.",
      "descriptionLong": "Logiciel personnel de capture d'écran pour Windows, moderne et fluide : équilibre entre la simplicité de l'outil Windows intégré et la puissance de ShareX. Interface en thème sombre / glassmorphism (React + Tauri 2 + Rust).",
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
      "descriptionLong": "Coffre-fort local pour clés API et secrets de développement, en desktop Windows (Tauri 2 + React 19 + TypeScript). Base SQLite entièrement chiffrée (SQLCipher, AES-256) : aucune donnée en clair sur disque, clé du coffre protégée par mot de passe (Argon2id) ou par DPAPI Windows.",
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
      "descriptionLong": "Application desktop Electron (React + TypeScript + Vite + Electron Forge) dédiée à la recherche musicale, à l'analyse sonore et à l'expérimentation audio. Elle réunit plusieurs outils : DocV (visionneuse de documents avec lecteur audio), Diapa (piano virtuel 2 octaves) et une aide pas-à-pas, avec intégrations Firebase et Cloudinary.",
      "repo": "DjoAHP/tone-lab-electron",
      "assetPatterns": ["*_windows.exe"],
      "detect": { "displayName": "ToneLab" },
      "executable": "ToneLab.exe"
    },
    {
      "slug": "logassist",
      "namePrefix": "Log",
      "nameSuffix": "Assist",
      "description": "Assistant IA de bureau pour Windows dédié à l'apprentissage des logiciels.",
      "descriptionLong": "LogAssist est un assistant IA de bureau pour Windows conçu pour apprendre des logiciels. Il combine conversations persistées, fournisseurs LLM configurables et accès Web contrôlé via MCP (galerie de serveurs importables, TinyFish intégré).",
      "repo": "DjoAHP/LogAssist",
      "assetPatterns": ["*_x64_en-US.msi"],
      "detect": { "displayName": "LogAssist" },
      "executable": "LogAssist.exe"
    }
  ]
}
```

Le manifeste comporte aussi un tableau optionnel `webApps` (`#[serde(default)]`).
Extrait à ajouter dans `apps.json`, après `"apps"` (pas un JSON autonome) :

```json
  "webApps": [
    {
      "slug": "onstage",
      "namePrefix": "On",
      "nameSuffix": "Stage",
      "description": "Gestion des concerts d'un musicien : agenda en timeline verticale, design glassmorphism sombre et animations fluides.",
      "repo": "DjoAHP/OnStage",
      "url": "https://onstage-ahp.netlify.app/"
    },
    {
      "slug": "pdftoimage",
      "namePrefix": "Pdf",
      "nameSuffix": "ToImage",
      "description": "Convertisseur PDF vers images JPG : glissez-déposez vos PDF, chaque page est rendue en haute qualité puis téléchargeable en ZIP.",
      "descriptionLong": "Convertisseur PDF vers images JPG en ligne : glissez-déposez vos fichiers PDF, chaque page est rendue en haute qualité (zoom 3x). Téléchargez les images individuellement, par dossier ZIP ou tout en un seul ZIP, avec suivi de progression en temps réel.",
      "repo": "DjoAHP/pdf-to-images-app",
      "url": "https://pdftoimages.netlify.app/"
    },
    {
      "slug": "setlab",
      "namePrefix": "Set",
      "nameSuffix": "Lab",
      "description": "Setlist et chronomètre pour musiciens : créez vos listes de morceaux, mesurez chaque titre et imprimez un document A4 prêt pour la scène.",
      "descriptionLong": "Setlab est un SaaS pour musiciens live : créez vos setlists, chronométrez chaque morceau en répétition et obtenez un document A4 imprimable prêt pour la scène, avec alerte si le set dépasse le temps imparti. Synchronisation cloud, PWA installable et export/import de setlists.",
      "repo": "DjoAHP/setlab-saas",
      "url": "https://setlab-saas.netlify.app/app"
    }
  ]
```

Règles propres aux apps web : `descriptionLong` optionnel ; `url` doit commencer
par `http://` ou `https://`, sans espace ni caractère de contrôle ; slugs uniques
et sans collision avec ceux de `apps` ; l'icône est associée au slug côté front
(`WEB_LOGOS` dans `src/assets/logos/index.ts`).

Note : l'asset `LogAssist_3.5.2_x64_en-US.msi.sig` publié par le dépôt n'est **pas** capté par le motif `*_x64_en-US.msi` (glob ancré en fin de chaîne) : une seule correspondance, donc aucun risque d'`ASSET_AMBIGUOUS`.

Règles :

- `description` est le texte court affiché sur la carte (limité à 3 lignes par `line-clamp`). `descriptionLong` est un champ **optionnel** (absent = pas de bulle) : s'il est présent, il est révélé en infobulle au survol de la description. Les 4 logiciels en définissent un. Le champ est ignoré par `serde` quand absent (`Option`).
- `assetPatterns` est ordonné : le premier motif qui correspond **exactement à un** asset gagne.
- Zéro correspondance → `ASSET_NOT_FOUND`. Plusieurs correspondances pour un même motif → `ASSET_AMBIGUOUS`. Aucun choix silencieux.
- `executable` est un indice de repli, pas la source de vérité.
- Validation `serde` stricte au démarrage : slug unique, champs non vides, motifs non vides. Échec = erreur fatale explicite au lancement.
- Les apps web sont validées selon les mêmes principes (champs obligatoires non vides, `repo` contenant `/`, slugs uniques et sans collision avec `apps`) ; voir la spec dédiée `2026-12-27-web-apps-design.md`.

---

## 7. Backend Rust

### 7.1 Modules

| Module | Responsabilité | Dépendances |
|---|---|---|
| `lib.rs` | Builder Tauri, enregistrement des commandes, init des plugins | tous |
| `commands.rs` | Surface IPC, conversion en `Result<T, AppError>` | services |
| `github.rs` | `GET /releases/latest`, cache, choix d'asset, URL du dépôt | reqwest, asset, settings |
| `asset.rs` | Correspondance glob, nom de fichier sûr, calcul SHA-256 | glob, sha2 |
| `installer.rs` | Téléchargement streamé, vérification, exécution, attente, nettoyage | reqwest, asset, registry |
| `registry.rs` | Détection installée, résolution de l'exécutable | winreg |
| `settings.rs` | `settings.json`, `cache.json`, chemins par défaut | tauri paths |
| `version.rs` | Normalisation (`v`), parsing et comparaison semver | semver |
| `error.rs` | `AppError` → `{code, message}` sérialisé | thiserror |

### 7.2 Dépendances

`tauri 2`, `tauri-plugin-dialog 2`, `serde`, `serde_json`, `reqwest` (rustls-tls, stream, sans features par défaut), `tokio` (macros, rt-multi-thread), `semver`, `glob`, `sha2`, `hex`, `thiserror`, `open`, `winreg` (cible Windows).

---

## 8. Contrat IPC

```ts
export type AppStatus = "not-installed" | "installed" | "update-available";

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

export interface WebAppInfo {
  slug: string;
  namePrefix: string;
  nameSuffix: string;
  description: string;
  descriptionLong?: string | null;
  repoUrl: string;
  url: string;
}

export interface Catalog {
  apps: AppInfo[];
  webApps: WebAppInfo[];
  checkedAt: string | null; // ISO 8601
  fromCache: boolean;
  warning: string | null; // raison du repli sur cache, null si tout est frais
}

export interface Settings {
  downloadDir: string;
}

export interface InstallOutcome {
  slug: string;
  installedVersion: string | null;
  cancelled: boolean;
}

export type InstallPhase = "downloading" | "verifying" | "installing";

export interface InstallProgress {
  slug: string;
  phase: InstallPhase;
  downloaded: number;
  total: number;
  percent: number;
}
```

| Commande | Signature | Description |
|---|---|---|
| `get_catalog` | `() -> Catalog` | Cache valide (< 15 min) sinon rafraîchit |
| `refresh_versions` | `() -> Catalog` | Force le rafraîchissement |
| `install_app` | `(slug) -> InstallOutcome` | Télécharge, vérifie, installe, détecte |
| `launch_app` | `(slug) -> void` | Lance l'exécutable résolu |
| `open_repo` | `(slug) -> void` | Ouvre le dépôt GitHub de l'application (slug de logiciel ou d'application web) |
| `open_web_app` | `(slug) -> void` | Ouvre l'URL de l'app web dans le navigateur par défaut |
| `get_settings` | `() -> Settings` | — |
| `pick_download_dir` | `() -> string \| null` | Sélecteur natif côté Rust |
| `set_download_dir` | `(path) -> Settings` | Valide (existe, inscriptible), persiste |
| `open_download_dir` | `() -> void` | Ouvre le dossier courant |
| `clear_downloads` | `() -> void` | Supprime le contenu du dossier |
| `get_launcher_version` | `() -> string` | Version du package |

Événements : `install://progress`, `install://done`, `install://error` (payloads conformes aux interfaces ci-dessus, plus `message: string`).

---

## 9. Flux

### 9.1 Récupération des versions

1. Lire `cache.json` ; si `checkedAt` < 15 min et pas de rafraîchissement forcé, retourner `fromCache: true`.
2. Sinon, pour chaque app, `GET https://api.github.com/repos/{repo}/releases/latest` avec :
   - `User-Agent: AHP-Launcher/{version}`
   - `Accept: application/vnd.github+json`
   - `X-GitHub-Api-Version: 2022-11-28`
   - timeout de connexion 10 s
3. Extraire `tag_name`, `assets[].name/url/size/digest`, `html_url`.
4. Normaliser la version, sélectionner l'asset, écrire le cache.
5. En cas d'échec réseau ou de quota : conserver le cache existant, retourner `fromCache: true`, exposer la bannière avec l'heure de reset si `X-RateLimit-Reset` est présent.
6. Aucun cache et échec : `latestVersion: null`, cartes en erreur, bannière active.

Appels séquentiels, un par app : 3 requêtes par rafraîchissement, très en dessous de la limite de 60/h.

### 9.2 Téléchargement et installation

1. Revalider le slug contre le manifeste (jamais d'entrée arbitraire).
2. Choisir l'asset selon les motifs.
3. Télécharger vers `{downloadDir}/{assetName}.part`, blocs de 64 Ko, hash SHA-256 calculé à la volée, événement de progression throttlé à 10 Hz.
4. À la fin : comparer au `digest` de l'API si présent. Divergence → supprimer le `.part`, `HASH_MISMATCH`, aucune exécution.
5. Renommer `.part` → nom final.
6. Réduire la fenêtre, exécuter l'installeur dans `spawn_blocking` et attendre la sortie : `msiexec /i "<fichier>"` pour un MSI (interface standard), exécution directe pour un `.exe`.
7. Restaurer la fenêtre.
8. Codes : `0` et `3010` = succès ; `1602` / `1603` = annulation ou échec MSI ; `1` NSIS = annulation. Toute autre valeur → `INSTALL_FAILED` avec le code.
9. Relire le registre (5 tentatives espacées de 1 s) ; si version absente → `DETECT_NOT_FOUND` mais l'installation est considérée comme lancée.
10. Succès : supprimer le fichier téléchargé, émettre `install://done`.

### 9.3 Détection de la version installée

1. Parcourir `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall` puis `HKLM\...\Uninstall`, en vues 64 bits et 32 bits.
2. Correspondance insensible à la casse et aux espaces de bord sur `DisplayName`.
3. Si aucune correspondance exacte, accepter un préfixe `DisplayName` égal à la valeur `detect.displayName`.
4. Prendre `DisplayVersion`, normaliser, retenir la plus haute version valide.
5. `installed` si installée ≥ dernière ; `update-available` si installée < dernière ; `not-installed` sinon.

### 9.4 Lancement

Ordre de résolution de l'exécutable :

1. `DisplayIcon` (retirer `,0` et guillemets) si le fichier existe **et** a l'extension `.exe`. Un `DisplayIcon` en `.ico` (fréquent pour les installeurs Electron/NSIS) est ignoré : il produirait sinon une boîte « Ouvrir avec… ». Vérifié par un test de régression.
2. `InstallLocation` + `executable` du manifeste.
3. `InstallLocation` + scan : un `.exe` dont le nom **commence par le nom de l'app** (`ToneLab-v2.9.14.exe` pour `ToneLab`) est préféré ; le désinstalleur (`unins*.exe`, `*uninstall*`) et `Update.exe` sont **exclus**. À défaut, premier `.exe` restant.
4. `%ProgramFiles%\{nom}\{executable}` puis `%ProgramFiles(x86)%\{nom}\{executable}`.

Aucun résultat → `EXE_NOT_FOUND` avec le message « Lance l'application depuis le menu Démarrer ». Le launcher ne devine jamais un chemin arbitraire.

### 9.5 Paramètres

- Fichier `%APPDATA%\com.ahp.launcher\settings.json` : `{ "downloadDir": string }`.
- Cache `%APPDATA%\com.ahp.launcher\cache.json` : `{ checkedAt, apps: [{ repo, tag, version, assets[] }] }`.
- Dossier par défaut : `%LOCALAPPDATA%\AHP\Launcher\downloads` (créé au besoin).
- `set_download_dir` vérifie existence + écriture par un fichier témoin avant persistance.
- `clear_downloads` ne supprime que le contenu direct du dossier configuré et refuse un chemin racine (`C:\`, `%USERPROFILE%`).

---

## 10. Sécurité

| Risque | Mitigation |
|---|---|
| Exécution arbitraire | Seuls les fichiers téléchargés par le launcher, dans `downloadDir`, avec hash validé, sont exécutables. Aucune commande « exécute ce chemin ». |
| Injection d'URL | `open_repo` n'accepte qu'un slug ; l'URL vient du manifeste. |
| Path traversal | Nom de fichier limité au basename, séparateurs et `..` rejetés. |
| Permissions webview | Capacités limitées à `core:window:allow-minimize`, `allow-toggle-maximize`, `allow-close`, `allow-start-dragging`. Pas de `shell`, `fs`, `http`, `opener`, `dialog` côté JS. |
| Contenu distant | Aucun chargement distant dans le webview ; CSP `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'`. |
| Fichier corrompu | SHA-256 comparé au `digest` GitHub. Si le `digest` est absent de la réponse, le hash calculé est journalisé et le fichier n'est **pas** exécuté automatiquement : le téléchargement est refusé avec `HASH_MISMATCH` explicite. |
| Secrets | Aucun token : dépôts publics uniquement. |
| Dossier de téléchargement piégé | Refus des racines de volume et du profil utilisateur. |

---

## 11. Catalogue des erreurs

| Code | Message affiché |
|---|---|
| `GH_UNREACHABLE` | Impossible de joindre GitHub. Vérifie ta connexion. |
| `GH_RATE_LIMIT` | Quota GitHub atteint. Nouvelle vérification possible à {heure}. |
| `GH_NO_RELEASE` | Aucune version publiée pour {nom}. |
| `ASSET_NOT_FOUND` | Aucun fichier Windows correspondant dans la version {version}. |
| `ASSET_AMBIGUOUS` | Plusieurs fichiers correspondent à {motif}. |
| `DOWNLOAD_FAILED` | Téléchargement interrompu ({détail}). |
| `HASH_MISMATCH` | Fichier corrompu (empreinte invalide). Il a été supprimé. |
| `INSTALL_FAILED` | L'installation a échoué (code {code}). |
| `DETECT_NOT_FOUND` | Installation terminée mais introuvable dans le registre. Relance le launcher. |
| `EXE_NOT_FOUND` | Impossible de localiser l'exécutable. Lance l'application depuis le menu Démarrer. |
| `LAUNCH_FAILED` | Impossible de lancer {nom}. |
| `SETTINGS_INVALID_DIR` | Ce dossier n'est pas accessible en écriture. |
| `MANIFEST_INVALID` | Catalogue interne invalide : {détail}. |

Tous les messages sont en français, sans jargon technique pour l'utilisateur final ; le détail technique reste dans les logs.

---

## 12. Tests et critères d'acceptation

### 12.1 Tests front (Vitest + RTL)

- `AppCard` : rendu des 8 états, découpage nom/préfixe/suffixe, couleur accent appliquée à la 2e partie, libellés exacts, `aria-label` du bouton et du lien GitHub.
- `DownloadButton` : désactivation pendant téléchargement/installation, pourcentage affiché, jauge proportionnelle.
- `TitleBar` : appels aux commandes fenêtre (mock de `invoke`), double-clic, engrenage.
- `SettingsPanel` : ouverture, fermeture par Échap et clic extérieur, focus initial, boutons.
- `StatusBanner` : affichage, action Réessayer.
- `useCatalog` : chargement, cache, erreur, progression, mise à jour d'un état sans re-render global.
- Mode mock : `services/launcher.ts` bascule sur un adaptateur local quand `window.__TAURI_INTERNALS__` est absent ; il importe directement `src-tauri/resources/apps.json` pour éviter un second catalogue à maintenir.

### 12.2 Tests Rust

- Normalisation et comparaison de versions (`v1.2.0`, `1.2.0`, `2.9.14`, pré-release, version installée supérieure).
- Sélection d'asset : 0, 1 et plusieurs correspondances ; ordre de priorité respecté.
- Assainissement de nom de fichier (`..\`, `/`, `C:`, caractères interdits).
- Correspondance de registre : exacte, préfixe, casse, espaces, absence.
- Résolution d'exécutable : `DisplayIcon` avec `,0`, `InstallLocation` + nom.
- Sérialisation d'`AppError` (code + message).

### 12.3 Vérification visuelle

- `vite` en mode mock + Playwright à 1920 × 975 : comparaison avec `design/launcher.png` (position des cartes, hauteurs, tailles, couleurs des tokens).
- Captures à 1280 × 800 et 760 × 600 : grille 3 / 2 / 1 colonnes, absence de débordement ou de texte tronqué.
- Typographie : Bahnschrift absente sous Linux, l'écart de glyphes est attendu et documenté ; les métriques (tailles, interlignes, positions) restent vérifiables.

### 12.4 Critères d'acceptation

1. `npm run build` (tsc + vite) passe sans erreur en WSL.
2. `vitest run` passe intégralement.
3. Sous Windows, `npm run tauri dev` ouvre la fenêtre 1280 × 800 sans décoration native, avec la barre de titre custom fonctionnelle (drag, réduire, agrandir, fermer, double-clic).
4. Les trois cartes affichent les dernières versions GitHub réelles.
5. `Télécharger` sur VaultDev télécharge, affiche la progression, exécute l'installeur, restaure la fenêtre, puis affiche `Lancer` et `Installé vX`.
6. Relancer le launcher conserve l'état installé (lecture registre, pas d'état mémoire).
7. Le panneau Paramètres persiste le dossier de téléchargement après redémarrage.
8. Une coupure réseau produit la bannière d'erreur et n'empêche pas de lancer une app déjà installée.
9. Aucun secret, aucune permission `shell`/`fs`/`opener`/`dialog` accordée au frontend.

---

## 13. Environnement de build

| Tâche | Environnement |
|---|---|
| Édition, git, `tsc`, `vitest`, `vite build` | WSL Ubuntu |
| `npm install` final, `cargo test`, `tauri dev`, `tauri build` | PowerShell Windows (`C:\dev\12_AHP-Launcher\AHP-Launcher_app`) |
| `npm install` en WSL | Autorisé uniquement pour les garde-fous TypeScript/tests, puis `node_modules` supprimé avant le build Windows |

Scripts npm prévus : `dev`, `build`, `preview`, `tauri`, `test`, `test:watch`, `typecheck`.

---

## 14. Risques connus

| Risque | Impact | Mitigation |
|---|---|---|
| `npm install` en WSL puis build Windows | CLI Tauri cassé | Réinstallation propre sous PowerShell, documentée |
| Quota API GitHub | Versions indisponibles | Cache 15 min + message daté + repli cache |
| Installeur MSI machine-wide | UAC refusé | Code 1602/1603 traduits, état inchangé |
| ToneLab 139 Mo | Téléchargement long | Timeout de connexion seul, pas de timeout global, jauge |
| Application ouverte pendant mise à jour | Échec d'installation | Message `INSTALL_FAILED` explicite |
| Registre absent (portable) | Version non détectée | Message dédié, pas de faux positif |
| SmartScreen | Avertissement à l'exécution | Hors périmètre, documenté |
| Bahnschrift sous Linux | Rendu de vérification approximatif | Vérification finale sous Windows |
| « AHP » en Syne non embarquée | Logo en repli Bahnschrift | `syne-700.woff2` (OFL) versionnée dans `src/assets/fonts/` |

---

## 15. Hors périmètre explicite (YAGNI)

Recherche, filtres, tri, favoris, notifications système, tray icon, historique, statistiques, mise à jour automatique du launcher, i18n, thème clair, ajout d'app depuis l'UI, support des pré-releases, téléchargement parallèle.

---

## 16. Addendum — Arrière-plan animé (ShaderGradient)

> Itération expérimentale, développée sur la branche `feat/shadergradient-background`.

La fenêtre reçoit un **arrière-plan animé** `waterPlane` fourni par
`@shadergradient/react` (Three.js + `@react-three/fiber`), monté derrière tout
le contenu (`position: fixed; inset: 0; z-index: -1`). Le fond opaque de la
racine (`bg-bg`) est retiré : la couleur `--bg` reste portée par `body`, si bien
que le dégradé est visible sans laisser de zone morte.

Décisions :

- **Aucun accès réseau.** Le réglage retenu utilise `lightType: "3d"` ; dans ce
  mode, l'`EnvironmentMap` HDR de la librairie **n'est pas chargée** (elle ne
  l'est que pour `lightType: "env"`). La CSP `default-src 'self'` reste donc
  inchangée et le launcher fonctionne **hors ligne**. `envPreset: "city"` est
  conservé mais inerte.
- **Couleurs.** Les couleurs du dégradé sont celles de l'éditeur
  shadergradient.co (`#03121b`, `#033a49`, `#000000`), choisies pour rester
  proches de `--bg` / `--accent`. Ce sont des chaînes de propriétés, pas des
  classes Tailwind : la charte « 4 couleurs maximum » vaut pour les **classes**,
  et le contrôle anti-régression `bg-[#…]` reste à zéro.
- **Animations réduites.** La règle CSS globale ne couvre pas un canvas WebGL :
  un hook `usePrefersReducedMotion` coupe l'animation (`animate: "off"`) quand
  l'utilisateur le demande, comme le fait déjà `global.css` pour le CSS.
- **Robustesse.** Le canvas n'est monté que si un contexte WebGL est
  disponible ; ailleurs (jsdom, machine sans accélération) il est simplement
  absent, sans erreur.
- **Coût.** three.js + R3F ajoutent ≈ 1,2 Mo au bundle (≈ 320 Ko gzip). À
  réévaluer si le fond reste : un `import()` paresseux ou un `manualChunks`
  permettrait de sortir three.js du chunk principal.
