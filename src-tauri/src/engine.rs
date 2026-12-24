use crate::presence::Presence;
use std::path::Path;
use tauri::{webview::WebviewBuilder, AppHandle, LogicalPosition, LogicalSize, Manager, WebviewUrl};

pub const VIEW: &str = "ytmusic";
// Must match the header height in style.css.
const TOP: f64 = 44.0;
const GAP: f64 = 8.0;

pub fn show(app: &AppHandle, visible: bool, data: &Path) -> Result<(), String> {
    if app.get_webview(VIEW).is_none() {
        let window = app.get_window("main").ok_or("Main window not found")?;
        let url = "https://music.youtube.com".parse().map_err(|_| "Invalid address")?;
        // Parsed and re-serialised so the file cannot inject code.
        let on: Vec<String> = enabled_plugins(data);
        let on = serde_json::to_string(&on).map_err(|e| e.to_string())?;
        let css = std::fs::read_to_string(data.join("config/custom.css")).unwrap_or_default();
        let css = serde_json::to_string(&css).map_err(|e| e.to_string())?;
        let script = format!("(() => {{ const on = {on};\nconst css = {css};\n{}\n}})();", include_str!("plugins.js"));
        let builder = WebviewBuilder::new(VIEW, WebviewUrl::External(url))
            .data_directory(data.join("profiles").join(VIEW))
            .initialization_script(include_str!("frame.js"))
            .initialization_script(script)
            .on_document_title_changed(|w, title| w.state::<Presence>().title(title));
        window
            .add_child(builder, LogicalPosition::new(GAP, TOP), LogicalSize::new(1.0, 1.0))
            .map_err(|e| format!("Could not start WebView2: {e}"))?;
    }
    layout(app);
    let web = app.get_webview(VIEW).ok_or("View not found")?;
    // Hidden, not closed, so music keeps playing.
    if visible { web.show() } else { web.hide() }.map_err(|e| e.to_string())
}

pub fn enabled_plugins(data: &Path) -> Vec<String> {
    std::fs::read_to_string(data.join("config/plugins.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn layout(app: &AppHandle) {
    let (Some(window), Some(web)) = (app.get_window("main"), app.get_webview(VIEW)) else { return };
    let (Ok(size), Ok(scale)) = (window.inner_size(), window.scale_factor()) else { return };
    let size = size.to_logical::<f64>(scale);
    let _ = web.set_position(LogicalPosition::new(GAP, TOP));
    let _ = web.set_size(LogicalSize::new((size.width - 2.0 * GAP).max(1.0), (size.height - TOP - GAP).max(1.0)));
}
