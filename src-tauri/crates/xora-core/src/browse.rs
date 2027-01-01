//! Folder listing and name search for the file explorer. Read only.
use crate::is_link;
use serde::Serialize;
use std::{fs, path::{Path, PathBuf}, time::UNIX_EPOCH};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub modified: u64,
    pub hidden: bool,
}

#[derive(Serialize, Debug, Default)]
pub struct Listing {
    pub items: Vec<Item>,
    pub truncated: bool,
}

/// File types that run code when opened, so the UI asks first.
const RUNS_CODE: &[&str] = &[
    "exe", "com", "scr", "bat", "cmd", "ps1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "hta",
    "msi", "msp", "reg", "lnk", "pif", "cpl", "jar", "url", "scf", "inf", "msc", "appref-ms",
    "application", "gadget", "msix", "appx", "iso", "img",
];

pub fn runs_code(path: &Path) -> bool {
    // Windows ignores trailing dots and spaces in names.
    let name = path.to_string_lossy().trim_end_matches(['.', ' ']).to_ascii_lowercase();
    name.rsplit_once('.').is_some_and(|(_, ext)| RUNS_CODE.contains(&ext))
}

fn is_hidden(name: &str, _meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if _meta.file_attributes() & 0x6 != 0 {
            return true; // hidden or system
        }
    }
    name.starts_with('.')
}

fn item(path: &Path, meta: &fs::Metadata) -> Item {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    Item {
        hidden: is_hidden(&name, meta),
        name,
        path: path.to_string_lossy().into_owned(),
        is_dir: meta.is_dir(),
        size: if meta.is_dir() { 0 } else { meta.len() },
        modified: meta.modified().ok().and_then(|m| m.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs()),
    }
}

pub fn list(dir: &Path, limit: usize) -> Result<Listing, String> {
    if !dir.is_absolute() {
        return Err("A full folder path is required.".into());
    }
    let mut out = Listing::default();
    for e in fs::read_dir(dir).map_err(|e| format!("Cannot open folder: {e}"))?.flatten() {
        if out.items.len() >= limit {
            out.truncated = true;
            break;
        }
        if let Ok(meta) = e.metadata() {
            out.items.push(item(&e.path(), &meta));
        }
    }
    Ok(out)
}

/// The start of a text file, or None if it looks binary.
pub fn peek(path: &Path, limit: u64) -> std::io::Result<Option<String>> {
    use std::io::Read;
    let mut bytes = Vec::new();
    fs::File::open(path)?.take(limit).read_to_end(&mut bytes)?;
    Ok((!bytes.contains(&0)).then(|| String::from_utf8_lossy(&bytes).into_owned()))
}

/// Breadth first, so matches near the chosen folder appear even if the search is cut
/// short. Folders on the same level are read in parallel.
pub fn search(root: &Path, query: &str, limit: usize, budget: usize, cancel: &AtomicBool) -> Result<Listing, String> {
    let query = query.trim().to_lowercase();
    if !root.is_absolute() || query.is_empty() {
        return Err("Choose a folder and type part of a name.".into());
    }
    let threads = std::thread::available_parallelism().map_or(4, |n| n.get()).clamp(2, 8);
    let seen = AtomicUsize::new(0);
    let found = AtomicUsize::new(0);
    let full = || cancel.load(Ordering::Relaxed) || seen.load(Ordering::Relaxed) >= budget || found.load(Ordering::Relaxed) >= limit;
    let mut out = Listing::default();
    let mut level = vec![root.to_path_buf()];
    while !level.is_empty() && !full() {
        let chunk = level.len().div_ceil(threads);
        let parts: Vec<(Vec<Item>, Vec<PathBuf>)> = std::thread::scope(|scope| {
            let workers: Vec<_> = level.chunks(chunk).map(|dirs| {
                let (query, seen, found, full) = (&query, &seen, &found, &full);
                scope.spawn(move || {
                    let (mut items, mut next) = (Vec::new(), Vec::new());
                    for dir in dirs {
                        let Ok(rd) = fs::read_dir(dir) else { continue };
                        for e in rd.flatten() {
                            if full() {
                                return (items, next);
                            }
                            seen.fetch_add(1, Ordering::Relaxed);
                            let Ok(meta) = e.metadata() else { continue };
                            if e.file_name().to_string_lossy().to_lowercase().contains(query) {
                                found.fetch_add(1, Ordering::Relaxed);
                                items.push(item(&e.path(), &meta));
                            }
                            if meta.is_dir() && !is_link(&meta) {
                                next.push(e.path());
                            }
                        }
                    }
                    (items, next)
                })
            }).collect();
            workers.into_iter().filter_map(|w| w.join().ok()).collect()
        });
        level = Vec::new();
        for (items, next) in parts {
            out.items.extend(items);
            level.extend(next);
        }
    }
    out.truncated = full() || out.items.len() > limit;
    out.items.truncate(limit);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_and_searches() {
        let d = std::env::temp_dir().join(format!("xora-browse-{}", std::process::id()));
        fs::create_dir_all(d.join("Photos")).unwrap();
        fs::write(d.join("Photos/Holiday.JPG"), "x").unwrap();
        fs::write(d.join("notes.txt"), "abc").unwrap();
        assert_eq!(list(&d, 10).unwrap().items.len(), 2);
        assert!(list(&d, 1).unwrap().truncated);
        let never = AtomicBool::new(false);
        assert_eq!(search(&d, "holiday", 10, 100, &never).unwrap().items[0].name, "Holiday.JPG");
        assert!(search(&d, " ", 10, 100, &never).is_err());
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn peeks_text_only() {
        let d = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("../../target/xora-peek-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        fs::write(d.join("t"), "hello world").unwrap();
        fs::write(d.join("b"), [1, 0, 2]).unwrap();
        assert_eq!(peek(&d.join("t"), 5).unwrap().as_deref(), Some("hello"));
        assert_eq!(peek(&d.join("b"), 5).unwrap(), None);
        fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn flags_files_that_run_code() {
        for p in ["a.EXE", "a.txt.lnk", "a.bat. ", "x.ps1"] {
            assert!(runs_code(Path::new(p)), "{p}");
        }
        assert!(!runs_code(Path::new("holiday.jpg")));
        assert!(!runs_code(Path::new("exe")));
    }
}
