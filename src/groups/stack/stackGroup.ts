import type Meta from 'gi://Meta';
import St from 'gi://St';

import { sameRect } from '../../common/geometry.helpers.js';
import type { Rect } from '../../common/geometry.types.js';
import * as Windows from '../../common/windows.helpers.js';
import { TabBar } from '../../ui/tabBar.js';
import * as WindowLayer from '../../ui/windowLayer.helpers.js';
import { WindowGroup } from '../group.js';
import type { GroupHost, GroupLayout } from '../group.types.js';
import {
    areaAroundContent,
    areaFittingContent,
    contentBelowStrip,
    placementAfterChange,
} from './stack.helpers.js';

export class StackGroup extends WindowGroup {
    readonly kind = 'stack';

    #area: Rect;

    #restore: Rect | null = null;

    #front: Meta.Window | null = null;

    #bar: TabBar;

    constructor(host: GroupHost, id: number, area: Rect) {
        super(host, id);

        this.#area = area;
        this.#bar = new TabBar({
            activate: window => {
                Windows.focus(window);
            },
        });
    }

    get bounds(): Rect {
        return this.#area;
    }

    layout(): void {
        const content = contentBelowStrip(this.#area, this.#stripHeight());

        for (const member of this.members) {
            this.host.place(member, content);
        }

        this.refresh();
    }

    override settingsChanged(): void {
        this.#rebuildTabs();
        this.layout();
    }

    override focusChanged(window: Meta.Window): void {
        this.#front = window;
        this.#bar.setActive(window);
        this.refresh();
    }

    geometryChanged(window: Meta.Window, _before: Rect, after: Rect): void {
        if (window.is_fullscreen()) {
            return;
        }

        if (window === this.#front) {
            const current = { area: this.#area, restore: this.#restore };
            const next = placementAfterChange(
                current,
                after,
                Windows.isMaximized(window),
                this.#stripHeight(),
            );

            this.#area = next.area;
            this.#restore = next.restore;
        }

        this.layout();
    }

    override sizeRefused(_window: Meta.Window, _requested: Rect, actual: Rect): void {
        const fitted = areaFittingContent(this.#area, actual, this.#stripHeight());

        if (sameRect(fitted, this.#area)) {
            return;
        }

        this.#area = fitted;
        this.layout();
    }

    override trackGeometry(window: Meta.Window): void {
        if (window !== this.#front) {
            return;
        }

        const strip = this.#stripHeight();

        this.#bar.setGeometry(areaAroundContent(Windows.frameOf(window), strip), strip);
    }

    refresh(): void {
        const front = this.#front;

        if (front === null || !Windows.isVisible(front)) {
            this.#bar.actor.hide();
            return;
        }

        this.#bar.actor.show();
        this.#bar.setFocused(this.focused);
        this.trackGeometry(front);
        WindowLayer.placeBelow(this.#bar.actor, front);
    }

    override release(): void {
        for (const member of this.members) {
            this.host.place(member, this.#area);
        }
    }

    override saveLayout(): GroupLayout {
        return { area: this.#area, front: this.#front, restore: this.#restore };
    }

    override restoreLayout(layout: GroupLayout): void {
        const front = layout.front ?? null;

        this.#area = layout.area;
        this.#restore = layout.restore ?? null;

        if (front !== null && this.has(front)) {
            this.#front = front;
            this.#bar.setActive(front);
        }

        this.layout();
    }

    destroy(): void {
        this.#bar.destroy();
    }

    protected override reordered(): void {
        this.#rebuildTabs();
        this.layout();
    }

    protected membersChanged(): void {
        if (this.#front === null || !this.has(this.#front)) {
            this.#front = this.members.at(-1) ?? null;
        }

        this.#rebuildTabs();
        this.layout();
    }

    #rebuildTabs(): void {
        if (this.#front === null) {
            return;
        }

        this.#bar.setTabs(this.members, this.#front);
    }

    #stripHeight(): number {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;

        return this.host.settings.get_int('tab-bar-height') * scale;
    }
}
