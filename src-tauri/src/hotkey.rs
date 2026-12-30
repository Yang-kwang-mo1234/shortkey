/// What a press of the hotkey means right now.
#[derive(Debug, PartialEq)]
pub enum Mode {
    Normal,
    /// The settings window waits for a new hotkey.
    Recording,
    /// The user was asked to try the new hotkey.
    Confirming,
}

#[derive(Debug, PartialEq)]
pub enum Action {
    TogglePanel,
    Confirmed,
    Ignore,
}

pub fn on_press(mode: &mut Mode) -> Action {
    match mode {
        Mode::Normal => Action::TogglePanel,
        Mode::Recording => Action::Ignore,
        Mode::Confirming => {
            *mode = Mode::Normal;
            Action::Confirmed
        }
    }
}

/// Whether this event is a new press, not a repeat while the key is held down.
pub fn is_new_press(held: &mut bool, pressed: bool) -> bool {
    let was_held = std::mem::replace(held, pressed);
    pressed && !was_held
}

pub trait Registrar {
    fn register(&mut self, accelerator: &str) -> Result<(), String>;
    fn unregister(&mut self, accelerator: &str) -> Result<(), String>;
}

/// Registers `new` before dropping `old`, so a failure leaves only `old` working.
pub fn replace(r: &mut dyn Registrar, old: &str, new: &str) -> Result<(), String> {
    if old == new {
        return Ok(());
    }
    r.register(new)?;
    r.unregister(old).inspect_err(|_| {
        // Otherwise both keys would work.
        if let Err(e) = r.unregister(new) {
            eprintln!("failed to drop {new}: {e}");
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fake {
        registered: Vec<String>,
        fail: Option<&'static str>,
        fail_unregister: Option<&'static str>,
    }

    impl Fake {
        fn with(accelerator: &str) -> Self {
            Self {
                registered: vec![accelerator.into()],
                fail: None,
                fail_unregister: None,
            }
        }
    }

    impl Registrar for Fake {
        fn register(&mut self, accelerator: &str) -> Result<(), String> {
            if self.fail == Some(accelerator) || self.registered.iter().any(|a| a == accelerator) {
                return Err("taken".into());
            }
            self.registered.push(accelerator.into());
            Ok(())
        }

        fn unregister(&mut self, accelerator: &str) -> Result<(), String> {
            if self.fail_unregister == Some(accelerator) {
                return Err("stuck".into());
            }
            self.registered.retain(|a| a != accelerator);
            Ok(())
        }
    }

    #[test]
    fn replace_swaps_key() {
        let mut f = Fake::with("A");
        replace(&mut f, "A", "B").unwrap();
        assert_eq!(f.registered, ["B"]);
    }

    #[test]
    fn replace_same_key_keeps_it() {
        let mut f = Fake::with("A");
        replace(&mut f, "A", "A").unwrap();
        assert_eq!(f.registered, ["A"]);
    }

    #[test]
    fn failed_replace_keeps_old() {
        let mut f = Fake::with("A");
        f.fail = Some("B");
        assert!(replace(&mut f, "A", "B").is_err());
        assert_eq!(f.registered, ["A"]);
    }

    #[test]
    fn failed_unregister_of_old_drops_new() {
        let mut f = Fake::with("A");
        f.fail_unregister = Some("A");
        assert_eq!(replace(&mut f, "A", "B"), Err("stuck".into()));
        assert_eq!(f.registered, ["A"]);
    }

    #[test]
    fn press_depends_on_mode() {
        let mut m = Mode::Normal;
        assert_eq!(on_press(&mut m), Action::TogglePanel);
        assert_eq!(m, Mode::Normal);
        let mut m = Mode::Recording;
        assert_eq!(on_press(&mut m), Action::Ignore);
        assert_eq!(m, Mode::Recording);
        let mut m = Mode::Confirming;
        assert_eq!(on_press(&mut m), Action::Confirmed);
        assert_eq!(m, Mode::Normal);
    }

    #[test]
    fn holding_the_key_counts_once() {
        let mut held = false;
        let events = [true, true, true, false, true, false, false, true];
        let presses = events.map(|pressed| is_new_press(&mut held, pressed));
        assert_eq!(
            presses,
            [true, false, false, false, true, false, false, true]
        );
    }
}
