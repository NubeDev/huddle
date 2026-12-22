import type Meta from 'gi://Meta';

import type { Rect } from '../common/geometry.types.js';
import * as Windows from '../common/windows.helpers.js';
import { moveItem, stepAround } from './group.helpers.js';
import type { GroupHost, GroupKind, GroupLayout } from './group.types.js';

export abstract class WindowGroup {
    abstract readonly kind: GroupKind;

    readonly id: number;

    name: string | null = null;

    protected readonly host: GroupHost;

    protected members: Meta.Window[] = [];

    protected focused = false;

    constructor(host: GroupHost, id: number) {
        this.host = host;
        this.id = id;
    }

    get windows(): readonly Meta.Window[] {
        return this.members;
    }

    get size(): number {
        return this.members.length;
    }

    abstract get bounds(): Rect;

    has(window: Meta.Window): boolean {
        return this.members.includes(window);
    }

    siblingsOf(window: Meta.Window): Meta.Window[] {
        return this.members.filter(member => member !== window);
    }

    add(window: Meta.Window): void {
        if (this.has(window)) {
            return;
        }

        this.members.push(window);
        this.membersChanged();
    }

    remove(window: Meta.Window): void {
        if (!this.has(window)) {
            return;
        }

        this.members = this.siblingsOf(window);
        this.membersChanged();
    }

    setFocused(focused: boolean): void {
        this.focused = focused;
        this.refresh();
    }

    focusChanged(window: Meta.Window): void {
        const workspace = window.get_workspace();
        const isAlongside = (sibling: Meta.Window) => Windows.isShownOn(sibling, workspace);
        const alongside = this.siblingsOf(window).filter(isAlongside);

        for (const sibling of alongside) {
            sibling.raise();
        }

        window.raise();
    }

    cycle(from: Meta.Window, step: number): void {
        const next = stepAround(this.members, from, step);

        if (next !== null) {
            Windows.focus(next);
        }
    }

    move(window: Meta.Window, step: number): void {
        const from = this.members.indexOf(window);
        const to = Math.min(Math.max(from + step, 0), this.members.length - 1);

        if (from < 0 || to === from) {
            return;
        }

        this.members = moveItem(this.members, from, to);
        this.reordered(from, to);
    }

    settingsChanged(): void {
        this.layout();
    }

    trackGeometry(_window: Meta.Window): void {}

    release(): void {}

    saveLayout(): GroupLayout {
        return { area: this.bounds };
    }

    restoreLayout(_layout: GroupLayout): void {}

    nudge(_window: Meta.Window, _direction: number): void {}

    flip(): void {}

    sizeRefused(_window: Meta.Window, _requested: Rect, _actual: Rect): void {}

    abstract layout(): void;

    abstract geometryChanged(window: Meta.Window, before: Rect, after: Rect): void;

    abstract refresh(): void;

    abstract destroy(): void;

    protected abstract membersChanged(): void;

    protected reordered(_from: number, _to: number): void {
        this.layout();
    }

    protected get highlighted(): boolean {
        return this.focused && this.host.settings.get_boolean('highlight-focused-group');
    }

    protected get anyVisible(): boolean {
        return this.members.some(member => Windows.isVisible(member));
    }
}
