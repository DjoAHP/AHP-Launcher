use serde::Deserialize;

use crate::error::AppError;

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub apps: Vec<AppConfig>,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub slug: String,
    pub name_prefix: String,
    pub name_suffix: String,
    pub description: String,
    pub description_long: Option<String>,
    pub repo: String,
    pub asset_patterns: Vec<String>,
    pub detect: DetectConfig,
    pub executable: String,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DetectConfig {
    pub display_name: String,
}

impl AppConfig {
    pub fn display_name(&self) -> String {
        format!("{}{}", self.name_prefix, self.name_suffix)
    }
}

pub fn load() -> Result<Vec<AppConfig>, AppError> {
    let manifest: Manifest = serde_json::from_str(include_str!("../resources/apps.json"))
        .map_err(|error| AppError::ManifestInvalid(error.to_string()))?;
    validate(&manifest.apps)?;
    Ok(manifest.apps)
}

pub(crate) fn validate(apps: &[AppConfig]) -> Result<(), AppError> {
    if apps.is_empty() {
        return Err(AppError::ManifestInvalid("aucun logiciel".into()));
    }
    let mut seen: Vec<&str> = Vec::new();
    for app in apps {
        let fields = [
            app.slug.as_str(),
            app.name_prefix.as_str(),
            app.name_suffix.as_str(),
            app.description.as_str(),
            app.repo.as_str(),
            app.detect.display_name.as_str(),
            app.executable.as_str(),
        ];
        if fields.iter().any(|field| field.trim().is_empty()) {
            return Err(AppError::ManifestInvalid(format!(
                "champ vide pour {}",
                app.slug
            )));
        }
        if app.asset_patterns.is_empty()
            || app
                .asset_patterns
                .iter()
                .any(|pattern| pattern.trim().is_empty())
        {
            return Err(AppError::ManifestInvalid(format!(
                "motif d'asset manquant pour {}",
                app.slug
            )));
        }
        if !app.repo.contains('/') {
            return Err(AppError::ManifestInvalid(format!(
                "dépôt invalide pour {}",
                app.slug
            )));
        }
        if seen.contains(&app.slug.as_str()) {
            return Err(AppError::ManifestInvalid(format!(
                "slug dupliqué : {}",
                app.slug
            )));
        }
        seen.push(app.slug.as_str());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> AppConfig {
        AppConfig {
            slug: "screencapt".into(),
            name_prefix: "Screen".into(),
            name_suffix: "Capt".into(),
            description: "Capture d'écran".into(),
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
    fn loads_embedded_manifest() {
        let apps = load().unwrap();
        assert_eq!(apps.len(), 4);
        assert_eq!(apps[0].slug, "screencapt");
        assert_eq!(apps[2].repo, "DjoAHP/tone-lab-electron");
        assert_eq!(apps[3].slug, "logassist");
        assert_eq!(apps[3].repo, "DjoAHP/LogAssist");
    }

    #[test]
    fn builds_display_name() {
        assert_eq!(sample().display_name(), "ScreenCapt");
    }

    #[test]
    fn rejects_duplicate_slugs() {
        let apps = vec![sample(), sample()];
        assert!(matches!(validate(&apps), Err(AppError::ManifestInvalid(_))));
    }

    #[test]
    fn rejects_empty_patterns() {
        let mut app = sample();
        app.asset_patterns = vec![];
        assert!(matches!(
            validate(&[app]),
            Err(AppError::ManifestInvalid(_))
        ));
    }
}
