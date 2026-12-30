use std::path::Path;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    pub hotkey: String,
    pub onboarded: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            hotkey: "Control+Alt+KeyK".into(),
            onboarded: false,
        }
    }
}

/// Falls back to the defaults when the file is missing or broken.
pub fn load(path: &Path) -> Settings {
    std::fs::read(path)
        .ok()
        .and_then(|text| serde_json::from_slice(&text).ok())
        .unwrap_or_default()
}

/// Writes to a temporary file first, so a crash cannot leave half a file.
pub fn save(path: &Path, settings: &Settings) -> std::io::Result<()> {
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let temporary = path.with_extension("json.tmp");
    std::fs::write(&temporary, serde_json::to_vec_pretty(settings)?)?;
    std::fs::rename(&temporary, path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// A path in a fresh directory that does not exist yet.
    fn temp_file(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("shortkey-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        dir.join("settings.json")
    }

    #[test]
    fn missing_file_gives_default() {
        assert_eq!(load(&temp_file("missing")), Settings::default());
    }

    #[test]
    fn broken_file_gives_default() {
        let path = temp_file("broken");
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        for text in ["{broken", "", "[]", r#"{"hotkey": 3}"#] {
            std::fs::write(&path, text).unwrap();
            assert_eq!(load(&path), Settings::default(), "{text}");
        }
    }

    #[test]
    fn missing_field_gives_its_default() {
        let path = temp_file("partial");
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, r#"{"onboarded": true}"#).unwrap();
        let expected = Settings {
            onboarded: true,
            ..Settings::default()
        };
        assert_eq!(load(&path), expected);
    }

    #[test]
    fn round_trip_creates_folder_and_leaves_no_temporary_file() {
        let path = temp_file("round-trip");
        let settings = Settings {
            hotkey: "Command+F5".into(),
            onboarded: true,
        };
        save(&path, &settings).unwrap();
        save(&path, &settings).unwrap();
        assert_eq!(load(&path), settings);
        assert_eq!(
            std::fs::read_dir(path.parent().unwrap()).unwrap().count(),
            1
        );
    }

    #[test]
    fn failed_save_is_an_error() {
        assert!(save(Path::new("/dev/null/settings.json"), &Settings::default()).is_err());
    }
}
