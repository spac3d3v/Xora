use windows::core::{HSTRING, PCWSTR, PWSTR};
use windows::Win32::System::Com::{CoInitializeEx, CoTaskMemFree, CoUninitialize, COINIT_APARTMENTTHREADED};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

pub type Result<T> = std::result::Result<T, String>;

pub fn text<E: std::fmt::Display>(context: &str) -> impl FnOnce(E) -> String + '_ {
    move |e| format!("{context}: {e}")
}

/// Runs blocking native work off the UI thread with COM initialised.
pub async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    tauri::async_runtime::spawn_blocking(move || {
        // SAFETY: paired with CoUninitialize below on the same thread when it succeeds.
        let hr = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
        let out = f();
        if hr.is_ok() {
            unsafe { CoUninitialize() };
        }
        out
    })
    .await
    .map_err(text("Background task failed"))?
}

/// Converts and frees a COM-allocated string.
pub unsafe fn take_pwstr(p: PWSTR) -> String {
    let s = p.to_string().unwrap_or_default();
    CoTaskMemFree(Some(p.0 as *const _));
    s
}

/// Opens a target that the backend itself chose or verified. Never takes a command line.
pub fn shell_open(target: &str) -> Result<()> {
    let target = HSTRING::from(target);
    let verb = HSTRING::from("open");
    let h = unsafe {
        ShellExecuteW(None, &verb, &target, PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL)
    };
    if h.0 as isize > 32 {
        Ok(())
    } else {
        Err(format!("Windows could not open it (code {}).", h.0 as isize))
    }
}
