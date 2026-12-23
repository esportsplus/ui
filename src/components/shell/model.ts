import { read, signal, write } from '@esportsplus/reactivity';


// Where a group sits for sharing: either sidebar, or the main area with the bottom dock under it.
type Area = 'left' | 'main' | 'right';

type Direction = 'column' | 'row';

// Whether a dock shows, and its size: a fraction of the main area for the bottom, pixels for a sidebar, which holds
// the stylesheet's width until a resize sets one.
type Dock = { open: boolean; size: number | null };

// What a mode keeps of the docks: whether each shows and at what size, and how each sidebar makes room as it opens.
type Docks = {
    bottom: { open: boolean; size: number };
    left: Dock & { style: Style };
    right: Dock & { style: Style };
};

type Group = {
    active: string | null;
    // Sized to its panel's content, as a default: while it holds one surface, in a column split nobody has resized.
    fit?: boolean;
    id: string;
    kind: 'group';
    // Docked groups show and hide together: the bottom dock spans the main area below it, a sidebar the layout's
    // height on its edge.
    placement?: Placement;
    surfaces: Surface[];
};

type Edge = 'left' | 'right';

type Layout = {
    active: string | null;
    bottom: Dock & { maximized: boolean; size: number };
    left: Sidebar;
    // The focused main group, or the last focused while a dock holds focus.
    main: string | null;
    maximized: string | null;
    // Which of the two trees 'root' shows: mobile's once it has one of its own, otherwise desktop's.
    mode: Mode;
    right: Sidebar;
    root: Node | null;
    // Each zoom narrows the view to a set of groups, the last one showing; leaving a zoom returns to the one before.
    zoom: Zoom[];
};

// What mobile starts as where it differs from desktop: its tree, which docks start open and how each sidebar makes room.
// Whatever is left out is desktop's, until it is changed in mobile.
type Mobile = {
    open?: Partial<Record<Placement, boolean>>;
    root?: Node | null;
    style?: Partial<Record<Edge, Style>>;
};

// Which view the app shows, as it decides from the layout's width. Mobile shows the desktop tree until it is rearranged
// there, which gives it a tree of its own from then on; picking a tab is no rearrangement. Its docks are desktop's the
// same way, until one is opened, closed, resized or restyled there.
type Mode = 'desktop' | 'mobile';

type Node = Group | Split;

type Options = {
    // Asked before a close takes surfaces away, with those surfaces: false, or a promise of false, keeps them.
    closing?: (surfaces: Surface[]) => boolean | Promise<boolean>;
    // What mobile starts as, unless a saved one reads back: its tree alone, or its tree and docks. Without either,
    // mobile shows desktop's.
    mobile?: Mobile | Node | null;
    // Which frame each sidebar starts on, by its key; the dock unless set.
    frame?: Partial<Record<Edge, string>>;
    // Which docks start open; each does unless set false.
    open?: Partial<Record<Placement, boolean>>;
    // Told of a surface whose tab is pressed, before it shows; not of one shown by 'activate' or 'open'.
    picked?: (surface: string) => void;
    // The desktop tree.
    root?: Node | null;
    // Which areas trade surfaces with which; moves within an area are always allowed.
    sharing?: Sharing;
    // Restores each mode's tree and docks once it reads back, unless the tree changed first, and saves them after each
    // change from then on. Nothing is saved before it has read back, so a slow store keeps what it holds until then.
    store?: Store;
    // How each sidebar makes room as it opens; each overlays unless set.
    style?: Partial<Record<Edge, Style>>;
};

type Placement = 'bottom' | 'left' | 'right';

// What the store keeps: the desktop tree of groups, splits and surfaces, and the mobile one once it has its own; and
// each mode's docks, mobile's null while it shows desktop's.
type Saved = { docks?: { desktop: Docks; mobile: Docks | null }; mobile?: Node | null; root: Node | null };

// The areas each area trades surfaces with, 'all' by default: the main area (bottom dock included) with every other
// area or none; each sidebar with every other area, only the other sidebar, or none. A move between two areas needs
// both to allow it.
type Sharing = {
    main?: 'all' | 'none';
    sidebar?: 'all' | 'none' | 'sidebars';
};

type Side = 'after' | 'before';

// A sidebar's dock, the frame it shows by key ('dock' for its groups), and how it makes room as it opens.
type Sidebar = Dock & { frame: string; style: Style };

type Split = {
    children: Node[];
    direction: Direction;
    id: string;
    kind: 'split';
    // Set once a resize gives the split its sizes: they are then somebody's choice, which a group's 'fit' leaves alone.
    // Saved with the tree, so the choice holds wherever the layout is restored.
    sized?: boolean;
    // Fractions of the split, one per child, summing to 1.
    sizes: number[];
};

// How an open sidebar makes room: 'overlay' covers the layout and closes on a click outside it, 'shift' slides the main
// area aside at its full width, 'shrink' narrows the main area beside it.
type Style = 'overlay' | 'shift' | 'shrink';

// What a tab shows: 'kind' names the catalog entry that titles and renders it. An unsortable surface stays in its
// group; alone there, the group is static and shows it without a tab strip.
type Surface = { id: string; kind: string; sortable?: boolean };

