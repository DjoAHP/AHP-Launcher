use std::time::Duration;

use chrono::{DateTime, Local, Utc};
use serde::{Deserialize, Serialize};

use crate::asset::{self, PickError};
use crate::error::AppError;
use crate::manifest::AppConfig;
use crate::version;

const CACHE_TTL_SECONDS: i64 = 900;

#[derive(Debug, Deserialize)]
pub struct GhAsset {
    pub name: String,
    pub browser_download_url: String,
    pub size: u64,
    pub digest: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct GhRelease {
    pub tag_name: String,
    pub html_url: String,
    pub assets: Vec<GhAsset>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CachedApp {
    pub repo: String,
    pub tag: String,
    pub version: String,
    pub asset_name: String,
    pub asset_url: String,
    pub asset_size: u64,
    pub asset_digest: Option<String>,
    pub repo_url: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cache {
    pub checked_at: Option<String>,
    #[serde(default)]
    pub apps: Vec<CachedApp>,
}

impl Cache {
    pub fn is_fresh(&self) -> bool {
        self.checked_at
            .as_deref()
            .and_then(|raw| DateTime::parse_from_rfc3339(raw).ok())
            .map(|moment| {
                Utc::now()
                    .signed_duration_since(moment.with_timezone(&Utc))
                    .num_seconds()
                    < CACHE_TTL_SECONDS
            })
            .unwrap_or(false)
    }
}

#[derive(Debug, Clone)]
pub struct ReleaseInfo {
    pub version: String,
    pub tag: String,
    pub asset_name: String,
    pub asset_url: String,
    pub asset_size: u64,
    pub digest: Option<String>,
    pub repo_url: String,
}

#[derive(Debug, Default)]
pub struct FetchOutcome {
    pub apps: Vec<CachedApp>,
    pub warnings: Vec<String>,
}

pub async fn fetch_all(
    client: &reqwest::Client,
    apps: &[AppConfig],
    user_agent: &str,
) -> FetchOutcome {
    let mut outcome = FetchOutcome::default();
    for app in apps {
        match fetch_release(client, app, user_agent).await {
            Ok(release) => outcome.apps.push(CachedApp {
                repo: app.repo.clone(),
                tag: release.tag,
                version: release.version,
                asset_name: release.asset_name,
                asset_url: release.asset_url,
                asset_size: release.asset_size,
                asset_digest: release.digest,
                repo_url: release.repo_url,
            }),
            Err(error) => outcome.warnings.push(error.to_string()),
        }
    }
    outcome
}

pub async fn fetch_release(
    client: &reqwest::Client,
    app: &AppConfig,
    user_agent: &str,
) -> Result<ReleaseInfo, AppError> {
    let url = format!("https://api.github.com/repos/{}/releases/latest", app.repo);
    let response = client
        .get(url)
        .header("User-Agent", user_agent)
        .header("Accept", "application/vnd.github+json")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .timeout(Duration::from_secs(10))
        .send()
        .await
        .map_err(|_| AppError::GhUnreachable)?;

    let status = response.status();
    if status == reqwest::StatusCode::NOT_FOUND {
        return Err(AppError::GhNoRelease(app.display_name()));
    }
    if status == reqwest::StatusCode::FORBIDDEN || status == reqwest::StatusCode::TOO_MANY_REQUESTS {
        let reset = response
            .headers()
            .get("x-ratelimit-reset")
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.parse::<i64>().ok());
        return Err(AppError::GhRateLimit(reset_label(reset)));
    }
    if !status.is_success() {
        return Err(AppError::GhUnreachable);
    }

    let release: GhRelease = response.json().await.map_err(|_| AppError::GhUnreachable)?;
    let normalized =
        version::normalize(&release.tag_name).ok_or_else(|| AppError::GhNoRelease(app.display_name()))?;

    let names: Vec<String> = release.assets.iter().map(|asset| asset.name.clone()).collect();
    let chosen_name = asset::pick(&names, &app.asset_patterns).map_err(|error| match error {
        PickError::NotFound => AppError::AssetNotFound(release.tag_name.clone()),
        PickError::Ambiguous(pattern) => AppError::AssetAmbiguous(pattern),
        PickError::InvalidPattern(pattern) => {
            AppError::ManifestInvalid(format!("motif invalide : {pattern}"))
        }
    })?;

    let chosen = release
        .assets
        .iter()
        .find(|asset| asset.name == chosen_name)
        .ok_or_else(|| AppError::AssetNotFound(release.tag_name.clone()))?;

    Ok(ReleaseInfo {
        version: normalized.to_string(),
        tag: release.tag_name,
        asset_name: chosen.name.clone(),
        asset_url: chosen.browser_download_url.clone(),
        asset_size: chosen.size,
        digest: chosen.digest.clone(),
        repo_url: release.html_url,
    })
}

fn reset_label(epoch: Option<i64>) -> String {
    epoch
        .and_then(|seconds| DateTime::<Utc>::from_timestamp(seconds, 0))
        .map(|moment| format!("à {}", moment.with_timezone(&Local).format("%H:%M")))
        .unwrap_or_else(|| "plus tard".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cache_is_fresh_when_recent() {
        let cache = Cache {
            checked_at: Some(Utc::now().to_rfc3339()),
            apps: vec![],
        };
        assert!(cache.is_fresh());
    }

    #[test]
    fn cache_is_stale_when_old_or_missing() {
        let old = Cache {
            checked_at: Some("2020-01-01T00:00:00Z".into()),
            apps: vec![],
        };
        assert!(!old.is_fresh());
        assert!(!Cache::default().is_fresh());
    }

    #[test]
    fn deserializes_release_fixture() {
        let raw = r#"{
            "tag_name": "v1.2.0",
            "html_url": "https://github.com/DjoAHP/VaultDev/releases/tag/v1.2.0",
            "assets": [
                {"name": "VaultDev_1.2.0_x64_en-US.msi", "browser_download_url": "https://example/msi", "size": 10, "digest": "sha256:abc"},
                {"name": "VaultDev_1.2.0_x64-setup.exe", "browser_download_url": "https://example/exe", "size": 20, "digest": null}
            ]
        }"#;
        let release: GhRelease = serde_json::from_str(raw).unwrap();
        assert_eq!(release.tag_name, "v1.2.0");
        assert_eq!(release.assets.len(), 2);
        let names: Vec<String> = release.assets.iter().map(|asset| asset.name.clone()).collect();
        let chosen = asset::pick(&names, &["*_x64-setup.exe".to_string()]).unwrap();
        assert_eq!(chosen, "VaultDev_1.2.0_x64-setup.exe");
    }

    #[test]
    fn formats_rate_limit_label() {
        assert!(reset_label(Some(1_800_000_000)).starts_with("à "));
        assert_eq!(reset_label(None), "plus tard");
    }
}
