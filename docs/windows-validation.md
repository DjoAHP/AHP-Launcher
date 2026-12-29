# Validation Windows — AHP Launcher

Checklist à exécuter **dans PowerShell**, dans `C:\dev\12_AHP-Launcher\AHP-Launcher_app`.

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
cd C:\dev\12_AHP-Launcher\AHP-Launcher_app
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
- [ ] Ouvrir ce lien : les **4 cartes logiciels** apparaissent (ScreenCapt / VaultDev / ToneLab / LogAssist), avec versions `0.2.1`, `1.2.0`, `2.9.14`, `3.5.2`, et la section **Applications Web** affiche les cartes OnStage, PdfToImage et SetLab.
- [ ] L'engrenage ouvre le panneau Paramètres ; `Échap` le ferme ; clic sur le voile le ferme.
- [ ] Cliquer « Télécharger » sur une carte : la progression défile, la carte passe « Installé ».
- [ ] Test d'échec mock : ouvrir `http://localhost:1420/?fail=vaultdev`, cliquer Télécharger sur VaultDev → **bannière d'erreur** rouge/soft en haut, bouton « Réessayer ».
- [ ] La section **Applications Web** affiche OnStage, PdfToImage et SetLab avec leurs logos ; les boutons « Ouvrir l'application web » ouvrent respectivement `https://onstage-ahp.netlify.app/`, `https://pdftoimages.netlify.app/` et `https://setlab-saas.netlify.app/app` dans un nouvel onglet (ou une nouvelle fenêtre selon le navigateur).

Arrêter : `Ctrl+C`.

> C'est ici qu'on itérera le plus vite sur le **design et les états**. Garde ce terminal.

---

## Étape 2 — Tests Rust

```powershell
cd C:\dev\12_AHP-Launcher\AHP-Launcher_app\src-tauri
cargo test
```

- [ ] La première compilation télécharge les dépendances (plusieurs minutes, normal).
- [ ] **37 tests** passent (`test result: ok. 37 passed`), 0 échec.

Détail attendu par module :

| Module | Tests |
|---|---|
| `asset` | 6 |
| `commands` | 3 |
| `error` | 2 |
| `github` | 4 |
| `installer` | 1 |
| `manifest` | 9 |
| `registry` | 5 |
| `settings` | 2 |
| `version` | 5 |
| **Total** | **37** |

- [ ] Formatage propre (optionnel) : `cargo fmt --check` ne signale rien.

> **C'est l'étape la plus probable où une API de crate aura dérivé** (`winreg 0.56`,
> `open 5`, `tauri-plugin-dialog 2`, `chrono`, `thiserror 2`). Si ça échoue, copie-moi
> l'erreur `error[E…]` complète : la correction est localisée.

---

## Étape 3 — Application complète (`tauri dev`)

```powershell
cd C:\dev\12_AHP-Launcher\AHP-Launcher_app
npm run tauri dev
```

- [ ] (Recompilation longue la 1re fois.) Une fenêtre **1280 × 800** s'ouvre.
- [ ] Fenêtre **sans décoration native** (pas de barre de titre Windows).
- [ ] Barre custom visible : logo AHP + « AHP », engrenage, réduire / agrandir / fermer.

