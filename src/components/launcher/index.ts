import { computed, effect, flush, onCleanup, reactive, ReactiveArray, read, signal, write } from '@esportsplus/reactivity';
import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import icon from '~/components/icon';
import overlay from '~/components/overlay';
import { presence } from '~/components/overlay/popup';
import searchbox from '~/components/search';
import sortable, { within, type SortableOptions } from '~/components/sortable';
import { lift as float, morph, position, type Axis } from '~/components/tooltip/utilities';
import scrollbar from '~/modifiers/scrollbar';
import { observer } from '~/shared/resize';
import arrowSvg from '@esportsplus/ui/svg/arrow.svg';
import enter from '@esportsplus/ui/svg/enter.svg';
import '~/components/button/scss/index.scss';
import '~/components/tooltip/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


type A<T extends Item> = Attributes & {
    [LAUNCHER_TRIGGER]?: Attributes & { onclick?: never };
    // Lays the items out by label, under '#' and A to Z headings, with a rail of those letters beside them: pointing
    // along it scrolls to each letter's items, and leaving it leaves the panel where it got to. Only the layout is
    // sorted; 'items' keeps its own order.
    alphabetical?: boolean;
    // What the panel grows out of and is placed against; the trigger when omitted.
    anchor?: () => HTMLElement | undefined;
    axis?: Axis;
    // The control a tile holds, pressed to launch the item. The tile closes the panel once it is pressed.
    control: (item: T) => Renderable<unknown>;
    // Renders the copy that follows the pointer; the tile with its control when omitted.
    drag?: (item: T) => Renderable<unknown>;
    // The sortable group the tiles trade under: any list sharing it takes tiles dragged out of the panel and gives
    // them back, and a press in one leaves the panel open.
    group?: string;
    items: T[] | ReactiveArray<T>;
    label?: string;
    onland?: SortableOptions<T>['onland'];
    onlift?: SortableOptions<T>['onlift'];
    onsort?: SortableOptions<T>['onsort'];
    search?: boolean;
    // Whether tiles drag to reorder, and out to the group's other lists.
    sortable?: boolean;
    state?: { active: boolean };
};

type Item = { label?: Label };

// Placed by the page, so with nothing to grow out of.
type Inline<T extends Item> = A<T> & { anchor?: never; axis?: never };

type Label = string | (() => string);

type Launcher = {
    <T extends Item>(attributes: A<T>, trigger: Renderable<unknown>): Renderable<unknown>;
    inline: <T extends Item>(attributes: Inline<T>, trigger: Renderable<unknown>) => Parts;
    returns: typeof returns;
    trigger: typeof LAUNCHER_TRIGGER;
};

type Parts = { panel: Renderable<unknown>; trigger: Renderable<unknown> };

// A launcher sharing a sortable group, for the group's other lists to give items back to.
type Home = {
    entries: ReactiveArray<Item>;
    onsort?: SortableOptions<Item>['onsort'];
    trigger: () => HTMLElement | undefined;
};


// How long pointing at a letter takes to scroll there, ms: short enough to keep up with a sweep down the rail, which
// retargets it on every letter.
const GLIDE = 150;

const LAUNCHER_TRIGGER = Symbol.for('@esportsplus/ui/launcher.trigger');

// The headings and the rail, '#' taking every label that starts with anything but a letter.
const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];


// Every connected launcher by its sortable group, in the order they connected.
let homes = new Map<string, Set<Home>>(),
    uid = 0;


// Each item's letter and its place among them all, sorted by letter and then by label.
function alphabetize(items: ReactiveArray<Item>) {
    let places = new Map<Item, { letter: number, rank: number }>(),
        sorted: { item: Item, label: string, letter: number }[] = [];

    items.$length;

    for (let i = 0, n = items.length; i < n; i++) {
        let label = text(items[i].label);

        sorted.push({ item: items[i], label, letter: initial(label) });
    }

    sorted.sort((a, b) => a.letter - b.letter || a.label.localeCompare(b.label));

    for (let i = 0, n = sorted.length; i < n; i++) {
        places.set(sorted[i].item, { letter: sorted[i].letter, rank: i });
    }

    return places;
}

