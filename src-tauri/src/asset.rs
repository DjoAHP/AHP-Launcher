use glob::Pattern;

#[derive(Debug, PartialEq)]
pub enum PickError {
    NotFound,
    Ambiguous(String),
    InvalidPattern(String),
}

pub fn pick<'a>(assets: &'a [String], patterns: &[String]) -> Result<&'a str, PickError> {
    for pattern in patterns {
        let compiled = Pattern::new(pattern)
            .map_err(|_| PickError::InvalidPattern(pattern.clone()))?;
        let found: Vec<&String> = assets
            .iter()
            .filter(|name| compiled.matches(name))
            .collect();
        match found.len() {
            0 => continue,
            1 => return Ok(found[0].as_str()),
            _ => return Err(PickError::Ambiguous(pattern.clone())),
        }
    }
    Err(PickError::NotFound)
}

pub fn safe_filename(raw: &str) -> Option<String> {
    let name = raw.trim();
    if name.is_empty() || name.len() > 200 {
        return None;
    }
    if name == "." || name == ".." {
        return None;
    }
    if name
        .chars()
        .any(|character| matches!(character, '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
    {
        return None;
    }
    Some(name.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn assets() -> Vec<String> {
        vec![
            "VaultDev_1.2.0_x64-setup.exe".to_string(),
            "VaultDev_1.2.0_x64_en-US.msi".to_string(),
            "VaultDev_1.2.0_x64.dmg".to_string(),
        ]
    }

    #[test]
    fn picks_first_matching_pattern() {
        let patterns = vec![
            "*_x64_en-US.msi".to_string(),
            "*_x64-setup.exe".to_string(),
        ];
        assert_eq!(pick(&assets(), &patterns).unwrap(), "VaultDev_1.2.0_x64_en-US.msi");
    }

    #[test]
    fn falls_back_to_next_pattern() {
        let patterns = vec!["*_arm64.msi".to_string(), "*_x64-setup.exe".to_string()];
        assert_eq!(pick(&assets(), &patterns).unwrap(), "VaultDev_1.2.0_x64-setup.exe");
    }

    #[test]
    fn reports_missing_asset() {
        let patterns = vec!["*_arm64.msi".to_string()];
        assert_eq!(pick(&assets(), &patterns), Err(PickError::NotFound));
    }

    #[test]
    fn reports_ambiguous_pattern() {
        // Le motif doit correspondre à plusieurs fichiers : la fixture ne
        // contient qu'un `.exe`, donc `*.exe` serait ambigu à tort.
        let patterns = vec!["VaultDev*".to_string(), "*_x64-setup.exe".to_string()];
        assert!(matches!(
            pick(&assets(), &patterns),
            Err(PickError::Ambiguous(_))
        ));
    }

    #[test]
    fn picks_real_tonelab_asset() {
        // Noms réels de la release courante (`releases/latest`), figés ici pour
        // verrouiller la convention actuelle : le motif doit ignorer le `.deb`
        // Linux et ne retenir que l'installeur Windows.
        let assets = vec![
            "ToneLab-2.9.14_linux.deb".to_string(),
            "ToneLab-2.9.14_windows.exe".to_string(),
        ];
        let patterns = vec!["*_windows.exe".to_string()];
        assert_eq!(pick(&assets, &patterns).unwrap(), "ToneLab-2.9.14_windows.exe");
    }

    #[test]
    fn sanitizes_file_names() {
        assert_eq!(safe_filename("setup.exe").unwrap(), "setup.exe");
        assert!(safe_filename("../evil.exe").is_none());
        assert!(safe_filename("dossier/evil.exe").is_none());
        assert!(safe_filename("C:evil.exe").is_none());
        assert!(safe_filename("   ").is_none());
    }
}
