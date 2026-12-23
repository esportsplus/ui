import { computed, reactive, read } from '@esportsplus/reactivity';
import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import check from '@esportsplus/ui/svg/check.svg';
import close from '@esportsplus/ui/svg/close.svg';
import icon from '~/components/icon';
import loading from '~/components/loading';
import overlay from '~/components/overlay';
import scrollbar from '~/modifiers/scrollbar';
import { edge, type Edge } from '~/shared/anchor';
import { drag, fling, toward, type Fling } from '~/shared/drag';
import { observeSize } from '~/shared/resize';
import '~/components/button/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


type A = Attributes & {
    [TOAST_CLOSE]?: Attributes;
    [TOAST_CONTENT]?: Attributes;
    dismissible?: boolean;
    duration?: number;
    onanimationend?: never;
    onconnect?: never;
    ondisconnect?: never;
    onpointercancel?: never;
    onpointerdown?: never;
    onpointermove?: never;
    onpointerup?: never;
    state?: State;
};

type Content = (state: State) => Renderable<unknown>;

type Labels = {
    pending: Renderable<unknown>;
    success: Renderable<unknown>;
};

type Layout = {
    anchor: number;
    count: number;
    frontmost: number;
    height: number;
    hidden: number;
    slots: Map<Toast, Slot>;
};

type Slot = {
    hidden: boolean;
    index: number;
    offset: number;
};

type State = {
    active: boolean;
    duration: number;
};

type Toast = {
    attributes: Partial<A>;
    content: Content;
    context?: Partial<A>;
    dismissible: boolean;
    measured: { height: number };
    state: State;
};

type ToasterAttributes = Attributes & {
    [TOASTER_BACKDROP]?: Attributes;
    [TOASTER_HEADER]?: Attributes;
    [TOASTER_OVERFLOW]?: Attributes;
    // Dims the page behind the stack while it holds toasts, with 'overlay.backdrop'.
    backdrop?: boolean;
    // Keeps the stack fanned out while it holds toasts, as though hovered; a scrollable one also takes the pointer,
    // passing clicks beside the stack on to its backdrop.
    expanded?: boolean;
    // Shown over a scrollable stack while it holds toasts, fixed while the stack scrolls under it, which fades into
    // view below it. Its padding gives way once the stack has scrolled.
    header?: () => Renderable<unknown>;
    limit?: number;
    overflow?: (count: number) => Renderable<unknown>;
    // Sets the stack in a viewport-sized scroller, so an open stack taller than the screen scrolls, its scrollbar at
    // the screen's edge. For stacks that grow downward: top and side placements.
    scrollable?: boolean;
};


const DURATION = 4000;

// How long a promise's toast stays once it has settled.
const DURATION_SETTLED = 2400;

// Toasts shown while the stack is collapsed; the rest wait behind a count of them.
const LIMIT = 3;

const TOAST_CLOSE = Symbol.for('@esportsplus/ui/toast.close');

const TOAST_CONTENT = Symbol.for('@esportsplus/ui/toast.content');

const TOASTER_BACKDROP = Symbol.for('@esportsplus/ui/toaster.backdrop');

const TOASTER_HEADER = Symbol.for('@esportsplus/ui/toaster.header');

const TOASTER_OVERFLOW = Symbol.for('@esportsplus/ui/toaster.overflow');

// Where a toaster sits without a placement: top right.
const UNPLACED: Edge = { x: 1, y: -1 };


// Whether the header's padding is still on its way, giving or coming back: its height then is neither.
function resizing(element: HTMLElement) {
    return element.getAnimations().some((animation) => animation instanceof CSSTransition && animation.transitionProperty.startsWith('padding'));
}

