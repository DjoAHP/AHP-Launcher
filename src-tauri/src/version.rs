use semver::Version;

/// Normalise une version brute : tag GitHub (`v1.2.0`) ou `DisplayVersion` du
/// registre Windows.
///
/// Deux pièges réels, tous deux alignés sur `src/lib/versions.ts` :
/// - le registre MSI/WiX écrit souvent quatre segments (`1.0.0.0`), or
///   `semver` n'en accepte que trois : on tronque le surplus, sinon toute
///   application installée serait détectée comme « non installée » ;
/// - on ignore le suffixe pré-release (`1.0.0-rc.1` == `1.0.0`) et on complète
///   les segments manquants (`1.2` == `1.2.0`), comme l'UI.
pub fn normalize(raw: &str) -> Option<Version> {
    let trimmed = raw.trim();
    let without_prefix = trimmed
        .strip_prefix('v')
        .or_else(|| trimmed.strip_prefix('V'))
        .unwrap_or(trimmed);
    let core = without_prefix
        .split(['-', '+'])
        .next()
        .unwrap_or(without_prefix);
    let mut parts: Vec<&str> = core.split('.').collect();
    parts.truncate(3);
    while parts.len() < 3 {
        parts.push("0");
    }
    Version::parse(&parts.join(".")).ok()
}

pub fn is_newer(installed: Option<&Version>, latest: Option<&Version>) -> bool {
    match (installed, latest) {
        (Some(current), Some(available)) => available > current,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_prefixes() {
        assert_eq!(normalize("v1.2.0").unwrap().to_string(), "1.2.0");
        assert_eq!(normalize(" 2.9.14 ").unwrap().to_string(), "2.9.14");
        assert_eq!(normalize("V0.2.1").unwrap().to_string(), "0.2.1");
    }

    #[test]
    fn normalizes_registry_four_segment_versions() {
        assert_eq!(normalize("1.0.0.0").unwrap().to_string(), "1.0.0");
        assert_eq!(normalize("0.2.1.0").unwrap().to_string(), "0.2.1");
        assert_eq!(normalize("1.2").unwrap().to_string(), "1.2.0");
    }

    #[test]
    fn ignores_prerelease_suffixes() {
        assert_eq!(normalize("1.0.0-rc.1").unwrap().to_string(), "1.0.0");
    }

    #[test]
    fn rejects_invalid_versions() {
        assert!(normalize("latest").is_none());
        assert!(normalize("").is_none());
    }

    #[test]
    fn compares_versions() {
        let installed = normalize("1.0.0").unwrap();
        let latest = normalize("1.1.0").unwrap();
        assert!(is_newer(Some(&installed), Some(&latest)));
        assert!(!is_newer(Some(&latest), Some(&installed)));
        assert!(!is_newer(None, Some(&latest)));
    }
}