function hint(keys: Renderable<unknown>[], label: string) {
    return html`
        <span class='launcher-footer-hint'>
            <span aria-hidden='true' class='launcher-keys --surface'>
                ${keys.map((key) => html`<kbd class='button --surface button--kbd'>${key}</kbd>`)}
            </span>
            ${label}
        </span>
    `;
}

// The letter a label files under, accents aside: 'Éclair' under E, '1Password' under '#'.
function initial(label: string) {
    let letter = LETTERS.indexOf(label.normalize('NFD').charAt(0).toUpperCase());

    return letter === -1 ? 0 : letter;
}

// Clicks anywhere in the panel keep focus where the keys go, so typing and the arrow keys carry on after a stray click.
function keep(e: MouseEvent) {
    if (!(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
    }
}

// Puts an item back at the end of a launcher's items, telling it as a sort from the list it left.
function receive(home: Home, item: Item, from: number, source: ReactiveArray<Item>) {
    home.entries.push(item);
    home.onsort?.(item, from, home.entries.length - 1, source, home.entries);
}

// A click on a tile around its control, its label or padding, presses the control. A drag's closing click never
// reaches here, since the drag swallows it.
function relay(e: MouseEvent) {
    if ((e.target as Element).closest('button, input, [contenteditable]')) {
        return;
    }

    (e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(':scope > button')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: e.detail, view: window }));
}

function sprite(href: string, name = '') {
    return icon({ 'aria-hidden': 'true', class: name }, href);
}

function text(label: Label | undefined) {
    return typeof label === 'function' ? label() : label ?? '';
}


