use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::Manager;

use crate::error::AppError;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub download_dir: PathBuf,
}

impl Settings {
    pub fn default_for(app: &tauri::AppHandle) -> Result<Self, AppError> {
        // `local_data_dir` (et non `data_dir`, qui pointe vers Roaming) :
        // le dossier de téléchargement doit vivre sous `AppData\Local`.
        let base = app
            .path()
            .local_data_dir()
            .map_err(|error| AppError::Unexpected(error.to_string()))?;
        Ok(Self {
            download_dir: base.join("AHP").join("Launcher").join("downloads"),
        })
    }
}

fn config_dir(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|error| AppError::Unexpected(error.to_string()))?;
    std::fs::create_dir_all(&dir).map_err(|error| AppError::Unexpected(error.to_string()))?;
    Ok(dir)
}

pub fn load_or_init(app: &tauri::AppHandle) -> Result<Settings, AppError> {
    let file = config_dir(app)?.join("settings.json");
    let settings = match std::fs::read_to_string(&file) {
        Ok(raw) => serde_json::from_str::<Settings>(&raw).unwrap_or(Settings::default_for(app)?),
        Err(_) => Settings::default_for(app)?,
    };
    let _ = std::fs::create_dir_all(&settings.download_dir);
    write_json(&file, &settings)?;
    Ok(settings)
}

pub fn save(app: &tauri::AppHandle, settings: &Settings) -> Result<(), AppError> {
    write_json(&config_dir(app)?.join("settings.json"), settings)
}

pub fn read_json<T: serde::de::DeserializeOwned>(
    app: &tauri::AppHandle,
    file_name: &str,
) -> Option<T> {
    let raw = std::fs::read_to_string(config_dir(app).ok()?.join(file_name)).ok()?;
    serde_json::from_str(&raw).ok()
}

pub fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), AppError> {
    let raw = serde_json::to_string_pretty(value)
        .map_err(|error| AppError::Unexpected(error.to_string()))?;
    std::fs::write(path, raw).map_err(|_| AppError::SettingsInvalidDir)
}

pub fn cache_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    Ok(config_dir(app)?.join("cache.json"))
}

pub fn is_protected_root(dir: &Path) -> bool {
    let Some(text) = dir.to_str() else {
        return true;
    };
    let trimmed = text.trim_end_matches(['\\', '/']);
    if trimmed.len() <= 2 {
        return true;
    }
    if let Ok(home) = std::env::var("USERPROFILE") {
        if trimmed.eq_ignore_ascii_case(home.trim_end_matches(['\\', '/'])) {
            return true;
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protects_volume_roots() {
        assert!(is_protected_root(Path::new("C:\\")));
        assert!(is_protected_root(Path::new("C:/")));
        assert!(is_protected_root(Path::new("\\\\")));
        assert!(!is_protected_root(Path::new("C:\\AHP\\downloads")));
    }

    #[test]
    fn serializes_download_dir_as_string() {
        let settings = Settings {
            download_dir: PathBuf::from("C:\\AHP\\downloads"),
        };
        let value = serde_json::to_value(&settings).unwrap();
        assert_eq!(value["downloadDir"], "C:\\AHP\\downloads");
    }
}
