//! Opening a web page in the user's own browser, and finding out which process started us.

use std::{collections::HashSet, fs, path::PathBuf, process::Stdio};

use tokio::process::Command;
use url::Url;

pub struct Browser {
    command: &'static [&'static str],
    /// Part of the app id of its windows, in lower case.
    pub app_id: &'static str,
}

const BROWSERS: &[Browser] = &[
    Browser {
        command: &["google-chrome"],
        app_id: "chrom",
    },
    Browser {
        command: &["google-chrome-stable"],
        app_id: "chrom",
    },
    Browser {
        command: &["flatpak", "run", "com.google.Chrome"],
        app_id: "chrom",
    },
    Browser {
        command: &["chromium"],
        app_id: "chrom",
    },
    Browser {
        command: &["flatpak", "run", "org.chromium.Chromium"],
        app_id: "chrom",
    },
    Browser {
        command: &["brave-browser"],
        app_id: "brave",
    },
    Browser {
        command: &["flatpak", "run", "com.brave.Browser"],
        app_id: "brave",
    },
    Browser {
        command: &["firefox"],
        app_id: "firefox",
    },
    Browser {
        command: &["flatpak", "run", "org.mozilla.firefox"],
        app_id: "firefox",
    },
];

impl Browser {
    pub fn find() -> Option<&'static Browser> {
        BROWSERS.iter().find(|browser| browser.installed())
    }

    fn installed(&self) -> bool {
        match self.command {
            ["flatpak", "run", id] => flatpak_dirs().any(|dir| dir.join("app").join(id).exists()),
            [program, ..] => on_path(program),
            [] => false,
        }
    }

    /// The page goes in as one argument with no shell, so nothing in it can run as a command.
    pub fn open(&self, page: &Url) -> std::io::Result<()> {
        let mut child = Command::new(self.command[0])
            .args(&self.command[1..])
            .arg("--new-window")
            .arg(page.as_str())
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .process_group(0)
            .spawn()?;

        tokio::spawn(async move { child.wait().await });

        Ok(())
    }
}

/// Only web pages: file:, javascript: and the like could reach things the user didn't mean to open.
pub fn web_page(text: &str) -> Result<Url, String> {
    let page =
        Url::parse(text).map_err(|error| format!("'{text}' is not a full address: {error}"))?;

    match page.scheme() {
        "http" | "https" => Ok(page),
        other => Err(format!(
            "Only http and https pages can be opened, not {other}:"
        )),
    }
}

fn on_path(program: &str) -> bool {
    std::env::var_os("PATH")
        .is_some_and(|path| std::env::split_paths(&path).any(|dir| dir.join(program).is_file()))
}

fn flatpak_dirs() -> impl Iterator<Item = PathBuf> {
    let user =
        std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share/flatpak"));

    user.into_iter().chain([PathBuf::from("/var/lib/flatpak")])
}

/// This process and everything above it, so the terminal running the assistant can be recognised.
pub fn ancestors() -> HashSet<i64> {
    let mut found = HashSet::new();
    let mut pid = i64::from(std::process::id());

    while pid > 1 && found.insert(pid) {
        let Some(parent) = fs::read_to_string(format!("/proc/{pid}/stat"))
            .ok()
            .and_then(|stat| parent_in(&stat))
        else {
            break;
        };
        pid = parent;
    }

    found
}

/// The program name sits in brackets and may hold spaces or brackets, so read from the last one.
fn parent_in(stat: &str) -> Option<i64> {
    stat.rsplit_once(')')?
        .1
        .split_whitespace()
        .nth(1)?
        .parse()
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_only_web_pages() {
        assert!(web_page("http://localhost:3000/a?b=c").is_ok());
        assert!(web_page("https://example.com").is_ok());
        for bad in [
            "file:///etc/passwd",
            "javascript:alert(1)",
            "example.com",
            "--incognito",
            "",
        ] {
            assert!(web_page(bad).is_err(), "{bad} should be refused");
        }
    }

    #[test]
    fn reads_the_parent_past_an_odd_program_name() {
        assert_eq!(parent_in("42 (my (odd) name) S 7 42 42"), Some(7));
        assert_eq!(parent_in("garbage"), None);
    }

    #[test]
    fn finds_itself() {
        assert!(ancestors().contains(&i64::from(std::process::id())));
    }
}
