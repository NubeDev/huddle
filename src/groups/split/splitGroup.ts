import type Meta from 'gi://Meta';

import { HORIZONTAL, VERTICAL } from '../../common/geometry.constants.js';
import { largerSize, sameSize, translate } from '../../common/geometry.helpers.js';
import type { Rect, Size } from '../../common/geometry.types.js';
import * as Windows from '../../common/windows.helpers.js';
import { Outline } from '../../ui/outline.js';
import * as WindowLayer from '../../ui/windowLayer.helpers.js';
import { WindowGroup } from '../group.js';
import { moveItem } from '../group.helpers.js';
import type { GroupHost, GroupLayout } from '../group.types.js';
import { MIN_BACKDROP_INSET, NO_MINIMUM, NUDGE_STEP } from './split.constants.js';
import { evenWeights, fitLayout, nudgeWeights, resizeSplit, splitSlots } from './split.helpers.js';
import type { SplitLayout } from './split.types.js';

export class SplitGroup extends WindowGroup {
    readonly kind = 'split';

    #area: Rect;

    #vertical: boolean;

    #weights: number[] = [];

    #minimums = new Map<Meta.Window, Size>();

    #backdrop: Outline;

    constructor(host: GroupHost, id: number, area: Rect, vertical: boolean) {
        super(host, id);

        this.#area = area;
        this.#vertical = vertical;
        this.#backdrop = new Outline('huddle-split', this.#inset());
    }

    get bounds(): Rect {
        return this.#area;
    }

    override nudge(window: Meta.Window, direction: number): void {
        const index = this.members.indexOf(window);

        if (index < 0) {
            return;
        }

        this.#weights = nudgeWeights(this.#weights, index, NUDGE_STEP * direction);
        this.layout();
    }

    protected override reordered(from: number, to: number): void {
        this.#weights = moveItem(this.#weights, from, to);
        this.layout();
    }

    override flip(): void {
        this.#vertical = !this.#vertical;
        this.layout();
    }

    layout(): void {
        const [first] = this.members;

        if (first === undefined) {
            return;
        }

        const minimums = this.members.map(member => this.#minimums.get(member) ?? NO_MINIMUM);
        const fitted = fitLayout(this.#layout(), minimums, Windows.workAreaOf(first));

        this.#area = fitted.area;
        this.#weights = [...fitted.weights];

        const slots = splitSlots(fitted);

        this.members.forEach((member, index) => {
            const slot = slots[index];

            if (slot) {
                this.host.place(member, slot);
            }
        });

        this.refresh();
    }

    geometryChanged(window: Meta.Window, before: Rect, after: Rect): void {
        if (window.is_fullscreen()) {
            return;
        }

        this.#applyChange(window, before, after);
        this.layout();
    }

    override sizeRefused(window: Meta.Window, requested: Rect, actual: Rect): void {
        const known = this.#minimums.get(window) ?? NO_MINIMUM;
        const minimum = largerSize(known, requested, actual);
        const learned = minimum.width !== known.width || minimum.height !== known.height;

        if (!learned) {
            return;
        }

        this.#minimums.set(window, minimum);
        this.layout();
    }

    refresh(): void {
        const lowest = WindowLayer.lowest(this.members);

        if (!this.highlighted || !this.anyVisible || lowest === null) {
            this.#backdrop.actor.hide();
            return;
        }

        this.#backdrop.actor.show();
        this.#backdrop.setInset(this.#inset());
        this.#backdrop.setGeometry(this.#area);
        WindowLayer.placeBelow(this.#backdrop.actor, lowest);
    }

    override saveLayout(): GroupLayout {
        return { area: this.#area, vertical: this.#vertical, weights: [...this.#weights] };
    }

    // A window that closed in the meantime leaves a weight too many, so the rest share evenly again
    override restoreLayout(layout: GroupLayout): void {
        const weights = layout.weights ?? [];

        this.#area = layout.area;
        this.#vertical = layout.vertical ?? this.#vertical;

        if (weights.length === this.members.length) {
            this.#weights = [...weights];
        }

        this.layout();
    }

    destroy(): void {
        this.#backdrop.destroy();
    }

    protected membersChanged(): void {
        for (const window of this.#minimums.keys()) {
            if (!this.has(window)) {
                this.#minimums.delete(window);
            }
        }

        this.#weights = evenWeights(this.members.length);
        this.layout();
    }

    #applyChange(window: Meta.Window, before: Rect, after: Rect): void {
        if (Windows.isMaximized(window)) {
            this.#area = after;
            return;
        }

        if (sameSize(before, after)) {
            this.#area = translate(this.#area, after.x - before.x, after.y - before.y);
            return;
        }

        const index = this.members.indexOf(window);
        const resized = resizeSplit(this.#layout(), { index, before, after });

        this.#area = resized.area;
        this.#weights = [...resized.weights];
    }

    #layout(): SplitLayout {
        return {
            area: this.#area,
            axis: this.#vertical ? VERTICAL : HORIZONTAL,
            weights: this.#weights,
            gap: this.host.settings.get_int('split-gap'),
        };
    }

    #inset(): number {
        return Math.max(this.host.settings.get_int('split-gap'), MIN_BACKDROP_INSET);
    }
}
