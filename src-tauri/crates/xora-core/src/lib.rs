//! File rules that do not depend on Windows, so they can be unit tested on any system.
pub mod browse;
pub mod ops;

use std::fs;

/// True for links, which are never followed.
pub fn is_link(meta: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if meta.file_attributes() & 0x400 != 0 {
            return true; // reparse point: junction, symlink or cloud placeholder
        }
    }
    meta.file_type().is_symlink()
}
