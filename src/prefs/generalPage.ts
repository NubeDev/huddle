import Adw from 'gi://Adw';
import type Gio from 'gi://Gio';

import { gettext as _ } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import { enumRow, spinRow, switchRow } from './prefs.helpers.js';

export class GeneralPage {
    readonly page: Adw.PreferencesPage;

    #settings: Gio.Settings;

    constructor(settings: Gio.Settings) {
        this.#settings = settings;
        this.page = new Adw.PreferencesPage({
            title: _('Groups'),
            icon_name: 'view-paged-symbolic',
        });

        this.page.add(this.#stacks());
        this.page.add(this.#splits());
        this.page.add(this.#everyGroup());
        this.page.add(this.#control());
    }

    #stacks(): Adw.PreferencesGroup {
        const group = new Adw.PreferencesGroup({ title: _('Stacks') });

        group.add(spinRow(this.#settings, 'tab-bar-height', _('Tab height')));

        return group;
    }

    #splits(): Adw.PreferencesGroup {
        const group = new Adw.PreferencesGroup({ title: _('Splits') });
        const directions = [_('Side by side'), _('Top to bottom')];

        group.add(enumRow(this.#settings, 'split-direction', _('New splits go'), directions));
        group.add(spinRow(this.#settings, 'split-gap', _('Gap between windows')));

        return group;
    }

    #control(): Adw.PreferencesGroup {
        const group = new Adw.PreferencesGroup({
            title: _('Control by other programs'),
            description: _(
                'Programs you run, such as an AI assistant, can see your window titles and arrange groups. They cannot read what is inside a window or type into it.',
            ),
        });

        group.add(switchRow(this.#settings, 'allow-control', _('Allow control')));

        return group;
    }

    #everyGroup(): Adw.PreferencesGroup {
        const group = new Adw.PreferencesGroup({ title: _('Every group') });

        group.add(
            switchRow(this.#settings, 'highlight-focused-group', _('Outline the focused group')),
        );
        group.add(switchRow(this.#settings, 'show-indicator', _('Menu in the top bar')));
        group.add(switchRow(this.#settings, 'show-in-dock', _('Groups in the dock')));
        group.add(spinRow(this.#settings, 'pick-timeout', _('Seconds to pick a window')));

        return group;
    }
}
