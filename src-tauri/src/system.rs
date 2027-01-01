//! Drives, the user's folders and "show in File Explorer".
use crate::util::{take_pwstr, text, Result};
use serde::Serialize;
use std::path::Path;
use windows::core::HSTRING;
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::UI::Shell::*;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Disk {
    mount: String,
    label: String,
    file_system: String,
    total: u64,
    free: u64,
    removable: bool,
}

pub fn disks() -> Vec<Disk> {
    sysinfo::Disks::new_with_refreshed_list()
        .iter()
        .map(|d| Disk {
            mount: d.mount_point().to_string_lossy().into_owned(),
            label: d.name().to_string_lossy().into_owned(),
            file_system: d.file_system().to_string_lossy().into_owned(),
            total: d.total_space(),
            free: d.available_space(),
            removable: d.is_removable(),
        })
        .collect()
}

#[derive(Serialize)]
pub struct Folder {
    name: &'static str,
    path: String,
}

/// The user's own folders, wherever Windows has them.
pub fn folders() -> Vec<Folder> {
    [
        ("Downloads", &FOLDERID_Downloads),
        ("Desktop", &FOLDERID_Desktop),
        ("Documents", &FOLDERID_Documents),
        ("Pictures", &FOLDERID_Pictures),
        ("Videos", &FOLDERID_Videos),
        ("Music", &FOLDERID_Music),
    ]
    .into_iter()
    .filter_map(|(name, id)| {
        // SAFETY: the returned string is freed by take_pwstr.
        let path = unsafe { take_pwstr(SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?) };
        Path::new(&path).is_dir().then_some(Folder { name, path })
    })
    .collect()
}

pub fn reveal(path: &str) -> Result<()> {
    let p = Path::new(path);
    if !p.is_absolute() || !p.exists() {
        return Err("That location no longer exists or cannot be accessed.".into());
    }
    // SAFETY: the item list is freed after use.
    unsafe {
        let mut pidl = std::ptr::null_mut();
        SHParseDisplayName(&HSTRING::from(path), None, &mut pidl, 0, None).map_err(text("Cannot open location"))?;
        let result = SHOpenFolderAndSelectItems(pidl, None, 0).map_err(text("Cannot open location"));
        CoTaskMemFree(Some(pidl as *const _));
        result
    }
}
