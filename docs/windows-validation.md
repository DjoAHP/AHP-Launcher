# Validation Windows — AHP Launcher

Checklist à exécuter **dans PowerShell**, dans `C:\dev\12_AHP-Luncher\AHP-Luncher_app`.

> Pourquoi sous Windows et pas sous WSL ? Tauri compile du **Rust natif Windows** et les
> plugins (`tauri-plugin-dialog`) lient des binaires Windows. WSL n'a ni `rustc` ni ces
> binaires : tout ce qui suit est vérifiable uniquement ici.

Coche chaque case au fur et à mesure. Si une commande échoue, **arrête-toi et copie-moi
la sortie** (voir « Que me renvoyer » en bas) : on corrigera avant d'avancer.

---

## Étape 0 — Nettoyage et réinstallation propre

Le `node_modules` actuel a été installé **sous WSL** : son CLI Tauri est la variante
`linux-x64-gnu`, inutilisable sous Windows. Il faut repartir propre.

```powershell
cd C:\dev\12_AHP-Luncher\AHP-Luncher_app
Remove-Item -Recurse -Force node_modules, src-tauri\target -ErrorAction SilentlyContinue
Remove-Item -Force package-lock.json -ErrorAction SilentlyContinue
npm install
```

- [ ] `npm install` se termine sans erreur.
- [ ] Contrôle : `ls node_modules\@tauri-apps` doit contenir `cli-win32-x64-msvc` (et **plus** `cli-linux-x64-gnu`).

```powershell
ls node_modules\@tauri-apps
```

- [ ] Toolchain Rust présente :

```powershell
rustc --version
cargo --version
```

Attendu : `rustc 1.7x` (≥ 1.77.2, la `rust-version` du `Cargo.toml`) et `cargo 1.7x`.
Si absent : installer via <https://rustup.rs> (toolchain `msvc`), puis **fermer/rouvrir** PowerShell.

- [ ] WebView2 présent (Windows 10/11 l'ont d'origine). Sinon : « WebView2 Runtime » chez Microsoft.

---

## Étape 1 — Fumée rapide dans le navigateur (sans Rust)

Valide que `npm install` et l'UI fonctionnent, **sans** compiler le Rust. Le service bascule
automatiquement sur l'adaptateur **mock** quand la webview Tauri est absente.

```powershell
npm run dev
```

- [ ] Le serveur affiche `http://localhost:1420/`.
- [ ] Ouvrir ce lien : les **3 cartes** apparaissent (ScreenCapt / VaultDev / ToneLab), avec versions `0.2.1`, `1.2.0`, `2.9.14`.
- [ ] L'engrenage ouvre le panneau Paramètres ; `Échap` le ferme ; clic sur le voile le ferme.
- [ ] Cliquer « Télécharger » sur une carte : la progression défile, la carte passe « Installé ».
- [ ] Test d'échec mock : ouvrir `http://localhost:1420/?fail=vaultdev`, cliquer Télécharger sur VaultDev → **bannière d'erreur** rouge/soft en haut, bouton « Réessayer ».

Arrêter : `Ctrl+C`.

> C'est ici qu'on itérera le plus vite sur le **design et les états**. Garde ce terminal.

---

## Étape 2 — Tests Rust

```powershell
cd C:\dev\12_AHP-Luncher\AHP-Luncher_app\src-tauri
cargo test
```

- [ ] La première compilation télécharge les dépendances (plusieurs minutes, normal).
- [ ] **26 tests** passent (`test result: ok. 26 passed`), 0 échec.

Détail attendu par module :

| Module | Tests |
|---|---|
| `asset` | 5 |
| `error` | 2 |
| `github` | 4 |
| `installer` | 1 |
| `manifest` | 4 |
| `registry` | 3 |
| `settings` | 2 |
| `version` | 5 |
| **Total** | **26** |

- [ ] Formatage propre (optionnel) : `cargo fmt --check` ne signale rien.

> **C'est l'étape la plus probable où une API de crate aura dérivé** (`winreg 0.56`,
> `open 5`, `tauri-plugin-dialog 2`, `chrono`, `thiserror 2`). Si ça échoue, copie-moi
> l'erreur `error[E…]` complète : la correction est localisée.

