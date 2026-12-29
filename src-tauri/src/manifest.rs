use serde::Deserialize;

use crate::error::AppError;

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub apps: Vec<AppConfig>,
    /// Optionnel : un manifeste sans applications web reste valide.
    #[serde(default)]
    pub web_apps: Vec<WebAppConfig>,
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

#[derive(Debug, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct WebAppConfig {
    pub slug: String,
    pub name_prefix: String,
    pub name_suffix: String,
    pub description: String,
    pub description_long: Option<String>,
    pub repo: String,
    pub url: String,
}

impl WebAppConfig {
    pub fn display_name(&self) -> String {
        format!("{}{}", self.name_prefix, self.name_suffix)
    }
}

pub fn load() -> Result<Manifest, AppError> {
    let manifest: Manifest = serde_json::from_str(include_str!("../resources/apps.json"))
        .map_err(|error| AppError::ManifestInvalid(error.to_string()))?;
    validate(&manifest.apps)?;
    validate_web_apps(&manifest.web_apps, &manifest.apps)?;
    Ok(manifest)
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

/// Seules les URL `http://` et `https://` sont acceptées : `open::that` ne doit
/// jamais recevoir un schéma inattendu (`javascript:`, `file:`…).
fn is_valid_web_url(url: &str) -> bool {
    let rest = url
        .strip_prefix("https://")
        .or_else(|| url.strip_prefix("http://"));
    matches!(rest, Some(host) if !host.is_empty())
        && !url.chars().any(|c| c.is_whitespace() || c.is_control())
}

pub(crate) fn validate_web_apps(
    web_apps: &[WebAppConfig],
    apps: &[AppConfig],
) -> Result<(), AppError> {
    let mut seen: Vec<&str> = Vec::new();
    for web in web_apps {
        let fields = [
            web.slug.as_str(),
            web.name_prefix.as_str(),
            web.name_suffix.as_str(),
            web.description.as_str(),
            web.repo.as_str(),
            web.url.as_str(),
        ];
        if fields.iter().any(|field| field.trim().is_empty()) {
            return Err(AppError::ManifestInvalid(format!(
                "champ vide pour {}",
                web.slug
            )));
        }
        if !web.repo.contains('/') {
            return Err(AppError::ManifestInvalid(format!(
                "dépôt invalide pour {}",
                web.slug
            )));
        }
        if !is_valid_web_url(&web.url) {
            return Err(AppError::ManifestInvalid(format!(
                "URL invalide pour {}",
                web.slug
            )));
        }
        // `open_repo` accepte les deux types d'app : un slug ne peut exister
        // qu'à un seul endroit, sinon le dépôt ouvert serait ambigu.
        if apps.iter().any(|app| app.slug == web.slug) {
            return Err(AppError::ManifestInvalid(format!(
                "slug déjà utilisé par un logiciel : {}",
                web.slug
            )));
        }
        if seen.contains(&web.slug.as_str()) {
            return Err(AppError::ManifestInvalid(format!(
                "slug dupliqué : {}",
                web.slug
            )));
        }
        seen.push(web.slug.as_str());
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

    fn sample_web() -> WebAppConfig {
        WebAppConfig {
            slug: "onstage".into(),
            name_prefix: "On".into(),
            name_suffix: "Stage".into(),
            description: "Gestion des concerts".into(),
            description_long: None,
            repo: "DjoAHP/OnStage".into(),
            url: "https://onstage-ahp.netlify.app/".into(),
        }
    }

    #[test]
    fn loads_embedded_manifest() {
        let manifest = load().unwrap();
        assert_eq!(manifest.apps.len(), 4);
        assert_eq!(manifest.apps[0].slug, "screencapt");
        assert_eq!(manifest.apps[2].repo, "DjoAHP/tone-lab-electron");
        assert_eq!(manifest.apps[3].slug, "logassist");
        assert_eq!(manifest.apps[3].repo, "DjoAHP/LogAssist");
        assert_eq!(manifest.web_apps.len(), 3);
        assert_eq!(manifest.web_apps[0].slug, "onstage");
        assert_eq!(manifest.web_apps[0].url, "https://onstage-ahp.netlify.app/");
        assert_eq!(manifest.web_apps[1].slug, "pdftoimage");
        assert_eq!(
            manifest.web_apps[1].url,
            "https://pdftoimages.netlify.app/"
        );
        assert_eq!(manifest.web_apps[2].slug, "setlab");
        assert_eq!(
            manifest.web_apps[2].url,
            "https://setlab-saas.netlify.app/app"
        );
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

    #[test]
    fn builds_web_display_name() {
        assert_eq!(sample_web().display_name(), "OnStage");
    }

    #[test]
    fn rejects_invalid_web_urls() {
        for url in [
            "onstage-ahp.netlify.app",
            "javascript:alert(1)",
            "file:///C:/app/index.html",
            "https://on stage.fr",
            "https://",
        ] {
            let mut app = sample_web();
            app.url = url.into();
            assert!(
                matches!(validate_web_apps(&[app], &[]), Err(AppError::ManifestInvalid(_))),
                "URL refusée attendue : {url}"
            );
        }
        assert!(validate_web_apps(&[sample_web()], &[]).is_ok());
        let mut http = sample_web();
        http.url = "http://localhost:5173".into();
        assert!(validate_web_apps(&[http], &[]).is_ok());
    }

    #[test]
    fn rejects_duplicate_web_slugs() {
        let apps = vec![sample_web(), sample_web()];
        assert!(matches!(
            validate_web_apps(&apps, &[]),
            Err(AppError::ManifestInvalid(_))
        ));
    }

    #[test]
    fn rejects_web_slug_colliding_with_desktop() {
        let mut desktop = sample();
        desktop.slug = "onstage".into();
        assert!(matches!(
            validate_web_apps(&[sample_web()], &[desktop]),
            Err(AppError::ManifestInvalid(_))
        ));
    }

    #[test]
    fn rejects_invalid_web_repo() {
        let mut app = sample_web();
        app.repo = "OnStage".into();
        assert!(matches!(
            validate_web_apps(&[app], &[]),
            Err(AppError::ManifestInvalid(_))
        ));
    }
}
