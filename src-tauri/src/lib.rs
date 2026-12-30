mod hotkey;
mod platform;
mod settings;

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use hotkey::{Action, Mode, Registrar};
use settings::Settings;

const PANEL: &str = "panel";
const SETTINGS: &str = "settings";
const REGISTER_FAILED: &str = "이 키를 등록하지 못했어요. 다른 키를 눌러 주세요";
const SAVE_FAILED: &str = "설정을 저장하지 못했어요";

struct AppState {
    settings_path: PathBuf,
    inner: Mutex<Inner>,
}

struct Inner {
    settings: Settings,
    mode: Mode,
    held: bool,
    /// The hotkey that works right now. `None` if it failed to register at start.
    registered: Option<String>,
    /// Kept until the settings window is ready to show it.
    startup_error: Option<String>,
}

impl AppState {
    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }
}

struct SystemHotkeys<'a>(&'a AppHandle);

impl Registrar for SystemHotkeys<'_> {
    fn register(&mut self, accelerator: &str) -> Result<(), String> {
        self.0
            .global_shortcut()
            .register(accelerator)
            .map_err(|e| e.to_string())
    }

    fn unregister(&mut self, accelerator: &str) -> Result<(), String> {
        self.0
            .global_shortcut()
            .unregister(accelerator)
            .map_err(|e| e.to_string())
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PanelOpened {
    bundle_id: Option<String>,
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_nspanel::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    on_hotkey(app, event.state == ShortcutState::Pressed)
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            get_settings,
            set_hotkey,
            start_recording,
            cancel_recording,
            take_hotkey_error,
            hide_panel,
            open_settings,
        ])
        .on_window_event(|window, event| match (window.label(), event) {
            // A click outside the panel takes the keyboard away from it.
            (PANEL, WindowEvent::Focused(false)) => {
                if let Err(e) = platform::hide_panel(window.app_handle()) {
                    eprintln!("failed to hide the panel: {e}");
                }
            }
            (SETTINGS, WindowEvent::Destroyed) => {
                window.state::<AppState>().lock().mode = Mode::Normal;
            }
            _ => {}
        })
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            platform::setup_panel(app.handle())?;
            setup_hotkey(app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn setup_hotkey(app: &AppHandle) -> tauri::Result<()> {
    let settings_path = app.path().app_config_dir()?.join("settings.json");
    let settings = settings::load(&settings_path);
    let result = SystemHotkeys(app).register(&settings.hotkey);
    let failed = result.is_err();
    if let Err(e) = &result {
        eprintln!("failed to register {}: {e}", settings.hotkey);
    }

    app.manage(AppState {
        settings_path,
        inner: Mutex::new(Inner {
            mode: Mode::Normal,
            held: false,
            registered: (!failed).then(|| settings.hotkey.clone()),
            startup_error: failed.then(|| REGISTER_FAILED.into()),
            settings,
        }),
    });
    if failed {
        show_settings(app)?;
    }
    Ok(())
}

fn on_hotkey(app: &AppHandle, pressed: bool) {
    let action = {
        let state = app.state::<AppState>();
        let mut inner = state.lock();
        if !hotkey::is_new_press(&mut inner.held, pressed) {
            return;
        }
        hotkey::on_press(&mut inner.mode)
    };
    let result = match action {
        Action::TogglePanel => toggle_panel(app),
        Action::Confirmed => app.emit_to(SETTINGS, "hotkey-confirmed", ()),
        Action::Ignore => Ok(()),
    };
    if let Err(e) = result {
        eprintln!("failed to handle the hotkey: {e}");
    }
}

fn toggle_panel(app: &AppHandle) -> tauri::Result<()> {
    if platform::is_panel_visible(app) {
        platform::hide_panel(app)
    } else {
        open_panel(app)
    }
}

fn open_panel(app: &AppHandle) -> tauri::Result<()> {
    // Read before showing, while the user's app is still in front.
    let bundle_id = platform::frontmost_bundle_id();
    app.emit_to(PANEL, "panel-opened", PanelOpened { bundle_id })?;
    platform::show_panel(app)
}

fn show_settings(app: &AppHandle) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window(SETTINGS) {
        window.show()?;
        window.set_focus()?;
    }
    Ok(())
}

#[tauri::command]
fn get_settings(state: State<AppState>) -> Settings {
    state.lock().settings.clone()
}

/// Applies and stores a new hotkey. On any failure the previous one keeps working.
#[tauri::command]
fn set_hotkey(
    app: AppHandle,
    state: State<AppState>,
    accelerator: String,
) -> Result<Settings, String> {
    let mut inner = state.lock();
    inner.mode = Mode::Normal;

    let mut hotkeys = SystemHotkeys(&app);
    let previous = inner.registered.clone();
    match &previous {
        Some(old) => hotkey::replace(&mut hotkeys, old, &accelerator),
        None => hotkeys.register(&accelerator),
    }
    .map_err(|e| {
        eprintln!("failed to register {accelerator}: {e}");
        REGISTER_FAILED
    })?;

    let changed = Settings {
        hotkey: accelerator.clone(),
        ..inner.settings.clone()
    };
    if let Err(e) = settings::save(&state.settings_path, &changed) {
        eprintln!("failed to save the settings: {e}");
        let undone = match &previous {
            Some(old) => hotkey::replace(&mut hotkeys, &accelerator, old),
            None => hotkeys.unregister(&accelerator),
        };
        if let Err(e) = undone {
            eprintln!("failed to restore the previous hotkey: {e}");
        }
        return Err(SAVE_FAILED.into());
    }

    inner.settings = changed;
    inner.registered = Some(accelerator);
    inner.startup_error = None;
    inner.held = false;
    inner.mode = Mode::Confirming;
    Ok(inner.settings.clone())
}

#[tauri::command]
fn start_recording(state: State<AppState>) {
    state.lock().mode = Mode::Recording;
}

#[tauri::command]
fn cancel_recording(state: State<AppState>) {
    state.lock().mode = Mode::Normal;
}

/// Why the hotkey could not be registered at start. The settings page asks for
/// this once it is ready, because an event sent at start would arrive too early.
#[tauri::command]
fn take_hotkey_error(state: State<AppState>) -> Option<String> {
    state.lock().startup_error.take()
}

#[tauri::command]
fn hide_panel(app: AppHandle) -> Result<(), String> {
    platform::hide_panel(&app).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_settings(app: AppHandle) -> Result<(), String> {
    show_settings(&app).map_err(|e| e.to_string())
}
