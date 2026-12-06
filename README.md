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
