mod hotkey;
mod platform;
mod settings;
mod tray;

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

use serde::Serialize;
use tauri::menu::{Menu, PredefinedMenuItem, Submenu};
use tauri::{
    AppHandle, Emitter, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use hotkey::{Action, Mode, Registrar};
use settings::Settings;

const PANEL: &str = "panel";
const SETTINGS: &str = "settings";
const REGISTER_FAILED: &str = "이 키를 등록하지 못했어요. 다른 키를 눌러 주세요";
const SAVE_FAILED: &str = "설정을 저장하지 못했어요";
const AUTOSTART_FAILED: &str = "자동 실행을 바꾸지 못했어요";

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
struct PanelOpened {
    app: Option<platform::FrontApp>,
}

pub fn run() {
    tauri::Builder::default()
        // Has to be the first plugin, so that a second copy exits before doing anything.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            // Called on a background thread, where touching a window crashes the app.
            let handle = app.clone();
            let result = app.run_on_main_thread(move || {
                report("open the panel", open_panel(&handle));
            });
            report("reach the main thread", result);
        }))
        .plugin(tauri_nspanel::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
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
            activate_input,
            read_app_shortcuts,
            request_access,
            open_settings,
            get_autostart,
            set_autostart,
        ])
        .menu(edit_menu)
        .on_window_event(|window, event| match (window.label(), event) {
            // A click outside the panel takes the keyboard away from it.
            (PANEL, WindowEvent::Focused(false)) => {
                report("hide the panel", platform::hide_panel(window.app_handle()));
            }
            (SETTINGS, WindowEvent::Destroyed) => {
                window.state::<AppState>().lock().mode = Mode::Normal;
                platform::return_focus();
            }
            _ => {}
        })
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            platform::setup_panel(app.handle())?;
            tray::setup_tray(app.handle())?;
            setup_hotkey(app.handle())?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // macOS reports a second launch this way instead of starting a second copy.
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen { .. } = event {
                report("open the panel", open_panel(app));
            }
        });
}

/// Only editing commands. With Quit and Close here, ⌘Q and ⌘W would act before
/// the settings page can refuse them as a hotkey.
fn edit_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let edit = Submenu::with_items(
        app,
        "편집",
        true,
        &[
            &PredefinedMenuItem::undo(app, Some("실행 취소"))?,
            &PredefinedMenuItem::cut(app, Some("오려두기"))?,
            &PredefinedMenuItem::copy(app, Some("복사"))?,
            &PredefinedMenuItem::paste(app, Some("붙여넣기"))?,
            &PredefinedMenuItem::select_all(app, Some("모두 선택"))?,
        ],
    )?;
    Menu::with_items(app, &[&edit])
}

fn report<E: std::fmt::Display>(what: &str, result: Result<(), E>) {
    if let Err(e) = result {
        eprintln!("failed to {what}: {e}");
    }
}

fn setup_hotkey(app: &AppHandle) -> tauri::Result<()> {
    let settings_path = app.path().app_config_dir()?.join("settings.json");
    let mut settings = settings::load(&settings_path);
    let first_run = !settings.onboarded;
    let result = SystemHotkeys(app).register(&settings.hotkey);
    let failed = result.is_err();
    if let Err(e) = &result {
        eprintln!("failed to register {}: {e}", settings.hotkey);
    }

    if first_run {
        settings.onboarded = true;
        report(
            "save the settings",
            settings::save(&settings_path, &settings),
        );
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
    if failed || first_run {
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
    report("handle the hotkey", result);
}

fn toggle_panel(app: &AppHandle) -> tauri::Result<()> {
    if platform::is_panel_visible(app) {
        close_panel(app)
    } else {
        open_panel(app)
    }
}

fn open_panel(app: &AppHandle) -> tauri::Result<()> {
    // Read before showing, while the user's app is still in front.
    let front = platform::front_app();
    app.emit_to(PANEL, "panel-opened", PanelOpened { app: front })?;
    platform::show_panel(app)
}

fn close_panel(app: &AppHandle) -> tauri::Result<()> {
    platform::hide_panel(app)?;
    // Without another window, this app would keep the keyboard to itself.
    if app.get_webview_window(SETTINGS).is_none() {
        platform::return_focus();
    }
    Ok(())
}

fn show_settings(app: &AppHandle) -> tauri::Result<()> {
    let window = match app.get_webview_window(SETTINGS) {
        Some(window) => window,
        None => WebviewWindowBuilder::new(app, SETTINGS, WebviewUrl::App("settings.html".into()))
            .title("Shortkey 설정")
            .inner_size(460.0, 260.0)
            .resizable(false)
            .maximizable(false)
            .center()
            .build()?,
    };
    window.unminimize()?;
    window.show()?;
    window.set_focus()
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
            // The new key is the one that still works, so the next change has to drop it.
            inner.registered = Some(accelerator);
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
    close_panel(&app).map_err(|e| e.to_string())
}

#[tauri::command]
fn activate_input(app: AppHandle) -> bool {
    platform::activate_input(&app)
}

/// Runs off the main thread: a slow app takes a while to answer.
#[tauri::command(async)]
fn read_app_shortcuts(pid: i32) -> platform::AppShortcuts {
    platform::read_app_shortcuts(pid)
}

/// Closes the panel first, which would cover the question macOS asks.
#[tauri::command]
fn request_access(app: AppHandle) -> Result<(), String> {
    close_panel(&app).map_err(|e| e.to_string())?;
    platform::request_access();
    Ok(())
}

#[tauri::command]
fn open_settings(app: AppHandle) -> Result<(), String> {
    show_settings(&app).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_autostart(app: AppHandle) -> Result<bool, String> {
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn set_autostart(app: AppHandle, on: bool) -> Result<(), String> {
    let autolaunch = app.autolaunch();
    let result = if on {
        autolaunch.enable()
    } else {
        autolaunch.disable()
    };
    result.map_err(|e| {
        eprintln!("failed to change autostart: {e}");
        AUTOSTART_FAILED.into()
    })
}
