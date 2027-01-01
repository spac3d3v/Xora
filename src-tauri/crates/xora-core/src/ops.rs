//! Rules for changing files, and zip support.
use crate::is_link;
use std::{fs, io, path::{Path, PathBuf}};

/// Why Xora will not rename, move, delete or write into this Windows path.
pub fn protected(path: &str) -> Option<&'static str> {
    let parts: Vec<String> = path.split(['\\', '/']).filter(|p| !p.is_empty()).map(str::to_ascii_lowercase).collect();
    // Windows ignores trailing dots and spaces, so "Windows." is still Windows.
    if parts.iter().skip(1).any(|p| p.ends_with(['.', ' ']) || p.contains(':')) {
        return Some("That path is not written the way Windows stores it.");
    }
    match parts.get(1).map(String::as_str) {
        None => Some("A whole drive cannot be changed."),
        Some("windows" | "program files" | "program files (x86)" | "programdata" | "$recycle.bin" | "system volume information"
            | "boot" | "recovery" | "efi" | "progra~1" | "progra~2" | "progra~3") => Some("Windows and program folders are protected."),
        Some("users") if parts.len() <= 3 => Some("User profile folders are protected."),
        Some("users") if parts.get(3).is_some_and(|p| p == "appdata") => Some("App data folders are protected."),
        _ => None,
    }
}

pub fn valid_name(name: &str) -> Result<(), String> {
    let reserved = ["con", "prn", "aux", "nul"];
    let stem = name.split('.').next().unwrap_or("").to_ascii_lowercase();
    let numbered = (stem.starts_with("com") || stem.starts_with("lpt")) && stem.len() == 4 && stem.ends_with(|c: char| c.is_ascii_digit());
    if name.is_empty() || name.len() > 255 || name.ends_with(['.', ' ']) || reserved.contains(&stem.as_str()) || numbered
        || name.chars().any(|c| c.is_control() || "\\/:*?\"<>|".contains(c))
    {
        return Err("That is not a valid file name.".into());
    }
    Ok(())
}

/// A path in `dir` that does not exist yet: "name.ext", then "name (2).ext".
pub fn unused(dir: &Path, stem: &str, ext: &str) -> PathBuf {
    let dot = if ext.is_empty() { "" } else { "." };
    let mut path = dir.join(format!("{stem}{dot}{ext}"));
    let mut n = 2;
    while path.exists() {
        path = dir.join(format!("{stem} ({n}){dot}{ext}"));
        n += 1;
    }
    path
}

fn err(e: impl std::fmt::Display) -> String {
    format!("Zip failed: {e}")
}

fn add(zip: &mut zip::ZipWriter<fs::File>, path: &Path, name: String, count: &mut usize) -> Result<(), String> {
    let meta = fs::symlink_metadata(path).map_err(err)?;
    if is_link(&meta) {
        return Ok(());
    }
    *count += 1;
    if *count > 100_000 {
        return Err("Too many files to compress at once.".into());
    }
    let options = zip::write::SimpleFileOptions::default().large_file(meta.len() > u32::MAX as u64);
    if meta.is_dir() {
        zip.add_directory(format!("{name}/"), options).map_err(err)?;
        for e in fs::read_dir(path).map_err(err)? {
            let e = e.map_err(err)?;
            add(zip, &e.path(), format!("{name}/{}", e.file_name().to_string_lossy()), count)?;
        }
    } else {
        zip.start_file(name, options).map_err(err)?;
        io::copy(&mut fs::File::open(path).map_err(err)?, zip).map_err(err)?;
    }
    Ok(())
}

/// Writes the items into a new zip beside them. Nothing existing is overwritten.
pub fn compress(items: &[PathBuf], dir: &Path) -> Result<PathBuf, String> {
    let first = items.first().ok_or("Choose something to compress.")?;
    let stem = if items.len() == 1 { first.file_stem().map(|s| s.to_string_lossy().into_owned()) } else { None };
    let target = unused(dir, stem.as_deref().unwrap_or("Archive"), "zip");
    let file = fs::File::create_new(&target).map_err(err)?;
    let mut zip = zip::ZipWriter::new(file);
    let mut count = 0;
    let result = items.iter().try_for_each(|item| {
        let name = item.file_name().ok_or("Cannot compress a drive.")?.to_string_lossy().into_owned();
        add(&mut zip, item, name, &mut count)
    });
    match result.and_then(|_| zip.finish().map(drop).map_err(err)) {
        Ok(()) => Ok(target),
        Err(e) => {
            let _ = fs::remove_file(&target); // the half-written zip we made
            Err(e)
        }
    }
}

