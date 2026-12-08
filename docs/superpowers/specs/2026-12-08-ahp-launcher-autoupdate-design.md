# AHP Launcher — Auto-mise à jour du launcher — Spécification de conception

- **Date** : 2026-12-08
- **Statut** : validé par l'utilisateur (design), en attente de relecture de la spec
- **Périmètre** : seconde itération — AHP Launcher sait se mettre à jour lui-même
- **Cible** : Windows 10/11 x64 uniquement
- **Spec parente** : `2026-12-06-ahp-launcher-design.md` (itération 1)

> Cette itération **lève le non-objectif** « Auto-update du launcher lui-même »
> déclaré en §30 / §585 de la spec parente. Le reste de l'itération 1 (catalogue,
> installation des logiciels, lancement) est inchangé.

---

## 1. Contexte et objectif

AHP Launcher installe et lance les logiciels maison AHP. Il ne sait pas, à ce
jour, se mettre à jour lui-même : corriger un bug du launcher oblige
l'utilisateur à retélécharger un installeur à la main.

Cette itération lui ajoute une **auto-mise à jour**, adossée au **plugin officiel
Tauri** `tauri-plugin-updater` : au démarrage, le launcher lit un **manifeste de
release** publié sur son propre dépôt GitHub ; si une version plus récente existe,
un **bandeau discret** apparaît avec un bouton **« Mettre à jour »**.

### Objectifs

1. Détecter une nouvelle version du launcher **au démarrage** (silencieusement)
   et via un **bouton manuel** dans les Paramètres.
2. Afficher un **bandeau** en haut du contenu : « Une mise à jour est disponible :
   v0.1.0 → v0.2.0 » + bouton **« Mettre à jour »** + fermeture (✕).
3. Au clic : télécharger, **vérifier la signature**, installer, puis **relancer**
   automatiquement la nouvelle version.
4. Publier une première release `v0.1.0` (dépôt `DjoAHP/AHP-Launcher`) avec les
   **deux installeurs** (`.exe` NSIS et `.msi`), leurs signatures et le manifeste.

### Non-objectifs (cette itération)

- Canaux de mise à jour (stable / bêta), mises à jour delta, retour arrière.
- Vérification périodique en tâche de fond (on reste sur « au démarrage + manuel »).
- Affichage des notes de version dans l'UI (le champ `notes` existe dans le
  manifeste mais n'est pas affiché).
- Signature de code Authenticode des installeurs (hors périmètre, comme en itération 1).
- Icône de notification système / tray.

---

## 2. Décisions techniques

| Décision | Choix | Pourquoi |
|---|---|---|
| Mécanisme | **`tauri-plugin-updater` (officiel)** | Gère le cas délicat « remplacer l'app qui tourne » : sous Windows il ferme l'app, lance l'installeur, et l'installeur relance. Vérification de signature intégrée. |
| Où vit la logique | **Rust**, exposée par des **commandes Tauri typées** | Respecte le principe « Rust-first » du projet : le webview ne fait que de l'affichage. |
| Permission webview | **Aucune `updater:*`** | On n'ajoute *pas* `updater:default` aux capacités. Le webview n'appelle jamais le plugin directement ; il appelle nos commandes. |
| Déclenchement | Au **démarrage** (silencieux) + **bouton manuel** | Discret, aucun réseau en continu. |
| Mode d'installation Windows | `installMode: "passive"` | Petite fenêtre de progression, sans interaction superflue ; UAC reste déclenché. |
| Stockage de l'`Update` | **Non stocké** : `install` refait un `check` | Évite de dépendre de `Send`/`Sync` d'un type du plugin dans l'état partagé ; coût = une requête HTTP de plus. |

---

## 3. Configuration et dépendances

### `src-tauri/Cargo.toml`

```toml
[dependencies]
# … existant …
tauri-plugin-updater = "2"
```

> ⚠️ La documentation du plugin annonce un MSRV élevé (Rust **1.94**). La
> toolchain Windows doit être à jour (`rustup update`). À vérifier avant tout.

### `src-tauri/tauri.conf.json`

```jsonc
{
  "version": "0.1.0",
  "plugins": {
    "updater": {
      "endpoints": [
        "https://github.com/DjoAHP/AHP-Launcher/releases/latest/download/latest.json"
      ],
      "pubkey": "<clé publique minisign, remplie après génération>",
      "windows": { "installMode": "passive" }
    }
  },
  "bundle": {
    "active": true,
    "targets": ["nsis", "msi"],
    "createUpdaterArtifacts": true
  }
}
```

