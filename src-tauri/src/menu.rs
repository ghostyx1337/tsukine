//! Native menus (title bar and tray). Native ones draw above the embedded site.
use crate::{engine::{self, VIEW}, mini};
use tauri_plugin_autostart::ManagerExt;
use std::fs;
use tauri::{menu::{CheckMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem}, tray::TrayIconBuilder, AppHandle, Emitter, Manager, Wry};

pub const PLUGINS: [(&str, &str); 18] = [
    ("resume", "Resume last song on launch"), ("theme", "Sakura theme"), ("speed", "Playback speed with [ and ]"), ("stillthere", "Dismiss “Are you still there?”"),
    ("disliked", "Skip disliked songs"), ("volume", "Exponential volume slider"), ("compressor", "Audio compressor"),
    ("bass", "Bass boost"), ("vocal", "Vocal boost"), ("treble", "Treble boost"), ("noautoplay", "Don’t start playing on launch"),
    ("pip", "Picture-in-picture with \\"), ("notify", "Notify on song change"), ("lowfx", "Performance mode (no animations)"),
    ("sponsor", "SponsorBlock: skip non-music parts"), ("silence", "Skip silence"), ("fade", "Fade between songs"), ("colors", "Album colours"),
];

fn build(app: &AppHandle, name: &str) -> tauri::Result<Menu<Wry>> {
    let entries: &[(&str, &str)] = match name {
        "playback" => &[("play", "Play / Pause"), ("next", "Next"), ("prev", "Previous"), ("", ""), ("shuffle", "Shuffle"),
            ("repeat", "Repeat"), ("like", "Like"), ("", ""), ("sleep15", "Sleep in 15 minutes"), ("sleep30", "Sleep in 30 minutes"),
            ("sleep60", "Sleep in 1 hour"), ("sleep0", "Cancel sleep timer")],
        "view" => &[("music", "Music"), ("lyrics", "Lyrics"), ("mini", "Mini player"), ("pin", "Always on top"), ("", ""),
            ("zoomin", "Zoom in"), ("zoomout", "Zoom out"), ("zoomreset", "Actual size"), ("fullscreen", "Full screen")],
        "go" => &[("home", "Home"), ("explore", "Explore"), ("library", "Library"), ("", ""), ("back", "Back"), ("forward", "Forward"), ("reload", "Reload")],
        "options" => &[("panel", "Plugins page"), ("settings", "Settings"), ("restart", "Restart Tsukine"), ("quit", "Quit")],
        "tray" => &[("show", "Open Tsukine"), ("play", "Play / Pause"), ("next", "Next"), ("prev", "Previous"), ("", ""),
            ("sleep30", "Sleep in 30 minutes"), ("sleep0", "Cancel sleep timer"), ("", ""), ("quit", "Quit")],
        _ => &[],
    };
    let menu = Menu::new(app)?;
    for (id, text) in entries {
        if id.is_empty() {
            menu.append(&PredefinedMenuItem::separator(app)?)?;
        } else {
            menu.append(&MenuItem::with_id(app, *id, *text, true, None::<&str>)?)?;
        }
    }
    if name == "options" {
        let on = app.autolaunch().is_enabled().unwrap_or(false);
        menu.append(&CheckMenuItem::with_id(app, "autostart", "Start with Windows", true, on, None::<&str>)?)?;
    }
    if name == "plugins" {
        let on = crate::data_dir(app).map(|d| engine::enabled_plugins(&d)).unwrap_or_default();
        for (id, text) in PLUGINS {
            menu.append(&CheckMenuItem::with_id(app, format!("plugin:{id}"), text, true, on.iter().any(|x| x == id), None::<&str>)?)?;
        }
        menu.append(&PredefinedMenuItem::separator(app)?)?;
        menu.append(&MenuItem::with_id(app, "restart", "Restart to apply", true, None::<&str>)?)?;
    }
    Ok(menu)
}

