use crate::engine::VIEW;
use std::sync::Mutex;
use tauri::{AppHandle, LogicalSize, Manager, PhysicalSize, State};

/// Window size to go back to when leaving the mini player.
#[derive(Default)]
pub struct Before(Mutex<Option<PhysicalSize<u32>>>);

#[tauri::command]
pub async fn set_mini(app: AppHandle, before: State<'_, Before>, mini: bool) -> Result<(), String> {
    let window = app.get_window("main").ok_or("Main window not found")?;
    let text = |e: tauri::Error| e.to_string();
    let mut saved = before.0.lock().map_err(|e| e.to_string())?;
    if mini {
        window.unmaximize().map_err(text)?;
        *saved = Some(window.inner_size().map_err(text)?);
        window.set_min_size(Some(LogicalSize::new(380.0, 180.0))).map_err(text)?;
        window.set_size(LogicalSize::new(380.0, 180.0)).map_err(text)?;
    } else {
        if let Some(size) = saved.take() { window.set_size(size).map_err(text)?; }
        window.set_min_size(Some(LogicalSize::new(800.0, 500.0))).map_err(text)?;
    }
    window.set_always_on_top(mini).map_err(text)
}

/// Leaves mini size before exiting, so the small window isn't remembered.
pub fn restore(app: &AppHandle) {
    let saved = app.state::<Before>().0.lock().ok().and_then(|mut s| s.take());
    if let (Some(size), Some(window)) = (saved, app.get_window("main")) {
        let _ = window.set_size(size);
    }
}

pub fn script(action: &str) -> Option<&'static str> {
    match action {
        "play" => Some("{const v=document.querySelector('video'); if(v) v.paused ? v.play() : v.pause()}"),
        "next" => Some("document.querySelector('ytmusic-player-bar .next-button')?.click()"),
        "prev" => Some("document.querySelector('ytmusic-player-bar .previous-button')?.click()"),
        "shuffle" => Some("{const bar=document.querySelector('ytmusic-player-bar'); bar?.queue?.shuffle ? bar.queue.shuffle() : bar?.querySelector('.shuffle')?.click()}"),
        "repeat" => Some("document.querySelector('ytmusic-player-bar .repeat')?.click()"),
        "like" => Some("document.querySelector('ytmusic-player-bar #button-shape-like button')?.click()"),
        _ => None,
    }
}

#[tauri::command]
pub fn control(app: AppHandle, action: String) -> Result<(), String> {
    let script = script(&action).ok_or("Unknown action")?;
    app.get_webview(VIEW).ok_or("Player not open")?.eval(script).map_err(|e| e.to_string())
}