/// Unpacks into a new folder. Entries that would escape it are refused.
/// `written` is told about each new file.
pub fn extract(archive: &Path, max_bytes: u64, written: impl Fn(&Path)) -> Result<PathBuf, String> {
    let mut zip = zip::ZipArchive::new(fs::File::open(archive).map_err(err)?).map_err(err)?;
    if zip.len() > 100_000 {
        return Err("This zip holds too many files.".into());
    }
    let parent = archive.parent().ok_or("No folder to extract into.")?;
    let stem = archive.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "Extracted".into());
    let target = unused(parent, &stem, "");
    fs::create_dir(&target).map_err(err)?;
    let mut left = max_bytes;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(err)?;
        let inside = entry.enclosed_name().ok_or("This zip has unsafe file paths. Stopped.")?;
        let safe = inside.components().all(|c| valid_name(&c.as_os_str().to_string_lossy()).is_ok());
        if !safe || entry.is_symlink() {
            return Err("This zip has names Windows cannot use safely. Stopped.".into());
        }
        let out = target.join(inside);
        if entry.is_dir() {
            fs::create_dir_all(&out).map_err(err)?;
            continue;
        }
        if let Some(dir) = out.parent() {
            fs::create_dir_all(dir).map_err(err)?;
        }
        let mut file = fs::File::create_new(&out).map_err(err)?;
        // Counts real bytes, so a lying header cannot fill the disk.
        let copied = io::copy(&mut io::Read::take(&mut entry, left.saturating_add(1)), &mut file).map_err(err)?;
        left = left.checked_sub(copied).ok_or("This zip unpacks to more than Xora allows. Stopped.")?;
        drop(file);
        written(&out);
    }
    Ok(target)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protects_system_locations_only() {
        for p in ["C:\\", "C:\\Windows\\System32", "c:\\PROGRAM FILES\\x", "C:\\Windows.\\x", "C:\\Users", "C:\\Users\\me",
            "C:\\Users\\me\\AppData\\Roaming", "D:\\$Recycle.Bin\\a"] {
            assert!(protected(p).is_some(), "{p}");
        }
        for p in ["C:\\Users\\me\\Documents", "D:\\Games", "D:\\Photos\\windows\\a.jpg", "C:\\Users\\me\\code\\node_modules"] {
            assert!(protected(p).is_none(), "{p}");
        }
    }

    #[test]
    fn checks_names() {
        for bad in ["", "a/b", "a:b", "con", "COM1.txt", "end.", "tab\t", ".."] {
            assert!(valid_name(bad).is_err(), "{bad}");
        }
        assert!(valid_name("Holiday (2).jpg").is_ok() && valid_name(".gitignore").is_ok());
    }

    fn temp(tag: &str) -> PathBuf {
        let d = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("../../target/xora-zip-{tag}-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn zips_and_unzips_without_overwriting() {
        let d = temp("a");
        fs::create_dir_all(d.join("trip/day1")).unwrap();
        fs::write(d.join("trip/day1/a.txt"), "hello").unwrap();
        let zip = compress(&[d.join("trip")], &d).unwrap();
        let out = extract(&zip, 1000, |_| {}).unwrap();
        assert!(out.ends_with("trip (2)"));
        assert_eq!(fs::read_to_string(out.join("trip/day1/a.txt")).unwrap(), "hello");
        assert!(compress(&[d.join("trip")], &d).unwrap().ends_with("trip (2).zip"));
        assert!(extract(&zip, 3, |_| {}).is_err());
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn refuses_paths_that_escape() {
        let d = temp("b");
        let file = fs::File::create(d.join("bad.zip")).unwrap();
        let mut zip = zip::ZipWriter::new(file);
        zip.start_file("../escaped.txt", zip::write::SimpleFileOptions::default()).unwrap();
        io::Write::write_all(&mut zip, b"x").unwrap();
        zip.finish().unwrap();
        assert!(extract(&d.join("bad.zip"), 1000, |_| {}).is_err());
        assert!(!d.join("escaped.txt").exists());
        fs::remove_dir_all(d).unwrap();
    }
}