function row(toast: Toast, layout: () => Layout, remove: (toast: Toast) => void) {
    let element: HTMLElement | undefined,
        frontmost = 0,
        gesture = drag({
            // Swiped back toward the edges the stack is pinned to.
            begin: (e, element) => e.button === 0 ? toward(edge(element.closest('.toaster') ?? element, 'toaster') ?? UNPLACED) : null,
            capture: () => {
                local.swiping = true;
            },
            move: (_, { x, y }) => {
                local.swipe = { x, y };
            },
            // Dismissing, it is thrown on from where the pointer let go until it has left the screen; under reduced
            // motion it fades there like any other exit.
            release: (element, drag, dismiss) => {
                local.swiping = false;
                local.thrown = dismiss ? fling(element, drag) : null;

                if (dismiss) {
                    toast.state.active = false;
                    return;
                }

                local.swipe = null;
            }
        }),
        // 'swipe' is where a swipe holds it, 'thrown' the way a dismissing swipe flings it on.
        local = reactive({ swipe: null as { x: number, y: number } | null, swiping: false, thrown: null as Fling | null }),
        // Layout height, unaffected by the collapsed scale.
        size = observeSize(({ height }) => {
            toast.measured.height = height;
        });

    return html`
        <div
            class='toast --surface'
            ${toast.context}
            ${toast.attributes}
            ${gesture}
            ${{
                class: [
                    () => !toast.state.active && 'toast--ending',
                    () => (layout().slots.get(toast)?.index ?? 0) > 0 && 'toast--behind',
                    () => layout().slots.get(toast)?.hidden && 'toast--hidden',
                    () => toast.state.duration > 0 && 'toast--timed',
                    () => local.swiping && 'toast--swiping',
                    () => local.thrown && 'toast--flung'
                ],
                // The toast's own clock is a CSS animation, so it pauses and resumes wherever the stylesheet says.
                onanimationend: (e: AnimationEvent) => {
                    if (e.target !== element) {
                        return;
                    }

                    if (e.animationName === 'toast-exit' || e.animationName === 'toast-fade' || e.animationName === 'toast-fling') {
                        remove(toast);
                    }
                    else if (e.animationName === 'toast-timer') {
                        toast.state.active = false;
                    }
                },
                onconnect: (el: HTMLElement) => {
                    element = el;
                },
                style: () => {
                    let { active, duration } = toast.state,
                        { swipe, thrown } = local,
                        stack = layout(),
                        slot = stack.slots.get(toast),
                        style = `--duration: ${duration}ms; --height: ${toast.measured.height}px; --index: ${slot?.index ?? 0}; --offset-y: ${slot?.offset ?? 0}px; --seconds: ${Math.ceil(duration / 1000)};`;

                    // Leaving, it keeps the front height it stood against: the stack closing up behind it would
                    // otherwise move its slot, bending its exit off the line it was thrown along.
                    if (active) {
                        frontmost = stack.frontmost;
                    }
                    else {
                        style += ` --frontmost-height: ${frontmost}px;`;
                    }

                    if (swipe) {
                        style += ` --swipe-x: ${swipe.x}px; --swipe-y: ${swipe.y}px;`;
                    }

                    if (thrown) {
                        style += ` --exit-duration: ${thrown.duration}ms; --exit-timing-function: ${thrown.easing}; --translate-x: ${thrown.x}px; --translate-y: ${thrown.y}px;`;
                    }

                    return style;
                }
            }}
            ${size}
        >
            <div class='toast-content' ${toast.context?.[TOAST_CONTENT]} ${toast.attributes[TOAST_CONTENT]}>
                ${toast.content(toast.state)}
            </div>
            ${toast.dismissible && html`
                <button
                    aria-label='Dismiss'
                    class='button --surface toast-close'
                    type='button'
                    ${toast.context?.[TOAST_CLOSE]}
                    ${toast.attributes[TOAST_CLOSE]}
                    ${{
                        onclick: () => {
                            toast.state.active = false;
                        }
                    }}
                >
                    ${icon({ 'aria-hidden': 'true', class: 'toast-close-icon' }, close)}
                </button>
            `}
        </div>
    `;
}


