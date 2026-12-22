import type Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';

import { sameOrigin, sameRect, sameSize } from '../common/geometry.helpers.js';
import type { Rect } from '../common/geometry.types.js';
import type { Scheduler } from '../common/scheduler.js';
import { SignalBag } from '../common/signalBag.js';
import * as Windows from '../common/windows.helpers.js';
import type { WindowGroup } from './group.js';
import { createGroup } from './group.factory.js';
import { nextKind } from './group.helpers.js';
import type { GroupHost, GroupKind, RememberedGroup } from './group.types.js';
import {
    LAYOUT_KEYS,
    PLACEMENT_CHECKS,
    RECALL_MILLISECONDS,
    SETTLE_MICROSECONDS,
    SETTLE_MILLISECONDS,
} from './groupManager.constants.js';
import type { Grab, Placement } from './groupManager.types.js';

export class GroupManager implements GroupHost {
    readonly settings: Gio.Settings;

    readonly scheduler: Scheduler;

    #groups = new Set<WindowGroup>();

    #groupOf = new Map<Meta.Window, WindowGroup>();

    #windowSignals = new Map<Meta.Window, SignalBag>();

    #lastFrames = new Map<Meta.Window, Rect>();

    #settleUntil = new Map<Meta.Window, number>();

    #placementChecks = new Map<Meta.Window, number>();

    #placements = new Map<Meta.Window, Placement>();

    #pendingFrames = new Map<Meta.Window, Rect>();

    #grab: Grab | null = null;

    #focusedGroup: WindowGroup | null = null;

    #propagating = false;

    #placing = true;

    #awaitingRecall: readonly RememberedGroup[] = [];

    #nextId = 1;

    #listeners = new Set<() => void>();

    #changeQueued: number | null = null;

    #signals = new SignalBag();

    constructor(settings: Gio.Settings, scheduler: Scheduler) {
        this.settings = settings;
        this.scheduler = scheduler;
    }