- `targets` passe de `["nsis"]` à `["nsis", "msi"]` (les **deux** installeurs).
- `createUpdaterArtifacts: true` fait produire les fichiers **`.sig`** à côté de
  chaque installeur ; le build échoue sans la clé privée (variables d'environnement).
- `pubkey` est **obligatoire** et ne peut pas être un chemin de fichier.

### `src-tauri/lib.rs`

```rust
tauri::Builder::default()
    .plugin(tauri_plugin_updater::Builder::new().build())
    // … plugins et commandes existants …
```

### `src-tauri/capabilities/default.json`

**Inchangé.** Aucune permission `updater:default` n'est ajoutée.

---

## 4. Côté Rust

### 4.1 Types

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
    pub phase: String,      // "downloading" | "installing"
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}
```

> La **vérification de signature** est interne au plugin (pendant le
> téléchargement) et instantanée : on n'expose donc que **deux** phases,
> `downloading` puis `installing`. On ne promet pas une phase « vérification »
> que l'on ne peut pas observer fidèlement.

### 4.2 Commandes

| Commande | Signature | Rôle |
|---|---|---|
| `check_launcher_update` | `() -> Option<LauncherUpdate>` | `app.updater()?.check().await?` ; `None` si à jour |
| `install_launcher_update` | `() -> void` | Re-`check`, puis `download_and_install(on_chunk, on_finish)` |

`install_launcher_update` émet `launcher://update-progress` :

- `phase: "downloading"` à chaque bloc (throttle 10 Hz, comme `install_app`),
  avec `downloaded`, `total`, `percent` ;
- `phase: "installing"` au moment où le téléchargement se termine (callback
  `on_download_finish`), juste avant de céder la main à l'installeur.

> **Windows** : `download_and_install` **termine le process** après avoir lancé
> l'installeur. La commande peut donc ne jamais « rendre la main » : c'est
> normal, pas une erreur.

### 4.3 Erreurs

Ajout à `AppError` (mêmes règles : `code` stable + `message` fr) :

| Code | Message |
|---|---|
| `UPDATE_CHECK_FAILED` | Impossible de vérifier les mises à jour ({détail}). |
| `UPDATE_FAILED` | La mise à jour a échoué ({détail}). |

Le détail vient du message du plugin, enveloppé (jamais affiché brut en anglais
sans contexte). Au démarrage, une erreur de vérification est **silencieuse**.

### 4.4 Commandes exposées dans `invoke_handler`

On ajoute `commands::check_launcher_update` et `commands::install_launcher_update`
à la liste existante.

---

## 5. Contrat IPC

```ts
export interface LauncherUpdate {
  currentVersion: string;
  version: string;
  notes: string | null;
}

export type UpdatePhase = "downloading" | "installing";

export interface UpdateProgress {
  phase: UpdatePhase;
  downloaded: number;
  total: number;
  percent: number;
}

// Ajouts à LauncherApi
checkLauncherUpdate(): Promise<LauncherUpdate | null>;
installLauncherUpdate(): Promise<void>;
onUpdateProgress(handler: (progress: UpdateProgress) => void): () => void;
```

Événement : `launcher://update-progress`.

---

## 6. Côté React

### 6.1 `services/launcher.ts`

- `checkLauncherUpdate` → `invoke<LauncherUpdate | null>("check_launcher_update")`.
- `installLauncherUpdate` → `invoke<void>("install_launcher_update")`.
- `onUpdateProgress` → `listen("launcher://update-progress", …)`, avec le même
  schéma de désabonnement **synchrone** que `onInstallProgress`.
- **Mode mock** (webview absente) : adaptateurs locaux (§6.5).

### 6.2 `hooks/useLauncherUpdate.ts` (nouveau)

```ts
interface LauncherUpdateHook {
  update: LauncherUpdate | null;
  phase: UpdatePhase | "idle";
  percent: number;
  check: () => Promise<LauncherUpdate | null>; // force, pour le bouton manuel
  install: () => Promise<void>;
  dismiss: () => void;
}
```

- Vérifie **au montage** (silencieux : toute erreur est avalée, aucun bandeau).
- S'abonne à `launcher://update-progress` pour alimenter `phase`/`percent`.
- `dismiss()` masque le bandeau pour la session courante (réapparaît au prochain
  lancement). Aucune persistance « ignorer cette version » (YAGNI).

### 6.3 `components/UpdateBanner.tsx` (nouveau)

Bandeau en haut de la zone de contenu, **dans la famille visuelle du
`StatusBanner`** existant (bordure `soft`, fond `bg`, pas de rayon) :

- texte : `Une mise à jour est disponible : v{currentVersion} → v{version}` ;
- bouton **« Mettre à jour »** (règles du design : fond `strong`, texte `bg`,
  bordure 2px `soft`, rayon 0, survol = `brightness`, police monospace) ;
- pendant l'installation, libellé et état :
  - `idle` → « Mettre à jour »
  - `downloading` → `{percent} %`
  - `installing` → « Installation… »
  - (bouton désactivé pendant toute la durée) ;
