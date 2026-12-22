import type Gio from 'gi://Gio';

import type { RememberedGroup } from './groups/group.types.js';

export interface SessionOptions {
    uuid: string;
    path: string;
    settings: Gio.Settings;
    openPreferences: () => void;
    remembered: readonly RememberedGroup[];
}
