import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';

import type { RememberedGroup } from './groups/group.types.js';
import { HuddleSession } from './session.js';

export default class HuddleExtension extends Extension {
    #session: HuddleSession | null = null;

    // GNOME turns extensions off for the lock screen and on again after it, on this same object
    #remembered: RememberedGroup[] = [];

    override enable(): void {
        this.#session = new HuddleSession({
            uuid: this.uuid,
            path: this.path,
            settings: this.getSettings(),
            openPreferences: () => {
                this.openPreferences();
            },
            remembered: this.#remembered,
        });
    }

    override disable(): void {
        this.#remembered = this.#session?.remember() ?? [];
        this.#session?.destroy();
        this.#session = null;
    }
}