// Each toaster owns its queue: 'content' is its stack, rendered afresh wherever it is placed, and 'toast' queues
// into it. The toast renders its content lazily with its 'state'; 'state.active = false' dismisses it, and changing
// 'state.duration' keeps the time already spent.
const toaster = Object.assign(
    function({
        backdrop = false,
        expanded = false,
        header,
        limit = LIMIT,
        overflow = (count: number) => `${count} more`,
        scrollable = false,
        ...attributes
    }: ToasterAttributes = {}) {
        let toasts = reactive([] as Toast[]);

        // Newest in front. Leaving toasts keep the slot they left so their exit starts where they were, while the
        // live ones already close the gap behind them. Side toasters center on the newest toast, leaving or not, so
        // they only recenter once it has gone rather than under it on its way out; with none live, it is the front.
        let stack = computed(() => {
            let anchor = 0,
                count = 0,
                frontmost = 0,
                full = 0,
                fullOffset = 0,
                height = 0,
                slots = new Map<Toast, Slot>();

            for (let i = toasts.length - 1; i >= 0; i--) {
                let toast = toasts[i],
                    size = toast.measured.height;

                if (i === toasts.length - 1) {
                    anchor = size;
                    frontmost = size;
                }

                if (toast.state.active) {
                    if (count === 0) {
                        frontmost = size;
                    }

                    slots.set(toast, { hidden: count >= limit, index: count, offset: height });
                    count++;
                    height += size;
                }
                else {
                    slots.set(toast, { hidden: full >= limit, index: full, offset: fullOffset });
                }

                full++;
                fullOffset += size;
            }

            return { anchor, count, frontmost, height, hidden: Math.max(0, count - limit), slots };
        });

        // A scrollable stack is held open from the pointer entering it until it moves onto the page around it, and the
        // scroller takes the pointer only while it is, so its scrollbar can be reached without covering the page.
        let hold = reactive({ held: false }),
            layout = () => read(stack);

        // The header's height, live for where toasts fade under it and as it stands unscrolled for where the stack
        // starts, so the stack keeps its place as the header gives way and comes back; and how far the stack has scrolled.
        let bar = reactive({ height: 0, scrolled: false, space: 0, top: 0 }),
            dim = { get active() { return layout().count > 0; } },
            held = () => (expanded || hold.held) && layout().count > 0,
            remove = (toast: Toast) => {
                let index = toasts.indexOf(toast);

                if (index !== -1) {
                    toasts.splice(index, 1);
                }

                if (toasts.length === 0) {
                    hold.held = false;
                }
            },
            toast = component(
                function(
                    this: { attributes?: Partial<A> } | void,
                    { dismissible = true, duration = DURATION, state = reactive({ active: true, duration }), ...attributes }: A,
                    content: Content
                ) {
                    state.active = true;
                    toasts.push({
                        attributes,
                        content,
                        context: this?.attributes,
                        dismissible,
                        measured: reactive({ height: 0 }),
                        state
                    });

                    return undefined;
                },
                {
                    close: TOAST_CLOSE,
                    content: TOAST_CONTENT,
                    dismiss: () => {
                        for (let i = 0, n = toasts.length; i < n; i++) {
                            toasts[i].state.active = false;
                        }
                    }
                }
            );

        return {
            content: () => {
                let stack = html`
                    <div
                        class='toaster'
                        ${attributes}
                        ${scrollable && { onpointerenter: () => { hold.held = true; } }}
                        ${{
                            class: () => held() && '--held',
                            style: () => {
                                let { anchor, count, frontmost, height, hidden } = layout();

                                return `--anchor-height: ${anchor}px; --count: ${count}; --frontmost-height: ${frontmost}px; --hidden: ${hidden}; --limit: ${limit}; --stack-height: ${height}px;`;
                            }
                        }}
                    >
                        ${html.reactive(toasts, (toast: Toast) => row(toast, layout, remove))}
                        <div aria-hidden='true' class='toaster-overflow' ${attributes[TOASTER_OVERFLOW]}>
                            ${() => overflow(layout().hidden)}
                        </div>
                    </div>
                `;

                return html`
                    ${backdrop && overlay.backdrop({ ...attributes[TOASTER_BACKDROP], state: dim })}
                    ${scrollable
                        ? html`
                            <div
                                class='toaster-scroll'
                                ${scrollbar()}
                                ${{
                                    class: () => held() && '--held',
                                    // A click beside the stack, short of the scrollbar, is a click on the page under it.
                                    onclick: (e: MouseEvent) => {
                                        let element = e.currentTarget as HTMLElement,
                                            previous = element.previousElementSibling;

                                        if (e.target === element && e.offsetX < element.clientWidth && previous?.classList.contains('overlay-backdrop')) {
                                            (previous as HTMLElement).click();
                                        }
                                    },
                                    onpointerleave: () => {
                                        hold.held = false;
                                    },
                                    // On the scroller itself, short of its scrollbar: the page around the stack.
                                    onpointermove: (e: PointerEvent) => {
                                        let element = e.currentTarget as HTMLElement;

                                        if (e.target === element && e.offsetX < element.clientWidth) {
                                            hold.held = false;
                                        }
                                    },
                                    onscroll: (e: Event) => {
                                        let top = (e.currentTarget as HTMLElement).scrollTop;

                                        bar.scrolled = top > 0;

                                        if (header) {
                                            bar.top = top;
                                        }
                                    },
                                    style: () => header && `--header-height: ${bar.height}px; --header-space: ${bar.space}px; --scroll-top: ${bar.top}px;`
                                }}
                            >
                                ${stack}
                            </div>
                            ${header && html`
                                <div
                                    class='toaster-header'
                                    ${attributes[TOASTER_HEADER]}
                                    ${observeSize(({ height }, element) => {
                                        bar.height = height;

                                        if (!bar.scrolled && !resizing(element)) {
                                            bar.space = height;
                                        }
                                    })}
                                    ${{
                                        class: () => [layout().count > 0 && '--active', bar.scrolled && '--scrolled'],
                                        inert: () => layout().count === 0,
                                        // Back at the top, the stack takes the header's height once it has grown back.
                                        ontransitionend: (e: TransitionEvent) => {
                                            if (e.target === e.currentTarget && e.propertyName.startsWith('padding') && !bar.scrolled) {
                                                bar.space = (e.currentTarget as HTMLElement).getBoundingClientRect().height;
                                            }
                                        }
                                    }}
                                >
                                    ${header()}
                                </div>
                            `}
                        `
                        : stack}
                `;
            },
            // Shows 'pending' while 'work' runs, then 'success' with a check for a moment; a failure closes it at once.
            promise: ({ pending, success, ...attributes }: A & Labels, work: Promise<unknown>) => {
                let local = reactive({ settled: false }),
                    state = reactive({ active: true, duration: 0 });

                toast({ ...attributes, class: ['toast--promise', attributes.class ?? []].flat(), state }, () => () => local.settled
                    ? html`${icon({ 'aria-hidden': 'true', class: 'toast-promise-icon toast-promise-icon--check' }, check)}${success}`
                    : html`${loading({ 'aria-hidden': 'true', class: 'toast-promise-icon' })}${pending}`
                );

                work.then(
                    () => {
                        local.settled = true;
                        state.duration = DURATION_SETTLED;
                    },
                    () => {
                        state.active = false;
                    }
                );
            },
            toast
        };
    },
    { backdrop: TOASTER_BACKDROP, header: TOASTER_HEADER, overflow: TOASTER_OVERFLOW }
);


export default toaster;
