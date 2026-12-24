use crate::engine::VIEW;
use tauri::{menu::{Menu, MenuItem}, tray::TrayIconBuilder, AppHandle, Manager};

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let items = [("show", "Open Tsukine"), ("play", "Play / Pause"), ("next", "Next"), ("prev", "Previous"), ("quit", "Quit")]
        .into_iter()
        .map(|(id, text)| MenuItem::with_id(app, id, text, true, None::<&str>))
        .collect::<tauri::Result<Vec<_>>>()?;
    let refs: Vec<&dyn tauri::menu::IsMenuItem<_>> = items.iter().map(|i| i as _).collect();
    let mut tray = TrayIconBuilder::new().tooltip("Tsukine").menu(&Menu::with_items(app, &refs)?);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.on_menu_event(|app, event| {
        let script = match event.id().as_ref() {
            "play" => "{const v=document.querySelector('video'); if(v) v.paused ? v.play() : v.pause()}",
            "next" => "document.querySelector('ytmusic-player-bar .next-button')?.click()",
            "prev" => "document.querySelector('ytmusic-player-bar .previous-button')?.click()",
            "quit" => return app.exit(0),
            _ => {
                if let Some(w) = app.get_window("main") {
                    let _ = w.show();
                    let _ = w.unminimize();
                    let _ = w.set_focus();
                }
                return;
            }
        };
        if let Some(web) = app.get_webview(VIEW) {
            let _ = web.eval(script);
        }
    })
    .build(app)?;
    Ok(())
}
