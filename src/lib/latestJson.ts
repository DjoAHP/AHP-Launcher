export interface LatestAsset {
  filename: string;
  signature: string;
}

export interface LatestInput {
  version: string;
  pubDate: string;
  /** Dépôt GitHub hébergeant le launcher (défaut : DjoAHP/AHP-Launcher). */
  repo?: string;
  /** Tag de la release (défaut : `v{version}`). */
  tag?: string;
  nsis: LatestAsset;
  msi: LatestAsset;
}

export interface LatestJson {
  version: string;
  notes: string;
  pub_date: string;
  platforms: Record<string, { signature: string; url: string }>;
}

/**
 * Construit le manifeste de mise à jour lu par `tauri-plugin-updater`.
 *
 * Les clés `windows-x86_64-nsis` / `windows-x86_64-msi` correspondent au mode
 * d'installation de l'app ; `windows-x86_64` sert de repli (dev, mode inconnu).
 * Les noms d'assets contiennent des espaces : ils sont percent-encodés.
 */
export function buildLatestJson(input: LatestInput): LatestJson {
  const { version, pubDate, repo = "DjoAHP/AHP-Launcher", tag = `v${version}`, nsis, msi } = input;
  const base = `https://github.com/${repo}/releases/download/${tag}`;
  const entry = (asset: LatestAsset) => ({
    signature: asset.signature,
    url: `${base}/${encodeURIComponent(asset.filename)}`,
  });
  const nsisEntry = entry(nsis);
  return {
    version,
    notes: "",
    pub_date: pubDate,
    platforms: {
      "windows-x86_64-nsis": nsisEntry,
      "windows-x86_64-msi": entry(msi),
      "windows-x86_64": nsisEntry,
    },
  };
}
