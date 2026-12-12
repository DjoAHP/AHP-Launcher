# AGENTS.md — AHP Launcher

Guide de travail pour les agents (et les humains) qui modifient ce dépôt.
**Lis ce fichier en entier avant toute modification.** Il prime sur tes habitudes.

---

## 1. Le projet en bref

**AHP Launcher** est une application de bureau **Windows** qui centralise le
téléchargement, l'installation, la mise à jour et le lancement des logiciels
maison AHP depuis leurs **GitHub Releases** :

| Slug | Nom | Dépôt | Installeur Windows |
|---|---|---|---|
| `screencapt` | ScreenCapt | `DjoAHP/ScreenCapt` | MSI (repli : portable) |
| `vaultdev` | VaultDev | `DjoAHP/VaultDev` | MSI (repli : setup.exe) |
| `tonelab` | ToneLab | `DjoAHP/tone-lab-electron` | `.exe` seul |
| `logassist` | LogAssist | `DjoAHP/LogAssist` | MSI |

Le catalogue est **fixé** par un manifeste embarqué (`src-tauri/resources/apps.json`).
Aucun catalogue dynamique, aucun accès système exposé au webview.

**Principe directeur : Rust-first.** Toute opération privilégiée (réseau, fichiers,
lancement de processus, registre Windows, dialogue) vit **côté Rust**. Le webview
React ne fait que de l'affichage et appelle des *commandes* Tauri typées. Aucune
permission `shell` / `fs` / `opener` / `dialog` n'est accordée au webview.

---

## 2. ⚠️ Workflow WSL ↔ Windows (le point le plus important)

Le code est **écrit depuis WSL Ubuntu**, mais l'application est **compilée et
lancée sous Windows**. C'est deux mondes qui ne partagent pas les mêmes binaires.

| Action | Environnement | Pourquoi |
|---|---|---|
| Éditer le code, `git`, `tsc`, `vitest`, `vite build` | **WSL** | Tooling Node.js pur, portable |
| `cargo test`, `npm run tauri dev`, `npm run build` | **Windows (PowerShell)** | Rust natif Windows ; plugins Tauri liés aux `.dll` Windows |
| `npm install` | **Windows de préférence** | Les binaires `node_modules` sont Windows (voir ci-dessous) |

### Règles qui en découlent

1. **`node_modules` contient des binaires Windows.** Ne lance **jamais**
   `npm install` depuis WSL « pour tester » : cela réinstalle les binaires Linux
   et casse `tauri` sous Windows. Si WSL a besoin de 2-3 binaires Linux pour faire
   tourner Vitest/Vite, ils ont été ajoutés **chirurgicalement** (sans toucher
   `package.json` ni le lockfile) ; un `npm install` Windows les recrée.
2. **Pas de toolchain Rust dans WSL.** Donc `cargo`/`rustc` sont **introuvables
   ici**. Toute modification Rust (`src-tauri/src/**`, tests, schéma du manifeste)
   est **écrite** en WSL puis **obligatoirement validée** sous Windows :
   ```powershell
   cd C:\dev\12_AHP-Launcher\AHP-Launcher_app
   cargo test --manifest-path src-tauri/Cargo.toml
   npm run tauri dev        # reconstruit le Rust + ouvre la fenêtre
   ```
   Ne **jamais** annoncer « les tests Rust passent » depuis WSL : ce serait un
   mensonge. Vérifie en WSL ce qui est vérifiable (voir §7), et **signale
   explicitement** ce qui reste à valider sous Windows.
3. **Chemin partagé** : `/mnt/c/dev/12_AHP-Launcher/AHP-Launcher_app` (WSL) =
   `C:\dev\12_AHP-Launcher\AHP-Launcher_app` (Windows) — le même dossier physique.

---

## 3. Charte visuelle (NON négociable)

Le design est **verrouillé**. Toute couleur hors de ce jeu est un bug.

### Palette — 4 valeurs, pas une de plus

```css
:root {
  --bg:          #09090b;  /* fond */
  --text-strong: #e6e6e6;  /* texte principal, fonds de bouton */
  --text-soft:   #999999;  /* texte secondaire, bordures */
  --accent:      #27a4c1;  /* focus, sélection — usage rare */
}
```

La palette est **verrouillée** dans `src/styles/global.css` :

```css
@theme inline {
  --color-*: initial;   /* supprime TOUTES les couleurs Tailwind par défaut */
  --shadow-*: initial;
  --color-bg:     var(--bg);
  --color-strong: var(--text-strong);
  --color-soft:   var(--text-soft);
  --color-accent: var(--accent);
  ...
}
```

