fn main() {
    // Declaring the commands means each one must be granted by a capability.
    let commands: &[&str] = &[
        "list_dir", "preview_text", "file_sha256", "search_files", "cancel_search", "open_file", "recycle_items", "transfer_items", "rename_item", "new_item", "compress_items", "extract_zip", "allow_media", "thumbnail", "reveal_path", "get_disks", "duplicate_folders", "check_update", "install_update",
    ];
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(commands)),
    )
    .expect("failed to run tauri-build");
}
