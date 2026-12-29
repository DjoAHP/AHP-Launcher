# Applications web dans AHP Launcher — conception

Date : 2026-12-27
Branche : `feat/web-apps`

## 1. Contexte et objectif

AHP Launcher présente aujourd'hui uniquement des **logiciels Windows** (téléchargement
de l'asset GitHub, installation, détection dans le registre, lancement de l'exécutable).

On ajoute une seconde catégorie, **« Applications Web »** : des applications web / PWA
hébergées en ligne, présentées avec la **même carte** que les logiciels mais sans aucune
logique de téléchargement, d'installation, de version ni de lancement d'exécutable.
Le seul bouton est **« Ouvrir l'application web »**, qui ouvre l'URL dans le navigateur
par défaut.

Applications initiales : **OnStage** (`https://onstage-ahp.netlify.app/`, dépôt
`DjoAHP/OnStage`), **PdfToImage** (`https://pdftoimages.netlify.app/`, dépôt
`DjoAHP/pdf-to-images-app`) et **SetLab** (`https://setlab-saas.netlify.app/app`,
dépôt `DjoAHP/setlab-saas`).

## 2. Décisions de conception

| Sujet | Décision | Raison |
|---|---|---|
| Icônes | **Embarquées** dans `src/assets/logos/` (option A) | Le manifeste est embarqué (`include_str!`) : ajouter une app impose déjà un rebuild. Pas de dépendance réseau, pas de changement de CSP. |
| En-tête de carte web | **Uniquement l'icône GitHub** vers le dépôt | La version n'a pas de sens pour une app web. |
| Ouverture de l'URL | **Commande Rust** `open_web_app(slug)` via `open::that` | Principe Rust-first : aucune permission `opener`/`shell` accordée à la webview ; l'URL n'est jamais fournie par le front. |
| Manifeste | Tableau **`webApps` séparé** dans `apps.json` | Évite de rendre optionnels les champs propres aux logiciels (`assetPatterns`, `detect`, `executable`, …). |
| Catégories | Titres « Logiciels » / « Applications Web » séparés par un filet `border-soft/40` | Demande utilisateur. Section web masquée si `webApps` est vide. |

## 3. Manifeste (`src-tauri/resources/apps.json`)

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

- `descriptionLong` est **optionnel** (absent pour OnStage → pas d'infobulle ;
  présent pour PdfToImage et SetLab).
- Le champ `webApps` est optionnel à la lecture (`#[serde(default)]`) : un manifeste
  sans apps web reste valide.
- L'icône n'est pas dans le manifeste : elle est associée au `slug` côté front
  (`WEB_LOGOS`), comme pour les logiciels.

## 4. Rust

### `manifest.rs`

- Nouveau struct `WebAppConfig` (`#[serde(rename_all = "camelCase")]`) :
  `slug`, `name_prefix`, `name_suffix`, `description`, `description_long: Option<String>`,
  `repo`, `url`.
- `Manifest { apps: Vec<AppConfig>, web_apps: Vec<WebAppConfig> }` (champ
  `#[serde(default)]` pour `web_apps`). `load()` renvoie ce `Manifest`.
- Validation de chaque app web :
  - champs obligatoires non vides (`slug`, `name_prefix`, `name_suffix`,
    `description`, `repo`, `url`) ;
  - `repo` contient `/` ;
  - `url` commence par `https://` ou `http://`, sans espace ni caractère de contrôle ;
  - `slug` unique parmi les apps web **et** sans collision avec un slug de logiciel
    (les commandes `open_repo` / `open_web_app` prennent toutes deux un slug).

### `commands.rs`

- `AppState` conserve `apps` et `web_apps`.
- `WebAppInfo` sérialisé en camelCase : `slug`, `namePrefix`, `nameSuffix`,
  `description`, `descriptionLong`, `repoUrl`, `url`.
- `Catalog` gagne `webApps: Vec<WebAppInfo>` : données statiques issues du manifeste,
  sans appel réseau ni cache (présentes dès que le catalogue est renvoyé, y compris
  depuis le cache quand GitHub est injoignable).
- Nouvelle commande `open_web_app(slug)` : cherche dans `web_apps`, ouvre `url` via
  `open::that`. Erreurs : `MANIFEST_INVALID` (slug inconnu), `LAUNCH_FAILED`
  (échec d'ouverture, nom affiché de l'app).