**Conséquence pratique :** seuls `bg-bg`, `text-strong`, `text-soft`, `border-soft`,
`text-accent`, `bg-accent`, etc. existent. Écrire `text-red-500` ou
`bg-[#ff0000]` **n'a aucun effet** (classe inconnue) — et un hex en dur est
**interdit**. Pour atténuer, on utilise l'opacité de la palette : `border-soft/50`,
`text-soft/60`.

> Exceptions tolérées : les **valeurs de taille** arbitraires (`text-[14px]`,
> `w-[220px]`, `clamp(...)`) sont normales. C'est le **couleur** en dur qui est
> prohibée. La seule exception couleur de tout le projet est l'icône GitHub
> (§4).

### Typographie

| Rôle | Police | Notes |
|---|---|---|
| Texte courant | **Bahnschrift Light 300** | Non embarquée (police Windows). `font-weight: 300` forcé sur `body`. |
| Boutons | **Consolas** (monospace) | `--font-mono`. |
| Logo « AHP » | **Syne 700** | Embarquée (`src/assets/fonts/syne-700.woff2`, licence OFL). Seul « AHP » l'utilise ; « Launcher » reste en sans gris. |

### Règles de composant

- **Bouton** : fond `strong`, texte `bg`, bordure `2px` `soft`, `border-radius: 0`.
  Effet de survol = **variation de luminosité** (`brightness`), jamais de changement
  de couleur.
- **Carte** : seule exception au rayon — `rounded-xl`. Bordure `soft/50` →
  `soft` + soulèvement de 2 px au survol.
- **Tooltips** : pures CSS (`Tooltip.tsx`), pas de librairie. Deux modes :
  `multiline` (description, largeur fixe 220 px) et par défaut (une ligne).
- **Animations** : discrètes, et **toujours** neutralisées sous
  `prefers-reduced-motion` (déjà géré globalement dans `global.css` — n'ajoute pas
  de `animation` sans vérifier que la règle couvre ton cas).

---

## 4. Conventions de code

- **TypeScript strict.** `npm run typecheck` doit passer. Pas de `any` implicite,
  pas de `@ts-ignore` sans commentaire justifiant.
- **Erreurs Rust typées.** Une erreur expose un **`code`** stable (ex.
  `ASSET_NOT_FOUND`, `EXE_NOT_FOUND`, `LAUNCH_FAILED`) **et** un `message`
  français lisible. Côté front, on affiche le message via `messageOf(error)`.
  Code ≠ message : le code sert à la logique, le message à l'utilisateur.
- **Champs optionnels = `Option<T>` (Rust) / `?: T | null` (TS).** `serde` ignore
  les champs **inconnus** ; un champ absent devient `None`. Ajouter un champ
  optionnel au manifeste ne casse donc pas les autres apps.
- **Nouveau champ de structure Rust = mettre à jour TOUTES les constructions.**
  Rust n'a pas de constructeur implicite : chaque `MaStruct { … }` (y compris
  dans les **fixtures de test**) doit renseigner le nouveau champ, sinon
  `error[E0063]`. Cherche-les toutes :
  `grep -rn "AppConfig {" src-tauri/src/`.
- **Textes en français, accents corrects.** On écrit « écran », pas « ecran ».
- **Commentaires : expliquer le *pourquoi*, pas le *quoi*.** Le *quoi* est dans
  le code ; le commentaire dit pourquoi ce choix existe.

---

## 5. Le manifeste & l'ajout d'un logiciel

**Source de vérité unique : `src-tauri/resources/apps.json`** (embarqué à la
compilation par `include_str!`). Le mock navigateur lit **ce même fichier** : pas
de duplication.

```json
{
  "slug": "logassist",
  "namePrefix": "Log",
  "nameSuffix": "Assist",
  "description": "Texte court affiché sur la carte (3 lignes max).",
  "descriptionLong": "Texte complet révélé en infobulle (optionnel).",
  "repo": "DjoAHP/LogAssist",
  "assetPatterns": ["*_x64_en-US.msi"],
  "detect": { "displayName": "LogAssist" },
  "executable": "LogAssist.exe"
}
```

