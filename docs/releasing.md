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

### Version portable (clé USB)

Le build produit aussi le binaire brut `src-tauri/target/release/ahp-launcher.exe`
(frontend embarqué, sans installation). Pour le copier dans `portable/` sous le
nom `AHP-Launcher-<version>-portable.exe` :

```powershell
npm run tauri build     # si ce n'est pas déjà fait
npm run portable
```

`npm run build:portable` enchaîne les deux. La version vient de
`tauri.conf.json` ; le script vérifie que `package.json` et `Cargo.toml` sont
alignés et supprime les anciens `*-portable.exe` de `portable/`. Le dossier
`portable/` est ignoré par git.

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

> ⚠️ **GitHub refuse l'espace dans les noms d'assets** : il le remplace par un
> point (`AHP Launcher…` devient `AHP.Launcher…`). `latest.json` doit donc viser
> le nom **réellement stocké** — c'est ce que fait `githubAssetName` dans le
> générateur. Une URL `%20` renvoie **404**. Vérifié sur `v0.1.0`.

L'endpoint `.../releases/latest/download/latest.json` lit le manifeste de la
release la plus récente.

## 5. Vérifier

Installe la version précédente, publie la nouvelle, relance : le bandeau doit
apparaître (voir `docs/windows-validation.md`).
