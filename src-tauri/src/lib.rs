mod asset;
mod error;
mod github;
mod installer;
mod manifest;
mod registry;
mod settings;
mod version;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application");
}
