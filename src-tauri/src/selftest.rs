//! `xora.exe --selftest report.txt`, run on every GitHub build.
use crate::{fileops, system, util};

pub fn run(report: &str) -> bool {
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
    // SAFETY: this short-lived thread exits with the process.
    let _ = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
    let checks: [(&str, util::Result<String>); 3] = [
        ("drives", Some(system::disks().len()).filter(|n| *n > 0).map(|n| format!("{n} found")).ok_or_else(|| "none".into())),
        ("user folders", Ok(format!("{} found", system::folders().len()))),
        ("file operations", file_operations()),
    ];
    let mut ok = true;
    let lines: Vec<String> = checks
        .into_iter()
        .map(|(name, result)| match result {
            Ok(d) => format!("PASS {name}: {d}"),
            Err(e) => {
                ok = false;
                format!("FAIL {name}: {e}")
            }
        })
        .collect();
    std::fs::write(report, lines.join("\n")).is_ok() && ok
}

/// New folder, new file, rename, copy, move, zip and unzip inside a scratch folder.
fn file_operations() -> util::Result<String> {
    let base = std::env::temp_dir().join(format!("xora-selftest-{}", std::process::id()));
    std::fs::create_dir_all(base.join("out")).map_err(|e| e.to_string())?;
    let at = |p: &str| base.join(p).display().to_string();
    let root = base.display().to_string();
    let result = (|| {
        fileops::create(&root, "folder", true, true)?;
        fileops::create(&at("folder"), "a.txt", false, true)?;
        fileops::rename(&at("folder\\a.txt"), "b.txt", true)?;
        fileops::transfer(&[at("folder\\b.txt")], &root, false, true)?;
        fileops::transfer(&[at("b.txt")], &at("out"), true, true)?;
        let zip = xora_core::ops::compress(&[base.join("folder")], &base)?;
        let unzipped = xora_core::ops::extract(&zip, 1 << 20, |_| {})?;
        for p in [base.join("folder\\b.txt"), base.join("out\\b.txt"), unzipped.join("folder\\b.txt")] {
            if !p.is_file() {
                return Err(format!("missing {}", p.display()));
            }
        }
        Ok("create, rename, copy, move, zip and unzip all worked".to_string())
    })();
    let _ = std::fs::remove_dir_all(&base);
    result
}