// The slice of @esportsplus/web-storage's Local<T> the layout uses, so any Local<{ shell: Saved }> is a store.
type Store = {
    get(key: typeof KEY): Promise<unknown>;
    set(key: typeof KEY, value: Saved): Promise<boolean>;
};

// A zoom's groups, and the main group the view it left had maximized, restored on stepping back out of it.
type Zoom = { groups: string[]; maximized: string | null };


const BOTTOM_SIZE = 0.25;

// The key of the sidebar frame showing the dock's groups.
const DOCK = 'dock';

// Sizes a split to a fitted group's content; only the shell does, so a fit is never mistaken for a resize.
const FIT = Symbol('shell.fit');

const KEY = 'shell';

// Writes the layout's measured width; only the shell holds it, so apps read 'width' but never set it.
const MEASURE = Symbol('shell.measure');

// A pane never shrinks below this share of its split.
const MIN_FRACTION = 0.1;

const STYLES: Style[] = ['overlay', 'shift', 'shrink'];


function allGroups(node: Node | null): Group[] {
    if (node === null) {
        return [];
    }

    if (node.kind === 'group') {
        return [node];
    }

    return node.children.flatMap(allGroups);
}

function area(placement: Placement | undefined): Area {
    return placement === 'left' || placement === 'right' ? placement : 'main';
}

function bounded(size: number) {
    return Math.min(1 - MIN_FRACTION, Math.max(MIN_FRACTION, size));
}

function contains(node: Node, id: string): boolean {
    return node.id === id || (node.kind === 'split' && node.children.some((child) => contains(child, id)));
}

function docked(group: Group, placement: Placement) {
    return group.placement === placement;
}

// A group emptied in place, as a sidebar's last group is.
// What the layout's docks are, for the mode showing to keep.
function docks(layout: Layout): Docks {
    return {
        bottom: { open: layout.bottom.open, size: layout.bottom.size },
        left: { open: layout.left.open, size: layout.left.size, style: layout.left.style },
        right: { open: layout.right.open, size: layout.right.size, style: layout.right.style }
    };
}

function emptyGroup(root: Node | null, id: string) {
    return updateGroup(root, id, (group) => ({ ...group, active: null, surfaces: [] }));
}

function equalSizes(count: number) {
    return Array.from({ length: count }, () => 1 / count);
}

function findGroup(node: Node | null, id: string) {
    return allGroups(node).find((group) => group.id === id) ?? null;
}

function findSplit(node: Node | null, id: string): Split | null {
    if (node === null || node.kind !== 'split') {
        return null;
    }

    if (node.id === id) {
        return node;
    }

    for (let i = 0, n = node.children.length; i < n; i++) {
        let found = findSplit(node.children[i], id);

        if (found) {
            return found;
        }
    }

    return null;
}

function findSurfaceGroup(node: Node | null, id: string) {
    return allGroups(node).find((group) => group.surfaces.some((surface) => surface.id === id)) ?? null;
}

// A group showing one surface that cannot move: it renders without a tab strip and nothing joins it.
function fixed(group: Group) {
    return group.surfaces.length === 1 && group.surfaces[0].sortable === false;
}

// Joins the root's split along the same axis, or wraps the root with it, taking a quarter of the space; either way
// the inserted node spans the whole layout on that side.
function insertRoot(root: Node, direction: Direction, inserted: Node, side: Side, id: (prefix: string) => string): Node {
    if (root.kind === 'split' && root.direction === direction) {
        let at = side === 'before' ? 0 : root.children.length,
            children = [...root.children],
            sizes = normalizeSizes(root.sizes, root.children.length).map((size) => size * 0.75);

        children.splice(at, 0, inserted);
        sizes.splice(at, 0, 0.25);

        return { ...root, children, sizes };
    }

    return {
        children: side === 'before' ? [inserted, root] : [root, inserted],
        direction,
        id: id('split'),
        kind: 'split',
        sizes: side === 'before' ? [0.25, 0.75] : [0.75, 0.25]
    };
}

// Beside the target group on the given side: a sibling when the target's split runs along the same axis, otherwise
// a fresh split wrapping the two.
function insertSplit(node: Node, target: string, direction: Direction, inserted: Node, side: Side, id: (prefix: string) => string): Node {
    if (node.kind !== 'split') {
        if (node.id !== target) {
            return node;
        }

        return {
            children: side === 'before' ? [inserted, node] : [node, inserted],
            direction,
            id: id('split'),
            kind: 'split',
            sizes: [0.5, 0.5]
        };
    }

    let at = node.children.findIndex((child) => child.kind === 'group' && child.id === target);

    if (node.direction === direction && at !== -1) {
        let children = [...node.children];

        children.splice(at + (side === 'after' ? 1 : 0), 0, inserted);

        return { ...node, children, sizes: equalSizes(children.length) };
    }

    return { ...node, children: node.children.map((child) => insertSplit(child, target, direction, inserted, side, id)) };
}

// The only group docked to its sidebar.
function lastInSidebar(root: Node | null, group: Group) {
    let placement = group.placement;

    return (placement === 'left' || placement === 'right') && allGroups(root).filter((entry) => docked(entry, placement)).length === 1;
}

