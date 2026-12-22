import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import type Meta from 'gi://Meta';

import * as Windows from '../common/windows.helpers.js';
import { GROUP_KINDS } from '../groups/group.constants.js';
import type { WindowGroup } from '../groups/group.js';
import type { GroupKind } from '../groups/group.types.js';
import type { GroupManager } from '../groups/groupManager.js';
import { BUS_NAME, INTERFACE_XML, MAX_NAME_LENGTH, OBJECT_PATH } from './control.constants.js';
import { hasDuplicates, weightsFrom } from './control.helpers.js';

// The method names are the D-Bus ones, which start with a capital
export class ControlService {
    #manager: GroupManager;

    #exported: Gio.DBusExportedObject;

    #nameId: number;

    constructor(manager: GroupManager) {
        this.#manager = manager;
        this.#exported = Gio.DBusExportedObject.wrapJSObject(INTERFACE_XML, this);
        this.#exported.export(Gio.DBus.session, OBJECT_PATH);
        this.#nameId = Gio.bus_own_name_on_connection(
            Gio.DBus.session,
            BUS_NAME,
            Gio.BusNameOwnerFlags.NONE,
            null,
            null,
        );
    }

    destroy(): void {
        Gio.bus_unown_name(this.#nameId);
        this.#exported.unexport();
    }

    ListWindows(): string {
        return JSON.stringify(
            openWindows().map(window => ({
                id: window.get_stable_sequence(),
                title: Windows.title(window),
                app: Windows.appName(window),
                app_id: window.get_wm_class() ?? '',
                pid: window.get_pid(),
                workspace: window.get_workspace().index() + 1,
                group: this.#manager.groupOf(window)?.id ?? null,
                focused: window === Windows.focused(),
                minimized: window.minimized,
            })),
        );
    }

    ListGroups(): string {
        return JSON.stringify(
            this.#manager.groups.map(group => {
                const { front, vertical, weights } = group.saveLayout();

                return {
                    id: group.id,
                    name: group.name,
                    kind: group.kind,
                    windows: group.windows.map(window => window.get_stable_sequence()),
                    front: front?.get_stable_sequence(),
                    vertical,
                    shares: weights,
                };
            }),
        );
    }

    CreateGroup(kind: string, ids: number[], name: string, fill: boolean): number {
        const windows = ids.map(id => findWindow(id));

        if (windows.length < 2 || hasDuplicates(ids)) {
            throw refusal('A group needs at least two different windows');
        }

        const checkedName = checkName(name);
        const group = this.#manager.gather(checkKind(kind), windows, fill);

        if (group === null) {
            throw refusal('The group could not be made');
        }

        this.#manager.rename(group, checkedName);

        const [first] = windows;

        if (first !== undefined) {
            Windows.focus(first);
        }

        return group.id;
    }

    AddWindow(groupId: number, windowId: number): void {
        const group = this.#findGroup(groupId);
        const window = findWindow(windowId);
        const [anchor] = group.windows;

        if (anchor !== undefined) {
            Windows.setMinimized(window, false);
            this.#manager.join(anchor, window, group.kind);
        }
    }

    RemoveWindow(windowId: number): void {
        const window = findWindow(windowId);

        if (this.#manager.groupOf(window) === null) {
            throw refusal(`Window ${windowId} is not in a group`);
        }

        this.#manager.leave(window);
    }

    RenameGroup(groupId: number, name: string): void {
        this.#manager.rename(this.#findGroup(groupId), checkName(name));
    }

    SetKind(groupId: number, kind: string): void {
        const group = this.#findGroup(groupId);
        const wanted = checkKind(kind);

        if (group.kind !== wanted) {
            this.#manager.convert(group, wanted);
        }
    }

    ArrangeSplit(groupId: number, vertical: boolean, shares: number[]): void {
        const group = this.#findGroup(groupId);

        if (group.kind !== 'split') {
            throw refusal(`Group ${groupId} is not a split`);
        }

        const layout = group.saveLayout();
        const weights = shares.length === 0 ? layout.weights : weightsFrom(shares, group.size);

        if (weights == null) {
            throw refusal(
                `Give one share for each of the ${group.size} windows, none below a tenth of the total`,
            );
        }

        group.restoreLayout({ ...layout, vertical, weights });
    }

    FocusWindow(windowId: number): void {
        Windows.focus(findWindow(windowId));
    }

    Ungroup(groupId: number): void {
        this.#manager.dissolve(this.#findGroup(groupId));
    }

    #findGroup(id: number): WindowGroup {
        const group = this.#manager.groups.find(candidate => candidate.id === id);

        if (group === undefined) {
            throw refusal(`There is no group ${id}`);
        }

        return group;
    }
}

function openWindows(): Meta.Window[] {
    return global.display.list_all_windows().filter(window => Windows.isGroupable(window));
}

function findWindow(id: number): Meta.Window {
    const window = openWindows().find(candidate => candidate.get_stable_sequence() === id);

    if (window === undefined) {
        throw refusal(`There is no window ${id} that can be grouped`);
    }

    return window;
}

function checkKind(kind: string): GroupKind {
    const known = GROUP_KINDS.find(candidate => candidate === kind);

    if (known === undefined) {
        throw refusal(`A group is one of ${GROUP_KINDS.join(', ')}`);
    }

    return known;
}

function checkName(name: string): string {
    if (name.length > MAX_NAME_LENGTH) {
        throw refusal(`A name can have ${MAX_NAME_LENGTH} characters at most`);
    }

    return name;
}

// A GLib error reaches the caller as a plain message and isn't logged as a crash in the shell
function refusal(message: string): Error {
    const error: unknown = GLib.Error.new_literal(
        Gio.dbus_error_quark(),
        Gio.DBusError.INVALID_ARGS,
        message,
    );

    return error as Error;
}
