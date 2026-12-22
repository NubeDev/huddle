import type Meta from 'gi://Meta';

import { Scheduler } from './common/scheduler.js';
import { SignalBag } from './common/signalBag.js';
import * as Windows from './common/windows.helpers.js';
import type { WindowGroup } from './groups/group.js';
import { DockGroups } from './dock/dockGroups.js';
import type { RememberedGroup } from './groups/group.types.js';
import { GroupManager } from './groups/groupManager.js';
import { Keybindings } from './keybindings/keybindings.js';
import { Picker } from './picker/picker.js';
import type { SessionOptions } from './session.types.js';
import { AltTabGroups } from './switcher/altTabGroups.js';
import { ControlService } from './control/controlService.js';
import { AccentStyles } from './ui/accentStyles.js';
import { Indicator } from './ui/indicator.js';
import { RenameDialog } from './ui/renameDialog.js';
import { appNames } from './ui/ui.helpers.js';

export class HuddleSession {
    #options: SessionOptions;

    #scheduler = new Scheduler();

    #signals = new SignalBag();

    #manager: GroupManager;

    #picker: Picker;

    #keybindings: Keybindings;

    #accent: AccentStyles;

    #altTab: AltTabGroups;

    #dock: DockGroups;

    #indicator: Indicator | null = null;

    #control: ControlService | null = null;

    #renameDialog: RenameDialog | null = null;

    constructor(options: SessionOptions) {
        this.#options = options;
        this.#manager = new GroupManager(options.settings, this.#scheduler);
        this.#picker = new Picker(this.#manager, options.settings, this.#scheduler);
        this.#keybindings = new Keybindings(options.settings);
        this.#accent = new AccentStyles(`${options.path}/accent.css`);
        this.#altTab = new AltTabGroups(this.#manager);
        this.#dock = new DockGroups(this.#manager, options.settings);

        this.#manager.enable();
        this.#picker.enable();
        this.#accent.enable();
        this.#altTab.enable();
        this.#dock.enable();
        this.#bindShortcuts();
        this.#syncIndicator();
        this.#syncControl();
        this.#manager.recallSoon(options.remembered);

        this.#signals.track(
            options.settings,
            options.settings.connect('changed::show-indicator', () => {
                this.#syncIndicator();
            }),
        );
        this.#signals.track(
            options.settings,
            options.settings.connect('changed::allow-control', () => {
                this.#syncControl();
            }),
        );
    }

    #syncControl(): void {
        const wanted = this.#options.settings.get_boolean('allow-control');

        if (wanted && this.#control === null) {
            this.#control = new ControlService(this.#manager);
        }

        if (!wanted) {
            this.#control?.destroy();
            this.#control = null;
        }
    }

    remember(): RememberedGroup[] {
        return this.#manager.remember();
    }

    destroy(): void {
        this.#signals.clear();
        this.#control?.destroy();
        this.#control = null;
        this.#renameDialog?.close();
        this.#renameDialog = null;
        this.#altTab.disable();
        this.#dock.disable();
        this.#keybindings.clear();
        this.#indicator?.destroy();
        this.#indicator = null;
        this.#picker.disable();
        this.#manager.disable();
        this.#accent.disable();
        this.#scheduler.clear();
    }

    #bindShortcuts(): void {
        const bind = this.#keybindings;

        bind.bind('stack-with-next', () => {
            this.#picker.start('stack');
        });
        bind.bind('split-with-next', () => {
            this.#picker.start('split');
        });
        bind.bind('group-with-next', () => {
            this.#picker.start('loose');
        });
        bind.bind('next-tab', () => {
            this.#withFocusedMember((group, window) => {
                group.cycle(window, 1);
            });
        });
        bind.bind('previous-tab', () => {
            this.#withFocusedMember((group, window) => {
                group.cycle(window, -1);
            });
        });
        bind.bind('move-window-back', () => {
            this.#withFocusedMember((group, window) => {
                group.move(window, -1);
            });
        });
        bind.bind('move-window-forward', () => {
            this.#withFocusedMember((group, window) => {
                group.move(window, 1);
            });
        });
        bind.bind('shrink-window', () => {
            this.#withFocusedMember((group, window) => {
                group.nudge(window, -1);
            });
        });
        bind.bind('grow-window', () => {
            this.#withFocusedMember((group, window) => {
                group.nudge(window, 1);
            });
        });
        bind.bind('rename-group', () => {
            this.#withFocusedGroup(group => {
                this.#askForName(group);
            });
        });
        bind.bind('open-menu', () => {
            this.#indicator?.toggleFromKeyboard();
        });
        bind.bind('flip-split', () => {
            this.#withFocusedGroup(group => {
                group.flip();
            });
        });
        bind.bind('cycle-group-kind', () => {
            this.#withFocusedGroup(group => {
                this.#manager.cycleKind(group);
            });
        });
        bind.bind('dissolve-group', () => {
            this.#withFocusedGroup(group => {
                this.#manager.dissolve(group);
            });
        });
        bind.bind('leave-group', () => {
            this.#withFocusedMember((_group, window) => {
                this.#manager.leave(window);
            });
        });
    }

    #withFocusedGroup(action: (group: WindowGroup) => void): void {
        this.#withFocusedMember(group => {
            action(group);
        });
    }

    #withFocusedMember(action: (group: WindowGroup, window: Meta.Window) => void): void {
        const window = Windows.focused();
        const group = this.#manager.groupOf(window);

        if (window !== null && group !== null) {
            action(group, window);
        }
    }

    #askForName(group: WindowGroup): void {
        this.#renameDialog?.close();
        this.#renameDialog = new RenameDialog({
            current: group.name,
            fallback: appNames(group),
            save: name => {
                this.#manager.rename(group, name);
            },
        });
        this.#renameDialog.open();
    }

    #syncIndicator(): void {
        const wanted = this.#options.settings.get_boolean('show-indicator');

        if (wanted && this.#indicator === null) {
            this.#indicator = new Indicator(this.#manager, {
                uuid: this.#options.uuid,
                iconPath: `${this.#options.path}/icons/huddle-symbolic.svg`,
                settings: this.#options.settings,
                openPreferences: this.#options.openPreferences,
                rename: group => {
                    this.#askForName(group);
                },
            });
        }

        if (!wanted) {
            this.#indicator?.destroy();
            this.#indicator = null;
        }
    }
}
