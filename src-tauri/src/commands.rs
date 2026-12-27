use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use chrono::Utc;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::asset;
use crate::error::AppError;
use crate::github::{self, Cache};
use crate::installer::{self, RunOutcome};
use crate::manifest::{self, AppConfig, WebAppConfig};
use crate::registry::{self, InstalledApp};
use crate::settings::{self, Settings};
use crate::version;
use tauri_plugin_updater::UpdaterExt;

pub struct AppState {
    pub apps: Vec<AppConfig>,
    pub web_apps: Vec<WebAppConfig>,
    pub http: reqwest::Client,
    pub settings: Mutex<Settings>,
    pub cache: Mutex<Cache>,
    pub version: String,
}

impl AppState {
    pub fn new(app: &AppHandle) -> Result<Self, AppError> {
        let http = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .build()
            .map_err(|error| AppError::Unexpected(error.to_string()))?;
        let manifest = manifest::load()?;
        Ok(Self {
            apps: manifest.apps,
            web_apps: manifest.web_apps,
            http,
            settings: Mutex::new(settings::load_or_init(app)?),
            cache: Mutex::new(settings::read_json::<Cache>(app, "cache.json").unwrap_or_default()),
            version: env!("CARGO_PKG_VERSION").to_string(),
        })
    }
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Status {
    NotInstalled,
    Installed,
    UpdateAvailable,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub slug: String,
    pub name_prefix: String,
    pub name_suffix: String,
    pub description: String,
    pub description_long: Option<String>,
    pub repo_url: String,
    pub latest_version: Option<String>,
    pub installed_version: Option<String>,
    pub status: Status,
    pub executable_found: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WebAppInfo {
    pub slug: String,
    pub name_prefix: String,
    pub name_suffix: String,
    pub description: String,
    pub description_long: Option<String>,
    pub repo_url: String,
    pub url: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub apps: Vec<AppInfo>,
    pub web_apps: Vec<WebAppInfo>,
    pub checked_at: Option<String>,
    pub from_cache: bool,
    pub warning: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct InstallProgress {
    pub slug: String,
    pub phase: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallOutcome {
    pub slug: String,
    pub installed_version: Option<String>,
    pub cancelled: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherUpdate {
    pub current_version: String,
    pub version: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    pub phase: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
}

fn lock_error<T>(_: T) -> AppError {
    AppError::Unexpected("état verrouillé".into())
}

fn emit_progress(
    app: &AppHandle,
    slug: &str,
    phase: &str,
    downloaded: u64,
    total: u64,
    percent: u8,
) {
    let _ = app.emit(
        "install://progress",
        InstallProgress {
            slug: slug.to_string(),
            phase: phase.to_string(),
            downloaded,
            total,
            percent,
        },
    );
}

fn emit_update_progress(app: &AppHandle, phase: &str, downloaded: u64, total: u64, percent: u8) {
    let _ = app.emit(
        "launcher://update-progress",
        UpdateProgress {
            phase: phase.to_string(),
            downloaded,
            total,
            percent,
        },
    );
}

/// Pourcentage borné à 100, 0 si la taille totale est inconnue.
pub(crate) fn update_percent(downloaded: u64, total: u64) -> u8 {
    if total == 0 {
        0
    } else {
        (((downloaded.min(total)) * 100) / total) as u8
    }
}

async fn scan_installed(apps: &[AppConfig]) -> Result<Vec<(String, Option<InstalledApp>)>, AppError> {
    let configs = apps.to_vec();
    tokio::task::spawn_blocking(move || {
        configs
            .iter()
            .map(|config| {
                (
                    config.slug.clone(),
                    registry::find_installed(&config.detect.display_name),
                )
            })
            .collect()
    })
    .await
    .map_err(|error| AppError::Unexpected(error.to_string()))
}

fn web_app_infos(web_apps: &[WebAppConfig]) -> Vec<WebAppInfo> {
    web_apps
        .iter()
        .map(|config| WebAppInfo {
            slug: config.slug.clone(),
            name_prefix: config.name_prefix.clone(),
            name_suffix: config.name_suffix.clone(),
            description: config.description.clone(),
            description_long: config.description_long.clone(),
            repo_url: format!("https://github.com/{}", config.repo),
            url: config.url.clone(),
        })
        .collect()
}

async fn build_catalog(
    app: &AppHandle,
    state: &AppState,
    force: bool,
) -> Result<Catalog, AppError> {
    let cached = { state.cache.lock().map_err(lock_error)?.clone() };
    let mut entries = cached.apps.clone();
    let mut warnings: Vec<String> = Vec::new();
    let mut fetched = false;

    if force || !cached.is_fresh() {
        let outcome = github::fetch_all(&state.http, &state.apps, &state.version).await;
        for fresh in outcome.apps {
            entries.retain(|entry| entry.repo != fresh.repo);
            entries.push(fresh);
            fetched = true;
        }
        warnings = outcome.warnings;
    }

    if entries.is_empty() {
        return Err(AppError::GhUnreachable);
    }

    let checked_at = if fetched {
        let value = Some(Utc::now().to_rfc3339());
        let cache = Cache {
            checked_at: value.clone(),
            apps: entries.clone(),
        };
        if let Ok(path) = settings::cache_path(app) {
            let _ = settings::write_json(&path, &cache);
        }
        *state.cache.lock().map_err(lock_error)? = cache;
        value
    } else {
        cached.checked_at.clone()
    };

    let installed = scan_installed(&state.apps).await?;
    let mut apps = Vec::with_capacity(state.apps.len());

    for config in &state.apps {
        let entry = entries.iter().find(|entry| entry.repo == config.repo);
        let latest = entry.and_then(|entry| version::normalize(&entry.version));
        let installed_app = installed
            .iter()
            .find(|(slug, _)| slug == &config.slug)
            .and_then(|(_, installed)| installed.as_ref());
        let installed_version = installed_app.and_then(|installed| installed.version.clone());

        let status = if installed_version.is_none() {
            Status::NotInstalled
        } else if version::is_newer(installed_version.as_ref(), latest.as_ref()) {
            Status::UpdateAvailable
        } else {
            Status::Installed
        };

        let executable_found = installed_app
            .map(|installed| registry::resolve_executable(config, installed).is_some())
            .unwrap_or(false);

        apps.push(AppInfo {
            slug: config.slug.clone(),
            name_prefix: config.name_prefix.clone(),
            name_suffix: config.name_suffix.clone(),
            description: config.description.clone(),
            description_long: config.description_long.clone(),
            repo_url: entry
                .map(|entry| entry.repo_url.clone())
                .unwrap_or_else(|| format!("https://github.com/{}", config.repo)),
            latest_version: latest.map(|value| value.to_string()),
            installed_version: installed_version.map(|value| value.to_string()),
            status,
            executable_found,
        });
    }

    Ok(Catalog {
        apps,
        web_apps: web_app_infos(&state.web_apps),
        checked_at,
        from_cache: !fetched || !warnings.is_empty(),
        warning: if warnings.is_empty() {
            None
        } else {
            Some(warnings.join(" · "))
        },
    })
}

#[tauri::command]
pub async fn get_catalog(
    app: AppHandle,
    state: State<'_, AppState>,
    force: bool,
) -> Result<Catalog, AppError> {
    build_catalog(&app, &state, force).await
}

#[tauri::command]
pub async fn refresh_versions(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Catalog, AppError> {
    build_catalog(&app, &state, true).await
}

#[tauri::command]
pub async fn install_app(
    app: AppHandle,
    state: State<'_, AppState>,
    slug: String,
) -> Result<InstallOutcome, AppError> {
    let config = state
        .apps
        .iter()
        .find(|item| item.slug == slug)
        .cloned()
        .ok_or_else(|| AppError::ManifestInvalid(format!("logiciel inconnu : {slug}")))?;

    let release = github::fetch_release(&state.http, &config, &state.version).await?;
    let settings = { state.settings.lock().map_err(lock_error)?.clone() };
    std::fs::create_dir_all(&settings.download_dir).map_err(|_| AppError::SettingsInvalidDir)?;

    let filename = asset::safe_filename(&release.asset_name)
        .ok_or_else(|| AppError::DownloadFailed("nom de fichier invalide".into()))?;
    let destination = settings.download_dir.join(filename);

    emit_progress(&app, &slug, "downloading", 0, release.asset_size, 0);
    let mut last_emit = Instant::now() - Duration::from_millis(200);
    let progress_handle = app.clone();
    let progress_slug = slug.clone();
    let path = installer::download(
        &state.http,
        &release.asset_url,
        &destination,
        release.asset_size,
        release.digest.as_deref(),
        move |downloaded, total| {
            if last_emit.elapsed() >= Duration::from_millis(100) || downloaded >= total {
                last_emit = Instant::now();
                let percent = if total > 0 {
                    ((downloaded * 100) / total).min(100) as u8
                } else {
                    0
                };
                emit_progress(
                    &progress_handle,
                    &progress_slug,
                    "downloading",
                    downloaded,
                    total,
                    percent,
                );
            }
        },
    )
    .await?;

    emit_progress(&app, &slug, "verifying", release.asset_size, release.asset_size, 100);
    emit_progress(&app, &slug, "installing", release.asset_size, release.asset_size, 100);

    let window = app.get_webview_window("main");
    if let Some(handle) = &window {
        let _ = handle.minimize();
    }

    let install_path = path.clone();
    let outcome = tokio::task::spawn_blocking(move || installer::run_installer(&install_path))
        .await
        .map_err(|error| AppError::Unexpected(error.to_string()))??;

    if let Some(handle) = &window {
        let _ = handle.unminimize();
        let _ = handle.set_focus();
    }

    if outcome == RunOutcome::Cancelled {
        let _ = std::fs::remove_file(&path);
        return Ok(InstallOutcome {
            slug,
            installed_version: None,
            cancelled: true,
        });
    }

    let mut detected: Option<String> = None;
    for _ in 0..5 {
        let wanted = config.detect.display_name.clone();
        let found = tokio::task::spawn_blocking(move || registry::find_installed(&wanted))
            .await
            .map_err(|error| AppError::Unexpected(error.to_string()))?;
        if let Some(found) = found {
            detected = found.version.map(|value| value.to_string());
            break;
        }
        tokio::time::sleep(Duration::from_millis(1000)).await;
    }

    let _ = std::fs::remove_file(&path);
    let result = InstallOutcome {
        slug: slug.clone(),
        installed_version: detected,
        cancelled: false,
    };
    let _ = app.emit("install://done", &result);
    Ok(result)
}

#[tauri::command]
pub async fn launch_app(state: State<'_, AppState>, slug: String) -> Result<(), AppError> {
    let config = state
        .apps
        .iter()
        .find(|item| item.slug == slug)
        .cloned()
        .ok_or_else(|| AppError::ManifestInvalid(format!("logiciel inconnu : {slug}")))?;

    let wanted = config.detect.display_name.clone();
    let found = tokio::task::spawn_blocking(move || registry::find_installed(&wanted))
        .await
        .map_err(|error| AppError::Unexpected(error.to_string()))?;
    let installed = found.ok_or(AppError::DetectNotFound)?;
    let executable = registry::resolve_executable(&config, &installed).ok_or(AppError::ExeNotFound)?;

    open::that(&executable).map_err(|_| AppError::LaunchFailed(config.display_name()))
}

#[tauri::command]
pub fn open_repo(state: State<'_, AppState>, slug: String) -> Result<(), AppError> {
    let (display, repo) = if let Some(config) = state.apps.iter().find(|item| item.slug == slug) {
        (config.display_name(), config.repo.clone())
    } else if let Some(config) = state.web_apps.iter().find(|item| item.slug == slug) {
        (config.display_name(), config.repo.clone())
    } else {
        return Err(AppError::ManifestInvalid(format!("logiciel inconnu : {slug}")));
    };

    let url = format!("https://github.com/{repo}");
    open::that(url).map_err(|_| AppError::LaunchFailed(display))
}

#[tauri::command]
pub fn open_web_app(state: State<'_, AppState>, slug: String) -> Result<(), AppError> {
    let config = state
        .web_apps
        .iter()
        .find(|item| item.slug == slug)
        .ok_or_else(|| AppError::ManifestInvalid(format!("application web inconnue : {slug}")))?;

    open::that(&config.url).map_err(|_| AppError::LaunchFailed(config.display_name()))
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<Settings, AppError> {
    Ok(state.settings.lock().map_err(lock_error)?.clone())
}

#[tauri::command]
pub async fn pick_download_dir(app: AppHandle) -> Result<Option<String>, AppError> {
    use tauri_plugin_dialog::DialogExt;

    let (sender, receiver) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |folder| {
        let picked = folder
            .and_then(|file_path| file_path.into_path().ok())
            .map(|path| path.to_string_lossy().to_string());
        let _ = sender.send(picked);
    });
    receiver
        .await
        .map_err(|error| AppError::Unexpected(error.to_string()))
}

#[tauri::command]
pub fn set_download_dir(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> Result<Settings, AppError> {
    let directory = PathBuf::from(&path);
    if !directory.is_dir() {
        return Err(AppError::SettingsInvalidDir);
    }
    let probe = directory.join(".ahp-write-test");
    std::fs::write(&probe, b"ok").map_err(|_| AppError::SettingsInvalidDir)?;
    let _ = std::fs::remove_file(&probe);

    let settings = Settings {
        download_dir: directory,
    };
    settings::save(&app, &settings)?;
    *state.settings.lock().map_err(lock_error)? = settings.clone();
    Ok(settings)
}

#[tauri::command]
pub fn open_download_dir(state: State<'_, AppState>) -> Result<(), AppError> {
    let directory = state.settings.lock().map_err(lock_error)?.download_dir.clone();
    open::that(directory).map_err(|error| AppError::Unexpected(error.to_string()))
}

#[tauri::command]
pub fn clear_downloads(state: State<'_, AppState>) -> Result<(), AppError> {
    let directory = state.settings.lock().map_err(lock_error)?.download_dir.clone();
    if settings::is_protected_root(&directory) {
        return Err(AppError::SettingsInvalidDir);
    }
    let entries =
        std::fs::read_dir(&directory).map_err(|_| AppError::SettingsInvalidDir)?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let _ = std::fs::remove_dir_all(&path);
        } else {
            let _ = std::fs::remove_file(&path);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn get_launcher_version(state: State<'_, AppState>) -> Result<String, AppError> {
    Ok(state.version.clone())
}

#[tauri::command]
pub async fn check_launcher_update(app: AppHandle) -> Result<Option<LauncherUpdate>, AppError> {
    let updater = app
        .updater()
        .map_err(|error| AppError::UpdateCheckFailed(error.to_string()))?;
    let update = updater
        .check()
        .await
        .map_err(|error| AppError::UpdateCheckFailed(error.to_string()))?;
    Ok(update.map(|update| LauncherUpdate {
        current_version: update.current_version,
        version: update.version,
        notes: update.body,
    }))
}

#[tauri::command]
pub async fn install_launcher_update(app: AppHandle) -> Result<(), AppError> {
    let updater = app
        .updater()
        .map_err(|error| AppError::UpdateFailed(error.to_string()))?;
    let update = updater
        .check()
        .await
        .map_err(|error| AppError::UpdateFailed(error.to_string()))?
        .ok_or_else(|| AppError::UpdateFailed("aucune mise à jour disponible".into()))?;

    let mut last_emit = Instant::now() - Duration::from_millis(200);
    let chunk_handle = app.clone();
    let on_chunk = move |chunk: usize, total: Option<u64>| {
        if last_emit.elapsed() >= Duration::from_millis(100) {
            last_emit = Instant::now();
            let total = total.unwrap_or(0);
            let downloaded = chunk as u64;
            emit_update_progress(
                &chunk_handle,
                "downloading",
                downloaded,
                total,
                update_percent(downloaded, total),
            );
        }
    };

    let finish_handle = app.clone();
    let on_finish = move || {
        emit_update_progress(&finish_handle, "installing", 0, 0, 100);
    };

    // Sous Windows, `download_and_install` termine le process après avoir
    // lancé l'installeur : on ne repasse donc pas forcément par le `Ok(())`.
    update
        .download_and_install(on_chunk, on_finish)
        .await
        .map_err(|error| AppError::UpdateFailed(error.to_string()))?;
    Ok(())
}

#[cfg(test)]
mod update_tests {
    use super::*;

    #[test]
    fn update_percent_bornes() {
        assert_eq!(update_percent(0, 0), 0);
        assert_eq!(update_percent(50, 100), 50);
        assert_eq!(update_percent(100, 100), 100);
        // Un dépassement ne doit jamais sortir de [0, 100].
        assert_eq!(update_percent(200, 100), 100);
    }

    #[test]
    fn serialise_launcher_update_en_camel_case() {
        let value = serde_json::to_value(LauncherUpdate {
            current_version: "0.1.0".into(),
            version: "0.2.0".into(),
            notes: Some("corrections".into()),
        })
        .unwrap();
        assert_eq!(value["currentVersion"], "0.1.0");
        assert_eq!(value["version"], "0.2.0");
        assert_eq!(value["notes"], "corrections");
    }

    #[test]
    fn serialise_web_app_info_en_camel_case() {
        let value = serde_json::to_value(WebAppInfo {
            slug: "onstage".into(),
            name_prefix: "On".into(),
            name_suffix: "Stage".into(),
            description: "Gestion des concerts".into(),
            description_long: None,
            repo_url: "https://github.com/DjoAHP/OnStage".into(),
            url: "https://onstage-ahp.netlify.app/".into(),
        })
        .unwrap();
        assert_eq!(value["slug"], "onstage");
        assert_eq!(value["namePrefix"], "On");
        assert_eq!(value["nameSuffix"], "Stage");
        assert_eq!(value["repoUrl"], "https://github.com/DjoAHP/OnStage");
        assert_eq!(value["url"], "https://onstage-ahp.netlify.app/");
    }
}
