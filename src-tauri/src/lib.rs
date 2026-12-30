mod platform;

use tauri::AppHandle;
use tauri_plugin_global_shortcut::ShortcutState;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_nspanel::init())
        .plugin(
            // Temporary fixed hotkey, until the hotkey is configurable.
            tauri_plugin_global_shortcut::Builder::new()
                .with_shortcut("Control+Alt+KeyK")
                .expect("valid shortcut")
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed
                        && let Err(e) = toggle_panel(app)
                    {
                        eprintln!("failed to toggle the panel: {e}");
                    }
                })
                .build(),
        )
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            platform::setup_panel(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn toggle_panel(app: &AppHandle) -> tauri::Result<()> {
    if platform::is_panel_visible(app) {
        return platform::hide_panel(app);
    }
    if cfg!(debug_assertions) {
        eprintln!("frontmost app: {:?}", platform::frontmost_bundle_id());
    }
    platform::show_panel(app)
}
