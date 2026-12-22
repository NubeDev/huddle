import type Gio from 'gi://Gio';
import type Meta from 'gi://Meta';

import type { Rect } from '../common/geometry.types.js';
import type { Scheduler } from '../common/scheduler.js';

export type GroupKind = 'stack' | 'split' | 'loose';

// What a group needs on top of its kind and windows to come back looking the same
export interface GroupLayout {
    area: Rect;
    front?: Meta.Window | null;
    restore?: Rect | null;
    vertical?: boolean;
    weights?: readonly number[];
}

export interface RememberedGroup {
    id: number;
    kind: GroupKind;
    name: string | null;
    windows: readonly Meta.Window[];
    layout: GroupLayout;
}

export interface GroupHost {
    readonly settings: Gio.Settings;
    readonly scheduler: Scheduler;
    place(window: Meta.Window, rect: Rect): void;
    follow(window: Meta.Window, rect: Rect): void;
}
