mod asset;
mod commands;
mod error;
mod github;
mod installer;
mod manifest;
mod registry;
mod settings;
mod version;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let state = commands::AppState::new(app.handle())?;
            app.manage(state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_catalog,
            commands::refresh_versions,
            commands::install_app,
            commands::launch_app,
            commands::open_repo,
            commands::open_web_app,
            commands::get_settings,
            commands::pick_download_dir,
            commands::set_download_dir,
            commands::open_download_dir,
            commands::clear_downloads,
            commands::get_launcher_version,
            commands::check_launcher_update,
            commands::install_launcher_update,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
