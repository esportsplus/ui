import { effect, reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes, type On, type Renderable } from '@esportsplus/template';
import arrow from '@esportsplus/ui/svg/arrow.svg';
import enter from '@esportsplus/ui/svg/enter.svg';
import button from '~/components/button';
import icon from '~/components/icon';
import dim from '~/components/overlay/backdrop';
import { observeSize } from '~/shared/resize';
import input from './input';


type A = Attributes & {
    [SEARCH_DRAWER_BACKDROP]?: Attributes;
    [SEARCH_DRAWER_FIELD]?: Field;
    [SEARCH_DRAWER_PANEL]?: Attributes;
    // Dims the page behind the open drawer with 'overlay.backdrop'; a press on it closes the drawer. Its attributes,
    // such as the 'overlay-backdrop--glass' class, go under 'search.drawer.backdrop'.
    backdrop?: boolean;
    // Frosts what the panel opens over, through a fill that lets it show. Blurred by the panel itself, as a palette's
    // glass dialog is: the glass modifier makes its element relative, which would drop the panel into the flow.
    glass?: boolean;
    // Keycap legends on the frame under the body, as a palette's; only shown, the host binds the keys.
    hints?: Hint[];
    // Floats over the field's end, before its keycaps: a result count, or keycaps that change with the state.
    legend?: Renderable<unknown>;
    state?: State;
    // Always open and in the flow, for a host that shows and hides it itself (a palette's dialog); focus, the keys, the
    // query and outside presses are then the host's.
    static?: boolean;
};

type Field = Parameters<typeof input>[0];

// Keys written as 'button.kbd' takes them; the arrows and Enter show as icons.
type Hint = { keys: string[]; label: string };

// A row the arrow keys move through, registered by spreading 'search.drawer.row()' on it.
type Row = {
    // What Enter does while the row is highlighted.
    onselect: () => void;
    // Where the row falls for the arrow keys, for a list laid out by CSS 'order'; ties, and rows without one, go by the
    // document.
    order?: () => number;
    // Whether the arrow keys reach the row. Only read: showing and hiding the row stay the host's. Shown when omitted.
    visible?: () => boolean;
};

type Entry = Row & {
    element?: HTMLElement;
    id: string;
    state: { highlight: boolean };
};

type State = { active: boolean; query: string };


const SEARCH_DRAWER_BACKDROP = Symbol.for('@esportsplus/ui/search.drawer.backdrop');

const SEARCH_DRAWER_FIELD = Symbol.for('@esportsplus/ui/search.drawer.field');

const SEARCH_DRAWER_PANEL = Symbol.for('@esportsplus/ui/search.drawer.panel');

// Every connected row, whichever drawer holds it; a drawer reaches its own through its body.
const ROWS = new Set<Entry>();

const KEYCAP_ICONS: Record<string, { class: string; svg: string }> = {
    down: { class: 'button-kbd-icon icon--down', svg: arrow },
    enter: { class: 'button-kbd-icon', svg: enter },
    up: { class: 'button-kbd-icon icon--up', svg: arrow }
};


function footer(hints: Hint[]) {
    return html`
        <div aria-hidden='true' class='search-drawer-footer'>
            ${hints.map(({ keys, label }) => html`
                <span class='search-drawer-hint'>
                    <span class='search-drawer-keys'>${keys.map(keycap)}</span>
                    ${label}
                </span>
            `)}
        </div>
    `;
}

let uid = 0;


function inside(e: Event) {
    return !!(e.target as Element | null)?.closest?.('.search-drawer-field');
}


// The rows the arrow keys reach in 'body', in the order they show.
function navigable(body: HTMLElement) {
    let rows: Entry[] = [];

    for (let entry of ROWS) {
        if (entry.element && body.contains(entry.element) && (entry.visible?.() ?? true)) {
            rows.push(entry);
        }
    }

    return rows.sort((a, b) => {
        let delta = (a.order?.() ?? 0) - (b.order?.() ?? 0);

        if (delta !== 0) {
            return delta;
        }

        return a.element!.compareDocumentPosition(b.element!) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });
}

function keycap(key: string) {
    let glyph = KEYCAP_ICONS[key.toLowerCase()];

    return glyph
        ? button.kbd({ key }, icon({ 'aria-hidden': 'true', class: glyph.class }, glyph.svg))
        : button.kbd({ key });
}