// Drops empty branches, collapses single-child splits, flattens a split into a parent along the same axis and keeps
// each group's active surface one it holds.
function normalize(node: Node | null): Node | null {
    if (node === null) {
        return null;
    }

    if (node.kind === 'group') {
        let active = node.surfaces.some((surface) => surface.id === node.active) ? node.active : (node.surfaces[0]?.id ?? null);

        return active === node.active ? node : { ...node, active };
    }

    let entries = node.children.flatMap((child, index) => {
        let normalized = normalize(child),
            size = node.sizes[index] ?? 0;

        if (normalized === null) {
            return [];
        }

        if (normalized.kind === 'split' && normalized.direction === node.direction) {
            return normalized.children.map((nested, i) => ({ child: nested, size: size * (normalized.sizes[i] ?? 0) }));
        }

        return [{ child: normalized, size }];
    });

    if (entries.length === 0) {
        return null;
    }

    if (entries.length === 1) {
        return entries[0].child;
    }

    return {
        ...node,
        children: entries.map(({ child }) => child),
        sizes: normalizeSizes(entries.map(({ size }) => size), entries.length)
    };
}

function normalizeLayout(layout: Layout): Layout {
    let root = normalize(layout.root),
        groups = allGroups(root),
        main = groups.filter((group) => group.placement === undefined).map((group) => group.id);

    return {
        ...layout,
        active: groups.some((group) => group.id === layout.active) ? layout.active : (groups[0]?.id ?? null),
        bottom: { ...layout.bottom, size: bounded(layout.bottom.size) },
        main: main.find((id) => id === layout.active) ?? main.find((id) => id === layout.main) ?? main[0] ?? null,
        root
    };
}

// Every size at least the minimum share, all of them summing to 1.
function normalizeSizes(sizes: readonly number[], count: number) {
    if (count === 0) {
        return [];
    }

    let minimum = Math.min(MIN_FRACTION, 1 / count),
        values = Array.from({ length: count }, (_, i) => Math.max(0, Number.isFinite(sizes[i]) ? sizes[i] : 0)),
        total = values.reduce((sum, value) => sum + value, 0);

    if (values.every((value) => value >= minimum) && Math.abs(total - 1) < 1e-9) {
        return values;
    }

    let remainder = 1 - minimum * count;

    return values.map((value) => minimum + remainder * (total === 0 ? 1 / count : value / total));
}

// Opens the dock; a sidebar turns to its dock frame too, so what lands or activates there is on screen.
function opened(current: Layout, placement: Placement): Layout {
    return placement === 'bottom'
        ? { ...current, bottom: { ...current.bottom, open: true } }
        : { ...current, [placement]: { ...current[placement], frame: DOCK, open: true } };
}

// The split holding the node as one of its own children.
function parent(node: Node | null, id: string): Split | null {
    if (node === null || node.kind !== 'split') {
        return null;
    }

    for (let i = 0, n = node.children.length; i < n; i++) {
        let child = node.children[i];

        if (child.id === id) {
            return node;
        }

        let found = parent(child, id);

        if (found) {
            return found;
        }
    }

    return null;
}

// The layout with a mode's docks in place of its own; a sidebar keeps the frame it shows.
function placed(layout: Layout, kept: Docks): Layout {
    return {
        ...layout,
        bottom: { ...layout.bottom, ...kept.bottom },
        left: { ...layout.left, ...kept.left },
        right: { ...layout.right, ...kept.right }
    };
}

function rearranged(a: Node | null, b: Node | null) {
    return JSON.stringify(shape(a)) !== JSON.stringify(shape(b));
}

function redocked(a: Docks, b: Docks) {
    return a.bottom.open !== b.bottom.open || a.bottom.size !== b.bottom.size || (['left', 'right'] as const).some(
        (edge) => a[edge].open !== b[edge].open || a[edge].size !== b[edge].size || a[edge].style !== b[edge].style
    );
}

// A sidebar's last group is emptied rather than removed, so the sidebar shows its empty state instead of going.
function release(root: Node | null, group: Group) {
    return lastInSidebar(root, group) ? emptyGroup(root, group.id) : removeLeaf(root, group.id);
}

// The surfaces 'previous' holds that 'next' no longer does.
function removed(previous: Node | null, next: Node | null) {
    let kept = new Set(allGroups(next).flatMap((group) => group.surfaces.map((surface) => surface.id)));

    return allGroups(previous).flatMap((group) => group.surfaces.filter((surface) => !kept.has(surface.id)));
}

function removeLeaf(node: Node | null, id: string): Node | null {
    if (node === null) {
        return null;
    }

    if (node.kind === 'group') {
        return node.id === id ? null : node;
    }

    return normalize({
        ...node,
        children: node.children.flatMap((child) => {
            let next = removeLeaf(child, id);

            return next === null ? [] : [next];
        })
    });
}

// What rearranging a tree changes: its groups, their tabs and placement, and its splits with their sizes; not which tab
// each group shows.
function shape(node: Node | null): unknown {
    if (node === null) {
        return null;
    }

    if (node.kind === 'group') {
        return [node.id, node.placement ?? '', node.surfaces.map((surface) => surface.id)];
    }

    return [node.id, node.direction, node.sizes, node.children.map(shape)];
}

