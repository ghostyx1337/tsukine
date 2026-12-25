use crate::presence::Presence;
use tauri_plugin_notification::NotificationExt;
use std::path::Path;
use std::sync::{atomic::{AtomicBool, Ordering}, Mutex};
use tauri::{webview::WebviewBuilder, AppHandle, LogicalPosition, LogicalSize, Manager, WebviewUrl};

pub const VIEW: &str = "ytmusic";
// Must match the header height in style.css.
const TOP: f64 = 44.0;
const GAP: f64 = 8.0;

// Whether the current page wants the player on screen.
static WANTED: AtomicBool = AtomicBool::new(false);

/// Stops drawing the site while the window is in the tray; audio carries on.
pub fn set_in_tray(app: &AppHandle, in_tray: bool) {
    let Some(web) = app.get_webview(VIEW) else { return };
    let _ = if in_tray || !WANTED.load(Ordering::Relaxed) { web.hide() } else { web.show() };
}

pub fn show(app: &AppHandle, visible: bool, data: &Path) -> Result<(), String> {
    // Set before any slow work, so the latest request wins while the player is still starting.
    WANTED.store(visible, Ordering::Relaxed);
    static CREATING: Mutex<()> = Mutex::new(());
    let _guard = CREATING.lock().map_err(|e| e.to_string())?;
    if app.get_webview(VIEW).is_none() {
        let window = app.get_window("main").ok_or("Main window not found")?;
        // "Resume last song" reopens the saved watch page; anything else starts at home.
        let resume = enabled_plugins(data).iter().any(|p| p == "resume");
        let url = std::fs::read_to_string(data.join("config/last_song"))
            .ok()
            .filter(|u| resume && u.starts_with("https://music.youtube.com/watch?v="))
            .unwrap_or_else(|| "https://music.youtube.com".into())
            .parse()
            .map_err(|_| "Invalid address")?;
        // Parsed and re-serialised so the file cannot inject code.
        let on: Vec<String> = enabled_plugins(data);
        let notify = on.iter().any(|p| p == "notify");
        let last_song = on.iter().any(|p| p == "resume").then(|| data.join("config/last_song"));
        let on = serde_json::to_string(&on).map_err(|e| e.to_string())?;
        let css = std::fs::read_to_string(data.join("config/custom.css")).unwrap_or_default();
        let css = serde_json::to_string(&css).map_err(|e| e.to_string())?;
        let list = serde_json::to_string(&crate::menu::PLUGINS).map_err(|e| e.to_string())?;
        let script = format!("(() => {{ const on = {on};\nconst css = {css};\n{}\n}})();", include_str!("plugins.js"));
        let panel = format!("(() => {{ const on = {on};\nconst list = {list};\n{}\n}})();", include_str!("panel.js"));
        let builder = WebviewBuilder::new(VIEW, WebviewUrl::External(url))
            .data_directory(data.join("profiles").join(VIEW))
            .initialization_script(include_str!("frame.js"))
            .initialization_script(script)
            .initialization_script(panel)
            .on_document_title_changed(move |w, title| {
                if let Some(command) = title.strip_prefix("tskp|") {
                    // Only the real site may change settings.
                    if w.url().is_ok_and(|u| u.host_str() == Some("music.youtube.com")) {
                        crate::menu::panel(w.app_handle(), command);
                    }
                    return;
                }
                let presence = w.state::<Presence>();
                let started = presence.title(title);
                if let (Some(file), Some(current)) = (&last_song, presence.now_playing()) {
                    if !current.url.is_empty() {
                        if let Some(dir) = file.parent() { let _ = std::fs::create_dir_all(dir); }
                        let _ = std::fs::write(file, &current.url);
                    }
                }
                let Some(track) = started else { return };
                let (song, artist) = (track.title, track.artist);
                let now = format!("{song} — {artist}");
                if let Some(main) = w.app_handle().get_window("main") { let _ = main.set_title(&now); }
                if let Some(tray) = w.app_handle().tray_by_id("tray") {
                    let _ = tray.set_tooltip(Some(now.chars().take(120).collect::<String>()));
                }
                let focused = w.app_handle().get_window("main").and_then(|m| m.is_focused().ok()).unwrap_or(false);
                if notify && !focused {
                    let _ = w.app_handle().notification().builder().title(song).body(artist).show();
                }
            });
        window
            .add_child(builder, LogicalPosition::new(GAP, TOP), LogicalSize::new(1.0, 1.0))
            .map_err(|e| format!("Could not start WebView2: {e}"))?;
        if let (Some(web), Some(zoom)) = (app.get_webview(VIEW), saved_zoom(data)) {
            let _ = web.set_zoom(f64::from(zoom) / 100.0);
        }
    }
    layout(app);
    let web = app.get_webview(VIEW).ok_or("View not found")?;
    // Hidden, not closed, so music keeps playing.
    if WANTED.load(Ordering::Relaxed) { web.show() } else { web.hide() }.map_err(|e| e.to_string())
}

pub fn enabled_plugins(data: &Path) -> Vec<String> {
    std::fs::read_to_string(data.join("config/plugins.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn saved_zoom(data: &Path) -> Option<i32> {
    let zoom: i32 = std::fs::read_to_string(data.join("config/zoom")).ok()?.parse().ok()?;
    Some(zoom.clamp(50, 200))
}

pub fn layout(app: &AppHandle) {
    let (Some(window), Some(web)) = (app.get_window("main"), app.get_webview(VIEW)) else { return };
    let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) else { return };
    let size = size.to_logical::<f64>(scale);
    let _ = web.set_position(LogicalPosition::new(GAP, TOP));
    let _ = web.set_size(LogicalSize::new((size.width - 2.0 * GAP).max(1.0), (size.height - TOP - GAP).max(1.0)));
}