// A search field whose panel opens around it, built as a palette is: a frame, and inset in it a body holding the field
// at the drawer's gap and the content below it, with the hints on the frame underneath. The field holds its place in
// the page while the panel fades in behind it. Opens on the field's focus or a press on it. The drawer holds the query:
// a first Escape clears it, and with nothing to clear, Escape or a press outside closes it. The arrow keys move a
// highlight through the rows registered with 'search.drawer.row()', starting afresh as the query changes or the drawer
// opens, and Enter selects the highlighted one. Bound on the drawer itself rather than delegated: delegation stops at
// the nearest element handling the event, so a host's own handler on the field would otherwise shadow the drawer's.
const drawer = component(
    function(
        this: { attributes?: Attributes } | void,
        {
            [SEARCH_DRAWER_BACKDROP]: shade,
            [SEARCH_DRAWER_FIELD]: field = {},
            [SEARCH_DRAWER_PANEL]: panel,
            backdrop = false,
            glass = false,
            hints = [],
            legend,
            state = reactive({ active: false, query: '' }),
            static: fixed = false,
            ...attributes
        }: A,
        content?: Renderable<unknown>
    ) {
        let body: HTMLElement | undefined,
            current: Entry | null = null,
            highlight = reactive({ id: '' });

        function close(host: HTMLElement) {
            if (!state.active) {
                return;
            }

            state.active = false;

            if (host.contains(document.activeElement)) {
                (document.activeElement as HTMLElement).blur();
            }
        }

        function mark(entry: Entry | null) {
            if (current) {
                current.state.highlight = false;
            }

            current = entry;
            highlight.id = entry?.id ?? '';

            if (entry) {
                entry.state.highlight = true;
                // 'nearest' only scrolls when the row is out of view.
                entry.element?.scrollIntoView({ block: 'nearest' });
            }
        }

        // Arrows step the highlight, wrapping at either end; Enter selects what it rests on.
        function navigate(e: KeyboardEvent) {
            if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') || !state.active || !body || e.isComposing) {
                return;
            }

            let rows = navigable(body),
                index = current ? rows.indexOf(current) : -1;

            if (e.key === 'Enter') {
                if (index !== -1) {
                    e.preventDefault();
                    rows[index].onselect();
                }

                return;
            }

            e.preventDefault();

            let n = rows.length;

            if (n === 0) {
                return;
            }

            mark(rows[index === -1 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (index + (e.key === 'ArrowDown' ? 1 : -1) + n) % n]);
        }

        function open(e: Event) {
            if (inside(e)) {
                state.active = true;
            }
        }

        if (!fixed) {
            effect(() => {
                // Read so a new query or an opening starts the highlight afresh.
                state.active;
                state.query;
                mark(null);
            });
        }

        return html`
            <div
                class='search-drawer'
                ${this?.attributes}
                ${attributes}
                ${fixed
                    ? { class: 'search-drawer--static' }
                    : {
                        class: () => [state.active && '--active', backdrop && 'search-drawer--backdrop'],
                        onconnect: (element: HTMLElement, on: On) => {
                            on(element, 'click', open, { direct: true });
                            on(element, 'focusin', open, { direct: true });
                            on(element, 'keydown', (e: KeyboardEvent) => {
                                if (inside(e)) {
                                    navigate(e);
                                }

                                // The field takes the first Escape while it holds a query, clearing it.
                                if (e.key !== 'Escape' || !state.active || e.defaultPrevented) {
                                    return;
                                }

                                e.preventDefault();
                                e.stopPropagation();
                                close(element);
                            }, { direct: true });
                            on(document, 'pointerdown', (e: PointerEvent) => {
                                let target = e.target as Element;

                                // The backdrop sits in the drawer, under the panel, so a press on it is outside.
                                if (state.active && (!element.contains(target) || target.classList.contains('overlay-backdrop'))) {
                                    close(element);
                                }
                            });
                        }
                    }}
            >
                ${backdrop && !fixed && dim({ ...shade, state })}
                <div
                    class='search-drawer-field --surface'
                    ${observeSize((size, element) => {
                        // The panel sits behind the field, so it is told how tall the field is to start its content below.
                        element.parentElement?.style.setProperty('--search-drawer-field', `${size.height}px`);
                    })}
                >
                    ${input(
                        {
                            ...(!fixed && {
                                'aria-activedescendant': () => highlight.id || undefined,
                                'aria-expanded': () => String(state.active),
                                query: state
                            }),
                            ...field
                        },
                        legend
                    )}
                </div>
                <div
                    class='search-drawer-panel --surface ${glass && 'search-drawer-panel--glass'}'
                    ${panel}
                >
                    <div
                        class='search-drawer-body --surface'
                        ${{
                            onconnect: (element: HTMLElement) => {
                                body = element;
                            }
                        }}
                    >
                        ${content}
                    </div>
                    ${hints.length > 0 && footer(hints)}
                </div>
            </div>
        `;
    },
    {
        backdrop: SEARCH_DRAWER_BACKDROP,
        field: SEARCH_DRAWER_FIELD,
        panel: SEARCH_DRAWER_PANEL,
        row
    }
);


// Spread on a row to put it in the arrow keys' reach. Marked '--highlight' while the keys rest on it.
function row(options: Row): Attributes {
    let entry: Entry = { ...options, id: `search-drawer-row-${++uid}`, state: reactive({ highlight: false }) };

    return {
        class: () => entry.state.highlight && '--highlight',
        id: entry.id,
        onconnect: (element: HTMLElement) => {
            entry.element = element;
            ROWS.add(entry);
        },
        ondisconnect: () => {
            ROWS.delete(entry);
            entry.element = undefined;
            entry.state.highlight = false;
        }
    };
}


export default drawer;
export type { Hint, Row, State };
