import { effect, flush, onCleanup, reactive } from '@esportsplus/reactivity';
import { html, type Attributes, type Renderable } from '@esportsplus/template';
import button from '~/components/button';
import { drag } from '~/shared/drag';
import { DOCK } from './model';
import type state from './model';
import { separator } from './resize';
import '~/components/frame/scss/index.scss';


type Edge = 'left' | 'right';

// Each sidebar's elements as they connect, whether it is being dragged, and where a drag holds it and the space beside
// the main area; undefined leaves each to the stylesheet. Peeking shows a closed sidebar for as long as the pointer
// stays over it or the separator that resizes it.
type Frame = {
    dragging: boolean;
    edge?: HTMLElement;
    offset: number;
    peeking: boolean;
    resize?: HTMLElement;
    sidebar?: HTMLElement;
    // The width a resize shows, until it ends and writes it to the layout.
    size: number | null;
    space: string | undefined;
    translate: string | undefined;
};

type Options = {
    // The sidebar's frames in order: views of the app's own, or 'dock' for the dock's groups. The layout's
    // 'frame(edge, key)' slides between them; without frames the sidebar shows its dock alone.
    frames?: (View | typeof DOCK)[];
    // A closed sidebar's edge holds a grip to click or drag it out by, and to rest on for 'hover'; false leaves it off,
    // so only the sidebar's toggle opens it.
    grip?: boolean;
    // A closed sidebar opens while the pointer rests on its edge and closes the moment the pointer leaves it; its
    // toggle keeps it open.
    hover?: boolean;
    label?: string;
    // An open or peeking sidebar's inner border drags to resize it, between the layout's '--sidebar-min-width' and
    // '--sidebar-max-width', and never past leaving the main area '--main-min-width'.
    resizable?: boolean;
    // The sidebar's toggle sits in its top corner unless false, for an app that opens it from a control of its own
    // through the state; no header then keeps room for a toggle.
    toggle?: boolean;
};

// What the toggle keeps for itself: its sidebar ties and the sidebar button's own handlers and state.
type Toggle = Attributes & {
    'aria-controls'?: never;
    'aria-expanded'?: never;
    id?: never;
    onclick?: never;
    onconnect?: never;
    onfocusout?: never;
    onpointerleave?: never;
    onpointerout?: never;
    open?: never;
    side?: never;
};

type Sidebars = {
    // Whether a tab is being dragged: a sidebar with a dock frame shows it for the drag's length, so the tab can land.
    carrying: () => boolean;
    frames: Record<Edge, Frame>;
    id: string;
    options: Partial<Record<Edge, Options>>;
    // Whether the sidebar shows nothing that takes tab drags, a view of the app's own or a dock holding a single static
    // surface: only then does the sidebar itself swipe closed.
    stationary: (edge: Edge) => boolean;
    state: ReturnType<typeof state>;
};

// A sidebar frame of the app's own, shown by its key.
type View = { key: string; render: () => Renderable<unknown> };


// Presses in these keep their own text editing rather than dragging the sidebar.
const FIELDS = 'input, select, textarea, [contenteditable]';


function close(sidebars: Sidebars, edge: Edge) {
    sidebars.state.toggle(edge, false);
}

// The direction a drag toward the center takes from this edge.
function direction(edge: Edge): -1 | 1 {
    return edge === 'left' ? 1 : -1;
}

// Marks the sidebar as following the pointer, flushed so its transitions stand down before the first move lands.
function hold(frame: Frame) {
    frame.dragging = true;
    flush();
}

function label(sidebars: Sidebars, edge: Edge) {
    return sidebars.options[edge]?.label ?? (edge === 'left' ? 'Left sidebar' : 'Right sidebar');
}