Puis, manuellement (critères d'acceptation de la spec §12.4) :

- [ ] **Drag** : glisser la barre de titre déplace la fenêtre.
- [ ] **Réduire / Agrandir / Fermer** fonctionnent ; le **double-clic** sur la barre agrandit/restaure.
- [ ] Les **4 cartes logiciels** affichent les **dernières versions GitHub réelles** (pas celles du mock).
- [ ] **Installer VaultDev** (l'installeur choisi doit être le **`.msi`**, règle « `.msi` d'abord ») : clic « Télécharger » →
  - [ ] la fenêtre se **réduit**,
  - [ ] l'installeur Windows apparaît (fenêtre **msiexec** + UAC),
  - [ ] à la fin, la fenêtre **revient au premier plan**,
  - [ ] le bouton devient **« Lancer »** et affiche **« Installé v1.2.0 »** (version de la release testée).
- [ ] **Relancer** le launcher (`Ctrl+C` puis `npm run tauri dev`) : VaultDev reste « Lancer » (état lu du **registre**, pas de la mémoire).
- [ ] Clic sur l'icône **GitHub** d'une carte : le navigateur ouvre le bon dépôt.
- [ ] Les deux sections **Logiciels** et **Applications Web** sont visibles, séparées par un filet ; le clic sur « Ouvrir l'application web » de OnStage, PdfToImage ou SetLab ouvre le navigateur par défaut ; les icônes GitHub ouvrent `https://github.com/DjoAHP/OnStage`, `https://github.com/DjoAHP/pdf-to-images-app` et `https://github.com/DjoAHP/setlab-saas`.
- [ ] **Paramètres** : changer le dossier, fermer, relancer → le dossier est **persisté**.
- [ ] **Hors-ligne** : couper le Wi-Fi puis relancer → **bannière d'erreur**, et une app **déjà installée** reste lançable avec le cache.

Noter tout écart (visuel, texte, comportement) : on en fera la liste pour l'itération.

---

## Étape 3bis — Protocole de test du système de mise à jour

Objectif : vérifier **bout en bout** qu'une nouvelle release publiée sur un dépôt
est détectée, proposée, installée, puis re-détectée.

Exemple avec **VaultDev** (dépôt `DjoAHP/VaultDev`), mais valable pour les quatre.

### Ce qu'il faut savoir avant de commencer

| Point | Où / quoi |
|---|---|
| **Rafraîchir le catalogue** | Engrenage → section « Mises à jour » → bouton **« Vérifier maintenant »**. C'est le **seul** moyen de forcer un re-fetch (sinon cache de **15 min**). |
| **Version affichée (en-tête de carte)** | Vient de GitHub (`releases/latest`), **hors** pré-release/draft. |
| **Version « Installé vX » (sous la carte)** | Vient du **registre Windows** (clé Uninstall). |
| **Vérification d'intégrité** | **Stricte** : si l'asset n'a pas de `digest` `sha256:`, l'installation échoue (« Fichier corrompu »). GitHub génère le digest à l'upload → normalement présent. |
| **Installeur MSI** | Exécuté via `msiexec /i` → fenêtre standard + **UAC**. Code `0` = succès, `1`/`1602` = annulé. |
| **`.msi` d'abord** | Si la release publie un `.msi` **et** un `.exe`, le `.msi` est choisi (règle du manifeste). |

> ⚠️ `apps.json` est **embarqué à la compilation**. Après toute modification du
> manifeste (ex. réordonner les `assetPatterns`), il faut **relancer**
> `npm run tauri dev` pour que le changement prenne effet.

### Étapes

**0 — État de départ.** La carte VaultDev affiche l'en-tête de la release courante
(ex. `v1.2.0`), la ligne `Installé v1.2.0`, et le bouton **« Lancer »** (preuve que
la détection registre fonctionne).

**1 — Publier une nouvelle version** (côté dépôt) :
- [ ] Bump la version de VaultDev et crée une **release GitHub** (ex. tag `v1.3.0`).
- [ ] Garde la **convention de nommage** des assets : `VaultDev_1.3.0_x64_en-US.msi`
  (et/ou `VaultDev_1.3.0_x64-setup.exe`).

**2 — Forcer la détection.** Engrenage → **« Vérifier maintenant »**.

- [ ] En-tête de la carte : passe de `v1.2.0` à **`v1.3.0`**.
- [ ] Ligne installé : reste `Installé v1.2.0`.
- [ ] Bouton : passe de **« Lancer »** à **« Mettre à jour »**.

**3 — Mettre à jour.** Clic **« Mettre à jour »** :
- [ ] Le bouton défile `%`, `Vérification…`, `Installation…`.
- [ ] Fenêtre **msiexec** + invite **UAC** → accepter.
- [ ] Après installation : `Installé v1.3.0` + bouton **« Lancer »**.

**4 — Lancer.** Clic **« Lancer »** → VaultDev s'ouvre.

### Messages d'erreur et leur cause

- `Aucun fichier Windows correspondant dans la version vX` → nom d'asset non conforme au motif.
- `Fichier corrompu (empreinte invalide)` → asset sans `digest` `sha256:`.
- `Installation terminée mais introuvable dans le registre` → entrée de registre absente.
- `Impossible de localiser l'exécutable` → résolution d'exe à revoir (voir §6 de `AGENTS.md`).

---

## Étape 3ter — Auto-mise à jour du launcher

Objectif : vérifier bout en bout que le launcher met **lui-même** à jour.

**Prérequis** : la clé publique est renseignée dans `plugins.updater.pubkey`, et
une release `v0.1.0` a été publiée **avec** `latest.json` (voir `docs/releasing.md`).

1. Installer le launcher **v0.1.0** via son installeur (`-setup.exe` ou `.msi`)
   — l'updater s'appuie sur le mode d'installation réel.
2. Publier une release **v0.2.0** (mêmes procédure et assets).
3. Lancer le launcher **v0.1.0** installé.

- [x] Un bandeau en haut affiche « Une mise à jour est disponible : v0.1.0 → v0.2.0 ».
- [x] Clic « Mettre à jour » : le bouton défile `%` puis « Installation… ».
- [x] L'installeur s'exécute (mode passif + UAC) ; le launcher se ferme.
- [x] La **v0.2.0** se relance ; le bandeau a disparu.
- [x] Hors ligne (Wi-Fi coupé) : **aucun** bandeau, l'app reste utilisable.
- [x] Paramètres → « Vérifier les mises à jour du launcher » : « Vous utilisez la dernière version. »

> **Validé le 2026-12-08** (releases `v0.1.0` → `v0.2.0`). Signatures minisign des
> binaires `v0.2.0` vérifiées contre la clé publique de `tauri.conf.json`.

> En mode `npm run tauri dev`, l'app n'est pas « installée » : la mise à jour
> réelle doit se tester depuis une version installée.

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
- Front : **86 tests** Vitest verts (`npm test`).
- Build web : `npm run build` OK ; palette verrouillée (aucune couleur hors tokens).
- Métriques UI mesurées conformes au design : barre 60 px, logo 37 px, « AHP » 600,
  grille 3×576 / gap 32 / marge 64, carte rayon 12 px et 360 px, version `#27a4c1`,
  bouton bord 2 px / rayon 0 / fond strong / mono Consolas.
- Sécurité (critère 9) : aucune permission `shell` / `fs` / `opener` / `dialog`, aucun plugin JS.