#[tauri::command]
pub async fn open_menu(app: AppHandle, name: String) -> Result<(), String> {
    let window = app.get_window("main").ok_or("Main window not found")?;
    let menu = build(&app, &name).map_err(|e| e.to_string())?;
    window.popup_menu(&menu).map_err(|e| e.to_string())
}

pub fn tray(app: &AppHandle) -> tauri::Result<()> {
    let mut tray = TrayIconBuilder::with_id("tray").tooltip("Tsukine").menu(&build(app, "tray")?);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

fn toggle_plugin(app: &AppHandle, id: &str) {
    let Ok(data) = crate::data_dir(app) else { return };
    let mut on = engine::enabled_plugins(&data);
    match on.iter().position(|x| x == id) {
        Some(i) => { on.remove(i); }
        None => on.push(id.into()),
    }
    let _ = fs::create_dir_all(data.join("config"));
    if let Ok(json) = serde_json::to_string(&on) {
        let _ = fs::write(data.join("config/plugins.json"), json);
    }
}

/// A request from the plugin page: "restart", or "<id>|<0 or 1>". Only known ids are accepted.
pub fn panel(app: &AppHandle, command: &str) {
    let mut parts = command.split('|');
    match (parts.next(), parts.next()) {
        (Some("restart"), _) => app.request_restart(),
        (Some(id), Some(state)) if PLUGINS.iter().any(|p| p.0 == id) => {
            let Ok(data) = crate::data_dir(app) else { return };
            if engine::enabled_plugins(&data).iter().any(|x| x == id) != (state == "1") {
                toggle_plugin(app, id);
            }
        }
        _ => {}
    }
}

pub fn show_window(app: &AppHandle) {
    if let Some(w) = app.get_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        engine::set_in_tray(app, false);
    }
}

pub fn handle(app: &AppHandle, event: MenuEvent) {
    let id = event.id().as_ref();
    let eval = |script: &str| if let Some(web) = app.get_webview(VIEW) { let _ = web.eval(script); };
    if let Some(plugin) = id.strip_prefix("plugin:") {
        return toggle_plugin(app, plugin);
    }
    if let Some(minutes) = id.strip_prefix("sleep").and_then(|m| m.parse::<u32>().ok()) {
        return eval(&format!("clearTimeout(window.tskSleep); if ({minutes}) window.tskSleep = setTimeout(() => document.querySelector('video')?.pause(), {minutes} * 60000)"));
    }
    match id {
        "quit" => { mini::restore(app); app.exit(0) }
        "restart" => { mini::restore(app); app.request_restart() }
        "show" => show_window(app),
        "panel" => { show_window(app); let _ = app.emit_to("main", "menu", "music"); eval("window.tskPlugins?.()"); }
        "autostart" => {
            let auto = app.autolaunch();
            let _ = if auto.is_enabled().unwrap_or(false) { auto.disable() } else { auto.enable() };
        }
        "music" | "lyrics" | "settings" | "mini" | "pin" => {
            show_window(app);
            let _ = app.emit_to("main", "menu", id);
        }
        "zoomin" | "zoomout" | "zoomreset" => {
            let data = crate::data_dir(app).ok();
            let current = data.as_deref().and_then(engine::saved_zoom).unwrap_or(100);
            let zoom = match id { "zoomin" => current + 10, "zoomout" => current - 10, _ => 100 }.clamp(50, 200);
            if let Some(data) = data {
                let _ = fs::create_dir_all(data.join("config"));
                let _ = fs::write(data.join("config/zoom"), zoom.to_string());
            }
            if let Some(web) = app.get_webview(VIEW) { let _ = web.set_zoom(f64::from(zoom) / 100.0); }
        }
        "fullscreen" => if let Some(w) = app.get_window("main") {
            let _ = w.set_fullscreen(!w.is_fullscreen().unwrap_or(false));
        },
        "home" => eval("location.href = '/'"),
        "explore" => eval("location.href = '/explore'"),
        "library" => eval("location.href = '/library'"),
        "back" => eval("history.back()"),
        "forward" => eval("history.forward()"),
        "reload" => eval("location.reload()"),
        _ => if let Some(script) = mini::script(id) { eval(script) },
    }
}
