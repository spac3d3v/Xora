//! Copy, move, rename, create and recycle through the same Windows engine as File
//! Explorer, so progress, conflict prompts and undo come from Windows.
use crate::files::local;
use crate::util::{text, Result};
use xora_core::ops;
use std::path::{Path, PathBuf};
use windows::core::HSTRING;
use windows::Win32::Storage::FileSystem::{FILE_ATTRIBUTE_DIRECTORY, FILE_ATTRIBUTE_NORMAL};
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_ALL};
use windows::Win32::UI::Shell::*;

/// An existing path that Xora is allowed to change.
fn changeable(path: &str) -> Result<&Path> {
    let p = local(path)?;
    if let Some(why) = ops::protected(path) {
        return Err(why.into());
    }
    if p.components().any(|c| matches!(c, std::path::Component::ParentDir)) || std::fs::symlink_metadata(p).is_err() {
        return Err("That item no longer exists.".into());
    }
    Ok(p)
}

/// A folder that Xora is allowed to put things in.
pub fn destination(path: &str) -> Result<PathBuf> {
    let p = local(path)?;
    // A drive root itself is a fine place to put things.
    let root = path.trim_end_matches('\\').len() == 2;
    if let Some(why) = ops::protected(path).filter(|_| !root) {
        let profile_root = path.to_ascii_lowercase().contains("\\users\\") && path.trim_end_matches('\\').split('\\').count() == 3;
        if !profile_root {
            return Err(why.into());
        }
    }
    if !p.is_dir() {
        return Err("That folder does not exist.".into());
    }
    Ok(p.to_path_buf())
}

fn item(path: &Path) -> Result<IShellItem> {
    unsafe { SHCreateItemFromParsingName(&HSTRING::from(path.as_os_str()), None) }.map_err(text("Cannot open item"))
}

/// `quiet` is only for the self-check, where no one can answer a dialog.
fn operation(flags: FILEOPERATION_FLAGS, quiet: bool, add: impl FnOnce(&IFileOperation) -> Result<()>) -> Result<()> {
    unsafe {
        let op: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_ALL).map_err(text("File operations unavailable"))?;
        let flags = if quiet { flags | FOF_NO_UI } else { flags };
        op.SetOperationFlags(flags).map_err(text("File operations unavailable"))?;
        add(&op)?;
        op.PerformOperations().map_err(text("Windows could not finish"))?;
        if op.GetAnyOperationsAborted().map_err(text("Windows could not finish"))?.as_bool() {
            return Err("Cancelled or partly done.".into());
        }
    }
    Ok(())
}

pub fn transfer(sources: &[String], dest: &str, move_them: bool, quiet: bool) -> Result<()> {
    if sources.is_empty() || sources.len() > 2000 {
        return Err("Choose between 1 and 2000 items.".into());
    }
    let dir = if quiet { PathBuf::from(dest) } else { destination(dest)? };
    let mut paths = Vec::new();
    let mut same_folder = false;
    for s in sources {
        let p = if move_them && !quiet { changeable(s)? } else { local(s)? };
        if dir.starts_with(p) {
            return Err("A folder cannot be put inside itself.".into());
        }
        same_folder |= p.parent() == Some(dir.as_path());
        paths.push(p.to_path_buf());
    }
    if move_them && same_folder {
        return Ok(()); // already there
    }
    let mut flags = FOF_ALLOWUNDO;
    if same_folder {
        flags |= FOF_RENAMEONCOLLISION; // makes "name - Copy"
    }
    let target = item(&dir)?;
    operation(flags, quiet, |op| {
        for p in &paths {
            let source = item(p)?;
            unsafe {
                if move_them {
                    op.MoveItem(&source, &target, None, None)
                } else {
                    op.CopyItem(&source, &target, None, None)
                }
            }
            .map_err(text("Cannot prepare the operation"))?;
        }
        Ok(())
    })
}

pub fn rename(path: &str, name: &str, quiet: bool) -> Result<()> {
    ops::valid_name(name)?;
    let p = if quiet { local(path)? } else { changeable(path)? };
    let other = p.with_file_name(name);
    let same_item = p.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase() == name.to_lowercase());
    if other.exists() && !same_item {
        return Err("Something with that name is already there.".into());
    }
    let source = item(p)?;
    operation(FOF_ALLOWUNDO, quiet, |op| unsafe {
        op.RenameItem(&source, &HSTRING::from(name), None).map_err(text("Cannot rename"))
    })
}

pub fn create(dir: &str, name: &str, folder: bool, quiet: bool) -> Result<()> {
    ops::valid_name(name)?;
    let dir = if quiet { PathBuf::from(dir) } else { destination(dir)? };
    if dir.join(name).exists() {
        return Err("Something with that name is already there.".into());
    }
    let parent = item(&dir)?;
    let attributes = if folder { FILE_ATTRIBUTE_DIRECTORY } else { FILE_ATTRIBUTE_NORMAL };
    operation(FOF_ALLOWUNDO, quiet, |op| unsafe {
        op.NewItem(&parent, attributes.0, &HSTRING::from(name), None, None).map_err(text("Cannot create"))
    })
}

/// Files and folders go to the Recycle Bin. Windows warns before anything permanent.
pub fn recycle(paths: &[String]) -> Result<()> {
    if paths.is_empty() || paths.len() > 2000 {
        return Err("Choose between 1 and 2000 items.".into());
    }
    let mut items = Vec::new();
    for s in paths {
        if !on_fixed_drive(s) {
            return Err("Only items on internal drives can go to the Recycle Bin.".into());
        }
        items.push(item(changeable(s)?)?);
    }
    operation(FOFX_RECYCLEONDELETE | FOF_WANTNUKEWARNING, false, |op| {
        for i in &items {
            unsafe { op.DeleteItem(i, None) }.map_err(text("Cannot recycle"))?;
        }
        Ok(())
    })
}

pub fn compress(paths: &[String], dest: &str) -> Result<String> {
    let dir = destination(dest)?;
    let items: Vec<PathBuf> = paths.iter().map(|p| local(p).map(Path::to_path_buf)).collect::<Result<_>>()?;
    Ok(ops::compress(&items, &dir)?.display().to_string())
}

/// Keeps the "downloaded from the internet" mark on unpacked files, so Windows
/// still warns before running them.
pub fn extract(path: &str) -> Result<String> {
    let archive = local(path)?;
    if let Some(parent) = archive.parent().and_then(Path::to_str) {
        destination(parent)?;
    }
    let mark = std::fs::read(format!("{path}:Zone.Identifier")).ok();
    let out = ops::extract(archive, 20 << 30, |file| {
        if let Some(mark) = &mark {
            let _ = std::fs::write(format!("{}:Zone.Identifier", file.display()), mark);
        }
    })?;
    Ok(out.display().to_string())
}

/// Only internal drives are sure to have a Recycle Bin.
fn on_fixed_drive(path: &str) -> bool {
    let b = path.as_bytes();
    if b.len() < 3 || b[1] != b':' {
        return false;
    }
    const DRIVE_FIXED: u32 = 3;
    // SAFETY: a plain query about a drive root such as C:\
    unsafe { windows::Win32::Storage::FileSystem::GetDriveTypeW(&HSTRING::from(&path[..3])) == DRIVE_FIXED }
}
