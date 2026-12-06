use std::ffi::OsString;
use std::path::{Path, PathBuf};

use futures_util::StreamExt;
use sha2::{Digest, Sha256};
use tokio::io::AsyncWriteExt;

use crate::error::AppError;

fn part_path(destination: &Path) -> PathBuf {
    let mut raw: OsString = destination.as_os_str().to_os_string();
    raw.push(".part");
    PathBuf::from(raw)
}

pub async fn download<F>(
    client: &reqwest::Client,
    url: &str,
    destination: &Path,
    expected_size: u64,
    expected_digest: Option<&str>,
    mut on_progress: F,
) -> Result<PathBuf, AppError>
where
    F: FnMut(u64, u64) + Send,
{
    let temporary = part_path(destination);
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|error| AppError::DownloadFailed(error.to_string()))?;

    if !response.status().is_success() {
        return Err(AppError::DownloadFailed(format!(
            "HTTP {}",
            response.status()
        )));
    }

    let total = if expected_size > 0 {
        expected_size
    } else {
        response.content_length().unwrap_or(0)
    };

    let mut file = tokio::fs::File::create(&temporary)
        .await
        .map_err(|error| AppError::DownloadFailed(error.to_string()))?;
    let mut hasher = Sha256::new();
    let mut downloaded: u64 = 0;
    let mut stream = response.bytes_stream();

    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|error| AppError::DownloadFailed(error.to_string()))?;
        hasher.update(&chunk);
        file.write_all(&chunk)
            .await
            .map_err(|error| AppError::DownloadFailed(error.to_string()))?;
        downloaded += chunk.len() as u64;
        on_progress(downloaded, total);
    }

    file.flush()
        .await
        .map_err(|error| AppError::DownloadFailed(error.to_string()))?;
    drop(file);

    let actual = hex::encode(hasher.finalize());
    let expected = expected_digest
        .and_then(|digest| digest.strip_prefix("sha256:"))
        .unwrap_or("");

    if expected.is_empty() || !actual.eq_ignore_ascii_case(expected) {
        let _ = tokio::fs::remove_file(&temporary).await;
        return Err(AppError::HashMismatch);
    }

    if destination.exists() {
        let _ = tokio::fs::remove_file(destination).await;
    }
    tokio::fs::rename(&temporary, destination)
        .await
        .map_err(|error| AppError::DownloadFailed(error.to_string()))?;

    Ok(destination.to_path_buf())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RunOutcome {
    Success,
    RebootRequired,
    Cancelled,
}

pub fn run_installer(path: &Path) -> Result<RunOutcome, AppError> {
    let is_msi = path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.eq_ignore_ascii_case("msi"))
        .unwrap_or(false);

    let status = if is_msi {
        std::process::Command::new("msiexec")
            .arg("/i")
            .arg(path)
            .status()
    } else {
        std::process::Command::new(path).status()
    }
    .map_err(|error| AppError::DownloadFailed(error.to_string()))?;

    match status.code().unwrap_or(-1) {
        0 => Ok(RunOutcome::Success),
        3010 => Ok(RunOutcome::RebootRequired),
        1 | 1602 => Ok(RunOutcome::Cancelled),
        other => Err(AppError::InstallFailed(other)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn appends_part_suffix() {
        let path = PathBuf::from("C:\\AHP\\VaultDev_1.2.0_x64-setup.exe");
        assert_eq!(
            part_path(&path),
            PathBuf::from("C:\\AHP\\VaultDev_1.2.0_x64-setup.exe.part")
        );
    }
}