| Champ | Rôle |
|---|---|
| `slug` | Identifiant interne, **aligné** sur `APP_SLUGS` (TS) et le mock. |
| `namePrefix` + `nameSuffix` | Nom affiché = concaténation (« Log » + « Assist »). |
| `description` | Carte. Tronqué à 3 lignes (`line-clamp-3`). |
| `descriptionLong` | **Optionnel.** Si présent → infobulle au survol de la description. |
| `assetPatterns` | Motifs de fichiers, **ordonnés** (voir règle ci-dessous). |
| `detect.displayName` | Nom recherché dans le **registre Windows** (clé Uninstall). |
| `executable` | **Indice de repli**, pas la source de vérité (voir §6). |

### Règle d'or des installeurs : **le `.msi` d'abord**

> **Dès qu'une release publie à la fois un `.msi` et un `.exe`, le motif `.msi`
> doit venir EN PREMIER** dans `assetPatterns`.

Exemple correct (VaultDev publie les deux) :

```json
"assetPatterns": ["*_x64_en-US.msi", "*_x64-setup.exe"]
```

**Pourquoi ?** (à garder en tête quand tu ajoutes un logiciel)

- Le `.msi` s'installe via `msiexec /i` : installation **silencieuse et
  standardisée**, désinstallation propre, et surtout **`InstallLocation`** et
  `DisplayIcon` sont **plus souvent renseignés** dans le registre → la détection
  de version et la résolution de l'exécutable sont plus fiables (§6).
- Un `setup.exe` interactif peut exiger des clics, ne pas créer la même entrée de
  registre, et rendre la détection aléatoire.

L'ordre des motifs est **décisionnel** : `pick()` les essaie dans l'ordre et
retient le **premier** motif qui correspond **exactement à un** asset.

### Checklist — ajouter un logiciel

1. `src-tauri/resources/apps.json` : ajouter l'entrée (`.msi` d'abord si les deux
   existent).
