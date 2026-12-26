//! Song notifications under Tsukine's own name, installed or not.
use tauri::{AppHandle, Manager};

const ID: &str = "app.tsukine.music";

/// Tells Windows the display name and icon for our notifications (current user only).
pub fn register(app: &AppHandle) {
    if !cfg!(windows) {
        return;
    }
    let Ok(dir) = app.path().app_local_data_dir() else { return };
    let icon = dir.join("notify.png");
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(&icon, include_bytes!("../icons/icon.png"));
    let key = format!(r"HKCU\Software\Classes\AppUserModelId\{ID}");
    for (name, value) in [("DisplayName", "Tsukine".into()), ("IconUri", icon.display().to_string())] {
        let mut reg = std::process::Command::new("reg");
        reg.args(["add", &key, "/v", name, "/t", "REG_SZ", "/d", &value, "/f"]);
        #[cfg(windows)]
        std::os::windows::process::CommandExt::creation_flags(&mut reg, 0x0800_0000); // no console window
        let _ = reg.status();
    }
}

pub fn song(title: &str, artist: &str) {
    let mut note = notify_rust::Notification::new();
    note.summary(title).body(artist);
    #[cfg(windows)]
    note.app_id(ID);
    let _ = note.show();
}
