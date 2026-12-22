import type Meta from 'gi://Meta';

import type { Rect } from '../common/geometry.types.js';

export interface Placement {
    rect: Rect;
    from: Rect;
    retried: boolean;
}

export interface Grab {
    window: Meta.Window;
    frame: Rect;
}
