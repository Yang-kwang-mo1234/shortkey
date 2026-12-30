use tauri::AppHandle;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;

use crate::{open_panel, report, show_settings};

/// Everything here also works when the hotkey does not.
pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "open", "단축키 보기", true, None::<&str>)?,
            &MenuItem::with_id(app, "settings", "설정…", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &MenuItem::with_id(app, "quit", "종료", true, None::<&str>)?,
        ],
    )?;
    TrayIconBuilder::with_id("tray")
        .icon_templated(tauri::include_image!("icons/tray.png"))
        .tooltip("Shortkey")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => report("open the panel", open_panel(app)),
            "settings" => report("open the settings", show_settings(app)),
            "quit" => app.exit(0),
            _ => {}
        })
        .build(app)?;
    Ok(())
}
