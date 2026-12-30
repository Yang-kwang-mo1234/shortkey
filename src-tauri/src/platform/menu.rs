//! Reads the shortcuts in another app's menu bar through the accessibility API.
//! macOS only allows this after the user has turned it on for this app.

use std::ptr::{self, NonNull};
use std::time::{Duration, Instant};

use objc2_application_services::{
    AXCopyMultipleAttributeOptions, AXError, AXIsProcessTrusted, AXIsProcessTrustedWithOptions,
    AXUIElement, kAXTrustedCheckOptionPrompt,
};
use objc2_core_foundation::{
    CFArray, CFBoolean, CFDictionary, CFNumber, CFRetained, CFString, CFType, ConcreteType,
};
use serde::Serialize;

/// How long one question to an app may take, in seconds.
const ANSWER_TIMEOUT: f32 = 1.0;
/// After this, the shortcuts found so far have to do.
const TOTAL_TIMEOUT: Duration = Duration::from_secs(3);
const MAX_DEPTH: usize = 5;

const ITEM_ATTRIBUTES: [&str; 6] = [
    "AXTitle",
    "AXMenuItemCmdChar",
    "AXMenuItemCmdVirtualKey",
    "AXMenuItemCmdGlyph",
    "AXMenuItemCmdModifiers",
    "AXChildren",
];

#[derive(Serialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum AppShortcuts {
    Ok { items: Vec<MenuShortcut> },
    Denied,
    Failed,
}

/// As macOS describes it. The page turns this into keys.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuShortcut {
    path: Vec<String>,
    title: String,
    char: Option<String>,
    virtual_key: Option<i64>,
    glyph: Option<i64>,
    modifiers: i64,
}

/// Has macOS ask the user to allow reading other apps, unless that is allowed already.
pub fn request_access() {
    // SAFETY: the option takes a boolean.
    unsafe {
        let options = CFDictionary::<CFString, CFBoolean>::from_slices(
            &[kAXTrustedCheckOptionPrompt],
            &[CFBoolean::new(true)],
        );
        AXIsProcessTrustedWithOptions(Some(options.as_ref()));
    }
}

pub fn read_app_shortcuts(pid: i32) -> AppShortcuts {
    // SAFETY: neither call takes a pointer from here.
    if !unsafe { AXIsProcessTrusted() } {
        return AppShortcuts::Denied;
    }
    let app = unsafe {
        // On this element the timeout counts for every element in this process.
        AXUIElement::new_system_wide().set_messaging_timeout(ANSWER_TIMEOUT);
        AXUIElement::new_application(pid)
    };
    let Some(menu_bar) = attribute::<AXUIElement>(&app, "AXMenuBar") else {
        return AppShortcuts::Failed;
    };

    let names = ITEM_ATTRIBUTES.map(CFString::from_static_str);
    let mut reader = Reader {
        attributes: CFArray::from_retained_objects(&names),
        deadline: Instant::now() + TOTAL_TIMEOUT,
        items: Vec::new(),
    };
    // The first menu is the Apple menu, which is the same in every app.
    for menu in children(&menu_bar).iter().skip(1) {
        reader.read_entry(menu, &[], 0);
    }
    AppShortcuts::Ok {
        items: reader.items,
    }
}

struct Reader {
    attributes: CFRetained<CFArray<CFString>>,
    deadline: Instant,
    items: Vec<MenuShortcut>,
}

impl Reader {
    /// Reads a menu item, or everything below it if it opens a menu.
    fn read_entry(&mut self, entry: &AXUIElement, path: &[String], depth: usize) {
        if depth > MAX_DEPTH || Instant::now() > self.deadline {
            return;
        }
        let Some(values) = self.values(entry) else {
            return;
        };
        let text = |i| value::<CFString>(&values, i).map(|text| text.to_string());
        let number = |i| value::<CFNumber>(&values, i).and_then(|number| number.as_i64());

        let title = text(0).unwrap_or_default();
        let menus = value::<CFArray>(&values, 5).map_or_else(Vec::new, elements);
        if !menus.is_empty() {
            let mut path = path.to_vec();
            path.push(title);
            for item in menus.iter().flat_map(|menu| children(menu)) {
                self.read_entry(&item, &path, depth + 1);
            }
            return;
        }

        let item = MenuShortcut {
            path: path.to_vec(),
            title,
            char: text(1).filter(|char| !char.is_empty()),
            virtual_key: number(2),
            glyph: number(3).filter(|glyph| *glyph != 0),
            modifiers: number(4).unwrap_or(0),
        };
        if item.char.is_some() || item.glyph.is_some() || item.virtual_key.is_some() {
            self.items.push(item);
        }
    }

    /// All of `ITEM_ATTRIBUTES` with one question. A missing one gets a value of another type.
    fn values(&self, element: &AXUIElement) -> Option<CFRetained<CFArray<CFType>>> {
        let mut values: *const CFArray = ptr::null();
        // SAFETY: the names are strings, and `values` is valid for writing.
        let error = unsafe {
            element.copy_multiple_attribute_values(
                self.attributes.as_ref(),
                AXCopyMultipleAttributeOptions::empty(),
                NonNull::from(&mut values),
            )
        };
        if error != AXError::Success {
            return None;
        }
        let values = NonNull::new(values.cast_mut())?;
        // SAFETY: a "copy" function hands over ownership, and the array holds CF objects.
        Some(unsafe { CFRetained::cast_unchecked(CFRetained::from_raw(values)) })
    }
}

fn attribute<T: ConcreteType>(element: &AXUIElement, name: &'static str) -> Option<CFRetained<T>> {
    let mut value: *const CFType = ptr::null();
    // SAFETY: `value` is valid for writing.
    let error = unsafe {
        element.copy_attribute_value(&CFString::from_static_str(name), NonNull::from(&mut value))
    };
    if error != AXError::Success {
        return None;
    }
    let value = NonNull::new(value.cast_mut())?;
    // SAFETY: a "copy" function hands over ownership.
    unsafe { CFRetained::from_raw(value) }.downcast().ok()
}

fn value<T: ConcreteType>(values: &CFArray<CFType>, index: usize) -> Option<CFRetained<T>> {
    values.get(index)?.downcast().ok()
}

fn children(element: &AXUIElement) -> Vec<CFRetained<AXUIElement>> {
    attribute::<CFArray>(element, "AXChildren").map_or_else(Vec::new, elements)
}

fn elements(array: CFRetained<CFArray>) -> Vec<CFRetained<AXUIElement>> {
    // SAFETY: arrays from the accessibility API hold CF objects.
    let array: CFRetained<CFArray<CFType>> = unsafe { CFRetained::cast_unchecked(array) };
    array.iter().filter_map(|e| e.downcast().ok()).collect()
}
