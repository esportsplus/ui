import { flush, onCleanup, reactive, read, root, signal, untrack, write, type ReactiveArray } from '@esportsplus/reactivity';
import { component, html, render, type Attributes, type Renderable } from '@esportsplus/template';
import icon from '~/components/icon';
import tooltip from '~/components/tooltip';
import type { Controller, Item, Row } from '~/components/tooltip/menu';
import type { Options as Scrollbar } from '~/modifiers/scrollbar';
import { mac } from '~/shared/platform';
import { observe } from '~/shared/resize';
import fit from './fit';
import { group, launcher, type Catalog, type Context, type Highlight, type Kind, type Search } from './group';
import state, { allGroups, bounded, contains, docked, DOCK, findGroup, findSplit, findSurfaceGroup, MEASURE, MIN_FRACTION, stationary, type Docks, type Group, type Layout, type Mobile, type Mode, type Node, type Placement, type Saved, type Sharing, type Split, type Store, type Style, type Surface } from './model';
import { resized, separator } from './resize';
import { frame, grip, resizer, sidebar, toggle, type Edge, type Options, type Sidebars, type Toggle, type View } from './sidebar';
import subtree from './subtree';
import closeAll from '@esportsplus/ui/svg/close-all.svg';
import closeOthers from '@esportsplus/ui/svg/close-others.svg';
import closeRight from '@esportsplus/ui/svg/close-right.svg';
import close from '@esportsplus/ui/svg/close.svg';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


const SHELL_HIGHLIGHT = Symbol.for('@esportsplus/ui/shell.highlight');

const SHELL_SEARCH = Symbol.for('@esportsplus/ui/shell.search');

const SHELL_TOGGLE = Symbol.for('@esportsplus/ui/shell.toggle');


type A = Attributes & {
    // Passed to every group's tab strip highlight, such as 'surface' to fill the tabs from a surface stepped up from the
    // strip's; its class joins the strip's own.
    [SHELL_HIGHLIGHT]?: Highlight;
    // Given, an empty group's launcher leads with a search field in place of its plus, which takes these attributes and
    // narrows the menu under it to the rows whose label holds what is typed; '/' focuses the field and Enter opens the
    // first row left.
    [SHELL_SEARCH]?: Search;
    // Passed to each sidebar's toggle.
    [SHELL_TOGGLE]?: Toggle;
    // Rows closing every add menu and always offered: actions run from there rather than panels. Include a divider item
    // to set them apart.
    actions?: Item[];
    catalog: Catalog;
    // What an empty group or main area shows in place of the launcher.
    empty?: (group?: string) => Renderable<unknown>;
    // What a group's add menu does with a kind already open in another group: 'hide' leaves it out; 'move' moves its tab
    // into the group, or leaves it out when it's in an area the group's doesn't share with; 'show' brings its tab forward
    // where it is. A kind open in the group itself is always left out.
    held?: 'hide' | 'move' | 'show';
    // Tabs show their kind's icon alone, closing from their menu.
    icons?: boolean;
    onconnect?: never;
    // Each sidebar's frames, its label, whether its edge holds a grip, whether it peeks while the pointer rests on its
    // edge, whether it resizes and whether it has a toggle.
    sidebars?: Partial<Record<Edge, Options>>;
    // Orders the add menu's rows, kinds and actions together, in place of the catalog's order with the actions after it.
    // Dividers have no place in a sorted menu, so they're left out.
    sort?: (a: Row, b: Row) => number;
    state: ReturnType<typeof state>;
    // The add menu's submenus by key, for kinds naming one.
    submenus?: Record<string, { icon?: string; label: string }>;
    // Every group's tab strip: 'icon' leads each titled tab with its kind's icon, which otherwise marks the kind in the
    // add menu alone (a kind's own tab icon always shows, as do the tabs of 'icons'); 'menu.icons' leads each of the tab
    // menu's close rows with its icon; 'scrollbar' goes over the strip's own hidden horizontal bar, such as 'fade' for
    // edge shadows.
    tabs?: { icon?: boolean; menu?: { icons?: boolean }; scrollbar?: Scrollbar };
};

type Host = { dispose: VoidFunction; element: HTMLElement };

type Region = Placement | 'main';

type Shown = Record<Region, Node | null>;

type Side = 'bottom' | 'left' | 'right' | 'top';


// A collapsed sibling of a maximized group keeps this much (px) to click back into.
const COLLAPSED = 80;

// How long (ms) the layout's width waits for a resize to settle before the state takes it.
const SETTLE = 100;

// Where a tab dropped on a group's edge goes: beside it along the axis, before or after it.
const EDGES = {
    bottom: ['column', 'after'],
    left: ['row', 'before'],
    right: ['row', 'after'],
    top: ['column', 'before']
} as const;

// What each layout shows, worked out once: every group, pane and region reads it again after each change, and the layout
// is a new object each time.
const views = new WeakMap<Layout, Shown>();