2. `src/types/launcher.ts` : ajouter le slug à `APP_SLUGS`.
3. `src/assets/logos/index.ts` : importer le logo et compléter `APP_LOGOS`.
   - **SVG** → inline en data-URL (petits SVG) ; **PNG** → fichier dans
     `src/assets/logos/` (servi depuis `'self'`, conforme à la CSP).
   - Un PNG fourni en 1024² doit être **réduit** (≈ 256² suffit pour un affichage
     ≤ 60 px ; c'est plus léger).
4. `src/services/mock.ts` : la clé `LATEST` est de type `Record<AppSlug, string>`
   → **le typecheck impose** d'ajouter la version (mode navigateur).
5. `src-tauri/src/manifest.rs` : le test `loads_embedded_manifest` vérifie
   `apps.len()` → **le mettre à jour** (c'est un garde-fou, pas un obstacle).
6. Mettre à jour la **spec** (`docs/superpowers/specs/…-design.md`, §1 et §6) et
   le **plan** si tu maintiens leur parité.
7. Vérifier (voir §7) puis **valider le Rust sous Windows**.

---

## 6. Pièges rencontrés (à connaître AVANT de toucher au lancement)

Ces bugs ont réellement eu lieu. Ils se reproduiront si tu ignores pourquoi.

- **`DisplayIcon` peut pointer une icône `.ico`, pas un exe.** Un installeur
  Electron/NSIS (comme ToneLab) enregistre `…\app.ico`. Si on « ouvre » ce
  fichier, Windows affiche la boîte **« Sélectionner une application pour ouvrir
  ce fichier .ico »**. `resolve_executable` doit donc **exiger l'extension `.exe`**
  avant d'accepter un `DisplayIcon`.
- **Le nom de l'exécutable peut contenir la version.** ToneLab installe
  `ToneLab-v2.9.14.exe` (via `executableName: 'ToneLab-v' + version` dans son
  `forge.config.ts`), **pas** `ToneLab.exe`. Un nom fixe ne suffit donc pas : le
  scan de dossier **préfère un `.exe` dont le nom commence par le nom de l'app**.
- **Le dossier d'installation contient des binaires de service.**
  `Update.exe` (Squirrel) et le désinstalleur (`unins000.exe`, `*uninstall*`)
  doivent être **exclus** du scan, sinon on risque de lancer l'updater ou le
  désinstalleur à la place de l'application.
- **Le `.sig` n'est pas capté par le motif.** `LogAssist_3.5.2_x64_en-US.msi.sig`
  ne correspond **pas** à `*_x64_en-US.msi` : le glob est **ancré en fin de
  chaîne**. Donc pas de risque d'`ASSET_AMBIGUOUS` avec le `.sig` — mais garde ce
  réflexe en tête pour tout suffixe.
- **Le nom d'asset change selon les époques.** ToneLab a publié tour à tour
  `ToneLab-2.9.14_windows.exe`, `ToneLab-2.9.11.Setup.exe`, `ToneLab-v2.1.4.exe`.
  Comme on lit `releases/latest`, seul le nom **courant** compte — mais un test
  de non-régression fige la convention actuelle pour rendre tout changement
  **visible**.

### Comment on résout l'exécutable (ordre exact)

1. `DisplayIcon` (retirer `,0` et guillemets) **si c'est un `.exe`**.
2. `InstallLocation` + `executable` du manifeste.
3. `InstallLocation` + scan : `.exe` nommé d'après l'app **préféré**, désinstalleur
   et `Update.exe` **exclus**, sinon premier `.exe` restant.
4. `%ProgramFiles%\{nom}\{executable}` puis `%ProgramFiles(x86)%\{nom}\{executable}`.

Aucun résultat → `EXE_NOT_FOUND` (« Lance l'application depuis le menu Démarrer »).

---

## 6bis. Auto-mise à jour du launcher

- Mécanisme : `tauri-plugin-updater` (officiel), piloté **côté Rust** via les
  commandes `check_launcher_update` / `install_launcher_update` et l'événement
  `launcher://update-progress`. Le webview **n'a aucune permission `updater:*`**.
- Endpoint : `https://github.com/DjoAHP/AHP-Launcher/releases/latest/download/latest.json`.
- Chaque release doit publier les installeurs **+ leurs `.sig`** + `latest.json`
  (voir `docs/releasing.md`). La clé privée de signature (`*.key`) ne se committe
  jamais. Sa perte rend toute future mise à jour impossible.
- Mode d'installation Windows : `passive` (petite fenêtre de progression, UAC).

---

## 7. Vérifications — ce qu'on peut prouver, et où

### En WSL (avant chaque commit)

```bash
npm run typecheck   # TS strict
npm test            # Vitest (jsdom) — la suite DOIT être verte
npm run build       # tsc -b + vite build (génère dist/)
```

Contrôle anti-régression de la charte (doit renvoyer `0`) :

```bash
grep -rnoE '(bg|text|border)-\[#[0-9a-fA-F]{3,8}\]' src/ | wc -l
```

Contrôle visuel optionnel : `scripts/screenshots.mjs` (Playwright). ⚠️ **Tuer le
serveur Vite zombie** avant, sinon une version périmée est servie :
`ss -ltnp | grep 5199` puis `kill <pid>`. Le port de test est dédié
(`npx vite --port 5199 --strictPort`) ; laisse > 8 s au premier chargement et
attends un **sélecteur réel** (le `networkidle` ne se déclenche pas toujours).

### Sous Windows (obligatoire dès que le Rust change)

```powershell
cd C:\dev\12_AHP-Launcher\AHP-Launcher_app
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

Si un binaire `tauri` n'est plus reconnu : `Remove-Item node_modules,
package-lock.json` puis `npm install` **depuis PowerShell**.

---

## 8. Git & documentation

- **Commits atomiques**, message court au présent, en français, avec un préfixe
  de type : `feat`, `fix`, `content`, `docs`, `test`, `chore`.
  Ex. : `fix(rust): lance le bon exe — DisplayIcon .ico ignore`.
- **Ne pas committer `dist/`** (généré) ni `node_modules`.
- La **spec** (`docs/superpowers/specs/`) et le **plan**
  (`docs/superpowers/plans/`) sont des **documents vivants** : quand un
  comportement change, on les met à jour. Le plan est maintenu en **parité
  byte-à-byte** avec le code qu'il décrit.
- `docs/windows-validation.md` : checklist de la validation Windows.

---

## 9. Résumé « à faire / à ne pas faire »

**À faire**
- Coder en WSL, **valider le Rust en Windows** (jamais annoncer un test non lancé).
- `.msi` **avant** `.exe` quand les deux existent.
- Vérifier `typecheck` + `test` + `build` avant de committer.
- Expliquer le *pourquoi* dans les commentaires et les messages de commit.

**À ne pas faire**
- Introduire une couleur hors des 4 variables.
- Lancer `npm install` depuis WSL pour « tester ».
- Lancer un `.ico` / un désinstalleur (`unins*.exe`, `Update.exe`).
- Modifier une structure Rust sans mettre à jour **toutes** ses constructions
  (y compris les tests).
- Supposer qu'un nom d'exécutable est fixe.