// A peeking sidebar closes once the pointer leaves it, unless it went on to the sidebar's own toggle, edge or
// separator. The toggle is found by id: the sidebar button keeps its connect to itself.
function leave(sidebars: Sidebars, edge: Edge, e: PointerEvent) {
    let frame = sidebars.frames[edge],
        to = e.relatedTarget as Node | null;

    if (!frame.peeking || (to && [frame.sidebar, frame.edge, frame.resize, trigger(sidebars, edge)].some((element) => element?.contains(to)))) {
        return;
    }

    frame.peeking = false;
}

function open(sidebars: Sidebars, edge: Edge) {
    sidebars.frames[edge].peeking = false;
    sidebars.state.toggle(edge, true);
}

// Shows 'shown' pixels of a sidebar 'width' wide. A shifting sidebar slides the main area with it, so the space beside
// it follows the pointer; otherwise the sidebar passes over the main area, which keeps its layout until the sidebar
// settles.
function reveal(sidebars: Sidebars, edge: Edge, width: number, shown: number) {
    let clamped = Math.max(0, Math.min(width, shown)),
        frame = sidebars.frames[edge];

    frame.space = sidebars.state.layout[edge].style === 'shift' ? `${clamped}px` : undefined;
    frame.translate = `${(clamped - width) * direction(edge)}px 0`;
}

// Hands the sidebar and the main area back to their transitions, which carry both from where the drag left them to
// open or closed; flushed, so the transitions are back before the drag's values go.
function settle(frame: Frame) {
    frame.dragging = false;
    flush();
    frame.space = undefined;
    frame.translate = undefined;
}

function shown(sidebars: Sidebars, edge: Edge) {
    return sidebars.state.layout[edge].open || sidebars.frames[edge].peeking;
}

function trigger(sidebars: Sidebars, edge: Edge) {
    return document.getElementById(`${sidebars.id}-${edge}-toggle`);
}


// A sidebar's frame state, one per edge.
const frame = (): Frame => reactive({
    dragging: false,
    offset: 0,
    peeking: false,
    size: null as number | null,
    space: undefined as string | undefined,
    translate: undefined as string | undefined
});

// A strip along the layout's edge while the sidebar is closed: its handle follows the pointer up and down and stays
// where the pointer left it. Clicking it opens the sidebar, and dragging from it pulls the sidebar out: past a quarter
// of the sidebar or flicked it opens, otherwise it slides back. Resting on it peeks a sidebar that opens on hover.
const grip = (sidebars: Sidebars, edge: Edge) => {
    let current = sidebars.frames[edge],
        sign = direction(edge),
        gesture = drag({
            begin: (e) => e.button === 0 && !sidebars.state.layout[edge].open ? [{ axis: 'x', sign }] : null,
            capture: () => hold(current),
            measure: (element) => current.sidebar ?? element,
            move: (_, { x }) => {
                if (current.sidebar) {
                    reveal(sidebars, edge, current.sidebar.offsetWidth, x * sign);
                }
            },
            release: (_, __, dismiss) => {
                settle(current);

                if (dismiss) {
                    open(sidebars, edge);
                }
            }
        });

    return html`
        <div
            aria-hidden='true'
            class='shell-edge-grip shell-edge-grip--${edge}'
            ${gesture}
            ${{
                // A drag swallows the click it ends with, so this is a tap or a click: either opens the sidebar.
                onclick: () => {
                    if (!sidebars.state.layout[edge].open) {
                        open(sidebars, edge);
                    }
                },
                onconnect: (element: HTMLElement) => {
                    current.edge = element;
                },
                onpointerenter: () => {
                    if (sidebars.options[edge]?.hover && !sidebars.state.layout[edge].open) {
                        current.peeking = true;
                    }
                },
                onpointerleave: (e: PointerEvent) => leave(sidebars, edge, e),
                onpointermove: function(this: HTMLElement, e: PointerEvent) {
                    let bounds = this.getBoundingClientRect();

                    current.offset = e.clientY - bounds.top - bounds.height / 2;
                    gesture.onpointermove(e);
                },
                style: () => `--offset: ${current.offset}px;`
            }}
        ></div>
    `;
};

