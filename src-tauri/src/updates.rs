//! In-app updates from this project's GitHub releases. Only runs when the user asks.
//! The updater rejects any download not signed with the project's update key.
use crate::util::{text, Result};
use serde::Serialize;
use std::time::Duration;
use tauri::{ipc::Channel, AppHandle};
use tauri_plugin_updater::UpdaterExt;

#[derive(Serialize)]
pub struct Update {
    version: String,
    notes: String,
}

#[derive(Clone, Serialize)]
pub struct Progress {
    done: u64,
    /// Unknown if the server does not say.
    total: Option<u64>,
    installing: bool,
}

async fn find(app: &AppHandle) -> Result<Option<tauri_plugin_updater::Update>> {
    app.updater()
        .map_err(text("Updates are unavailable"))?
        .check()
        .await
        .map_err(text("Could not check for updates"))
}

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<Update>> {
    Ok(find(&app).await?.map(|u| Update { version: u.version.clone(), notes: u.body.clone().unwrap_or_default() }))
}

/// Downloads, verifies and runs the installer. Windows closes the app and reopens it.
#[tauri::command]
pub async fn install_update(app: AppHandle, progress: Channel<Progress>) -> Result<()> {
    let update = find(&app).await?.ok_or("Already up to date.")?;
    let mut done = 0;
    let finished = progress.clone();
    update
        .download_and_install(
            move |chunk, total| {
                done += chunk as u64;
                // A closed window only means nobody is watching.
                let _ = progress.send(Progress { done, total, installing: false });
            },
            move || {
                let _ = finished.send(Progress { done: 0, total: None, installing: true });
                // Long enough to read before the installer closes Xora.
                std::thread::sleep(Duration::from_millis(1500));
            },
        )
        .await
        .map_err(text("The update could not be installed"))?;
    app.restart();
}