// A trigger opening a panel of tiles, laid out as the command palette is: the search and the tiles in an inset card,
// and the keys that drive them on the frame around it. Lifted, the panel covers its anchor and grows out of it, and
// the trigger holds it. Inline, the panel unfolds in the page wherever it is placed, apart from the trigger, and the
// page scrolls it.
function build({
    [LAUNCHER_TRIGGER]: triggered,
    alphabetical = false,
    anchor,
    axis,
    control,
    drag,
    group,
    items,
    label = 'Apps',
    onland,
    onlift,
    onsort,
    search = true,
    sortable: sorting = true,
    state = reactive({ active: false }),
    ...attributes
}: A<Item>, content: Renderable<unknown>, inline: boolean): Parts {
    // 'cancel' stops an open still seeding the panel's shape from the anchor's box. 'carrying' closes the panel onto its
    // anchor while a tile dragged out of it is carried, so whatever is under it can take the tile. 'extent' is the
    // anchor's size, which the panel is never smaller than across it.
    let cancel: VoidFunction | undefined,
        carrying = reactive({ active: false }),
        cells: HTMLElement | undefined,
        entries = items instanceof ReactiveArray ? items : new ReactiveArray(items),
        extent = reactive({ height: 0, width: 0 }),
        field: HTMLInputElement | undefined,
        frame = 0,
        following: VoidFunction | undefined,
        headings: HTMLElement[] = [],
        id = `launcher-${++uid}`,
        // Where the search's magnifier starts, from the tiles' edge, which an alphabetical panel lines up with.
        inset = reactive({ value: '' }),
        // The search, and the tile the keys rest on among those it shows: none (-1) until an arrow picks one.
        launch = reactive({ index: -1, query: '' }),
        // The panel is rendered from its open until its close has played out.
        mounted = presence(),
        panel: HTMLElement | undefined,
        // The rail's letter under the pointer, none (-1) once it leaves.
        pointed = signal(-1),
        popup = !inline && overlay.popup({
            contains: (root, node) => !!node && (root.contains(node) || (!!group && within(group, node))),
            ondismiss: () => {
                cancel?.();
                cancel = undefined;
                mounted.preparing = false;
            },
            onclosed: () => {
                following?.();
                following = undefined;
            },
            // Opened through 'state' alone, the panel is lifted and placed as it shows, without growing out of the anchor.
            onopen: () => {
                if (!following) {
                    place();
                }
            },
            pending: () => !!cancel,
            popover: true,
            presence: mounted,
            state,
            target: () => panel
        }),
        // The frame of a glide to a letter.
        scrolling = 0,
        // Each tile's element, for the keys to find the one above or below it.
        tiles = new WeakMap<Item, HTMLElement>(),
        trigger: HTMLElement | undefined,
        alphabet = alphabetical ? computed(() => alphabetize(entries)) : undefined,
        // The letters any tile shows under, after the search.
        filled = alphabet && computed(() => {
            let letters = new Set<number>(),
                list = shown(),
                places = read(alphabet);

            for (let i = 0, n = list.length; i < n; i++) {
                letters.add(places.get(list[i])!.letter);
            }

            return letters;
        });

    // The tile in the next row up or down whose middle is nearest across. Rows are read from the layout, since an
    // alphabetical panel's headings break them wherever the letter changes. Where there is none, the keys stay put.
    function across(list: Item[], from: number, row: -1 | 1) {
        let origin = tiles.get(list[from])?.getBoundingClientRect();

        if (!origin) {
            return from;
        }

        let best = from,
            distance = Infinity,
            middle = origin.left + origin.width / 2,
            nearest = Infinity,
            rects: (DOMRect | undefined)[] = [];

        for (let i = 0, n = list.length; i < n; i++) {
            let rect = rects[i] = tiles.get(list[i])?.getBoundingClientRect(),
                offset = rect ? (rect.top - origin.top) * row : 0;

            // A row away, not the same row drawn a pixel off.
            if (offset > 1) {
                nearest = Math.min(nearest, offset);
            }
        }

        for (let i = 0, n = list.length; i < n; i++) {
            let rect = rects[i];

            if (!rect || Math.abs((rect.top - origin.top) * row - nearest) > 1) {
                continue;
            }

            let gap = Math.abs(rect.left + rect.width / 2 - middle);

            if (gap < distance) {
                best = i;
                distance = gap;
            }
        }

        return best;
    }

    // Lines an alphabetical panel's headings and first column of tiles up with the search's magnifier, which the search
    // places once it has measured itself. Skipped while the panel is out of the layout.
    function align() {
        let glass = field?.parentElement?.querySelector('.group-item--overlay.icon');

        if (!alphabet || !cells?.offsetWidth || !glass || !panel) {
            return;
        }

        inset.value = `${glass.getBoundingClientRect().left - cells.getBoundingClientRect().left}px`;

        // Written synchronously, so the open measures the updated layout.
        flush();
    }

    // The rail letters 'distance' either side of the pointed one mark themselves, so neither a ':has()' nor a run of
    // sibling combinators has to find them.
    function beside(index: number, distance: number) {
        return () => {
            let after = signal.selector(pointed, index - distance),
                before = signal.selector(pointed, index + distance);

            return (after || before) && `launcher-rail-letter--${distance === 1 ? 'near' : 'far'}`;
        };
    }

    // Scrolls the panel to a letter's heading, or with nothing under it, to the nearest letter after it that has
    // anything (before it, past the last). Eased, and retargeted from wherever a glide already under way has got to.
    function glide(letter: number, letters: Set<number>) {
        let target = -1;

        for (let i = letter, n = LETTERS.length; i < n && target === -1; i++) {
            if (letters.has(i)) {
                target = i;
            }
        }

        for (let i = letter - 1; i >= 0 && target === -1; i--) {
            if (letters.has(i)) {
                target = i;
            }
        }

        let heading = headings[target],
            view = cells?.parentElement;

        if (!cells || !heading || !view) {
            return;
        }

        // The heading where the first one rests, at the top of the grid's padding.
        let duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : GLIDE,
            from = view.scrollTop,
            start = performance.now(),
            to = Math.max(0, Math.min(
                heading.getBoundingClientRect().top - view.getBoundingClientRect().top + from - (parseFloat(getComputedStyle(cells).paddingTop) || 0),
                view.scrollHeight - view.clientHeight
            ));

        let tick = (now: number) => {
            let progress = duration ? Math.min((now - start) / duration, 1) : 1;

            view.scrollTop = from + (to - from) * (1 - (1 - progress) ** 3);

            if (progress < 1) {
                scrolling = requestAnimationFrame(tick);
            }
        };

        cancelAnimationFrame(scrolling);
        tick(start);
    }

    // Inline, nothing outside the panel closes it, so Escape does, handing the keys back to the trigger.
    function escape(e: KeyboardEvent) {
        if (e.key !== 'Escape' || e.defaultPrevented) {
            return;
        }

        e.preventDefault();
        state.active = false;
        trigger?.focus({ preventScroll: true });
    }

    function matches(item: Item) {
        let query = launch.query.trim().toLowerCase();

        return !query || text(item.label).toLowerCase().includes(query);
    }

    // The first arrow picks the first tile, later ones step through the shown tiles as the grid lays them out; Enter
    // presses the one they rest on, or the first shown before any is picked.
    function navigate(e: KeyboardEvent) {
        if (e.isComposing) {
            return;
        }

        let list = shown(),
            row = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, -1 | 1>)[e.key],
            step = ({ ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key];

        if (row || step) {
            e.preventDefault();

            if (list.length) {
                launch.index = launch.index < 0
                    ? 0
                    : row ? across(list, selected(), row) : Math.min(Math.max(selected() + step, 0), list.length - 1);

                // Scrolling needs the element, which the rendered '--active' marks once the step has landed.
                requestAnimationFrame(() => {
                    cells?.querySelector('.launcher-app.--active')?.scrollIntoView({ block: 'nearest' });
                });
            }
        }
        else if (e.key === 'Enter') {
            e.preventDefault();

            // Clicked rather than opened, so the consumer's own handlers on the control run as a click's would.
            (cells?.querySelector('.launcher-app.--active') ?? cells?.querySelector('.launcher-app:not(.launcher-app--hidden)'))
                ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
    }

    // Opens the panel out of its anchor, as 'tooltip.onclick' opens expanding content: mounted first, so it is lifted,
    // placed and given the anchor's box to grow from before it opens.
    function open() {
        if (inline) {
            state.active = true;
            return;
        }

        cancel?.();
        mounted.preparing = true;
        flush();
        place();

        let from = origin();

        if (!panel || !from) {
            mounted.preparing = false;
            return;
        }

        cancel = morph(from, () => {
            cancel = undefined;
            state.active = true;
            mounted.preparing = false;
        }, panel, from);
    }

    function origin() {
        return anchor?.() ?? trigger;
    }

    // Beside the anchor, kept on it as the page moves, and placed covering it, growing away from it toward the side with
    // room. Never smaller across than the anchor, measured first.
    function place() {
        let from = origin();

        if (!panel || !from) {
            return;
        }

        extent.height = from.offsetHeight;
        extent.width = from.offsetWidth;
        flush();
        following?.();
        following = float(from, panel);
        position(from, axis, panel);
    }

    // The panel: the search and the tiles in an inset card, over the footer's key legends.
    function render() {
        // The tile the keys rest on, so a step only reaches the two tiles it moves between.
        let current = signal<Item | undefined>(undefined),
            // Without a search, the panel itself takes focus and the keys. Kept out of the literal below, which
            // compiles each handler to a listener even when unset.
            keys: Attributes = inline
                ? {
                    inert: () => !state.active,
                    onkeydown: (e: KeyboardEvent) => {
                        escape(e);

                        if (!search) {
                            navigate(e);
                        }
                    },
                    ...(search ? {} : { tabindex: '-1' })
                }
                : search ? {} : { onkeydown: navigate, tabindex: '-1' },
            library = sortable(entries, (item, attributes) => html`
                <div
                    class='launcher-app --surface'
                    ${sorting ? attributes : {}}
                    ${{
                        class: [() => !matches(item) && 'launcher-app--hidden', () => signal.selector(current, item) && '--active'],
                        // Direct, so it runs alongside the control's own click handler rather than giving way to it.
                        onconnect: (element: HTMLElement, on) => {
                            tiles.set(item, element);
                            on(element, 'click', (e: MouseEvent) => {
                                relay(e);
                                state.active = false;
                            }, { direct: true });
                        },
                        style: () => {
                            // Unset for the moment a tile dragged out still shows here.
                            let at = alphabet && read(alphabet).get(item);

                            return at && `--launcher-order: ${slot(at.letter, at.rank)};`;
                        }
                    }}
                >
                    ${control(item)}
                    <span class='launcher-app-label'>${item.label ?? ''}</span>
                </div>
            `, {
                drag: drag ?? tile,
                group,
                onland: (item) => {
                    carrying.active = false;
                    onland?.(item);
                },
                onlift: (item) => {
                    carrying.active = true;
                    onlift?.(item);
                },
                onsort
            });

        effect(() => {
            write(current, shown()[selected()]);
        });

        return html`
            <div
                aria-label='${label}'
                class='${!inline && 'tooltip-content tooltip-content--expand'} launcher-panel --surface ${alphabet && 'launcher-panel--alphabetical'}'
                id='${id}-panel'
                role='${inline ? 'region' : 'dialog'}'
                ${keys}
                ${{
                    // Taken as it binds, so the open measures the panel it has just mounted.
                    class: (element: HTMLElement) => {
                        panel = element;
                    },
                    // Followed while open, so a search that changes its rows keeps it against the anchor, which it
                    // pulls away from as it shrinks while growing upward. Only a change in its size re-places it:
                    // placing turns transitions off, and the first report lands in the frame its grow starts.
                    onconnect: (element: HTMLElement) => {
                        let size = '',
                            resize = observer(() => {
                                let from = origin(),
                                    measured = `${element.offsetWidth}x${element.offsetHeight}`,
                                    moved = size !== '' && measured !== size;

                                align();
                                size = measured;

                                // Inline, it is reported each frame it unfolds; the page scrolls along to keep it in view.
                                if (inline) {
                                    if (state.active) {
                                        element.scrollIntoView({ block: 'nearest' });
                                    }

                                    return;
                                }

                                if (moved && state.active && from) {
                                    position(from, axis, element);
                                }
                            });

                        resize.observe(element);
                        onCleanup(resize.disconnect);
                    },
                    onmousedown: keep,
                    style: () => ({
                        '--launcher-anchor-height': `${extent.height}px`,
                        '--launcher-anchor-width': `${extent.width}px`,
                        '--launcher-inset': inset.value || undefined
                    })
                }}
            >
                <div class='launcher-body --surface'>
                    ${search && html`
                        <div class='launcher-search'>
                            ${searchbox.input({
                                class: 'input--border launcher-input',
                                oninput: (e: Event) => {
                                    launch.index = -1;
                                    launch.query = (e.target as HTMLInputElement).value;
                                },
                                onconnect: (element: HTMLInputElement) => {
                                    field = element;
                                },
                                onkeydown: navigate,
                                spellcheck: false,
                                value: () => launch.query
                            })}
                        </div>
                    `}

                    <div class='launcher-main'>
                        <div class='launcher-view' ${scrollbar({ fade: true })}>
                            <div
                                class='launcher-apps'
                                ${sorting && library.attributes}
                                ${{
                                    onconnect: (element: HTMLElement) => {
                                        cells = element;
                                    },
                                    // Taking the scroll back from a glide still under way.
                                    onwheel: () => {
                                        cancelAnimationFrame(scrolling);
                                    }
                                }}
                            >
                                ${library.render()}
                                ${filled && LETTERS.map((letter, index) => html`
                                    <div
                                        aria-hidden='true'
                                        class='launcher-heading'
                                        ${{
                                            class: () => !read(filled).has(index) && 'launcher-heading--hidden',
                                            onconnect: (element: HTMLElement) => {
                                                headings[index] = element;
                                            },
                                            style: () => `--launcher-order: ${slot(index)};`
                                        }}
                                    >
                                        ${letter}
                                    </div>
                                `)}
                            </div>
                            ${() => !shown().length && html`
                                <p class='launcher-empty' role='status'>${launch.query.trim() ? 'No results' : 'Nothing here'}</p>
                            `}
                        </div>
                        ${filled && rail(filled)}
                    </div>
                </div>

                <div aria-hidden='true' class='launcher-footer'>
                    ${hint(['esc'], 'Close')}
                    ${hint(['icon--left', '', 'icon--up', 'icon--down'].map((direction) => sprite(arrowSvg, `launcher-kbd-icon ${direction}`)), 'Navigate')}
                    ${hint([sprite(enter, 'launcher-kbd-icon')], 'Open')}
                </div>
            </div>
        `;
    }

    // The letters beside an alphabetical panel. The pointer's letter is read from where it falls along the rail, which
    // the letters share evenly, so a touch dragged along it scrubs as a mouse does, and their swell moves none of them.
    // Hidden from assistive tech, which has the search to find a tile by name.
    function rail(letters: NonNullable<typeof filled>) {
        let element: HTMLElement | undefined;

        function leave() {
            write(pointed, -1);
        }

        function point(e: PointerEvent) {
            let first = element?.firstElementChild,
                last = element?.lastElementChild;

            if (!first || !last) {
                return;
            }

            // From the first letter's top to the last's bottom, inside the rail's padding.
            let top = first.getBoundingClientRect().top,
                height = last.getBoundingClientRect().bottom - top,
                letter = Math.max(0, Math.min(Math.floor((e.clientY - top) / height * LETTERS.length), LETTERS.length - 1));

            if (letter === read(pointed)) {
                return;
            }

            write(pointed, letter);
            glide(letter, read(letters));
        }

        return html`
            <div
                aria-hidden='true'
                class='launcher-rail'
                ${{
                    onconnect: (connected: HTMLElement) => {
                        element = connected;
                    },
                    onpointercancel: leave,
                    onpointerdown: (e: PointerEvent) => {
                        // Held by a touch, which would otherwise leave it at the first letter it crosses.
                        if (e.pointerType !== 'mouse') {
                            element?.setPointerCapture(e.pointerId);
                        }

                        point(e);
                    },
                    onpointerleave: leave,
                    onpointermove: point,
                    onpointerup: (e: PointerEvent) => {
                        if (e.pointerType !== 'mouse') {
                            leave();
                        }
                    }
                }}
            >
                ${LETTERS.map((letter, index) => html`
                    <span
                        class='launcher-rail-letter'
                        ${{
                            class: [
                                () => !read(letters).has(index) && 'launcher-rail-letter--empty',
                                () => signal.selector(pointed, index) && '--active',
                                beside(index, 1),
                                beside(index, 2)
                            ]
                        }}
                    >
                        ${letter}
                    </span>
                `)}
            </div>
        `;
    }

    function selected() {
        return launch.index < 0 ? -1 : Math.min(launch.index, shown().length - 1);
    }

    function shown() {
        entries.$length;

        let list = entries.filter(matches);

        if (alphabet) {
            let places = read(alphabet);

            list.sort((a, b) => places.get(a)!.rank - places.get(b)!.rank);
        }

        return list;
    }

    // Where a heading, or a tile under it, falls in an alphabetical panel: each letter's heading, then its tiles in
    // order. Laid out by CSS 'order', so the items' own order stays the consumer's.
    function slot(letter: number, rank = -1) {
        return letter * (entries.$length + 1) + rank + 1;
    }

    // The copy dragged out of the panel: its tile, with its control.
    function tile(item: Item) {
        return html`
            <div class='launcher-app --surface'>
                ${control(item)}
                <span class='launcher-app-label'>${item.label ?? ''}</span>
            </div>
        `;
    }

    if (group) {
        let home: Home = { entries, onsort, trigger: () => trigger },
            joined = homes.get(group) ?? new Set();

        homes.set(group, joined.add(home));
        onCleanup(() => {
            joined.delete(home);

            if (!joined.size) {
                homes.delete(group);
            }
        });
    }

    onCleanup(() => {
        cancel?.();
        following?.();
    });

    // Every opening starts afresh, on all the tiles, with the keys going to the panel. A microtask on, the popup has put
    // focus back where it was; a frame after that, the search has connected.
    effect(() => state.active, (active) => {
        cancelAnimationFrame(frame);

        if (!active) {
            carrying.active = false;
            write(pointed, -1);

            // Inline, the closed panel goes inert, which would drop the focus inside it on the page.
            if (inline && panel?.contains(document.activeElement)) {
                trigger?.focus({ preventScroll: true });
            }

            return;
        }

        launch.index = -1;
        launch.query = '';
        queueMicrotask(() => {
            frame = requestAnimationFrame(() => {
                align();
                (field ?? panel)?.focus({ preventScroll: true });
            });
        });
    });

    let button = html`
            <button
                type='button'
                ${triggered}
                ${{
                    'aria-controls': () => (inline || mounted.mounted) && `${id}-panel`,
                    'aria-expanded': () => state.active ? 'true' : 'false',
                    'aria-haspopup': inline ? undefined : 'dialog',
                    'aria-label': label,
                    class: () => state.active && '--active',
                    onclick: () => {
                        if (state.active) {
                            state.active = false;
                        }
                        else {
                            open();
                        }
                    },
                    onconnect: (element: HTMLElement) => {
                        trigger = element;
                    }
                }}
            >
                ${content}
            </button>
        `,
        classes = { class: [() => carrying.active && 'launcher--carrying', () => state.active && 'launcher--open'] };

    // Inline, the panel stays rendered while folded away, so the group's other lists can always find its tiles.
    if (inline) {
        return {
            panel: html`<div class='launcher launcher--inline' ${attributes} ${classes}>${render()}</div>`,
            trigger: html`<div class='launcher'>${button}</div>`
        };
    }

    return {
        panel: undefined,
        trigger: html`
            <div class='launcher tooltip' ${attributes} ${popup} ${classes}>
                ${button}
                ${() => mounted.mounted && render()}
            </div>
        `
    };
}


// The trigger and the panel apart, each rendered where the page wants it: the panel unfolds in the page's flow rather
// than over it, so the page scrolls it, and no press outside closes it.
const inline = (attributes: Inline<Item>, content: Renderable<unknown>) => build(attributes, content, true);

const launcher = (attributes: A<Item>, content: Renderable<unknown>) => build(attributes, content, false).trigger;

// Options for another list of a launcher's sortable group: an item let go over the launcher's trigger, or thrown off
// the list, goes back to the launcher, at the end of its items. Spread into the list's sortable options.
const returns = <T extends Item>(group: string): Pick<SortableOptions<T>, 'onthrow' | 'outside'> => {
    function first() {
        for (let home of homes.get(group) ?? []) {
            if (home.trigger()?.isConnected) {
                return home;
            }
        }
    }

    return {
        onthrow: (item, from, source) => {
            let home = first();

            if (home) {
                receive(home, item, from, source as unknown as ReactiveArray<Item>);
            }
        },
        outside: {
            ondrop: (item, target, from, source) => {
                for (let home of homes.get(group) ?? []) {
                    if (home.trigger() === target) {
                        receive(home, item, from, source as unknown as ReactiveArray<Item>);
                        return;
                    }
                }
            },
            over: (_, x, y) => {
                for (let home of homes.get(group) ?? []) {
                    let element = home.trigger(),
                        box = element?.isConnected && element.getBoundingClientRect();

                    if (box && box.width && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
                        return element!;
                    }
                }

                return null;
            }
        }
    };
};


export default component(launcher, { inline, returns, trigger: LAUNCHER_TRIGGER }) as unknown as Launcher;
export type { A, Inline, Item, Label, Parts };