    get groups(): readonly WindowGroup[] {
        return [...this.#groups];
    }

    enable(): void {
        const display = global.display;

        this.#signals.track(
            display,
            display.connect('notify::focus-window', () => {
                this.#onFocusChanged();
            }),
        );
        this.#signals.track(
            display,
            display.connect('grab-op-begin', (_display, window) => {
                this.#onGrabBegin(window);
            }),
        );
        this.#signals.track(
            display,
            display.connect('grab-op-end', (_display, window) => {
                this.#onGrabEnd(window);
            }),
        );
        this.#signals.track(
            display,
            display.connect('restacked', () => {
                this.#refreshAll();
            }),
        );
        this.#signals.track(
            global.workspace_manager,
            global.workspace_manager.connect('workspace-switched', () => {
                this.#refreshAll();
            }),
        );
        for (const key of LAYOUT_KEYS) {
            this.#signals.track(
                this.settings,
                this.settings.connect(`changed::${key}`, () => {
                    this.#settingsChanged();
                }),
            );
        }
    }

    disable(): void {
        this.#signals.clear();

        for (const group of this.groups) {
            this.dissolve(group);
        }

        this.#grab = null;
        this.#focusedGroup = null;
        this.scheduler.cancel(this.#changeQueued);
        this.#changeQueued = null;
    }

    remember(): RememberedGroup[] {
        const current = this.groups.map(group => ({
            id: group.id,
            kind: group.kind,
            name: group.name,
            windows: [...group.windows],
            layout: group.saveLayout(),
        }));

        return [...this.#awaitingRecall, ...current];
    }

    // GNOME restarts extensions one after another, and a taskbar that is not back yet would shift the group
    recallSoon(remembered: readonly RememberedGroup[]): void {
        if (remembered.length === 0) {
            return;
        }

        this.#awaitingRecall = remembered;
        this.scheduler.timeout(RECALL_MILLISECONDS, () => {
            this.#awaitingRecall = [];
            this.#recall(remembered);
        });
    }

    // Windows can close while the extension is off, for example behind the lock screen
    #recall(remembered: readonly RememberedGroup[]): void {
        const open = new Set(global.display.list_all_windows());

        for (const { id, kind, name, windows, layout } of remembered) {
            const left = windows.filter(
                window => open.has(window) && this.groupOf(window) === null,
            );

            if (left.length < 2) {
                continue;
            }

            const group = this.#placeOnce(() => {
                const created = this.#create(kind, layout.area, left, id);

                created.restoreLayout(layout);

                return created;
            });

            group.name = name;
        }
    }

    onChanged(listener: () => void): () => void {
        this.#listeners.add(listener);

        return () => {
            this.#listeners.delete(listener);
        };
    }

    groupOf(window: Meta.Window | null): WindowGroup | null {
        if (window === null) {
            return null;
        }

        return this.#groupOf.get(window) ?? null;
    }

    join(anchor: Meta.Window, window: Meta.Window, kind: GroupKind): void {
        const anchorGroup = this.groupOf(anchor);

        if (anchor === window || anchorGroup?.has(window)) {
            return;
        }

        this.leave(window);

        const workspace = anchor.get_workspace();

        if (window.get_workspace() !== workspace) {
            window.change_workspace(workspace);
        }

        const area = this.#areaOf(anchor);

        this.#placeOnce(() => {
            const group = anchorGroup ?? this.#create(kind, area, [anchor]);

            this.#attach(group, window);

            return group;
        });
    }

    gather(kind: GroupKind, windows: readonly Meta.Window[], fill: boolean): WindowGroup | null {
        const [first] = windows;

        if (first === undefined || windows.length < 2) {
            return null;
        }

        for (const window of windows) {
            this.leave(window);
            Windows.setMinimized(window, false);

            if (window.get_workspace() !== first.get_workspace()) {
                window.change_workspace(first.get_workspace());
            }
        }

        const area = fill ? Windows.workAreaOf(first) : this.#areaOf(first);

        return this.#placeOnce(() => this.#create(kind, area, windows));
    }

    leave(window: Meta.Window): void {
        const group = this.groupOf(window);

        if (group === null) {
            return;
        }

        this.#detach(window);
        group.remove(window);

        if (group.size < 2) {
            this.dissolve(group);
        }
    }

    dissolve(group: WindowGroup): void {
        group.release();

        for (const window of group.windows) {
            this.#detach(window);
        }

        group.destroy();
        this.#groups.delete(group);

        if (this.#focusedGroup === group) {
            this.#focusedGroup = null;
        }
    }

    convert(group: WindowGroup, kind: GroupKind): void {
        const area = group.bounds;
        const windows = [...group.windows];

        this.dissolve(group);

        const created = this.#placeOnce(() => this.#create(kind, area, windows, group.id));

        created.name = group.name;
    }

    rename(group: WindowGroup, name: string): void {
        const trimmed = name.trim();

        group.name = trimmed === '' ? null : trimmed;
        this.#changed();
    }

    cycleKind(group: WindowGroup): void {
        this.convert(group, nextKind(group.kind));
    }

    place(window: Meta.Window, rect: Rect): void {
        this.#moveTo(window, rect, false);
    }

    // Mutter keeps a program's moves fully on screen so a window following the user's drag moves as the user would
    follow(window: Meta.Window, rect: Rect): void {
        this.#moveTo(window, rect, true);
    }

    // Two sizes in a row can leave a Wayland app on the first one, which then looks like its minimum
    #placeOnce(build: () => WindowGroup): WindowGroup {
        this.#placing = false;

        let group: WindowGroup;

        try {
            group = build();
        } finally {
            this.#placing = true;
        }

        group.layout();

        return group;
    }

    #moveTo(window: Meta.Window, rect: Rect, byUser: boolean): void {
        if (!this.#placing || window.is_fullscreen()) {
            return;
        }

        if (Windows.isMaximized(window)) {
            Windows.unmaximize(window);
        }

        const from = Windows.frameOf(window);

        window.move_resize_frame(byUser, rect.x, rect.y, rect.width, rect.height);

        if (this.#groupOf.has(window)) {
            this.#settleUntil.set(window, GLib.get_monotonic_time() + SETTLE_MICROSECONDS);
            this.#lastFrames.set(window, rect);
            this.#placements.set(window, { rect, from, retried: false });
            this.#checkPlacementLater(window, 1);
        }
    }

    #checkPlacementLater(window: Meta.Window, attempt: number): void {
        this.scheduler.cancel(this.#placementChecks.get(window) ?? null);

        const id = this.scheduler.timeout(SETTLE_MILLISECONDS, () => {
            this.#placementChecks.delete(window);
            this.#checkPlacement(window, attempt);
        });

        this.#placementChecks.set(window, id);
    }

    // Apps with a minimum size answer a smaller request with their own size while a busy app has not answered yet
    #checkPlacement(window: Meta.Window, attempt: number): void {
        const group = this.groupOf(window);
        const placement = this.#placements.get(window);
        const actual = Windows.frameOf(window);

        if (group === null || placement === undefined || !Windows.isFloating(window)) {
            return;
        }

        if (sameSize(placement.rect, actual)) {
            return;
        }

        const unanswered = !placement.retried && sameSize(placement.from, actual);

        if (unanswered && attempt < PLACEMENT_CHECKS) {
            this.#checkPlacementLater(window, attempt + 1);
            return;
        }

        // A window that was just unmaximized can answer with a size nobody asked for, so ask once more before believing it
        if (!placement.retried) {
            const { rect } = placement;

            this.#settleUntil.set(window, GLib.get_monotonic_time() + SETTLE_MICROSECONDS);
            this.#placements.set(window, { rect, from: actual, retried: true });
            window.move_resize_frame(false, rect.x, rect.y, rect.width, rect.height);
            this.#checkPlacementLater(window, 1);
            return;
        }

        this.#lastFrames.set(window, actual);
        group.sizeRefused(window, placement.rect, actual);
    }

    // A group keeps its id when it is converted or comes back after the lock screen, so programs can hold on to it
    #create(
        kind: GroupKind,
        area: Rect,
        windows: readonly Meta.Window[],
        id = this.#nextId,
    ): WindowGroup {
        const group = createGroup(kind, this, id, area);

        this.#nextId = Math.max(this.#nextId, id + 1);
        this.#groups.add(group);

        for (const window of windows) {
            this.#attach(group, window);
        }

        return group;
    }

    #areaOf(window: Meta.Window): Rect {
        if (Windows.isMaximized(window)) {
            return Windows.workAreaOf(window);
        }

        return Windows.frameOf(window);
    }

    #attach(group: WindowGroup, window: Meta.Window): void {
        this.#groupOf.set(window, group);
        this.#lastFrames.set(window, Windows.frameOf(window));
        this.#watch(window);
        group.add(window);
        this.#changed();

        if (window === Windows.focused()) {
            this.#onFocusChanged();
        }
    }

    #detach(window: Meta.Window): void {
        this.#windowSignals.get(window)?.clear();
        this.#windowSignals.delete(window);
        this.#groupOf.delete(window);
        this.#lastFrames.delete(window);
        this.#settleUntil.delete(window);
        this.#pendingFrames.delete(window);
        this.scheduler.cancel(this.#placementChecks.get(window) ?? null);
        this.#placementChecks.delete(window);
        this.#placements.delete(window);

        if (this.#grab?.window === window) {
            this.#grab = null;
        }

        this.#changed();
    }

    // Making or converting a group attaches several windows in a row, listeners hear about it once
    #changed(): void {
        if (this.#changeQueued !== null) {
            return;
        }

        this.#changeQueued = this.scheduler.idle(() => {
            this.#changeQueued = null;

            for (const listener of this.#listeners) {
                listener();
            }
        });
    }

    #watch(window: Meta.Window): void {
        const signals = new SignalBag();

        signals.track(
            window,
            window.connect('position-changed', () => {
                this.#onFrameChanged(window);
            }),
        );
        signals.track(
            window,
            window.connect('size-changed', () => {
                this.#onFrameChanged(window);
            }),
        );
        signals.track(
            window,
            window.connect('notify::minimized', () => {
                this.#onMinimizedChanged(window);
            }),
        );
        signals.track(
            window,
            window.connect('workspace-changed', () => {
                this.#onWorkspaceChanged(window);
            }),
        );
        signals.track(
            window,
            window.connect('notify::fullscreen', () => {
                this.groupOf(window)?.refresh();
            }),
        );
        signals.track(
            window,
            window.connect('unmanaging', () => {
                this.leave(window);
            }),
        );

        this.#windowSignals.set(window, signals);
    }

    #onFocusChanged(): void {
        const window = Windows.focused();
        const group = this.groupOf(window);

        if (group !== this.#focusedGroup) {
            this.#focusedGroup?.setFocused(false);
            group?.setFocused(true);
            this.#focusedGroup = group;
        }

        if (group !== null && window !== null) {
            group.focusChanged(window);
        }
    }

    #onGrabBegin(window: Meta.Window | null): void {
        if (window === null || !this.#groupOf.has(window)) {
            return;
        }

        const frame = this.#lastFrames.get(window) ?? Windows.frameOf(window);

        this.#grab = { window, frame };
    }

    #onGrabEnd(window: Meta.Window | null): void {
        const grab = this.#grab;

        this.#grab = null;

        if (grab === null || grab.window !== window) {
            return;
        }

        this.#reactTo(grab.window, grab.frame);
    }

    #onFrameChanged(window: Meta.Window): void {
        this.groupOf(window)?.trackGeometry(window);

        if (this.#grab?.window === window) {
            return;
        }

        if (this.#isSettling(window)) {
            this.#lastFrames.set(window, Windows.frameOf(window));
            return;
        }

        if (this.#pendingFrames.has(window)) {
            return;
        }

        this.#pendingFrames.set(window, this.#lastFrames.get(window) ?? Windows.frameOf(window));
        this.scheduler.idle(() => {
            this.#flushFrame(window);
        });
    }

    #flushFrame(window: Meta.Window): void {
        const before = this.#pendingFrames.get(window);

        this.#pendingFrames.delete(window);

        if (before === undefined) {
            return;
        }

        const placement = this.#placements.get(window);

        // A slow app can finish our own move after the settle time and an app with a minimum size keeps our corner but not our size
        const ownPlacement =
            placement !== undefined && sameOrigin(placement.rect, Windows.frameOf(window));

        if (ownPlacement && Windows.isFloating(window)) {
            this.#checkPlacement(window, 1);
            return;
        }

        this.#reactTo(window, before);
    }

    #reactTo(window: Meta.Window, before: Rect): void {
        const group = this.groupOf(window);
        const after = Windows.frameOf(window);

        this.#lastFrames.set(window, after);

        if (group === null || sameRect(before, after)) {
            return;
        }

        group.geometryChanged(window, before, after);
    }

    #isSettling(window: Meta.Window): boolean {
        const until = this.#settleUntil.get(window) ?? 0;

        return GLib.get_monotonic_time() < until;
    }

    #onMinimizedChanged(window: Meta.Window): void {
        const group = this.groupOf(window);

        if (group === null) {
            return;
        }

        this.#propagate(() => {
            for (const sibling of group.siblingsOf(window)) {
                Windows.setMinimized(sibling, window.minimized);
            }
        });

        group.refresh();
    }

    #onWorkspaceChanged(window: Meta.Window): void {
        const group = this.groupOf(window);
        const workspace = window.get_workspace();

        if (group === null) {
            return;
        }

        this.#propagate(() => {
            const elsewhere = group
                .siblingsOf(window)
                .filter(sibling => sibling.get_workspace() !== workspace);

            for (const sibling of elsewhere) {
                sibling.change_workspace(workspace);
            }
        });

        group.refresh();
    }

    // Minimizing or moving one member fires the same signal on the others so only the first one spreads
    #propagate(action: () => void): void {
        if (this.#propagating) {
            return;
        }

        this.#propagating = true;

        try {
            action();
        } finally {
            this.#propagating = false;
        }
    }

    #refreshAll(): void {
        for (const group of this.#groups) {
            group.refresh();
        }
    }

    #settingsChanged(): void {
        for (const group of this.#groups) {
            group.settingsChanged();
        }
    }
}