---

## Étape 3 — Application complète (`tauri dev`)

```powershell
cd C:\dev\12_AHP-Luncher\AHP-Luncher_app
npm run tauri dev
```

- [ ] (Recompilation longue la 1re fois.) Une fenêtre **1280 × 800** s'ouvre.
- [ ] Fenêtre **sans décoration native** (pas de barre de titre Windows).
- [ ] Barre custom visible : logo AHP + « AHP », engrenage, réduire / agrandir / fermer.

Puis, manuellement (critères d'acceptation de la spec §12.4) :

- [ ] **Drag** : glisser la barre de titre déplace la fenêtre.
- [ ] **Réduire / Agrandir / Fermer** fonctionnent ; le **double-clic** sur la barre agrandit/restaure.
- [ ] Les **3 cartes** affichent les **dernières versions GitHub réelles** (pas celles du mock).
- [ ] **Installer VaultDev** : clic « Télécharger » →
  - [ ] la fenêtre se **réduit**,
  - [ ] l'installeur Windows apparaît,
  - [ ] à la fin, la fenêtre **revient au premier plan**,
  - [ ] le bouton devient **« Lancer »** et affiche **« Installé v1.2.0 »**.
- [ ] **Relancer** le launcher (`Ctrl+C` puis `npm run tauri dev`) : VaultDev reste « Lancer » (état lu du **registre**, pas de la mémoire).
- [ ] Clic sur l'icône **GitHub** d'une carte : le navigateur ouvre le bon dépôt.
- [ ] **Paramètres** : changer le dossier, fermer, relancer → le dossier est **persisté**.
- [ ] **Hors-ligne** : couper le Wi-Fi puis relancer → **bannière d'erreur**, et une app **déjà installée** reste lançable avec le cache.

Noter tout écart (visuel, texte, comportement) : on en fera la liste pour l'itération.

---

## Étape 4 — Build de production (installeur NSIS)

À ne faire qu'après validation du dev.

```powershell
npm run tauri build
```

- [ ] Build sans erreur.
- [ ] Installeur produit :
  `src-tauri\target\release\bundle\nsis\AHP Launcher_0.1.0_x64-setup.exe`

---

## Dépannage — cas connus

| Symptôme | Cause probable | Action |
|---|---|---|
| `tauri : commande introuvable` ou erreur au lancement de `npm run tauri dev` | `node_modules` installé sous WSL (binaire Linux) | Refaire **Étape 0** |
| `error: linker 'link.exe' not found` | Toolchain MSVC manquante | Installer « Build Tools for Visual Studio » (C++), ou `rustup default stable-msvc` |
| `cargo`/`rustc` introuvable après install | PATH non rechargé | Fermer/rouvrir PowerShell |
| Fenêtre sans WebView (page blanche) | WebView2 absent | Installer « WebView2 Runtime » |
| L'installeur MSI demande des droits admin refusés (UAC) | MSI machine-wide | Attendu : le code 1602/1603 est traduit en message, l'état reste inchangé |

---

## Que me renvoyer (en cas d'échec)

Pour chaque étape rouge, copie-moi :

1. La **commande** exacte tapée.
2. **L'intégralité** de la sortie, en particulier les blocs `error[E…]` / `error:`.
3. La version de Rust : `rustc --version`.

Avec ça, je corrige le point précis, on re-teste, puis on passe à l'itération suivante
(design, états, ou fonctionnalités).

---

## Rappel — ce qui est déjà validé en WSL

- TypeScript : `npm run typecheck` OK.
- Front : **43 tests** Vitest verts (`npm test`).
- Build web : `npm run build` OK ; palette verrouillée (aucune couleur hors tokens).
- Métriques UI mesurées conformes au design : barre 60 px, logo 37 px, « AHP » 600,
  grille 3×576 / gap 32 / marge 64, carte rayon 12 px et 360 px, version `#27a4c1`,
  bouton bord 2 px / rayon 0 / fond strong / mono Consolas.
- Sécurité (critère 9) : aucune permission `shell` / `fs` / `opener` / `dialog`, aucun plugin JS.
