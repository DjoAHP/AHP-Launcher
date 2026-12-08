use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Impossible de joindre GitHub. Vérifie ta connexion.")]
    GhUnreachable,
    #[error("Quota GitHub atteint. Réessaie {0}.")]
    GhRateLimit(String),
    #[error("Aucune version publiée pour {0}.")]
    GhNoRelease(String),
    #[error("Aucun fichier Windows correspondant dans la version {0}.")]
    AssetNotFound(String),
    #[error("Plusieurs fichiers correspondent à {0}.")]
    AssetAmbiguous(String),
    #[error("Téléchargement interrompu ({0}).")]
    DownloadFailed(String),
    #[error("Fichier corrompu (empreinte invalide). Il a été supprimé.")]
    HashMismatch,
    #[error("L'installation a échoué (code {0}).")]
    InstallFailed(i32),
    #[error("Installation terminée mais introuvable dans le registre. Relance le launcher.")]
    DetectNotFound,
    #[error("Impossible de localiser l'exécutable. Lance l'application depuis le menu Démarrer.")]
    ExeNotFound,
    #[error("Impossible de lancer {0}.")]
    LaunchFailed(String),
    #[error("Ce dossier n'est pas accessible en écriture.")]
    SettingsInvalidDir,
    #[error("Catalogue interne invalide : {0}.")]
    ManifestInvalid(String),
    #[error("Erreur interne : {0}.")]
    Unexpected(String),
    #[error("Impossible de vérifier les mises à jour ({0}).")]
    UpdateCheckFailed(String),
    #[error("La mise à jour a échoué ({0}).")]
    UpdateFailed(String),
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::GhUnreachable => "GH_UNREACHABLE",
            Self::GhRateLimit(_) => "GH_RATE_LIMIT",
            Self::GhNoRelease(_) => "GH_NO_RELEASE",
            Self::AssetNotFound(_) => "ASSET_NOT_FOUND",
            Self::AssetAmbiguous(_) => "ASSET_AMBIGUOUS",
            Self::DownloadFailed(_) => "DOWNLOAD_FAILED",
            Self::HashMismatch => "HASH_MISMATCH",
            Self::InstallFailed(_) => "INSTALL_FAILED",
            Self::DetectNotFound => "DETECT_NOT_FOUND",
            Self::ExeNotFound => "EXE_NOT_FOUND",
            Self::LaunchFailed(_) => "LAUNCH_FAILED",
            Self::SettingsInvalidDir => "SETTINGS_INVALID_DIR",
            Self::ManifestInvalid(_) => "MANIFEST_INVALID",
            Self::Unexpected(_) => "UNEXPECTED",
            Self::UpdateCheckFailed(_) => "UPDATE_CHECK_FAILED",
            Self::UpdateFailed(_) => "UPDATE_FAILED",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        let mut state = serializer.serialize_struct("AppError", 2)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", &self.to_string())?;
        state.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_message() {
        let value = serde_json::to_value(AppError::HashMismatch).unwrap();
        assert_eq!(value["code"], "HASH_MISMATCH");
        assert_eq!(
            value["message"],
            "Fichier corrompu (empreinte invalide). Il a été supprimé."
        );
    }

    #[test]
    fn serializes_dynamic_messages() {
        let value = serde_json::to_value(AppError::InstallFailed(1603)).unwrap();
        assert_eq!(value["code"], "INSTALL_FAILED");
        assert_eq!(value["message"], "L'installation a échoué (code 1603).");
    }
}