- croix **✕** (repris du `StatusBanner`) pour fermer → `onDismiss`.

### 6.4 Intégration (`App.tsx`, `SettingsPanel.tsx`)

- `App.tsx` monte `useLauncherUpdate`, affiche `UpdateBanner` (s'il y a une mise à
  jour **et** qu'elle n'est pas masquée) **au-dessus** du bandeau d'erreur et de
  la grille des cartes.
- `SettingsPanel.tsx`, section « Mises à jour » : ligne « AHP Launcher v{version} »
  + bouton **« Vérifier les mises à jour du launcher »**. Au clic, appelle
  `check()` et affiche dans `note` : « Une mise à jour est disponible : vX → vY. »
  ou « Vous utilisez la dernière version. ». (Le bouton « Vérifier maintenant »
  existant, qui rafraîchit le **catalogue des logiciels**, reste distinct.)

### 6.5 Mode mock (`services/mock.ts`)

- `mockCheckLauncherUpdate()` : renvoie une mise à jour **uniquement si l'URL
  contient `?update=1`** (`{ currentVersion: "0.1.0", version: "0.2.0" }`),
  sinon `null`. Rend le bandeau testable au navigateur / Playwright sans release.
- `mockInstallLauncherUpdate()` : simule la progression (`downloading` →
  `installing`) via `listeners` + `sleep`, puis se termine (ne ferme pas l'onglet).
- `mockListenUpdate()` : abonnement local, comme `mockListen`.

---

## 7. Process de release et clés de signature

### 7.1 Génération de la paire de clés (une seule fois)

```powershell
npx tauri signer generate -w $HOME\.tauri\ahp-launcher.key
```

- La **clé privée** (et son mot de passe éventuel) reste **hors du dépôt**
  (`%USERPROFILE%\.tauri\`). `*.key` est ajouté au `.gitignore` par précaution.
- La **clé publique** produite est collée dans `tauri.conf.json` → `plugins.updater.pubkey`.
- ⚠️ **Perdre la clé privée = ne plus jamais pouvoir publier de mise à jour** pour
  les versions déjà installées. À sauvegarder.

### 7.2 Build d'une release (sous Windows)

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = "C:\Users\<user>\.tauri\ahp-launcher.key"
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = ""   # si un mot de passe a été mis
npm run tauri build
```

Sorties (noms indicatifs) :

- `src-tauri/target/release/bundle/nsis/AHP Launcher_0.1.0_x64-setup.exe` + `.sig`
- `src-tauri/target/release/bundle/msi/AHP Launcher_0.1.0_x64_en-US.msi` + `.sig`

### 7.3 Manifeste `latest.json`

Non généré par le CLI (c'est `tauri-action` qui le fait en CI). On ajoute donc un
script **`scripts/make-latest-json.mjs`** qui, à partir du dossier de build,
écrit `latest.json` avec les **deux cibles** (le plugin choisit la clé qui
correspond à *comment l'app a été installée*) plus un repli :

```json
{
  "version": "0.1.0",
  "notes": "",
  "pub_date": "2026-12-08T12:00:00Z",
  "platforms": {
    "windows-x86_64-nsis": { "signature": "<contenu de .exe.sig>", "url": "<url encodée de setup.exe>" },
    "windows-x86_64-msi":  { "signature": "<contenu de .msi.sig>", "url": "<url encodée du .msi>" },
    "windows-x86_64":      { "signature": "<idem nsis>",           "url": "<idem setup.exe>" }
  }
}
```

> **Piège vérifié** : GitHub **refuse l'espace** dans le nom d'un asset de
> release — il le remplace par un **point** (`AHP Launcher…` → `AHP.Launcher…`,
> constaté via l'API, y compris au renommage). Le script convertit donc le nom
> local (`githubAssetName`) avant d'encoder l'URL : viser `%20` renvoie **404**.
> Le manifeste doit pointer vers le nom **réellement stocké**.

### 7.4 Publication GitHub

Dépôt **public** `DjoAHP/AHP-Launcher`, tag **`v0.1.0`**, release avec :

- `AHP Launcher_0.1.0_x64-setup.exe` + `.sig`
- `AHP Launcher_0.1.0_x64_en-US.msi` + `.sig`
- **`latest.json`**

L'endpoint `…/releases/latest/download/latest.json` fonctionne dès lors que
`latest.json` est un asset de la release la plus récente.

### 7.5 Documentation

- **Nouveau** `docs/releasing.md` : les étapes ci-dessus, pas à pas.
- `docs/windows-validation.md` : nouvelle étape « tester l'auto-mise à jour ».
- `AGENTS.md` : ajouter l'auto-update et la **gestion de la clé de signature**
  (dont l'avertissement de perte de clé).

---

## 8. Sécurité

| Risque | Mitigation |
|---|---|
| Exécution d'un binaire falsifié | Signature **minisign** vérifiée par le plugin contre `pubkey` ; **impossible à désactiver**. Un manifeste/asset non signé par la clé privée est rejeté. |
| Endpoint détourné | Endpoint fixe en **HTTPS** vers le dépôt officiel ; pas de variable utilisateur. |
| Permission webview | Aucune `updater:*` ; le webview appelle des commandes typées. |
| Fuite de clé privée | Clé hors dépôt, `*.key` ignoré ; avertissement dans la doc. |
| Downgrade / version fantôme | Comparaison SemVer par défaut du plugin (`update.version > current`). |

---

## 9. Catalogue des erreurs (ajouts)

| Code | Message affiché |
|---|---|
| `UPDATE_CHECK_FAILED` | Impossible de vérifier les mises à jour ({détail}). |
| `UPDATE_FAILED` | La mise à jour a échoué ({détail}). |

Le reste du catalogue (itération 1) est inchangé.

---

## 10. Tests et critères d'acceptation

### 10.1 Tests front (Vitest + RTL)

- `UpdateBanner` : rendu du texte `vA → vB`, libellé du bouton par phase
  (`Mettre à jour` / `%` / `Installation…`), désactivation
  pendant l'installation, appel de `onInstall`, appel de `onDismiss` (✕).
- `useLauncherUpdate` : au montage → pas de bandeau si `null` ; bandeau si mise à
  jour ; `dismiss` masque ; `check` force.
- Mode mock : `?update=1` → mise à jour simulée ; sans paramètre → `null`.

### 10.2 Tests Rust

- Sérialisation de `LauncherUpdate` en `camelCase`.
- `UpdateProgress` : calcul du `percent` (0 si `total == 0`).
- (La comparaison de versions est déjà couverte par `version.rs`.)

### 10.3 Dépendance réseau

**Aucun test ne touche le réseau.** La vérification réelle se fait sous Windows
avec une vraie release.

### 10.4 Vérification visuelle

- Playwright à 1280 × 800 avec `?update=1` : contrôle du bandeau (texte, bouton,
  croix, palette), capture d'écran pour revue.

### 10.5 Critères d'acceptation

1. `npm run typecheck`, `npm test`, `npm run build` passent en WSL.
2. Sous Windows, `cargo test` passe (baseline itération 1 + tests ajoutés).
3. `capabilities/default.json` ne contient **aucune** permission `updater:*`.
4. Release `v0.1.0` publiée avec 2 installeurs + 2 `.sig` + `latest.json`.
5. Avec une release `v0.2.0` publiée : au lancement, le bandeau affiche
   « Une mise à jour est disponible : v0.1.0 → v0.2.0 ».
6. Clic « Mettre à jour » → progression → installeur (mode passif) → l'app se
   ferme → la **nouvelle** version se **relance** et le bandeau disparaît.
7. Démarrer hors ligne : **aucun** bandeau (vérification silencieuse), l'app reste
   pleinement utilisable.
8. « Vérifier les mises à jour du launcher » (Paramètres) affiche l'état correct.

---

## 11. Environnement de build

Identique à l'itération 1 (WSL pour coder/tester, **Windows** pour `cargo` et
`tauri build`), **plus** la gestion des variables `TAURI_SIGNING_PRIVATE_KEY*`
au moment du build de release. Voir `docs/releasing.md`.

---

## 12. Risques connus

| Risque | Impact | Mitigation |
|---|---|---|
| MSRV du plugin (Rust 1.94) > toolchain locale | Build impossible | `rustup update` sous Windows avant de commencer |
| Relance auto non garantie (passive / NSIS `/R`) | L'app reste fermée après mise à jour | **À valider** par un vrai test ; sinon, lanceur détaché en repli |
| Perte de la clé privée | Plus aucune mise à jour publiée | Sauvegarde hors dépôt, documentée |
| Espaces dans le nom d'asset | URL du manifeste invalide (404) | GitHub remplace l'espace par un point ; `githubAssetName` aligne l'URL sur le nom stocké (**vérifié sur v0.1.0**) |
| `latest.json` divergant des assets | `TargetsNotFound` | Généré par script à partir des `.sig` réels |
| Mise à jour pendant l'usage | Fermeture inopinée de l'app | Comportement assumé (Windows impose la fermeture) et annoncé par le bandeau |

---

## 13. Hors périmètre explicite (YAGNI)

Canaux (stable/bêta), mises à jour delta, rollback, vérification périodique en
fond, affichage des notes de version, « ignorer cette version », tray/notifications
système, signature Authenticode, support macOS/Linux.
