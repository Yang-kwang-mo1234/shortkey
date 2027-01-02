//! Panel window handling for macOS. Every function that touches the panel must
//! run on the main thread; Tauri setup, sync commands and hotkey events do.

use objc2::MainThreadMarker;
use objc2_app_kit::{NSApplication, NSEvent, NSScreen, NSTextInputContext, NSView, NSWorkspace};
use objc2_foundation::{NSPoint, NSRect, NSSize};
use serde::Serialize;
use tauri::{AppHandle, Manager};
use tauri_nspanel::{CollectionBehavior, ManagerExt, PanelLevel, StyleMask, WebviewWindowExt};

const PANEL_LABEL: &str = "panel";
const PANEL_SIZE: NSSize = NSSize::new(900.0, 640.0);
const MAX_SCREEN_RATIO: f64 = 0.9;

// The macro imports AppKit names of its own, so it gets a module to itself.
mod class {
    use tauri_nspanel::tauri_panel;

    tauri_panel! {
        panel!(ShortcutPanel {
            config: {
                can_become_key_window: true,
                can_become_main_window: false,
                is_floating_panel: true,
                hides_on_deactivate: false
            }
        })
    }
}
use class::ShortcutPanel;

/// Turns the hidden `panel` window into a panel that takes key input without
/// activating the app, on every Space and above full-screen apps.
pub fn setup_panel(app: &AppHandle) -> tauri::Result<()> {
    let window = app
        .get_webview_window(PANEL_LABEL)
        .ok_or(tauri::Error::WindowNotFound)?;
    let panel = window.to_panel::<ShortcutPanel>()?;

    panel.set_level(PanelLevel::Floating.value());
    panel
        .add_style_mask(StyleMask::empty().nonactivating_panel().into())
        .map_err(|e| std::io::Error::other(e.to_string()))?;
    panel.set_collection_behavior(
        CollectionBehavior::new()
            .can_join_all_spaces()
            .full_screen_auxiliary()
            .into(),
    );
    panel.set_corner_radius(12.0);
    panel.set_transparent(true);
    Ok(())
}

pub fn show_panel(app: &AppHandle) -> tauri::Result<()> {
    let panel = app
        .get_webview_panel(PANEL_LABEL)
        .map_err(|_| tauri::Error::WindowNotFound)?;
    if let Some(work_area) = work_area_under_mouse() {
        panel
            .as_panel()
            .setFrame_display(panel_frame(work_area), true);
    }
    // `return_focus` hides the whole app, which would keep the panel hidden too.
    if let Some(mtm) = MainThreadMarker::new() {
        let app = NSApplication::sharedApplication(mtm);
        if app.isHidden() {
            app.unhideWithoutActivation();
        }
    }
    // Not `show_and_make_key`: it gives the keys to the view around the web view,
    // which has no input source to switch.
    let window = app
        .get_webview_window(PANEL_LABEL)
        .ok_or(tauri::Error::WindowNotFound)?;
    window.with_webview(|webview| {
        // SAFETY: Tauri runs this on the main thread with its live `WKWebView`.
        let view = unsafe { &*webview.inner().cast::<NSView>() };
        if let Some(window) = view.window() {
            window.makeFirstResponder(Some(view));
        }
    })?;
    panel.order_front_regardless();
    panel.make_key_window();
    Ok(())
}

/// Connects the focused text field to the input source. macOS does this by itself
/// only for the active app, which the panel's app is not, so switching between
/// Korean and English would not reach the field. Returns false while no text field
/// has the focus: WebKit has no input context until then.
pub fn activate_input(app: &AppHandle) -> bool {
    let Ok(panel) = app.get_webview_panel(PANEL_LABEL) else {
        return false;
    };
    let Some(mtm) = MainThreadMarker::new() else {
        return false;
    };
    let Some(context) = panel
        .as_panel()
        .firstResponder()
        .and_then(|responder| responder.downcast::<NSView>().ok())
        .and_then(|view| view.inputContext())
    else {
        return false;
    };
    let connected = NSTextInputContext::currentInputContext(mtm).as_ref() == Some(&context);
    #[cfg(debug_assertions)]
    eprintln!(
        "search field: already connected: {connected}, input source: {:?}",
        context.selectedKeyboardInputSource()
    );
    if !connected {
        context.activate();
    }
    true
}

