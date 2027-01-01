//! Xora, a file explorer. Every command validates its own input; the UI is not trusted.
mod fileops;
mod files;
mod images;
mod updates;
mod util;
mod system;
mod selftest;

use tauri::{AppHandle, Manager, State};
use util::{blocking, Result};

#[derive(Default)]
struct AppState {
    search: files::Search,
    images: images::Images,
}

#[tauri::command]
async fn list_dir(path: String) -> Result<xora_core::browse::Listing> {
    blocking(move || files::list(&path)).await
}

#[tauri::command]
async fn search_files(app: AppHandle, root: String, query: String) -> Result<xora_core::browse::Listing> {
    blocking(move || app.state::<AppState>().search.run(&root, &query)).await
}

#[tauri::command]
fn cancel_search(state: State<'_, AppState>) {
    state.search.cancel();
}

#[tauri::command]
async fn preview_text(path: String) -> Result<Option<String>> {
    blocking(move || files::preview_text(&path)).await
}

#[tauri::command]
async fn file_sha256(path: String) -> Result<String> {
    blocking(move || files::sha256(&path)).await
}

#[tauri::command]
async fn open_file(path: String, confirmed: bool) -> Result<()> {
    blocking(move || files::open(&path, confirmed)).await
}

#[tauri::command]
async fn recycle_items(paths: Vec<String>) -> Result<()> {
    blocking(move || fileops::recycle(&paths)).await
}

#[tauri::command]
async fn transfer_items(sources: Vec<String>, dest: String, move_them: bool) -> Result<()> {
    blocking(move || fileops::transfer(&sources, &dest, move_them, false)).await
}

#[tauri::command]
async fn rename_item(path: String, name: String) -> Result<()> {
    blocking(move || fileops::rename(&path, &name, false)).await
}

#[tauri::command]
async fn new_item(dir: String, name: String, folder: bool) -> Result<()> {
    blocking(move || fileops::create(&dir, &name, folder, false)).await
}

#[tauri::command]
async fn compress_items(paths: Vec<String>, dest: String) -> Result<String> {
    blocking(move || fileops::compress(&paths, &dest)).await
}

#[tauri::command]
async fn extract_zip(path: String) -> Result<String> {
    blocking(move || fileops::extract(&path)).await
}

/// Lets the preview play one media file, and nothing else.
#[tauri::command]
fn allow_media(app: AppHandle, path: String) -> Result<()> {
    if !files::local(&path)?.is_file() || !files::is_media(&path) {
        return Err("That file cannot be played.".into());
    }
    app.asset_protocol_scope().allow_file(&path).map_err(|e| e.to_string())
}

#[tauri::command]
async fn thumbnail(app: AppHandle, path: String, modified: u64, size: u32) -> Result<String> {
    blocking(move || {
        files::local(&path)?;
        app.state::<AppState>().images.get(&path, modified, size.clamp(32, 1280) as i32)
    })
    .await
}

#[tauri::command]
async fn reveal_path(path: String) -> Result<()> {
    blocking(move || system::reveal(&path)).await
}

#[tauri::command]
async fn get_disks() -> Result<Vec<system::Disk>> {
    blocking(|| Ok(system::disks())).await
}

#[tauri::command]
async fn duplicate_folders() -> Result<Vec<system::Folder>> {
    blocking(|| Ok(system::folders())).await
}

pub fn run() {
    let mut args = std::env::args().skip(1);
    if args.next().as_deref() == Some("--selftest") {
        let passed = args.next().is_some_and(|report| selftest::run(&report));
        std::process::exit(if passed { 0 } else { 1 });
    }
    let result = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            list_dir, preview_text, file_sha256, search_files, cancel_search, open_file,
            recycle_items, transfer_items, rename_item, new_item, compress_items, extract_zip,
            allow_media, thumbnail, reveal_path, get_disks, duplicate_folders,
            updates::check_update, updates::install_update
        ])
        .run(tauri::generate_context!());
    if let Err(e) = result {
        eprintln!("Xora failed to start: {e}");
        std::process::exit(1);
    }
}