// The group at a tree's top corner on 'edge': the first child down each split, but a row's last toward the right.
function corner(node: Node | null, edge: Edge): Group | null {
    if (node === null || node.kind === 'group') {
        return node;
    }

    return corner((edge === 'right' && node.direction === 'row' ? node.children.at(-1) : node.children[0]) ?? null, edge);
}

// The groups of one dock or the main area, as their own tree: every split keeps its children there, resized to share what
// the dropped ones leave.
function filter(node: Node | null, keep: (group: Group) => boolean): Node | null {
    if (node === null) {
        return null;
    }

    if (node.kind === 'group') {
        return keep(node) ? node : null;
    }

    let entries = node.children.flatMap((child, i) => {
        let kept = filter(child, keep);

        return kept === null ? [] : [{ node: kept, size: node.sizes[i] ?? 0 }];
    });

    if (entries.length === 0) {
        return null;
    }

    if (entries.length === 1) {
        return entries[0].node;
    }

    let total = entries.reduce((sum, entry) => sum + entry.size, 0);

    return {
        ...node,
        children: entries.map((entry) => entry.node),
        sizes: entries.map((entry) => total > 0 ? entry.size / total : 1 / entries.length)
    };
}

function findSurface(node: Node | null, id: string) {
    return findSurfaceGroup(node, id)?.surfaces.find((surface) => surface.id === id) ?? null;
}

// Whether a row stays in a menu its launcher's search narrows: its label holds the text, in any case. A label that
// isn't text only shows while nothing is searched for.
function matches(label: unknown, query: (() => string) | undefined) {
    let text = query?.().trim().toLowerCase();

    return !text || (typeof label === 'string' && label.toLowerCase().includes(text));
}

// Every surface that should own a place on screen: the active surface of each group showing. A closed sidebar's
// groups stay mounted, so it slides out with its content in place.
function mounted(layout: Layout) {
    let ids = new Set<string>();

    for (let group of Object.values(shown(layout)).flatMap(allGroups)) {
        if (group.active !== null) {
            ids.add(group.active);
        }
    }

    return ids;
}

// Whether a menu's row shows, as its own 'hidden' has it.
function offered(item: Item) {
    let hidden = item.hidden as unknown;

    return !(typeof hidden === 'function' ? hidden() : hidden);
}

// What the layout shows: under a zoom, its groups fill the main area together, docked or not; otherwise the main
// groups, the bottom dock's below them while it is open, and each sidebar's on its edge, open or not.
function shown(layout: Layout): Shown {
    let view = views.get(layout);

    if (view) {
        return view;
    }

    let zoom = layout.zoom.at(-1);

    if (zoom) {
        let ids = new Set(zoom.groups);

        view = { bottom: null, left: null, main: filter(layout.root, (group) => ids.has(group.id)), right: null };
    }
    else {
        view = {
            bottom: layout.bottom.open ? filter(layout.root, (group) => docked(group, 'bottom')) : null,
            left: filter(layout.root, (group) => docked(group, 'left')),
            main: filter(layout.root, (group) => group.placement === undefined),
            right: filter(layout.root, (group) => docked(group, 'right'))
        };
    }

    views.set(layout, view);

    return view;
}

// The parts of the tree a layout change rebuilds: kinds, ids and order, group membership and placement.
// Sizes, the active tab and group, maximizing and the dock's size bind in place instead.
function structure(node: Node | null): unknown {
    if (node === null) {
        return null;
    }

    if (node.kind === 'group') {
        return [node.id, node.placement ?? '', node.surfaces.map((surface) => surface.id)];
    }

    return [node.id, node.direction, node.children.map(structure)];
}

// Outside every tab strip, what a dragged tab drops onto: a dock's strip along the layout's edge, or the half of a
// group toward its nearest edge, which splits the group there. A group's header outside its strip takes nothing, nor
// does a group 'allowed' turns down.
function target(workspace: HTMLElement, x: number, y: number, allowed: (group: string) => boolean) {
    let elements = document.elementsFromPoint(x, y).filter((element) => element.closest('.shell') === workspace),
        dock = elements.find((element) => element.matches('.shell-dock-target')) as HTMLElement | undefined,
        section = elements.find((element) => element.matches('.shell-group')) as HTMLElement | undefined;

    if (dock) {
        return dock;
    }

    if (
        !section ||
        !allowed(section.dataset.group ?? '') ||
        y <= (section.querySelector(':scope > .shell-header')?.getBoundingClientRect().bottom ?? -Infinity)
    ) {
        return null;
    }

    let { height, left, top, width } = section.getBoundingClientRect(),
        across = width <= 0 ? 0.5 : (x - left) / width,
        down = height <= 0 ? 0.5 : (y - top) / height,
        side = ([['left', across], ['right', 1 - across], ['top', down], ['bottom', 1 - down]] as [Side, number][])
            .reduce((nearest, candidate) => candidate[1] < nearest[1] ? candidate : nearest)[0];

    return section.querySelector<HTMLElement>(`:scope > .shell-edge--${side}`);
}