// An open or peeking sidebar's inner border, a separator resizing it from the width it shows; the stylesheet clamps
// the width. A drag holds the pointer, so a peek only ends once the pointer has let go and left.
const resizer = (sidebars: Sidebars, edge: Edge) => separator(
    'x',
    () => {
        let current = sidebars.frames[edge],
            width = current.sidebar?.offsetWidth;

        if (!width) {
            return null;
        }

        return (delta, done) => {
            let next = width + delta * direction(edge);

            if (done) {
                sidebars.state.resizeDock(edge, next);
            }

            current.size = done ? null : next;
        };
    },
    {
        class: `shell-sidebar-resize shell-sidebar-resize--${edge}`,
        onconnect: (element: HTMLElement) => {
            sidebars.frames[edge].resize = element;
        },
        onpointerleave: (e: PointerEvent) => leave(sidebars, edge, e)
    }
);

// The sidebar around its dock's groups. A static one drags toward its edge to close: past a quarter of its width or
// flicked it closes, otherwise it slides back; a tabbed one leaves its presses to the tabs. Closing it with focus
// inside hands focus to its toggle. An open overlay closes on a click anywhere outside it, toggles included, and the
// click goes no further; menus and tooltips in the top layer, and its own separator, count as inside.
const sidebar = (sidebars: Sidebars, edge: Edge, content: Renderable<unknown>) => {
    let current = sidebars.frames[edge],
        frames = sidebars.options[edge]?.frames,
        view = reactive({ index: 0 }),
        gesture = drag({
            begin: (e) => {
                if (e.button !== 0 || !shown(sidebars, edge) || !sidebars.stationary(edge) || (e.target as Element).closest(FIELDS)) {
                    return null;
                }

                return [{ axis: 'x', sign: direction(edge) === 1 ? -1 : 1 }];
            },
            capture: () => hold(current),
            move: (element, { x }) => {
                reveal(sidebars, edge, element.offsetWidth, element.offsetWidth + x * direction(edge));
            },
            release: (_, __, dismiss) => {
                settle(current);

                if (dismiss) {
                    hide();
                }
            }
        });

    function hide() {
        if (current.peeking) {
            current.peeking = false;
        }
        else {
            close(sidebars, edge);
        }
    }

    if (frames) {
        let dock = frames.indexOf(DOCK),
            keys = frames.map((entry) => entry === DOCK ? DOCK : entry.key);

        effect(() => {
            let index = dock !== -1 && sidebars.carrying() ? dock : keys.indexOf(sidebars.state.layout[edge].frame);

            view.index = Math.max(0, index);
        });
    }

    return html`
        <aside
            aria-label='${label(sidebars, edge)}'
            class='shell-sidebar shell-sidebar--${edge} ${frames && '--frame-container'}'
            id='${sidebars.id}-${edge}'
            ${{
                class: [
                    // Not the shared '--active': rules across ui key descendants off it, so toggling it on a sidebar
                    // rechecks those descendants in the whole sidebar.
                    () => sidebars.state.layout[edge].open ? 'shell-sidebar--active' : current.peeking && '--peek',
                    () => current.dragging && 'shell-sidebar--dragging'
                ],
                // Delegated handlers stop at the nearest bound element, and the sidebar's content binds pointer events
                // of its own, so the drag listens on the sidebar directly.
                onconnect: (element: HTMLElement, on) => {
                    current.sidebar = element;

                    // Focus leaves as the slide out starts, rather than staying on content its end hides.
                    effect(() => {
                        if (!shown(sidebars, edge) && element.contains(document.activeElement)) {
                            trigger(sidebars, edge)?.focus({ preventScroll: true });
                        }
                    });

                    // Likewise for the frames, the sidebar's children: focus in the outgoing frame goes to the incoming.
                    if (frames) {
                        effect(() => {
                            let index = view.index,
                                children = [...element.children] as HTMLElement[],
                                from = children.findIndex((child) => child.contains(document.activeElement));

                            for (let i = 0, n = children.length; i < n; i++) {
                                children[i].inert = i !== index;
                            }

                            if (from !== -1 && from !== index) {
                                children[index]?.focus({ preventScroll: true });
                            }
                        });
                    }

                    effect(() => {
                        let { open, style } = sidebars.state.layout[edge];

                        if (!open || style !== 'overlay') {
                            return;
                        }

                        // A keyboard click (detail 0) is left alone, so focus moved outside keeps its own action.
                        let dismiss = (e: MouseEvent) => {
                            let target = e.target as Element | null;

                            if (
                                e.detail === 0 ||
                                !target?.isConnected ||
                                element.contains(target) ||
                                current.resize?.contains(target) ||
                                target.closest(':popover-open')
                            ) {
                                return;
                            }

                            e.preventDefault();
                            e.stopPropagation();
                            close(sidebars, edge);
                        };

                        window.addEventListener('click', dismiss, { capture: true });
                        onCleanup(() => window.removeEventListener('click', dismiss, { capture: true }));
                    });

                    // Links would otherwise start a native drag-and-drop mid-swipe and cancel the pointer.
                    on(element, 'dragstart', (e) => {
                        if (sidebars.stationary(edge)) {
                            e.preventDefault();
                        }
                    }, { direct: true });
                    on(element, 'pointercancel', gesture.onpointercancel, { direct: true });
                    on(element, 'pointerdown', gesture.onpointerdown, { direct: true });
                    on(element, 'pointerleave', (e) => leave(sidebars, edge, e), { direct: true });
                    on(element, 'pointermove', gesture.onpointermove, { direct: true });
                    on(element, 'pointerup', gesture.onpointerup, { direct: true });
                },
                onkeydown: (e: KeyboardEvent) => {
                    if (e.key === 'Escape' && !e.defaultPrevented && (current.peeking || sidebars.stationary(edge) || sidebars.state.layout[edge].style === 'overlay')) {
                        e.preventDefault();
                        hide();
                    }
                },
                style: () => ({ '--i': frames ? `${view.index}` : undefined, '--slide-translate': current.translate })
            }}
        >
            ${frames
                ? frames.map((entry, n) => html`
                    <div
                        class='shell-sidebar-frame frame frame--slide'
                        style='--n: ${n};'
                        tabindex='-1'
                        ${{ class: () => view.index === n && '--active' }}
                    >
                        ${entry === DOCK ? content : entry.render()}
                    </div>
                `)
                : content}
        </aside>
    `;
};

// The sidebar's toggle in its top corner. Clicked while its sidebar peeks, it keeps it open. The caller's attributes
// pass through, but never replace what ties the toggle to its sidebar.
const toggle = (sidebars: Sidebars, edge: Edge, attributes?: Toggle) => {
    function text() {
        return `${sidebars.state.layout[edge].open ? 'Close' : 'Open'} ${label(sidebars, edge).toLowerCase()}`;
    }

    return button.sidebar({
        'aria-label': text,
        title: text,
        ...attributes,
        'aria-controls': `${sidebars.id}-${edge}`,
        class: ['shell-toggle', `shell-toggle--${edge}`, attributes?.class ?? []].flat(),
        id: `${sidebars.id}-${edge}-toggle`,
        onclick: () => sidebars.state.layout[edge].open ? close(sidebars, edge) : open(sidebars, edge),
        // The button keeps 'pointerleave' for itself; moves into its own glyph are ignored like any within the sidebar.
        onpointerout: (e: PointerEvent) => leave(sidebars, edge, e),
        open: () => sidebars.state.layout[edge].open,
        side: edge
    });
};


export { frame, grip, resizer, sidebar, toggle };
export type { Edge, Frame, Options, Sidebars, Toggle, View };