// A stored mode's docks, read part by part: 'fallback' stands in for whatever isn't the kind of value a dock holds.
// Null for anything but an object, as a mode without docks of its own is stored.
function stored(value: unknown, fallback: Docks): Docks | null {
    if (value === null || typeof value !== 'object') {
        return null;
    }

    let from = value as { [K in keyof Docks]?: Partial<Docks[K]> | null },
        open = (placement: Placement) => typeof from[placement]?.open === 'boolean' ? from[placement].open : fallback[placement].open,
        sidebar = (edge: Edge) => {
            let size = from[edge]?.size,
                style = from[edge]?.style;

            return {
                open: open(edge),
                size: size === null || (typeof size === 'number' && Number.isFinite(size)) ? size : fallback[edge].size,
                style: style !== undefined && STYLES.includes(style) ? style : fallback[edge].style
            };
        },
        size = from.bottom?.size;

    return {
        bottom: { open: open('bottom'), size: typeof size === 'number' && Number.isFinite(size) ? bounded(size) : fallback.bottom.size },
        left: sidebar('left'),
        right: sidebar('right')
    };
}

// A sidebar given a single static surface, which takes nothing else.
function stationary(root: Node | null, placement: Placement) {
    let groups = allGroups(root).filter((group) => docked(group, placement));

    return groups.length === 1 && fixed(groups[0]);
}

// Takes the surface out of its group, handing the group's active tab to a neighbour, and drops the group with it when
// it was the last, unless the group is its sidebar's last.
function take(root: Node | null, source: Group, id: string) {
    let index = source.surfaces.findIndex((surface) => surface.id === id),
        surfaces = source.surfaces.filter((surface) => surface.id !== id);

    if (surfaces.length === 0) {
        return release(root, source);
    }

    return updateGroup(root, source.id, (group) => ({
        ...group,
        active: group.active === id ? surfaces[Math.min(index, surfaces.length - 1)].id : group.active,
        surfaces
    }));
}

function tree(value: unknown): value is Node {
    let kind = (value as Partial<Node> | null | undefined)?.kind;

    return kind === 'group' || kind === 'split';
}

function updateGroup(node: Node | null, id: string, update: (group: Group) => Group): Node | null {
    if (node === null) {
        return null;
    }

    if (node.kind === 'group') {
        return node.id === id ? update(node) : node;
    }

    return { ...node, children: node.children.map((child) => updateGroup(child, id, update) ?? child) };
}

// 'sized' marks the sizes as a resize's, for good; without it the split keeps whichever mark it had.
function updateSplit(node: Node | null, id: string, sizes: number[], sized?: boolean): Node | null {
    if (node === null || node.kind !== 'split') {
        return node;
    }

    if (node.id === id) {
        return sized ? { ...node, sized, sizes } : { ...node, sizes };
    }

    return { ...node, children: node.children.map((child) => updateSplit(child, id, sizes, sized) ?? child) };
}

// Keeps every zoom to groups that still exist, and adds groups created while zoomed to each, so a split made in a zoom
// shows there and in the views it returns to; a zoom left without groups is dropped.
function zoomed(previous: Layout, next: Layout) {
    let before = new Set(allGroups(previous.root).map((group) => group.id)),
        after = allGroups(next.root).map((group) => group.id),
        created = after.filter((id) => !before.has(id)),
        existing = new Set(after);

    return next.zoom
        .map((level) => ({
            groups: [...level.groups.filter((id) => existing.has(id)), ...created],
            maximized: level.maximized !== null && existing.has(level.maximized) ? level.maximized : null
        }))
        .filter((level) => level.groups.length > 0);
}


