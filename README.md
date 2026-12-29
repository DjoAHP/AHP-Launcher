# AHP Launcher

Application de bureau Windows qui centralise le téléchargement, l'installation,
la mise à jour et le lancement des logiciels maison AHP depuis leurs releases
GitHub. Le launcher se met également à jour lui-même.

## Fonctionnalités

- Catalogue de quatre logiciels : ScreenCapt, VaultDev, ToneLab et LogAssist.
- Applications web (OnStage, PdfToImage, SetLab) ouvertes dans le navigateur par défaut, sans installation.
- Téléchargement des installeurs depuis les GitHub Releases de chaque dépôt.
- Vérification de l'empreinte SHA-256 avant installation.
- Installation silencieuse (MSI via `msiexec`) et détection de la version dans le registre Windows.
- Mise à jour d'une application déjà installée.
- Lancement de l'application depuis l'interface.
- Auto-mise à jour du launcher, signature minisign obligatoire.

## Architecture

Toute opération privilégiée vit côté Rust (réseau, fichiers, processus, registre,
dialogue). Le webview React ne fait que de l'affichage et appelle des commandes
Tauri typées ; il ne reçoit aucune permission `shell`, `fs`, `opener`, `dialog`
ou `updater`.

```mermaid
flowchart LR
  UI["Webview React (affichage)"] -->|commandes Tauri| Rust["Backend Rust"]
  Rust -->|HTTPS| GH["GitHub Releases des dépôts AHP"]
  Rust -->|registre, processus, fichiers| Win["Windows"]
```

## Prérequis

| Outil | Usage |
|---|---|
| Node.js 20+ | Frontend (Vite, React 19) |
| Rust + chaîne MSVC | Backend Tauri |
| Windows | La compilation et l'exécution Tauri sont natives Windows |
| WebView2 Runtime | Rendu de l'interface (fourni par Windows 11) |

Le code s'édite sous WSL, mais `npm run tauri dev` et `npm run tauri build`
s'exécutent sous **Windows** (PowerShell).

## Installation

```bash
npm install
```

Sous Windows de préférence : `node_modules` doit contenir les binaires natifs
attendus par Tauri.

## Utilisation

Interface seule, dans le navigateur (données simulées) :

```bash
npm run dev        # http://localhost:1420
```

Application complète, sous Windows :

```powershell
npm run tauri dev      # développement
npm run tauri build    # installeurs NSIS + MSI dans src-tauri/target/release/bundle/
```

Contrôles avant commit :

```bash
npm run typecheck
npm test
npm run build
```

## Contributing

- Dupliquer le dépôt (fork) et créer une branche : `git checkout -b feat/ma-fonctionnalite`.
- Écrire des commits atomiques, au présent, en français, avec un préfixe de type (`feat`, `fix`, `docs`, `test`, `chore`).
- Vérifier avant de pousser : `npm run typecheck && npm test && npm run build`.
- Ouvrir une pull request vers `main`.

## License

Distribué sous licence MIT.
