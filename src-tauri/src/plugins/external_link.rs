use tauri::plugin::{Builder, TauriPlugin};
use tauri::{AppHandle, Runtime};
use tauri_plugin_shell::ShellExt;

use crate::error::Error;

/// Opens a web link in the system browser.
///
/// The JS `open` command of tauri-plugin-shell always spawns a desktop
/// program (`xdg-open` and friends), which fails on Android with
/// "No such file or directory" or "Permission denied". The Rust API below
/// goes through the plugin's Android implementation on mobile instead.
/// It's deprecated in favour of tauri-plugin-opener, hence the allow.
#[allow(deprecated)]
#[tauri::command]
async fn open_url<R: Runtime>(app: AppHandle<R>, url: String) -> Result<(), Error> {
    let lower = url.to_ascii_lowercase();
    if !(lower.starts_with("https://")
        || lower.starts_with("http://")
        || lower.starts_with("mailto:"))
    {
        return Err(Error::Unsupported);
    }
    app.shell().open(url, None).map_err(|e| Error::Message {
        message: format!("Failed to open link: {e}"),
        unhandled: false,
    })
}

pub fn plugin<R: Runtime>(name: &'static str) -> TauriPlugin<R> {
    Builder::new(name)
        .invoke_handler(tauri::generate_handler![open_url])
        .build()
}
