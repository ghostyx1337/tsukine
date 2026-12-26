use crate::presence::Presence;
use tauri::{webview::PageLoadEvent, Emitter};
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
        let url = "https://music.youtube.com".parse().map_err(|_| "Invalid address")?;
        // Parsed and re-serialised so the file cannot inject code.
        let on: Vec<String> = enabled_plugins(data);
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
            .on_page_load(|web, page| {
                // The launch script holds the plugins from startup; bring a new page up to date.
                if page.event() == PageLoadEvent::Finished {
                    apply_plugins(web.app_handle());
                }
            })
            .on_document_title_changed(|w, title| {
                let app = w.app_handle();
                if let Some(command) = title.strip_prefix("tskp|") {
                    // Only the real site may ask for this.
                    if command.starts_with("open|") && w.url().is_ok_and(|u| u.host_str() == Some("music.youtube.com")) {
                        crate::menu::open_page(app, "plugins");
                    }
                    return;
                }
                let Some(track) = w.state::<Presence>().title(title) else { return };
                let now = format!("{} — {}", track.title, track.artist);
                if let Some(main) = app.get_window("main") { let _ = main.set_title(&now); }
                if let Some(tray) = app.tray_by_id("tray") {
                    let _ = tray.set_tooltip(Some(now.chars().take(120).collect::<String>()));
                }
                let notify = crate::data_dir(app).is_ok_and(|d| enabled_plugins(&d).iter().any(|p| p == "notify"));
                if notify && !AWAKE.load(Ordering::Relaxed) {
                    crate::notify::song(&track.title, &track.artist);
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

/// Sends the saved plugin list to the open page, so changes apply at once.
pub fn apply_plugins(app: &AppHandle) {
    let (Some(web), Ok(data)) = (app.get_webview(VIEW), crate::data_dir(app)) else { return };
    if let Ok(list) = serde_json::to_string(&enabled_plugins(&data)) {
        let _ = web.eval(&format!("window.tskSet?.({list})"));
    }
    let _ = app.emit_to("main", "plugins-changed", ());
}

static AWAKE: AtomicBool = AtomicBool::new(true);

/// Pauses Tsukine's animations while the window is minimised or in the background.
pub fn set_awake(app: &AppHandle, awake: bool) {
    AWAKE.store(awake, Ordering::Relaxed);
    if let Some(web) = app.get_webview(VIEW) {
        let _ = web.eval(&format!("window.tskAwake?.({awake})"));
    }
    let _ = app.emit_to("main", "awake", awake);
}

pub fn layout(app: &AppHandle) {
    let (Some(window), Some(web)) = (app.get_window("main"), app.get_webview(VIEW)) else { return };
    let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) else { return };
    let size = size.to_logical::<f64>(scale);
    let _ = web.set_position(LogicalPosition::new(GAP, TOP));
    let _ = web.set_size(LogicalSize::new((size.width - 2.0 * GAP).max(1.0), (size.height - TOP - GAP).max(1.0)));
}
