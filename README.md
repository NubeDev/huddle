<p align="center">
  <img src="assets/huddle.png" alt="" width="96">
</p>

<h1 align="center">Huddle</h1>

<p align="center">
  <img src="https://img.shields.io/badge/GNOME-45--51-4A86CF?style=for-the-badge&logo=gnome&logoColor=white" alt="GNOME 45 to 51">
</p>

Huddle groups windows in GNOME Shell so a few of them act like one.
Stack them under tabs, split them side by side or keep them loosely together so they move as one.

![A stack of Text Editor, Terminal and Files sharing one frame](screenshots/01-stack-three-apps.png)

## What it does

### Stacks

A stack puts windows in one frame with a tab for each window.
The tab strip sits right above the front window and blends into its title bar.
Click a tab or press <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>]</kbd> to bring the next window forward.

Maximize, tile or drag the front window and every tab follows.
Maximize it again and the stack goes back to where it was.

![A stack tiled to the right half of the screen](screenshots/02-stack-tiled-right.png)

### Splits

A split puts windows next to each other with an even gap between them.
Drag the edge between two windows and both of them resize.
Drag any title bar and the whole split moves.
<kbd>Super</kbd> <kbd>Alt</kbd> <kbd>O</kbd> turns a side by side split into a top to bottom one.

Apps that can't get smaller than a certain size keep that size and their neighbours give up the space.

![Text Editor, Neovim in a terminal and Calculator in a split](screenshots/03-split-three.png)

### Loose groups

A loose group leaves every window where you put it.
Move one window and the others move with it.
Minimize one, send one to another workspace or focus one and the rest of the group does the same.

![Three windows in a loose group with an outline around each](screenshots/04-loose-group-three.png)

### Alt+Tab

Each group shows up as one tile in Alt+Tab with its app icons drawn together.
Picking it brings back the window you used last.
Wait on the tile and GNOME's usual previews open so you can still jump to any window in the group.

![Alt+Tab with a group tile next to Calculator](screenshots/05-alt-tab.png)

## Making a group

Focus a window and press a shortcut from the table below.
A ring pulses around that window and a chooser opens at the top of the screen with your other windows.
Click one and it joins the group straight away.
Clicking the window itself or Alt+Tab to it works too.
Press the same shortcut again to cancel.

The menu in the top bar lists every group with its windows.
It can also turn a group into another kind or break it up.
Turn on Groups in the dock in the settings and each group also gets a tile next to Show Apps, in GNOME's dash and in Dash to Dock.
Click the tile to bring the group back.

![The Huddle menu in the top bar](screenshots/06-top-bar-menu-group-open.png)

## Naming a group

Groups go by their app names until you give them one.
Press <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>N</kbd> or pick Rename from the group in the top bar menu and type a name like "Writing".
The name shows in the menu and in Alt+Tab.
It stays when you turn the group into another kind.
Clear the name to go back to the app names.

![Naming a group](screenshots/07-rename-dialog-typed.png)

## Shortcuts

| Action                               | Default                                                       |
| ------------------------------------ | ------------------------------------------------------------- |
| Stack with the next window           | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>T</kbd>                  |
| Split with the next window           | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>B</kbd>                  |
| Group with the next window           | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>G</kbd>                  |
| Next tab                             | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>]</kbd>                  |
| Previous tab                         | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>[</kbd>                  |
| Move the window back in its group    | <kbd>Shift</kbd> <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>[</kbd> |
| Move the window forward in its group | <kbd>Shift</kbd> <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>]</kbd> |
| Less room in a split                 | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>,</kbd>                  |
| More room in a split                 | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>.</kbd>                  |
| Flip a split                         | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>O</kbd>                  |
| Change the group's kind              | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>K</kbd>                  |
| Name the group                       | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>N</kbd>                  |
| Open the Huddle menu                 | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>M</kbd>                  |
| Leave the group                      | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>U</kbd>                  |
| Break up the group                   | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>D</kbd>                  |

Everything Huddle does works from the keyboard.
The menu opens with focus on its first group so the arrow keys and Enter work right away.
The naming dialog takes Enter to save and Escape to cancel.
None of the defaults clash with GNOME's own shortcuts.

Every shortcut can be changed in Huddle's settings.
Pick a row and press the keys you want.
Backspace turns a shortcut off.

![The Shortcuts page in Huddle's settings](screenshots/08-settings-shortcuts.png)

## Settings

Open them from the top bar menu or with `gnome-extensions prefs huddle@danielbrai.dev`.
You can set the tab height, the gap in a split, which way new splits go, the outline on the focused group, the top bar menu, groups in the dock and how long Huddle waits for you to pick a window.

![Huddle's settings window](screenshots/09-settings-general.png)

## Installing

Huddle needs GNOME 45 or newer.
Building it from source needs Node.js, pnpm, `glib-compile-schemas` and `zip`.

```bash
git clone https://github.com/Daniel-Brai/huddle.git
cd huddle
pnpm install
make install
```

Log out and back in on Wayland.
X11 users can press <kbd>Alt</kbd> <kbd>F2</kbd> and run `r` instead.
Turn it on with the Extensions app or this command.

```bash
gnome-extensions enable huddle@danielbrai.dev
```

## Letting an AI assistant arrange windows

`mcp/` holds a small [MCP](https://modelcontextprotocol.io) server, so Claude Code, Codex, Cursor or any other assistant that runs local MCP servers can use Huddle.
Ask for something like "put this terminal next to localhost:3000 in a group called UI".

It can list windows and groups, make, name, resize and break up groups, bring a window to the front, and open a web page in a new window of your own browser.
It can't read what is inside a window, type into it, close it, or pull out a browser tab that is already open.

Building it needs [Rust](https://rustup.rs) 1.88 or newer.

```bash
make install-mcp
claude mcp add --scope user huddle -- ~/.local/bin/huddle-mcp
```

Other assistants need the same thing in their own settings: a stdio server that runs `~/.local/bin/huddle-mcp`.

Then turn on Allow control in Huddle's settings.
It's off by default because every program you run can then see your window titles and arrange your groups over D-Bus.

## Supported GNOME versions

One build covers GNOME 45 to 51.
Huddle was run end to end on these versions in a real headless GNOME Shell.

| GNOME | Tested on |
| ----- | --------- |
| 51    | Fedora 45 |
| 49    | Fedora 43 |
| 47    | Fedora 41 |
| 45    | Fedora 39 |

## Development

The full guide is in [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
pnpm install
pnpm check      # types, lint, formatting and tests
make build      # compiles into build/
make install    # installs the zip for your user
```

`scripts/preview.sh` runs Huddle in a throwaway headless GNOME Shell that never touches your own session.
It's how the screenshots in this README were taken.

```bash
scripts/preview.sh start dark
scripts/preview.sh run gnome-text-editor
scripts/preview.sh keys Super_L Alt_L t
scripts/preview.sh shot stack.png
scripts/preview.sh stop
```

Shell logs show up with `journalctl -f -o cat /usr/bin/gnome-shell` in a real session.

## Reporting issues

Open an issue with your distro, your GNOME version from `gnome-shell --version`, the apps in the group and the steps that lead to the problem.
A screenshot helps a lot with anything visual.

## License

Huddle is free software under the [GNU General Public License v2.0 or later](LICENSE).