/// Gives the keyboard back to the app used before, if this app took it. The
/// panel never does, but the settings window and a second launch do.
pub fn return_focus() {
    if let Some(mtm) = MainThreadMarker::new() {
        let app = NSApplication::sharedApplication(mtm);
        if app.isActive() {
            app.hide(None);
        }
    }
}

pub fn hide_panel(app: &AppHandle) -> tauri::Result<()> {
    app.get_webview_panel(PANEL_LABEL)
        .map_err(|_| tauri::Error::WindowNotFound)?
        .hide();
    Ok(())
}

pub fn is_panel_visible(app: &AppHandle) -> bool {
    app.get_webview_panel(PANEL_LABEL)
        .is_ok_and(|panel| panel.is_visible())
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FrontApp {
    pid: i32,
    name: String,
    bundle_id: Option<String>,
}

/// The app in use, or `None` if that is this app.
pub fn front_app() -> Option<FrontApp> {
    let app = NSWorkspace::sharedWorkspace().frontmostApplication()?;
    let pid = app.processIdentifier();
    if pid == std::process::id() as i32 {
        return None;
    }
    Some(FrontApp {
        pid,
        name: app.localizedName()?.to_string(),
        bundle_id: app.bundleIdentifier().map(|id| id.to_string()),
    })
}

/// The part of the mouse's monitor not covered by the menu bar and Dock.
fn work_area_under_mouse() -> Option<NSRect> {
    let mtm = MainThreadMarker::new()?;
    let mouse = NSEvent::mouseLocation();
    NSScreen::screens(mtm)
        .iter()
        .find(|screen| contains(screen.frame(), mouse))
        .or_else(|| NSScreen::mainScreen(mtm))
        .map(|screen| screen.visibleFrame())
}

/// Edges count as inside: the pointer can rest on the last row of a screen.
fn contains(rect: NSRect, point: NSPoint) -> bool {
    (rect.origin.x..=rect.origin.x + rect.size.width).contains(&point.x)
        && (rect.origin.y..=rect.origin.y + rect.size.height).contains(&point.y)
}

fn panel_frame(work_area: NSRect) -> NSRect {
    let width = PANEL_SIZE
        .width
        .min(work_area.size.width * MAX_SCREEN_RATIO);
    let height = PANEL_SIZE
        .height
        .min(work_area.size.height * MAX_SCREEN_RATIO);
    NSRect::new(
        NSPoint::new(
            work_area.origin.x + (work_area.size.width - width) / 2.0,
            work_area.origin.y + (work_area.size.height - height) / 2.0,
        ),
        NSSize::new(width, height),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(x: f64, y: f64, w: f64, h: f64) -> NSRect {
        NSRect::new(NSPoint::new(x, y), NSSize::new(w, h))
    }

    #[test]
    fn panel_is_centered_in_work_area() {
        assert_eq!(
            panel_frame(rect(0.0, 0.0, 1500.0, 1000.0)),
            rect(300.0, 180.0, 900.0, 640.0)
        );
    }

    #[test]
    fn panel_follows_offset_of_second_monitor() {
        assert_eq!(
            panel_frame(rect(-1500.0, 200.0, 1500.0, 1000.0)),
            rect(-1200.0, 380.0, 900.0, 640.0)
        );
    }

    #[test]
    fn panel_shrinks_to_ninety_percent_of_small_work_area() {
        assert_eq!(
            panel_frame(rect(0.0, 0.0, 800.0, 600.0)),
            rect(40.0, 30.0, 720.0, 540.0)
        );
    }
}