// The id of this layout's innermost group under the point, skipping groups of layouts nested inside it.
function under(workspace: HTMLElement, x: number, y: number) {
    let found = document.elementsFromPoint(x, y).find((element) => element.matches('.shell-group') && element.closest('.shell') === workspace);

    return (found as HTMLElement | undefined)?.dataset.group;
}


// The app frame: tabbed groups of surfaces in resizable splits, in a main area between a sidebar on either edge, above
// a bottom dock. Tabs drag to reorder, into another group, onto a group's edge to split beside it, or onto a strip
// along the layout's left, right or bottom edge to dock there; groups clicked or swept across with ⌘ (Ctrl elsewhere)
// held fill the main area together once it, or the sweep, is let go. A double click on a header steps back a view at
// a time, out of a maximized group and then each zoom, and maximizes its group once there is nothing left to step out
// of. An empty group offers the catalog. A surface's content is rendered once and moved, never rebuilt, so it keeps
// its state across every layout change until its tab closes.
//
// A sidebar slides in from its edge and, as its state's style has it, overlays the layout, shifts the main area aside or
// shrinks it. The state holds the layout's width, so the app picks each sidebar's style and the desktop or mobile tree
// from it; the main area's top right header shows which tree is showing. A sidebar's toggle sits in its top corner,
// and a closed sidebar's edge holds a handle to drag it out by. A sidebar holding a single unsortable surface
// is static: it shows the surface without tabs, takes no drops, and swipes closed toward its edge.
const shell = component(
    function({ actions = [], catalog, empty, held = 'move', icons = false, sidebars: options = {}, sort, state, submenus = {}, tabs = {}, ...attributes }: A) {
        let adding: Controller | undefined,
            // The add menu shows, opened from 'subject.group''s add button.
            added = reactive({ active: false }),
            apple = mac(),
            // Each group's body, which its active surface's host moves into.
            bodies = new Map<string, HTMLElement>(),
            // A tab is being dragged, which lights the docks and group halves it can drop onto.
            carrying = signal<Surface | null>(null),
            controller: Controller | undefined,
            // The bottom dock's share while its separator is dragged, until the drag writes it to the layout.
            docking = signal<number | null>(null),
            frames = { left: frame(), right: frame() },
            hosts = new Map<string, Host>(),
            // What a dragged tab does to the layout once its copy lands.
            landing: VoidFunction | null = null,
            // Where hosts wait while their surface isn't showing, inside the layout so they stay connected.
            parking: HTMLElement | undefined,
            picks = signal<string[]>([]),
            // The main area's and bottom dock's elements, beside the sidebars' frames, so rebuilding a region parks only
            // the hosts inside it.
            regions: Partial<Record<'bottom' | 'main', HTMLElement>> = {},
            size = reactive({ height: 0 }),
            // The pending write of a resized width, until the resize settles.
            settling: ReturnType<typeof setTimeout> | undefined,
            // Each tab strip's group, so a tab sorted into a strip moves into its group.
            strips = new WeakMap<ReactiveArray<Surface>, string>(),
            subject = reactive({ group: '', surface: '' }),
            unobserve: VoidFunction | undefined,
            workspace: HTMLElement | undefined;

        let edges: Sidebars = {
            carrying: () => read(carrying) !== null,
            frames,
            id: `shell-${crypto.randomUUID().slice(0, 8)}`,
            options,
            stationary: (edge) => state.layout[edge].frame !== DOCK || stationary(state.layout.root, edge),
            state
        };

        // A dragged tab changes the layout once its copy has landed, so the strips it moved through stay until then.
        function drop(surface: Surface, element: HTMLElement) {
            let placement = element.dataset.placement as Placement | undefined;

            if (placement) {
                state.dock(surface.id, placement);
                return;
            }

            let group = element.closest<HTMLElement>('.shell-group')?.dataset.group,
                [direction, side] = EDGES[element.dataset.side as Side];

            if (group) {
                state.split(surface.id, group, direction, side);
            }
        }

        // Whether the surface may move into the group, as the state's sharing allows.
        function shares(surface: Surface, group: string) {
            let found = findGroup(state.layout.root, group);

            return found !== null && state.shares(surface.id, found.placement);
        }

        // Whether adding the kind to the group has nothing to offer: the group already holds it, where adding would only
        // reselect its tab, or, as 'held' has it, any other group does, or one in another area, which adding would only
        // take it from or reveal it in. A kind that opens a new surface on every add never is.
        function holds(group: string | undefined, kind: string) {
            if (group === undefined || catalog[kind]?.multiple) {
                return false;
            }

            let root = state.layout.root,
                target = findGroup(root, group);

            if (!target) {
                return false;
            }

            let area = (entry: Group) => entry.placement === 'left' || entry.placement === 'right' ? entry.placement : 'main',
                here = area(target);

            return allGroups(root).some((entry) =>
                (entry.id === target.id || held === 'hide' || (held === 'move' && area(entry) !== here)) &&
                entry.surfaces.some((surface) => surface.kind === kind)
            );
        }

        // The add menu's rows for 'kinds', the kinds naming a submenu gathered under one row where the first of them
        // sits; a submenu hides once every kind in it does. A launcher's 'query' leaves out the rows it doesn't match.
        function offer(kinds: [string, Kind][], group: () => string | undefined, query?: () => string) {
            let gathered = new Map<string, { hidden: (() => boolean)[]; items: Item[] }>(),
                rows: Item[] = [];

            for (let i = 0, n = kinds.length; i < n; i++) {
                let [kind, entry] = kinds[i],
                    hidden = () => holds(group(), kind) || !matches(label, query),
                    label = typeof entry.title === 'function' ? entry.title({ id: '', kind }) : entry.title,
                    row: Item = {
                        ...(entry.icon ? { icon: () => icon({ 'aria-hidden': 'true' }, entry.icon!) } : {}),
                        hidden,
                        label,
                        onselect: () => context.add(kind, group())
                    };

                if (!entry.submenu) {
                    rows.push(row);
                    continue;
                }

                let submenu = gathered.get(entry.submenu);

                if (!submenu) {
                    let created = { hidden: [] as (() => boolean)[], items: [] as Item[] },
                        options = submenus[entry.submenu];

                    if (!options) {
                        throw new Error(`Shell: submenu '${entry.submenu}' is undefined`);
                    }

                    gathered.set(entry.submenu, created);
                    rows.push({
                        ...(options.icon ? { icon: () => icon({ 'aria-hidden': 'true' }, options.icon!) } : {}),
                        hidden: () => created.hidden.every((hidden) => hidden()),
                        items: created.items,
                        label: options.label
                    });
                    submenu = created;
                }

                submenu.hidden.push(hidden);
                submenu.items.push(row);
            }

            return rows;
        }

        // Every add menu's rows for the group: the kinds, then the actions, unless 'sort' orders them. A launcher's
        // 'query' narrows them to the rows it matches, the dividers going while it holds text, and closes them with a
        // line saying so once it matches none.
        function rows(group: () => string | undefined, query?: () => string) {
            let list = [
                    ...offer(context.addable, group, query),
                    ...(query ? actions.map((item) => ({ ...item, hidden: () => !offered(item) || !(item.divider ? matches('', query) : matches(item.label, query)) })) : actions)
                ];

            if (sort) {
                list = list.filter((item): item is Row => !item.divider).sort(sort);
            }

            if (query) {
                let found = list;

                list = [...found, { hidden: () => found.some((item) => !item.divider && offered(item)), label: 'No panels match', text: true }];
            }

            return list;
        }

        let context: Context = {
            actions,
            add(kind: string, group?: string) {
                let entry = catalog[kind];

                if (!entry) {
                    return;
                }

                let id = kind;

                if (!entry.multiple && held === 'show') {
                    let open = allGroups(state.layout.root).flatMap((group) => group.surfaces).find((surface) => surface.kind === kind);

                    if (open) {
                        state.open(open);
                        return;
                    }
                }

                if (entry.multiple) {
                    let taken = new Set(allGroups(state.layout.root).flatMap((group) => group.surfaces.map((surface) => surface.id))),
                        n = 1;

                    while (taken.has(id = `${kind}-${n}`)) {
                        n++;
                    }
                }

                // Added from a group's own strip or launcher, the group is already on screen.
                state.open({ id, kind }, group, group === undefined);
            },
            addable: Object.entries(catalog).filter(([, entry]) => entry.addable !== false),
            adding: (group: string) => added.active && subject.group === group,
            body: (group: string) => {
                let body: HTMLElement | undefined,
                    unfit: VoidFunction | undefined;

                return {
                    onconnect: (element: HTMLElement) => {
                        let active = findGroup(state.layout.root, group)?.active;

                        body = element;
                        bodies.set(group, element);
                        unfit?.();
                        unfit = fit(element, group, state);

                        if (active) {
                            ensure(active);
                            attach(active, element);
                        }
                    },
                    ondisconnect: () => {
                        if (body && !body.isConnected) {
                            unfit?.();
                            unfit = undefined;
                        }

                        if (body && bodies.get(group) === body && !body.isConnected) {
                            bodies.delete(group);
                        }
                    }
                };
            },
            catalog,
            choose(e: MouseEvent, group: string) {
                if (!adding) {
                    return;
                }

                subject.group = group;
                flush();
                adding.open(e.currentTarget as HTMLElement);
            },
            corner: (group: string) => corner(shown(state.layout).main, 'right')?.id === group,
            empty,
            held: (e: MouseEvent) => apple ? e.metaKey : e.ctrlKey,
            highlight: attributes[SHELL_HIGHLIGHT],
            icon: tabs.icon === true,
            icons,
            items: (group?: string, query?: () => string) => rows(() => group, query),
            // The toggles cover the top corners: each sidebar's corner group clears its toggle, and the main area's
            // while that sidebar is closed. A sidebar without a toggle has nothing to clear.
            inset(group: string, edge: Edge) {
                if (options[edge]?.toggle === false) {
                    return false;
                }

                let layout = state.layout,
                    trees = shown(layout);

                return trees[edge] !== null && (group === corner(trees[edge], edge)?.id || (group === corner(trees.main, edge)?.id && !layout[edge].open));
            },
            menu(e: MouseEvent, group: string, surface: string) {
                if (!controller) {
                    return;
                }

                e.preventDefault();
                subject.group = group;
                subject.surface = surface;
                flush();
                controller.open(e.button === 2 ? { x: e.clientX, y: e.clientY } : undefined);
            },
            offering: (group: string) => actions.length > 0 || context.addable.some(([kind]) => !holds(group, kind)),
            pick(group: string) {
                let current = read(picks);

                write(picks, current.includes(group) ? current.filter((id) => id !== group) : [...current, group]);
            },
            picked: (group: string) => read(picks).includes(group),
            scrollbar: { hidden: true, ...tabs.scrollbar, horizontal: true },
            search: attributes[SHELL_SEARCH],
            sorting(strip: ReactiveArray<Surface>, group: string) {
                strips.set(strip, group);

                return {
                    accepts: (surface) => shares(surface, strips.get(strip) ?? ''),
                    disabled: (surface) => surface.sortable === false,
                    group: edges.id,
                    onland: () => {
                        let land = landing;

                        landing = null;
                        write(carrying, null);
                        land?.();
                    },
                    onlift: (surface) => write(carrying, surface),
                    onsort: (surface, _, to, __, target) => {
                        let group = strips.get(target);

                        landing = group ? () => state.move(surface.id, group, to) : null;
                    },
                    outside: {
                        // The strip lets the tab go as it is dropped, before the layout takes it. A drop the layout
                        // turns down, such as a group's only tab onto its own edge, changes nothing, so the group isn't
                        // rebuilt; the tab goes back where it was in its strip.
                        ondrop: (surface, element, from, source) => {
                            landing = () => {
                                drop(surface, element);

                                if (findSurfaceGroup(state.layout.root, surface.id)?.id === strips.get(source)) {
                                    source.splice(from, 0, surface);
                                }
                            };
                        },
                        over: (surface, x, y) => workspace ? target(workspace, x, y, (group) => shares(surface, group)) : null
                    }
                };
            },
            state,
            // Held down with the modifier, a press sweeps: every group the pointer crosses into is picked, and letting go
            // after leaving the first zooms to every pick at once. A press that stays in its group is a click, which
            // picks or unpicks it instead. Nothing it passes over is selected: the selection is refused as it starts,
            // since a rule over the whole page would restyle every element as the sweep begins and ends.
            sweep(e: PointerEvent, group: string) {
                let swept = [group];

                function end(event: PointerEvent) {
                    window.removeEventListener('pointercancel', end);
                    window.removeEventListener('pointermove', move);
                    window.removeEventListener('pointerup', end);
                    window.removeEventListener('selectstart', still);

                    if (swept.length < 2) {
                        return;
                    }

                    // The click the release ends with lands on whatever holds both groups; it picks nothing.
                    let swallow = (click: MouseEvent) => {
                        click.preventDefault();
                        click.stopPropagation();
                    };

                    window.addEventListener('click', swallow, { capture: true, once: true });
                    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }));

                    if (event.type === 'pointerup') {
                        let chosen = read(picks);

                        write(picks, []);
                        state.zoom(chosen);
                    }
                }

                function move(event: PointerEvent) {
                    let id = workspace && under(workspace, event.clientX, event.clientY);

                    if (!id || swept.includes(id)) {
                        return;
                    }

                    swept.push(id);
                    write(picks, [...new Set([...read(picks), ...swept])]);
                }

                function still(event: Event) {
                    event.preventDefault();
                }

                if (e.button !== 0) {
                    return;
                }

                window.addEventListener('pointercancel', end);
                window.addEventListener('pointermove', move);
                window.addEventListener('pointerup', end);
                window.addEventListener('selectstart', still);
            }
        };

        function attach(surface: string, body: HTMLElement) {
            let host = hosts.get(surface);

            if (!host) {
                return;
            }

            // A body connects before the rebuilt tree is in the document; the host waits so it is moved, not removed.
            if (!body.isConnected) {
                queueMicrotask(() => body.isConnected && attach(surface, body));
                return;
            }

            move(host.element, body);
        }

        function ensure(surface: string) {
            if (hosts.has(surface)) {
                return;
            }

            let found = findSurface(state.layout.root, surface),
                kind = found && catalog[found.kind];

            if (!found || !kind) {
                return;
            }

            let element = document.createElement('div'),
                entry = found,
                // Owned by no effect: the host outlives whichever layout pass created it.
                release = untrack(() => root(() => render(element, { class: 'shell-host', 'data-surface': surface }, () => kind.render(entry))));

            hosts.set(surface, { dispose: release, element });
        }

        // Moving a connected node keeps its focus, scroll and frames; appending would reload an iframe.
        function move(element: HTMLElement, target: HTMLElement) {
            if (element.parentElement === target) {
                return;
            }

            if ('moveBefore' in target && element.isConnected && target.isConnected) {
                (target as HTMLElement & { moveBefore: (node: ChildNode, child: null) => void }).moveBefore(element, null);
                return;
            }

            let focused = document.activeElement;

            target.append(element);

            if (focused instanceof HTMLElement && element.contains(focused)) {
                focused.focus({ preventScroll: true });
            }
        }

        function node(current: Node, attributes: Attributes = {}): Renderable<unknown> {
            if (current.kind === 'group') {
                let id = current.id;

                return group(context, () => {
                    let layout = state.layout;

                    return { group: findGroup(layout.root, id) ?? current, layout };
                }, attributes);
            }

            return split(current, attributes);
        }

        // A sidebar makes room while it is open and has groups to show, outside a zoom.
        function open(edge: Edge) {
            let layout = state.layout;

            return layout.zoom.length === 0 && layout[edge].open && allGroups(layout.root).some((group) => docked(group, edge));
        }

        // Every host, or those inside 'within', waits in the parking while what held it is rebuilt.
        function park(within?: HTMLElement) {
            if (!parking) {
                return;
            }

            for (let host of hosts.values()) {
                if (!within || within.contains(host.element)) {
                    move(host.element, parking);
                }
            }
        }

        // One region's groups, rebuilt only when its own structure changes, so opening a tab in the main area leaves
        // the sidebars' content where it is.
        function region(name: Region) {
            let last = '';

            return subtree(
                () => {
                    let key = JSON.stringify(structure(shown(state.layout)[name]));

                    let holder = name === 'left' || name === 'right' ? frames[name].sidebar : regions[name];

                    if (key !== last && last !== '' && holder) {
                        park(holder);
                    }

                    last = key;

                    return key;
                },
                () => {
                    let tree = shown(state.layout)[name];

                    if (name !== 'main') {
                        return tree ? node(tree) : '';
                    }

                    return tree ? node(tree) : launcher(context);
                }
            );
        }

        // 'attributes' are the parent split's, when this split is one of its panes.
        function split(current: Split, attributes: Attributes) {
            let axis = current.direction === 'row' ? 'x' as const : 'y' as const,
                box = reactive({ length: 0 }),
                // The sizes a separator's drag shows, until it ends and writes them to the layout.
                held = signal<number[] | null>(null),
                host: HTMLElement | null = null,
                unobserve: VoidFunction | undefined;

            // The share the panes either side of a separator can't be dragged below: the larger of their minimum
            // widths as a share of the split, which CSS holds them to as well.
            function floor(index: number, length: number) {
                let minimum = MIN_FRACTION;

                if (axis !== 'x' || host === null || length <= 0) {
                    return minimum;
                }

                let panes = host.querySelectorAll<HTMLElement>(':scope > .shell-pane');

                for (let i = index, n = Math.min(index + 2, panes.length); i < n; i++) {
                    minimum = Math.max(minimum, (parseFloat(getComputedStyle(panes[i]).minWidth) || 0) / length);
                }

                return minimum;
            }

            // As shown: a zoom shows a split with only some of its children, sharing the space between them.
            function sizes() {
                for (let tree of Object.values(shown(state.layout))) {
                    let found = findSplit(tree, current.id);

                    if (found) {
                        return found.sizes;
                    }
                }

                return current.sizes;
            }

            return html`
                <div
                    class='shell-split shell-split--${current.direction}'
                    ${attributes}
                    ${{
                        onconnect: (element: HTMLElement) => {
                            host = element;
                            unobserve = observe(element, ([entry]) => {
                                box.length = axis === 'x' ? entry.contentRect.width : entry.contentRect.height;
                            });
                        },
                        ondisconnect: () => {
                            host = null;
                            unobserve?.();
                        }
                    }}
                >
                    ${current.children.map((child, index) => html`
                        ${node(child, {
                            class: 'shell-pane',
                            // The count is set on each pane rather than the split, so a split that is itself a pane
                            // keeps its parent's.
                            style: () => {
                                let maximized = state.layout.maximized,
                                    panes = `--panes: ${current.children.length};`;

                                if (maximized === null || !contains(current, maximized)) {
                                    // Shrinkable, so the others give way to a pane held at its minimum width.
                                    return `${panes} flex: 0 1 ${((read(held) ?? sizes())[index] ?? 0) * 100}%;`;
                                }

                                return contains(current.children[index], maximized)
                                    ? `${panes} flex: 0 0 calc(100% - ${(current.children.length - 1) * COLLAPSED}px); --min-width: 0px;`
                                    : `${panes} flex: 0 0 ${COLLAPSED}px; --min-width: 0px;`;
                            }
                        })}
                        ${index < current.children.length - 1 && separator(axis, () => {
                            let from = sizes(),
                                length = box.length,
                                minimum = floor(index, length);

                            return (delta, done) => {
                                let next = resized(from, index, delta, length, minimum);

                                if (done) {
                                    state.resize(current.id, next, current.children.map((child) => child.id));
                                }

                                write(held, done ? null : next);
                            };
                        })}
                    `)}
                </div>
            `;
        }

        // Hiding a surface or picking another tab keeps its host parked; only closing it releases its content.
        function sync(layout: Layout, attaching: boolean) {
            let shown = mounted(layout);

            for (let [surface, host] of hosts) {
                if (findSurface(layout.root, surface)) {
                    if (!shown.has(surface) && parking) {
                        move(host.element, parking);
                    }

                    continue;
                }

                host.dispose();
                host.element.remove();
                hosts.delete(surface);
            }

            for (let surface of shown) {
                ensure(surface);

                let body = attaching && bodies.get(findSurfaceGroup(layout.root, surface)?.id ?? '');

                if (body) {
                    attach(surface, body);
                }
            }
        }

        // Strips along the layout's edges a dragged tab docks onto; a static sidebar has none, and a dock the tab's area
        // doesn't share with stays hidden while it is carried.
        function targets() {
            return (['bottom', 'left', 'right'] as const)
                .filter((placement) => placement === 'bottom' || !stationary(state.layout.root, placement))
                .map((placement) => html`
                    <div
                        aria-hidden='true'
                        class='shell-dock-target shell-dock-target--${placement}'
                        data-placement='${placement}'
                        ${{
                            hidden: () => {
                                let surface = read(carrying);

                                return surface !== null && !state.shares(surface.id, placement);
                            }
                        }}
                    ></div>
                `);
        }

        // Rebuilt when a region appears or goes, the bottom dock opens or closes or the zoom changes; each region
        // rebuilds its own groups. A sidebar named in 'sidebars' shows even without groups, so it can always be opened.
        function tree(): Renderable<unknown> {
            let trees = shown(state.layout),
                main = html`
                    <div
                        class='shell-main'
                        ${{
                            onconnect: (element: HTMLElement) => {
                                regions.main = element;
                            }
                        }}
                    >
                        ${region('main')}
                    </div>
                `;

            // Without the bottom dock, the main area stands in the frame itself.
            return html`
                <div class='shell-frame'>
                    ${(['left', 'right'] as const).map((edge) => (trees[edge] || options[edge]) && html`
                        ${sidebar(edges, edge, region(edge))}
                        ${options[edge]?.grip !== false && grip(edges, edge)}
                        ${options[edge]?.resizable && resizer(edges, edge)}
                        ${options[edge]?.toggle !== false && toggle(edges, edge, attributes[SHELL_TOGGLE])}
                    `)}
                    ${trees.bottom ? html`
                        <div class='shell-center'>
                            ${main}
                            ${separator(
                                'y',
                                () => {
                                    let share = bounded(state.layout.bottom.size),
                                        length = size.height;

                                    return (delta, done) => {
                                        let next = resized([1 - share, share], 0, delta, length, MIN_FRACTION)[1];

                                        if (done) {
                                            state.resizeDock('bottom', next);
                                        }

                                        write(docking, done ? null : next);
                                    };
                                },
                                { hidden: () => state.layout.bottom.maximized }
                            )}
                            <div
                                class='shell-dock'
                                ${{
                                    class: () => state.layout.bottom.maximized && 'shell-dock--maximized',
                                    onconnect: (element: HTMLElement) => {
                                        regions.bottom = element;
                                    },
                                    style: () => `flex: 0 0 ${bounded(read(docking) ?? state.layout.bottom.size) * 100}%;`
                                }}
                            >
                                ${region('bottom')}
                            </div>
                        </div>
                    ` : main}
                </div>
                ${targets()}
            `;
        }

        // Each kind's own rows, then the layout's close rows, which a kind with 'defaults: false' leaves out. With
        // 'tabs.menu.icons' each close row leads with its icon.
        let glyph = (svg: string): Pick<Row, 'icon'> => tabs.menu?.icons ? { icon: () => icon({ 'aria-hidden': 'true' }, svg) } : {},
            kind = () => findSurface(state.layout.root, subject.surface)?.kind ?? '',
            own = () => catalog[kind()]?.defaults === false,
            items: Item[] = [
                ...Object.entries(catalog).flatMap(([name, entry]) => (entry.menu?.(() => ({ group: subject.group, surface: subject.surface })) ?? []).map((item) => ({
                    ...item,
                    hidden: () => kind() !== name || (typeof item.hidden === 'function' ? !!item.hidden() : !!item.hidden)
                }))),
                { ...glyph(close), hidden: own, label: 'Close', onselect: () => void state.close(subject.surface) },
                {
                    ...glyph(closeOthers),
                    hidden: () => own() || (findGroup(state.layout.root, subject.group)?.surfaces.length ?? 0) <= 1,
                    label: 'Close Others',
                    onselect: () => void state.closeOthers(subject.group, subject.surface)
                },
                {
                    ...glyph(closeRight),
                    hidden: () => {
                        let surfaces = findGroup(state.layout.root, subject.group)?.surfaces ?? [];

                        return own() || surfaces.findIndex((surface) => surface.id === subject.surface) >= surfaces.length - 1;
                    },
                    label: 'Close to the Right',
                    onselect: () => void state.closeRight(subject.group, subject.surface)
                },
                { ...glyph(closeAll), hidden: own, label: 'Close All', onselect: () => void state.closeGroup(subject.group) }
            ],
            last = '';

        onCleanup(() => {
            for (let host of hosts.values()) {
                host.dispose();
            }

            bodies.clear();
            hosts.clear();
        });

        return html`
            <div
                class='shell'
                ${attributes}
                ${{
                    class: [
                        () => read(carrying) !== null && 'shell--dragging',
                        () => (frames.left.dragging || frames.right.dragging) && 'shell--sliding',
                        () => open('left') && 'shell--left-open',
                        () => `shell--left-${state.layout.left.style}`,
                        () => open('right') && 'shell--right-open',
                        () => `shell--right-${state.layout.right.style}`
                    ],
                    // Measured at once, so the app picks its styles before the first paint; a resize then writes the
                    // width once it settles. A shell not yet in the document measures 0 and waits for the observer.
                    onconnect: (element: HTMLElement) => {
                        workspace = element;
                        queueMicrotask(() => {
                            let width = element.getBoundingClientRect().width;

                            if (width > 0) {
                                state[MEASURE](width);
                            }
                        });
                        unobserve = observe(element, ([entry]) => {
                            let width = entry.contentRect.width;

                            size.height = entry.contentRect.height;
                            clearTimeout(settling);
                            settling = setTimeout(() => state[MEASURE](width), SETTLE);
                        });
                    },
                    ondisconnect: () => {
                        clearTimeout(settling);
                        unobserve?.();
                    },
                    onwindowblur: () => write(picks, []),
                    onwindowkeydown: (e: KeyboardEvent) => {
                        if (e.key === 'Escape' && read(picks).length) {
                            e.preventDefault();
                            write(picks, []);
                        }
                    },
                    onwindowkeyup: (e: KeyboardEvent) => {
                        let chosen = read(picks);

                        if (e.key !== (apple ? 'Meta' : 'Control') || chosen.length === 0) {
                            return;
                        }

                        write(picks, []);
                        state.zoom(chosen);
                    },
                    style: () => {
                        let { left, right } = state.layout,
                            sizes = { left: frames.left.size ?? left.size, right: frames.right.size ?? right.size };

                        return {
                            '--left': frames.left.space,
                            '--left-size': sizes.left === null ? undefined : `${sizes.left}px`,
                            '--right': frames.right.space,
                            '--right-size': sizes.right === null ? undefined : `${sizes.right}px`
                        };
                    }
                }}
            >
                <div
                    class='shell-parking'
                    hidden
                    ${{
                        onconnect: (element: HTMLElement) => {
                            parking = element;
                        }
                    }}
                ></div>
                ${subtree(
                    () => {
                        let layout = state.layout,
                            trees = shown(layout),
                            key = JSON.stringify([layout.bottom.open, layout.zoom.at(-1)?.groups ?? null, ...Object.values(trees).map((tree) => tree !== null)]),
                            changed = key !== last;

                        if (changed) {
                            park();
                        }

                        sync(layout, !changed);
                        last = key;

                        return key;
                    },
                    tree
                )}
                ${tooltip.context(
                    {
                        class: 'shell-menu',
                        controller: (value: Controller) => {
                            adding = value;
                        },
                        items: rows(() => subject.group),
                        state: added,
                        [tooltip.context.panel]: { 'aria-label': 'Add panel' }
                    },
                    ''
                )}
                ${tooltip.context(
                    {
                        class: 'shell-menu',
                        controller: (value: Controller) => {
                            controller = value;
                        },
                        items,
                        [tooltip.context.panel]: { 'aria-label': 'Tab actions' }
                    },
                    ''
                )}
            </div>
        `;
    },
    { highlight: SHELL_HIGHLIGHT, search: SHELL_SEARCH, toggle: SHELL_TOGGLE }
);


const layout: typeof shell & { state: typeof state } = Object.assign(shell, { state });


export default layout;
export type { Catalog, Docks, Item, Kind, Layout, Mobile, Mode, Node, Placement, Saved, Sharing, Store, Style, Surface, View };