// The layout's one source of truth: an immutable tree in a signal, replaced whole by each operation. Structural
// operations restore a maximized group first, as moving panes around under it would leave it covering the wrong one.
const state = ({ closing, frame = {}, mobile = null, open = {}, picked, root = null, sharing = {}, store, style = {} }: Options = {}) => {
    let counter = 1,
        // A change made while the store has yet to read back, which is saved once it has unless a stored layout
        // replaced it.
        dirty = false,
        narrow: Mobile = tree(mobile) ? { root: mobile } : mobile ?? {},
        touched = false,
        // Each mode's tree, mobile's null while it shows desktop's.
        trees: Record<Mode, Node | null> = { desktop: normalize(root), mobile: normalize(narrow.root ?? null) },
        // Held until the store has read back: saving sooner would put this layout over the stored one.
        waiting = store !== undefined,
        layout = signal<Layout>(normalizeLayout({
            active: null,
            bottom: { maximized: false, open: open.bottom ?? true, size: BOTTOM_SIZE },
            left: { frame: frame.left ?? DOCK, open: open.left ?? true, size: null, style: style.left ?? 'overlay' },
            main: null,
            maximized: null,
            mode: 'desktop',
            right: { frame: frame.right ?? DOCK, open: open.right ?? true, size: null, style: style.right ?? 'overlay' },
            root: trees.desktop,
            zoom: []
        })),
        // Each mode's docks, mobile's null while it shows desktop's.
        held: { desktop: Docks; mobile: Docks | null } = { desktop: docks(read(layout)), mobile: null },
        // Whole pixels, 0 until the shell has measured itself.
        width = signal(0);

    // Mobile's docks are its own from the start once it is given any, each part it leaves out starting as desktop's.
    if (narrow.open || narrow.style) {
        let { bottom, left, right } = held.desktop;

        held.mobile = {
            bottom: { ...bottom, open: narrow.open?.bottom ?? bottom.open },
            left: { ...left, open: narrow.open?.left ?? left.open, style: narrow.style?.left ?? left.style },
            right: { ...right, open: narrow.open?.right ?? right.open, style: narrow.style?.right ?? right.style }
        };
    }

    advance(trees.desktop);
    advance(trees.mobile);

    void store?.get(KEY).then(
        (value) => {
            let saved = value as Partial<Saved> | null | undefined;

            if (touched || !tree(saved?.root)) {
                return;
            }

            let current = read(layout);

            dirty = false;
            held = {
                desktop: stored(saved.docks?.desktop, held.desktop) ?? held.desktop,
                mobile: stored(saved.docks?.mobile, held.mobile ?? held.desktop) ?? held.mobile
            };
            trees = { desktop: normalize(saved.root), mobile: tree(saved.mobile) ? normalize(saved.mobile) : trees.mobile };
            advance(trees.desktop);
            advance(trees.mobile);
            write(layout, normalizeLayout(placed({ ...current, root: shows(current.mode) }, showing(current.mode))));
        },
        () => {}
    ).then(() => {
        waiting = false;

        if (dirty) {
            save();
        }
    });

    function activate(surface: string, reveal = true) {
        update((current) => {
            let group = findSurfaceGroup(current.root, surface);

            if (!group) {
                return current;
            }

            return {
                ...(reveal ? visible(group, current) : current),
                active: group.id,
                root: updateGroup(current.root, group.id, (entry) => ({ ...entry, active: surface }))
            };
        });
    }

    // Generated ids continue past every id the tree holds, so a new group never collides with a restored one.
    function advance(node: Node | null) {
        for (let group of allGroups(node)) {
            counter = Math.max(counter, Number(/-(\d+)$/.exec(group.id)?.[1] ?? 0) + 1);
        }
    }

    // Whether 'from' lets its surfaces go to, and take them from, 'to'.
    function allows(from: Area, to: Area) {
        if (from === 'main') {
            return (sharing.main ?? 'all') === 'all';
        }

        let policy = sharing.sidebar ?? 'all';

        return policy === 'all' || (policy === 'sidebars' && to !== 'main');
    }

    // A close applies once 'closing' allows it, against the layout as it stands then.
    function guarded(change: (current: Layout) => Layout) {
        let surfaces = removed(read(layout).root, change(read(layout)).root),
            allowed = surfaces.length && closing ? closing(surfaces) : true;

        if (typeof allowed === 'boolean') {
            if (allowed) {
                structural(change);
            }

            return Promise.resolve(allowed);
        }

        return allowed.then(
            (value) => {
                if (value) {
                    structural(change);
                }

                return value;
            },
            () => false
        );
    }

    function id(prefix: string) {
        return `${prefix}-${counter++}`;
    }

    function shared(from: Group, to: Placement | undefined) {
        let a = area(from.placement),
            b = area(to);

        return a === b || (allows(a, b) && allows(b, a));
    }

    function save() {
        if (waiting) {
            dirty = true;
            return;
        }

        dirty = false;
        void store?.set(KEY, { docks: { desktop: held.desktop, mobile: held.mobile }, mobile: trees.mobile, root: trees.desktop });
    }

    function showing(mode: Mode) {
        return mode === 'mobile' ? held.mobile ?? held.desktop : held.desktop;
    }

    function shows(mode: Mode) {
        return mode === 'mobile' ? trees.mobile ?? trees.desktop : trees.desktop;
    }

    // A tree changed before the store reads back keeps its change rather than the saved one.
    function structural(change: (current: Layout) => Layout) {
        touched = true;
        update((current) => change({ ...current, bottom: { ...current.bottom, maximized: false }, maximized: null }));
    }

    function unzoom() {
        update((current) => {
            let level = current.zoom.at(-1);

            if (!level) {
                return current;
            }

            return {
                ...current,
                maximized: level.maximized !== null && findGroup(current.root, level.maximized) ? level.maximized : null,
                zoom: current.zoom.slice(0, -1)
            };
        });
    }

    function update(change: (current: Layout) => Layout) {
        let previous = read(layout),
            next = normalizeLayout(change(previous));

        if (next.zoom.length) {
            next = { ...next, zoom: zoomed(previous, next) };
        }

        // Mobile takes a tree of its own on its first rearrangement; until then its tab picks are desktop's.
        if (next.mode === 'mobile' && (trees.mobile !== null || rearranged(trees.desktop, next.root))) {
            trees.mobile = next.root;
        }
        else {
            trees.desktop = next.root;
        }

        let kept = docks(next);

        // The docks are the mode's own once one changes while it shows, which is where mobile takes its own.
        if (redocked(showing(next.mode), kept)) {
            held[next.mode] = kept;
        }

        write(layout, next);
        save();
    }

    function visible(group: Group, current: Layout): Layout {
        let placement = group.placement;

        return placement ? opened(current, placement) : current;
    }

    return {
        // Opens the surface's sidebar too, unless 'reveal' is false.
        activate,

        // Steps back one view: out of a maximized group or bottom dock, then out of each zoom in turn, the last zoom
        // first. False once the layout is back at its own view, with nothing left to step out of.
        back() {
            let current = read(layout);

            if (current.maximized !== null || current.bottom.maximized) {
                update((now) => ({ ...now, bottom: { ...now.bottom, maximized: false }, maximized: null }));
                return true;
            }

            if (current.zoom.length) {
                unzoom();
                return true;
            }

            return false;
        },

        close(surface: string) {
            return guarded((current) => {
                let group = findSurfaceGroup(current.root, surface);

                return group ? { ...current, root: take(current.root, group, surface) } : current;
            });
        },

        closeAll() {
            return guarded((current) => ({ ...current, root: null }));
        },

        closeGroup(group: string) {
            return guarded((current) => {
                let found = findGroup(current.root, group);

                return found ? { ...current, root: release(current.root, found) } : current;
            });
        },

        closeOthers(group: string, surface: string) {
            return guarded((current) => ({
                ...current,
                active: group,
                root: updateGroup(current.root, group, (entry) => ({
                    ...entry,
                    active: surface,
                    surfaces: entry.surfaces.filter((item) => item.id === surface)
                }))
            }));
        },

        closeRight(group: string, surface: string) {
            return guarded((current) => ({
                ...current,
                root: updateGroup(current.root, group, (entry) => {
                    let surfaces = entry.surfaces.slice(0, entry.surfaces.findIndex((item) => item.id === surface) + 1);

                    return {
                        ...entry,
                        active: surfaces.some((item) => item.id === entry.active) ? entry.active : surface,
                        surfaces
                    };
                })
            }));
        },

        // Moves the surface into a group of its own in the dock: into the dock's empty group, beside its last group,
        // across the dock, or along the layout's edge while the dock has none. A static sidebar takes nothing; a static
        // group moves whole, into a dock without groups.
        dock(surface: string, placement: Placement = 'bottom') {
            structural((current) => {
                let source = findSurfaceGroup(current.root, surface),
                    item = source?.surfaces.find((entry) => entry.id === surface);

                if (source && !shared(source, placement)) {
                    return current;
                }

                if (source && fixed(source)) {
                    return source.placement === placement || allGroups(current.root).some((entry) => docked(entry, placement))
                        ? current
                        : { ...opened(current, placement), root: updateGroup(current.root, source.id, (entry) => ({ ...entry, placement })) };
                }

                if (
                    !source ||
                    !item ||
                    item.sortable === false ||
                    stationary(current.root, placement) ||
                    (current.root?.kind === 'group' && source.surfaces.length === 1)
                ) {
                    return current;
                }

                let root = take(current.root, source, surface);

                if (root === null) {
                    return current;
                }

                let groups = allGroups(root).filter((entry) => docked(entry, placement)),
                    vacant = groups.find((entry) => entry.surfaces.length === 0);

                if (vacant) {
                    return {
                        ...opened(current, placement),
                        active: vacant.id,
                        root: updateGroup(root, vacant.id, (entry) => ({ ...entry, active: item.id, surfaces: [item] }))
                    };
                }

                let group: Group = { active: item.id, id: id('group'), kind: 'group', placement, surfaces: [item] },
                    last = groups.at(-1),
                    sidebar = placement !== 'bottom';

                return {
                    ...opened(current, placement),
                    active: group.id,
                    root: last
                        ? insertSplit(root, last.id, sidebar ? 'column' : 'row', group, 'after', id)
                        : insertRoot(root, sidebar ? 'row' : 'column', group, placement === 'left' ? 'before' : 'after', id)
                };
            });
        },

        focus(group: string) {
            update((current) => findGroup(current.root, group) ? { ...current, active: group } : current);
        },

        // Shows the sidebar's frame by key, sliding its frames over. Not a tree change, so nothing is saved.
        frame(edge: Edge, key: string) {
            let current = read(layout);

            if (current[edge].frame === key) {
                return;
            }

            write(layout, { ...current, [edge]: { ...current[edge], frame: key } });
        },

        // Tracked: reading it inside an effect re-runs the effect on every change.
        get layout() {
            return read(layout);
        },

        // Takes a whole tree in place of the current one, as a restored session does: it becomes desktop's, and mobile
        // shows it too until rearranged there.
        load(root: Node | null) {
            advance(root);
            trees = { desktop: normalize(root), mobile: null };
            structural((current) => ({ ...current, root: trees.desktop }));
        },

        // The bottom dock fills the main area; a main group fills its splits while its siblings collapse to a strip.
        // Sidebars keep their size.
        maximize(group: string) {
            update((current) => {
                let found = findGroup(current.root, group);

                if (!found || docked(found, 'left') || docked(found, 'right')) {
                    return current;
                }

                if (found.placement === 'bottom') {
                    return { ...current, bottom: { ...current.bottom, maximized: !current.bottom.maximized }, maximized: null };
                }

                return {
                    ...current,
                    active: group,
                    bottom: { ...current.bottom, maximized: false },
                    maximized: current.maximized === group ? null : group
                };
            });
        },

        // Shows the mode's tree and docks, out of any maximized group or zoom, whose groups the other tree may not hold.
        // Nothing changes in either mode's, so nothing is saved.
        mode(mode: Mode) {
            let current = read(layout);

            if (current.mode === mode) {
                return;
            }

            write(layout, normalizeLayout(placed({
                ...current,
                bottom: { ...current.bottom, maximized: false },
                maximized: null,
                mode,
                root: shows(mode),
                zoom: []
            }, showing(mode))));
        },

        // Into the group at 'index' among its tabs, or at the end; within its own group it reorders. Only a move into
        // another dock opens it: one within a dock happens where it already shows, peeking or not.
        move(surface: string, group: string, index?: number) {
            structural((current) => {
                let source = findSurfaceGroup(current.root, surface),
                    target = findGroup(current.root, group),
                    item = source?.surfaces.find((entry) => entry.id === surface);

                if (
                    !source ||
                    !target ||
                    !item ||
                    (source.id !== target.id && (item.sortable === false || fixed(target) || !shared(source, target.placement)))
                ) {
                    return current;
                }

                let root = source.id === target.id ? current.root : take(current.root, source, surface);

                return {
                    ...(source.placement === target.placement ? current : visible(target, current)),
                    active: target.id,
                    root: updateGroup(root, target.id, (entry) => {
                        let surfaces = entry.surfaces.filter((other) => other.id !== surface);

                        surfaces.splice(Math.max(0, Math.min(index ?? surfaces.length, surfaces.length)), 0, item);

                        return { ...entry, active: surface, surfaces };
                    })
                };
            });
        },

        // Shows the surface, wherever it already is, or adds it to 'group', the focused group or a new one. A surface
        // open elsewhere moves into the given group, if its area shares with the group's; otherwise it shows where it is.
        // Opens the sidebar it lands in, unless 'reveal' is false, as for an add made from a group already on screen.
        open(surface: Surface, group?: string, reveal = true) {
            structural((current) => {
                let existing = findSurfaceGroup(current.root, surface.id),
                    target = group ? findGroup(current.root, group) : null;

                if (existing && (!target || existing.id === target.id || !shared(existing, target.placement))) {
                    return {
                        ...(reveal ? visible(existing, current) : current),
                        active: existing.id,
                        root: updateGroup(current.root, existing.id, (entry) => ({ ...entry, active: surface.id }))
                    };
                }

                target ??= findGroup(current.root, current.active ?? '');

                if (target && ((!group && target.placement !== undefined) || fixed(target))) {
                    target = allGroups(current.root).find((entry) => entry.placement === undefined && !fixed(entry)) ?? null;
                }

                if (!target) {
                    let created: Group = { active: surface.id, id: id('group'), kind: 'group', surfaces: [surface] };

                    return {
                        ...current,
                        active: created.id,
                        root: current.root === null ? created : insertRoot(current.root, 'row', created, 'after', id)
                    };
                }

                let root = existing ? take(current.root, existing, surface.id) : current.root;

                return {
                    ...(reveal ? visible(target, current) : current),
                    active: target.id,
                    root: updateGroup(root, target.id, (entry) => ({ ...entry, active: surface.id, surfaces: [...entry.surfaces, surface] }))
                };
            });
        },

        // A press on the surface's tab, which is already on screen, its sidebar peeking or not, so it leaves the
        // sidebar's open setting as the user set it.
        pick(surface: string) {
            picked?.(surface);
            activate(surface, false);
        },

        // Puts the surface where 'previous' is, in its place among the tabs and active if it was, without asking
        // 'closing': the caller is the one taking 'previous' away.
        replace(previous: string, surface: Surface) {
            structural((current) => {
                let target = findSurfaceGroup(current.root, previous);

                if (!target) {
                    return current;
                }

                let existing = findSurfaceGroup(current.root, surface.id);

                if (existing && existing.id !== target.id && !shared(existing, target.placement)) {
                    return current;
                }

                let root = existing ? take(current.root, existing, surface.id) : current.root;

                return {
                    ...current,
                    root: updateGroup(root, target.id, (entry) => ({
                        ...entry,
                        active: entry.active === previous ? surface.id : entry.active,
                        surfaces: entry.surfaces.map((item) => item.id === previous ? surface : item)
                    }))
                };
            });
        },

        // 'shown' names the nodes a zoomed view shows of the split, one per size: their new shares are fitted into the
        // space those children held, leaving the hidden ones theirs. The split is marked 'sized', so a fitted group in
        // it keeps the size it is given here.
        resize(split: string, sizes: number[], shown?: string[]) {
            touched = true;
            update((current) => {
                let found = findSplit(current.root, split);

                if (!found) {
                    return current;
                }

                if (shown && shown.length === sizes.length && shown.length < found.children.length) {
                    let indices = shown.map((id) => found.children.findIndex((child) => contains(child, id)));

                    if (indices.includes(-1)) {
                        return current;
                    }

                    let next = [...found.sizes],
                        share = indices.reduce((sum, i) => sum + (found.sizes[i] ?? 0), 0),
                        total = sizes.reduce((sum, size) => sum + size, 0) || 1;

                    indices.forEach((i, j) => {
                        next[i] = share * sizes[j] / total;
                    });

                    return { ...current, root: updateSplit(current.root, split, normalizeSizes(next, next.length), true) };
                }

                if (found.children.length !== sizes.length) {
                    return current;
                }

                return { ...current, root: updateSplit(current.root, split, normalizeSizes(sizes, sizes.length), true) };
            });
        },

        // A fraction of the main area for the bottom dock, pixels for a sidebar.
        resizeDock(placement: Placement, size: number) {
            update((current) => ({ ...current, [placement]: { ...current[placement], size } }));
        },

        // Whether the surface may move into a group placed at 'placement', the main area when undefined: always within
        // its own area, otherwise as 'sharing' allows.
        shares(surface: string, placement?: Placement) {
            let source = findSurfaceGroup(read(layout).root, surface);

            return source !== null && shared(source, placement);
        },

        // Moves the surface into a new group beside 'group', splitting along 'direction' in the group's own dock.
        split(surface: string, group: string, direction: Direction, side: Side) {
            structural((current) => {
                let source = findSurfaceGroup(current.root, surface),
                    target = findGroup(current.root, group),
                    item = source?.surfaces.find((entry) => entry.id === surface);

                if (
                    !source ||
                    !item ||
                    !target ||
                    item.sortable === false ||
                    !shared(source, target.placement) ||
                    (source.id === group && source.surfaces.length === 1) ||
                    (target.placement !== undefined && stationary(current.root, target.placement))
                ) {
                    return current;
                }

                let created: Group = { active: item.id, id: id('group'), kind: 'group', placement: target.placement, surfaces: [item] },
                    next = source.placement === target.placement ? current : visible(target, current),
                    root = take(current.root, source, surface);

                // The source was the target and held only this surface: nothing is left to split beside.
                if (root === null || !findGroup(root, group)) {
                    return current;
                }

                // An empty group takes the surface itself rather than splitting beside its empty state.
                if (target.surfaces.length === 0) {
                    return { ...next, active: group, root: updateGroup(root, group, (entry) => ({ ...entry, active: item.id, surfaces: [item] })) };
                }

                return { ...next, active: created.id, root: insertSplit(root, group, direction, created, side, id) };
            });
        },

        // How the sidebar makes room as it opens, kept by the mode showing and saved with its docks.
        style(edge: Edge, value: Style) {
            if (read(layout)[edge].style === value) {
                return;
            }

            update((current) => ({ ...current, [edge]: { ...current[edge], style: value } }));
        },

        // Shows or hides the dock, flipping it unless 'open' says which; a dock without groups counts as hidden. One
        // opening without a group gets an empty one, so its empty state has somewhere to render.
        toggle(placement: Placement, open?: boolean) {
            update((current) => {
                let has = allGroups(current.root).some((group) => docked(group, placement)),
                    next = open ?? !(current[placement].open && has);

                if (!next) {
                    if (!current[placement].open) {
                        return current;
                    }

                    return placement === 'bottom'
                        ? { ...current, bottom: { ...current.bottom, maximized: false, open: false } }
                        : { ...current, [placement]: { ...current[placement], open: false } };
                }

                if (has) {
                    return current[placement].open ? current : { ...current, [placement]: { ...current[placement], open: true } };
                }

                let group: Group = { active: null, id: id('group'), kind: 'group', placement, surfaces: [] };

                return {
                    ...current,
                    active: group.id,
                    [placement]: { ...current[placement], open: true },
                    root: current.root === null
                        ? group
                        : insertRoot(current.root, placement === 'bottom' ? 'column' : 'row', group, placement === 'left' ? 'before' : 'after', id)
                };
            });
        },

        // Returns to the view before the current zoom, with the group it had maximized.
        unzoom,

        // The layout's width in whole pixels as the shell last measured it, settled after a resize; 0 until measured.
        get width() {
            return read(width);
        },

        // Narrows the view to these groups, filling the layout with them in their arrangement. Stepping back out
        // restores the group maximized before it.
        zoom(groups: string[]) {
            update((current) => {
                let existing = new Set(allGroups(current.root).map((group) => group.id)),
                    level = groups.filter((id) => existing.has(id));

                if (level.length === 0) {
                    return current;
                }

                return {
                    ...current,
                    active: level.includes(current.active ?? '') ? current.active : level[0],
                    bottom: { ...current.bottom, maximized: false },
                    maximized: null,
                    zoom: [...current.zoom, { groups: level, maximized: current.maximized }]
                };
            });
        },

        // The sizes are the content's, not anybody's choice: the split stays unmarked, a store's tree can still read
        // back over them, and nothing is saved until a change of the user's is. Mobile forks no tree of its own for it.
        [FIT](split: string, sizes: number[]) {
            let current = read(layout),
                found = findSplit(current.root, split);

            if (!found || found.sized || found.children.length !== sizes.length) {
                return;
            }

            let next = normalizeSizes(sizes, sizes.length);

            if (next.every((size, i) => Math.abs(size - (found.sizes[i] ?? 0)) < 1e-6)) {
                return;
            }

            let root = updateSplit(current.root, split, next);

            if (current.mode === 'mobile' && trees.mobile !== null) {
                trees.mobile = root;
            }
            else {
                trees.desktop = root;
            }

            write(layout, { ...current, root });
        },

        [MEASURE](value: number) {
            write(width, Math.round(value));
        }
    };
};


export default state;
export { allGroups, bounded, contains, docked, DOCK, findGroup, findSplit, findSurfaceGroup, FIT, fixed, MEASURE, MIN_FRACTION, parent, stationary };
export type { Area, Direction, Dock, Docks, Edge, Group, Layout, Mobile, Mode, Node, Placement, Saved, Sharing, Side, Sidebar, Split, Store, Style, Surface, Zoom };
