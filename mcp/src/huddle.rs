//! The D-Bus side: what Huddle offers and how its answers look.

use serde::{Deserialize, Serialize};

#[zbus::proxy(
    interface = "dev.danielbrai.Huddle1",
    default_service = "dev.danielbrai.Huddle",
    default_path = "/dev/danielbrai/Huddle"
)]
pub trait Huddle {
    fn list_windows(&self) -> zbus::Result<String>;
    fn list_groups(&self) -> zbus::Result<String>;
    fn create_group(
        &self,
        kind: &str,
        windows: &[u32],
        name: &str,
        fill: bool,
    ) -> zbus::Result<u32>;
    fn add_window(&self, group: u32, window: u32) -> zbus::Result<()>;
    fn remove_window(&self, window: u32) -> zbus::Result<()>;
    fn rename_group(&self, group: u32, name: &str) -> zbus::Result<()>;
    fn set_kind(&self, group: u32, kind: &str) -> zbus::Result<()>;
    fn arrange_split(&self, group: u32, vertical: bool, shares: &[f64]) -> zbus::Result<()>;
    fn focus_window(&self, window: u32) -> zbus::Result<()>;
    fn ungroup(&self, group: u32) -> zbus::Result<()>;
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Window {
    pub id: u32,
    pub title: String,
    pub app: String,
    pub app_id: String,
    #[serde(skip_serializing)]
    pub pid: i64,
    pub workspace: i32,
    pub group: Option<u32>,
    pub focused: bool,
    pub minimized: bool,
    /// Set here, not by Huddle: this window's app started the assistant.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub maybe_yours: bool,
}

/// Turns a D-Bus failure into something an assistant can act on.
pub fn explain(error: zbus::Error) -> String {
    use zbus::fdo::Error as Fdo;

    match Fdo::from(error) {
        // Huddle's own refusals, already written to be read
        Fdo::InvalidArgs(reason) => reason,
        Fdo::ServiceUnknown(_) | Fdo::NameHasNoOwner(_) | Fdo::UnknownObject(_) => {
            UNREACHABLE.into()
        }
        other => format!("Huddle did not answer: {other}"),
    }
}

const UNREACHABLE: &str = "Huddle can't be reached. Either 'Allow control' is off in Huddle's \
    settings, the extension is not running, or the screen is locked. Ask the user to check; \
    do not change the setting yourself.";

#[cfg(test)]
mod tests {
    use super::*;
    use zbus::fdo::Error as Fdo;

    fn explained(error: Fdo) -> String {
        explain(zbus::Error::FDO(Box::new(error)))
    }

    #[test]
    fn passes_on_a_refusal_as_it_is() {
        let refusal = Fdo::InvalidArgs("There is no group 9".into());

        assert_eq!(explained(refusal), "There is no group 9");
    }

    #[test]
    fn says_what_to_check_when_huddle_is_away() {
        assert_eq!(explained(Fdo::ServiceUnknown("x".into())), UNREACHABLE);
    }
}
