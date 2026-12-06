use std::path::PathBuf;

use semver::Version;

use crate::manifest::AppConfig;
use crate::version;

#[derive(Debug, Clone)]
pub struct InstalledApp {
    pub version: Option<Version>,
    pub display_icon: Option<PathBuf>,
    pub install_location: Option<PathBuf>,
}

/// 2 = correspondance exacte, 1 = préfixe, 0 = aucune.
pub fn matches_display_name(display: &str, wanted: &str) -> u8 {
    let display = display.trim();
    let wanted = wanted.trim();
    if display.eq_ignore_ascii_case(wanted) {
        2
    } else if display.to_lowercase().starts_with(&wanted.to_lowercase()) {
        1
    } else {
        0
    }
}

#[cfg(windows)]
const UNINSTALL_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";

#[cfg(windows)]
pub fn find_installed(wanted: &str) -> Option<InstalledApp> {
    use winreg::enums::{
        HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WOW64_32KEY, KEY_WOW64_64KEY,
    };
    use winreg::RegKey;

    let mut best: Option<(u8, Version, InstalledApp)> = None;
    let roots = [
        (HKEY_CURRENT_USER, KEY_WOW64_64KEY),
        (HKEY_CURRENT_USER, KEY_WOW64_32KEY),
        (HKEY_LOCAL_MACHINE, KEY_WOW64_64KEY),
        (HKEY_LOCAL_MACHINE, KEY_WOW64_32KEY),
    ];

    for (hive, view) in roots {
        let Ok(root) = RegKey::predef(hive).open_subkey_with_flags(UNINSTALL_KEY, KEY_READ | view)
        else {
            continue;
        };
        for key_name in root.enum_keys().flatten() {
            let Ok(entry) = root.open_subkey_with_flags(&key_name, KEY_READ | view) else {
                continue;
            };
            let Ok(display_name) = entry.get_value::<String, _>("DisplayName") else {
                continue;
            };
            let score = matches_display_name(&display_name, wanted);
            if score == 0 {
                continue;
            }
            let raw_version = entry
                .get_value::<String, _>("DisplayVersion")
                .unwrap_or_default();
            let Some(parsed) = version::normalize(&raw_version) else {
                continue;
            };
            let candidate = InstalledApp {
                version: Some(parsed.clone()),
                display_icon: entry
                    .get_value::<String, _>("DisplayIcon")
                    .ok()
                    .map(PathBuf::from),
                install_location: entry
                    .get_value::<String, _>("InstallLocation")
                    .ok()
                    .filter(|value| !value.trim().is_empty())
                    .map(PathBuf::from),
            };
            let is_better = match &best {
                None => true,
                Some((best_score, best_version, _)) => {
                    score > *best_score || (score == *best_score && parsed > *best_version)
                }
            };
            if is_better {
                best = Some((score, parsed, candidate));
            }
        }
    }

    best.map(|(_, _, app)| app)
}

#[cfg(not(windows))]
pub fn find_installed(_wanted: &str) -> Option<InstalledApp> {
    None
}

pub fn resolve_executable(app: &AppConfig, installed: &InstalledApp) -> Option<PathBuf> {
    if let Some(icon) = &installed.display_icon {
        let raw = icon.to_string_lossy();
        let first = raw.split(',').next().unwrap_or("").trim().trim_matches('"');
        let candidate = PathBuf::from(first);
        if candidate.is_file() {
            return Some(candidate);
        }
    }

    if let Some(location) = &installed.install_location {
        let direct = location.join(&app.executable);
        if direct.is_file() {
            return Some(direct);
        }
        if let Ok(entries) = std::fs::read_dir(location) {
            for entry in entries.flatten() {
                let path = entry.path();
                let is_exe = path
                    .extension()
                    .and_then(|extension| extension.to_str())
                    .map(|extension| extension.eq_ignore_ascii_case("exe"))
                    .unwrap_or(false);
                if is_exe {
                    return Some(path);
                }
            }
        }
    }

    for variable in ["ProgramFiles", "ProgramFiles(x86)"] {
        if let Ok(base) = std::env::var(variable) {
            let candidate = PathBuf::from(base)
                .join(app.display_name())
                .join(&app.executable);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::manifest::DetectConfig;

    fn sample_app() -> AppConfig {
        AppConfig {
            slug: "screencapt".into(),
            name_prefix: "Screen".into(),
            name_suffix: "Capt".into(),
            description: "Capture".into(),
            description_long: None,
            repo: "DjoAHP/ScreenCapt".into(),
            asset_patterns: vec!["*.msi".into()],
            detect: DetectConfig {
                display_name: "ScreenCapt".into(),
            },
            executable: "ScreenCapt.exe".into(),
        }
    }

    #[test]
    fn matches_exact_before_prefix() {
        assert_eq!(matches_display_name("ScreenCapt", "ScreenCapt"), 2);
        assert_eq!(matches_display_name("  screencapt  ", "ScreenCapt"), 2);
        assert_eq!(matches_display_name("ScreenCapt 0.2.1", "ScreenCapt"), 1);
        assert_eq!(matches_display_name("VaultDev", "ScreenCapt"), 0);
    }

    #[test]
    fn resolves_from_install_location() {
        let dir = std::env::temp_dir().join("ahp-launcher-resolve-test");
        std::fs::create_dir_all(&dir).unwrap();
        let executable = dir.join("ScreenCapt.exe");
        std::fs::write(&executable, b"stub").unwrap();

        let installed = InstalledApp {
            version: None,
            display_icon: None,
            install_location: Some(dir.clone()),
        };

        assert_eq!(resolve_executable(&sample_app(), &installed), Some(executable));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn returns_none_without_candidate() {
        // Nom volontairement absent du disque : la recherche de repli sonde
        // `%ProgramFiles%\<nom>\<exe>`, qui existe pour une vraie app installée.
        let app = AppConfig {
            slug: "absent".into(),
            name_prefix: "Introuvable".into(),
            name_suffix: "Zzz".into(),
            description: "Absent".into(),
            description_long: None,
            repo: "DjoAHP/Absent".into(),
            asset_patterns: vec!["*.msi".into()],
            detect: DetectConfig {
                display_name: "IntrouvableZzz".into(),
            },
            executable: "IntrouvableZzz.exe".into(),
        };
        let installed = InstalledApp {
            version: None,
            display_icon: Some(PathBuf::from("C:\\absent\\app.exe,0")),
            install_location: None,
        };
        assert_eq!(resolve_executable(&app, &installed), None);
    }
}