- `open_repo(slug)` cherche désormais dans `apps` **puis** `web_apps`.
- Enregistrement de `open_web_app` dans `lib.rs`.

## 5. Frontend

### Types et services

- `types/launcher.ts` : `WEB_SLUGS = ["onstage", "pdftoimage", "setlab"] as const`, `WebSlug`,
  `WebAppInfo` (`slug`, `namePrefix`, `nameSuffix`, `description`,
  `descriptionLong?`, `repoUrl`, `url`), `Catalog.webApps: WebAppInfo[]`.
- `assets/logos/` : `onstage.png`, `pdftoimage.svg`, `setlab.svg` ; `WEB_LOGOS:
  Record<WebSlug, string>` dans `assets/logos/index.ts`.
- `services/mock.ts` : construit `webApps` depuis le même `apps.json` ;
  `mockOpenWebApp(slug)` fait `window.open(url, "_blank", "noopener,noreferrer")`;
  `mockOpenRepo` sait aussi résoudre un slug d'app web.
- `services/launcher.ts` : `openWebApp(slug)` → `invoke("open_web_app", { slug })`
  en Tauri, `mockOpenWebApp` en mode navigateur.
- `hooks/useCatalog.ts` : expose `openWebApp(slug)` avec le même traitement
  d'erreur que `openRepo` (message affiché dans le bandeau via `messageOf`).

### `components/WebAppCard.tsx`

Même structure et mêmes classes que `AppCard` : `article` `rounded-xl`,
`border-soft/50` → `soft` + soulèvement de 2 px au survol, hauteur 284 px à
partir de 1100 px.

- En-tête : **uniquement** `GithubLink` (pas de `v…`), `onOpenRepo` → dépôt.
- Corps : logo `WEB_LOGOS[slug]`, nom `namePrefix` (blanc) + `nameSuffix`
  (accent), description `line-clamp-3`, `Tooltip` seulement si `descriptionLong`.
- Pied : bouton pleine largeur (même style que les autres cartes), libellé
  **« Ouvrir l'application web »**, `aria-label` « Ouvrir <Nom> dans le
  navigateur ». Désactivé pendant le chargement initial du catalogue.
- Aucun état installé, aucune version, aucune barre de progression.

### `App.tsx`

```
Logiciels
[grille des cartes logiciels]

──────────────────────────────   filet 1 px border-soft/40

Applications Web
[grille des cartes web]
```

- Même grille responsive (1 / 2 / 4 colonnes).
- Titres : petits, discrets, `text-soft`, majuscules espacées (~13 px).
- Si `webApps` est vide : titre, filet et section masqués.
- `openWebApp` est branché sur `WebAppCard`.

## 6. Tests

- Rust (`manifest.rs`) : `apps.len() == 4`, `web_apps.len() == 3`, slugs
  `onstage`, `pdftoimage`, `setlab` et leurs URL ; rejet URL sans schéma / avec espace, repo sans `/`,
  slug dupliqué dans `webApps`, collision de slug entre `apps` et `webApps`.
- TS :
  - `WebAppCard.test.tsx` : nom, description, bouton « Ouvrir l'application web »
    appelle `onOpen`, icône GitHub appelle `onOpenRepo`, ni version ni état installé.
  - `App.test.tsx` : titres des deux sections, filet présent, section web masquée
    quand `webApps` est vide.
  - `mock.test.ts` / `launcher.test.ts` : `openWebApp` (mock et Tauri).
- `npm run typecheck`, `npm test`, `npm run build`, contrôle anti-couleur-en-dur.

## 7. Documentation

- Mise à jour de `2026-12-06-ahp-launcher-design.md` (§1 et §6 : nouvelle
  catégorie et manifeste).
- Ce document.

## 8. Validation Windows (obligatoire, Rust modifié)

```powershell
cd C:\dev\12_AHP-Launcher\AHP-Launcher_app
git switch feat/web-apps
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

Vérifier visuellement : les deux titres, le filet, la carte OnStage avec son logo,
le clic GitHub → dépôt, le clic bouton → navigateur par défaut sur OnStage, et que
les 4 cartes logiciels fonctionnent toujours.

## 9. Hors périmètre

- Installation de PWA / service worker.
- Ajout d'apps web sans rebuild (manifeste distant).
- Icônes distantes / GitHub Pages.
- Statut en ligne ou version pour les apps web.
