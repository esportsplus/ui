import { effect, flush, onCleanup, reactive, ReactiveArray, root, untrack } from '@esportsplus/reactivity';
import { html, setProperties, type Attributes, type Element as Bindable, type Renderable } from '@esportsplus/template';
import overlay from '~/components/overlay';
import { presence } from '~/components/overlay/popup';
import { finished } from '~/shared/animation';
import { center, margin, place, type Side } from '~/shared/placement';
import { observe } from '~/shared/resize';
import { cool, wait, warm, type Axis, type Delay } from './utilities';
import '~/components/frame/scss/index.scss';


type A = Attributes & Options;

type Anchor = () => DOMRect;

// A trigger spread with 'bind()', registered while it is rendered.
type Bound = {
    content: Content,
    index: number
};

// Rendered afresh on every open unless 'persist' keeps it, so templates come as a function; a node would only render
// once.
type Content = (() => Renderable<unknown>) | number | string;

type Delegate = {
    // A trigger's content, rendered on every open; defaults to its 'data-tooltip'.
    content?: (trigger: HTMLElement) => Renderable<unknown>,
    // Sits past the container's own edge, in line with the trigger, so every tooltip along a row or column lines up:
    // beside the container on the 'x' axis, else above or below it. Otherwise it anchors on the trigger itself.
    edge?: boolean,
    selector?: string
};

// What the tooltip says on a trigger; undefined leaves the attribute off.
type Described = {
    controls: string | undefined,
    describedby: string | undefined,
    expanded: string | undefined
};

// A trigger's bindings, held while any shared tooltip ('by', their ids) describes it. The trigger is rendered by
// someone else, who removes it without knowing about them, so they are released as soon as no tooltip needs them.
type Description = {
    by: Set<string>,
    dispose: VoidFunction,
    state: Described
};

// 'travel' is the way it slides in or out; left unset, the frame's own default applies.
type Layer = {
    content: Content,
    element?: HTMLElement,
    state: { active: boolean, leaving: boolean, travel: { x: number, y: number } | null }
};

type Options = {
    // Keeps it on that axis: beside its triggers ('x') or above and below them ('y'); left out, either. Within it, the
    // tooltip reopens on the side it last opened on while that still fits, else on the side with more room. 'c' opens
    // it over its trigger instead, centered on the trigger's center.
    axis?: Axis,
    delay?: Delay,
    // Clicking anything inside that matches this selector closes it; 'a[href]', so following a link leaves nothing
    // open behind it.
    dismiss?: string,
    // Content the pointer can move into and use: taps and keys toggle it, and Tab walks into it.
    interactive?: boolean,
    // Renders the surface on its first open, and each trigger's content the first time it shows, then keeps them,
    // hidden, through every close after; content goes once its trigger has left the document.
    persist?: boolean,
    state?: State,
    // Content slides over between triggers as a 'frame--swap'; off, it switches in place.
    swap?: boolean
};

type State = {
    active: boolean,
    // The open trigger, numbered in 'bind()' order; -1 while closed or open on a trigger that isn't bound. Setting it
    // opens that trigger.
    index: number
};

type Target = {
    anchor: Anchor,
    content: Content,
    trigger: HTMLElement
};


const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const TRIGGER_STATE = Symbol('tooltip.shared.trigger');


let uid = 0;


// A delegated trigger is found among markup this module doesn't render, so a trigger carries its store while a tooltip
// describes it. Seeded from the trigger's own attributes, so binding it changes nothing until the tooltip does.
function described(trigger: HTMLElement, by: string) {
    let store = trigger as HTMLElement & { [TRIGGER_STATE]?: Description },
        description = store[TRIGGER_STATE] ??= root((dispose) => {
            let state: Described = reactive({
                controls: trigger.getAttribute('aria-controls') ?? undefined,
                describedby: trigger.getAttribute('aria-describedby') ?? undefined,
                expanded: trigger.getAttribute('aria-expanded') ?? undefined
            });

            setProperties(trigger as Bindable, {
                'aria-controls': () => state.controls,
                'aria-describedby': () => state.describedby,
                'aria-expanded': () => state.expanded
            });

            return { by: new Set<string>(), dispose, state };
        }, null);

    description.by.add(by);

    return description.state;
}

// Once the closing values are written, lets go of the bindings if no tooltip has taken the trigger up again. Waits a
// microtask: a close can come from a trigger's own disconnect, in the middle of the template disposing it.
function undescribed(trigger: HTMLElement, by: string) {
    let store = trigger as HTMLElement & { [TRIGGER_STATE]?: Description },
        description = store[TRIGGER_STATE];

    if (!description?.by.delete(by) || description.by.size) {
        return;
    }

    queueMicrotask(() => {
        flush();

        if (store[TRIGGER_STATE] !== description || description.by.size) {
            return;
        }

        delete store[TRIGGER_STATE];
        description.dispose();
    });
}

// One tooltip shared by every trigger bound to it: it opens on the first after the open delay, then glides between
// them while its content slides over. 'bind()' makes one element a trigger, 'delegate()' every matching descendant of
// a container. 'render()' places the surface, carrying the remaining attributes; it lives in the top layer, so no
// ancestor clips it, but still inherits custom properties from wherever it is rendered.
const shared = ({ axis, delay: { close: closing = 0, open: opening = 0 } = {}, dismiss, interactive = false, persist = false, state = reactive({ active: false, index: -1 }), swap: swapping = true, ...attributes }: A = {}) => {
    let active: Layer | null = null,
        bound = new Map<HTMLElement, Bound>(),
        box: HTMLElement | undefined,
        count = 0,
        current: Target | null = null,
        element: HTMLElement | undefined,
        id = `tooltip-shared-${++uid}`,
        // Each trigger's layer while 'persist' holds it.
        kept = new Map<HTMLElement, Layer>(),
        last: Target | null = null,
        layers = new ReactiveArray<Layer>(),
        leaving: Layer | null = null,
        mounted = presence(),
        next: Target | null = null,
        pointer = 'mouse',
        presentation = reactive({ active: false }),
        // The surface is in the top layer: open, or still playing its close.
        shown = false,
        timer: ReturnType<typeof setTimeout> | undefined,
        unobserve: VoidFunction | undefined,
        // Where the surface sits and how it moves, bound on it; undefined leaves each to the stylesheet. Kept here, so a
        // remounted surface binds it as it last stood.
        view = reactive({
            gliding: false,
            height: undefined as string | undefined,
            instant: false,
            origin: undefined as string | undefined,
            side: undefined as Side | undefined,
            width: undefined as string | undefined,
            x: undefined as string | undefined,
            y: undefined as string | undefined
        }),
        waiting: VoidFunction | undefined,
        // The layer whose content the box is sized to while it shows.
        watched: Layer | null = null;

    let stack = () => html.reactive(layers, (layer) => html`
            <span
                class='tooltip-shared-layer frame ${swapping && 'frame--swap'}'
                ${swapping
                    ? {
                        class: [
                            () => layer.state.active && '--active',
                            () => layer.state.leaving && 'frame--swap-leaving'
                        ],
                        style: () => layer.state.travel && `--translate-x: ${layer.state.travel.x}; --translate-y: ${layer.state.travel.y};`
                    }
                    : {
                        class: () => layer.state.active && '--active'
                    }
                }
            >
                ${layer.content}
            </span>
        `);

    // One trigger per call: its number, for 'state.index', is the order 'bind()' was called in.
    function bind(content: Content): Attributes {
        let index = count++;

        let attributes: Attributes = {
            onconnect: (trigger: HTMLElement) => {
                bound.set(trigger, { content, index });
            },
            ondisconnect: (trigger: HTMLElement) => {
                if (current?.trigger === trigger || next?.trigger === trigger) {
                    close();
                }

                bound.delete(trigger);

                let layer = kept.get(trigger);

                // One still showing goes once its close has played out.
                if (layer && layer !== active && layer !== leaving) {
                    kept.delete(trigger);
                    drop(layer);
                }
            },
            // Keyboard focus only; a click focuses too, and hover already covers the pointer.
            onfocusin: (e: FocusEvent) => {
                if ((e.target as Element).matches(':focus-visible')) {
                    open(e.currentTarget as HTMLElement, content);
                }
            },
            onfocusout: (e: FocusEvent) => {
                if (!inside(e.relatedTarget as Node | null)) {
                    release(e.currentTarget as HTMLElement);
                }
            },
            onpointerout: (e: PointerEvent) => {
                let related = e.relatedTarget as Node | null,
                    trigger = e.currentTarget as HTMLElement;

                if (e.pointerType === 'touch' || trigger.contains(related) || inside(related)) {
                    return;
                }

                release(trigger);
            },
            onpointerover: (e: PointerEvent) => {
                let trigger = e.currentTarget as HTMLElement;

                // Taps have no hover, so interactive content waits for the click.
                if ((interactive && e.pointerType === 'touch') || trigger.contains(e.relatedTarget as Node | null)) {
                    return;
                }

                request(trigger, content);
            }
        };

        if (!interactive) {
            return attributes;
        }

        return {
            ...attributes,
            'aria-expanded': 'false',
            onclick: (e: MouseEvent) => {
                let trigger = e.currentTarget as HTMLElement;

                // A mouse has already opened it by hovering; taps and keys toggle.
                if (current?.trigger === trigger && (e.detail === 0 || pointer === 'touch')) {
                    close();
                }
                else {
                    open(trigger, content);
                }
            },
            // The surface is rendered elsewhere in the document, so Tab is carried into it from its trigger.
            onkeydown: (e: KeyboardEvent) => {
                let first = current?.trigger === e.currentTarget ? active?.element?.querySelector<HTMLElement>(FOCUSABLE) : null;

                if (e.key !== 'Tab' || e.shiftKey || !first) {
                    return;
                }

                e.preventDefault();
                first.focus();
            },
            onpointerdown: (e: PointerEvent) => {
                pointer = e.pointerType;
            }
        };
    }

    function cancel() {
        clearTimeout(timer);
        timer = undefined;
        waiting?.();
        waiting = undefined;
        next = null;
    }

    function close() {
        cancel();

        if (!box || !current || !element) {
            return;
        }

        if (opening) {
            cool();
        }

        describe(current.trigger, false);
        current = null;
        state.active = false;
        state.index = -1;
        view.instant = false;
        presentation.active = false;
    }

    // Rendered at once, so the caller can measure it; a layer that slides in starts out displaced by 'travel'.
    function create(box: HTMLElement, content: Content, travel: Layer['state']['travel']) {
        let layer: Layer = { content, state: reactive({ active: false, leaving: false, travel }) };

        layers.push(layer);
        flush();
        // The box holds only the stack, so a pushed layer is its last child.
        layer.element = box.lastElementChild as HTMLElement;

        return layer;
    }

    // Spread on a container: every descendant matching 'selector' is a trigger, found as the pointer or focus reaches
    // it. One set of listeners however many there are, and triggers rendered later just work. Crossing the gaps between
    // them keeps the tooltip; it lets go once the pointer or focus leaves the container.
    function delegate({ content = (trigger) => trigger.dataset.tooltip ?? '', edge = false, selector = '[data-tooltip]' }: Delegate = {}): Attributes {
        function find(container: HTMLElement, node: EventTarget | null): Target | undefined {
            let trigger = (node as Element | null)?.closest?.<HTMLElement>(selector);

            if (!trigger || !container.contains(trigger)) {
                return;
            }

            return {
                anchor: () => {
                    let rect = trigger.getBoundingClientRect();

                    if (!edge) {
                        return rect;
                    }

                    let box = container.getBoundingClientRect();

                    return axis !== 'x'
                        ? new DOMRect(rect.left, box.top, rect.width, box.height)
                        : new DOMRect(box.left, rect.top, box.width, rect.height);
                },
                content: () => content(trigger),
                trigger
            };
        }

        return {
            onfocusin: (e: FocusEvent) => {
                let target = find(e.currentTarget as HTMLElement, e.target);

                if (target && (e.target as Element).matches(':focus-visible')) {
                    open(target.trigger, target.content, target.anchor);
                }
            },
            onfocusout: (e: FocusEvent) => {
                let related = e.relatedTarget as Node | null;

                if (!(e.currentTarget as HTMLElement).contains(related) && !inside(related)) {
                    release();
                }
            },
            // Lifting a finger fires pointerleave, so a tapped tooltip stays until a tap lands elsewhere.
            onpointerleave: (e: PointerEvent) => {
                if (e.pointerType !== 'touch' && !inside(e.relatedTarget as Node | null)) {
                    release();
                }
            },
            onpointerover: (e: PointerEvent) => {
                let target = find(e.currentTarget as HTMLElement, e.target);

                if (target) {
                    request(target.trigger, target.content, target.anchor);
                }
            }
        };
    }

    function describe(trigger: HTMLElement, on: boolean) {
        if (interactive) {
            let store = described(trigger, id);

            store.controls = on ? id : undefined;
            store.expanded = on ? 'true' : 'false';
            trigger.classList.toggle('--active', on);
        }
        // A decorative surface repeats the trigger's own name, so it isn't announced twice.
        else if (element?.getAttribute('aria-hidden') !== 'true') {
            described(trigger, id).describedby = on ? id : undefined;
        }
        else {
            return;
        }

        if (!on) {
            undescribed(trigger, id);
        }
    }

    function drop(layer: Layer | null) {
        if (!layer) {
            return;
        }

        let index = layers.indexOf(layer);

        if (watched === layer) {
            unwatch();
        }

        if (index !== -1) {
            layers.splice(index, 1);
        }
    }

    // A hover delay has no surface yet, but Escape still cancels the request.
    function escape(e: KeyboardEvent) {
        if (e.key === 'Escape' && !current) {
            close();
        }
    }

    // Once the close has played out: the surface unmounts, and every layer with it. A persisted surface keeps the
    // layers whose triggers are still in the document.
    function hide() {
        if (persist) {
            retire(active);
            retire(leaving);

            for (let [trigger, layer] of kept) {
                if (!trigger.isConnected) {
                    kept.delete(trigger);
                    drop(layer);
                }
            }
        }
        else {
            layers.splice(0, layers.length);
        }

        active = null;
        leaving = null;
        unwatch();
        shown = false;
    }

    function indexOf(trigger: HTMLElement) {
        return bound.get(trigger)?.index ?? -1;
    }

    function inside(node: Node | null) {
        return !!node && (!!current?.trigger.contains(node) || (interactive && !!element?.contains(node)));
    }

    // Sizes the box to the content and places it against the anchor. Opening, popup only commits the closed styles once
    // this placement has been written, so the entrance starts from it.
    function measure() {
        if (!active?.element || !box || !current || !element) {
            return;
        }

        let anchor = current.anchor(),
            height = active.element.offsetHeight,
            width = active.element.offsetWidth;

        if (axis === 'c') {
            let { x, y } = center({ anchor, height, margin: margin(element), width });

            view.height = `${height}px`;
            // Scales out of the anchor's center, even when the box is pushed off it to stay on screen.
            view.origin = `${anchor.left + anchor.width / 2 - x}px ${anchor.top + anchor.height / 2 - y}px`;
            view.side = undefined;
            view.width = `${width}px`;
            view.x = `${x}px`;
            view.y = `${y}px`;
            return;
        }

        // The side it lands on takes this as its padding, so it's read from the spacer rather than the padding the last
        // side left.
        let gap = parseFloat(getComputedStyle(element).getPropertyValue('--spacer')) || 0,
            { side, x, y } = place({ anchor, axis, gap, height, margin: margin(element), side: view.side, width });

        // The surface carries the gap as its padding on the anchor side, so it starts at the anchor.
        if (side === 'e') {
            x -= gap;
        }
        else if (side === 's') {
            y -= gap;
        }

        view.height = `${height}px`;
        // Scales out of the anchor itself, even when the box is pushed sideways.
        view.origin = side === 'n' || side === 's'
            ? `${anchor.left + anchor.width / 2 - x}px ${side === 'n' ? '100%' : '0%'}`
            : `${side === 'e' ? '0%' : '100%'} ${anchor.top + anchor.height / 2 - y}px`;
        view.side = side;
        view.width = `${width}px`;
        view.x = `${x}px`;
        view.y = `${y}px`;
    }

    // Opens on 'trigger' at once, as keyboard focus and clicks do.
    function open(trigger: HTMLElement, content: Content, anchor: Anchor = () => trigger.getBoundingClientRect()) {
        if (current?.trigger === trigger) {
            cancel();
            return;
        }

        show({ anchor, content, trigger });
    }

    // Given a trigger, only lets go of that trigger's tooltip: clicking one trigger blurs the last, and that blur
    // mustn't cancel or close the one just requested.
    function release(trigger?: HTMLElement) {
        if (trigger && trigger !== current?.trigger && trigger !== next?.trigger) {
            return;
        }

        waiting?.();
        waiting = undefined;
        next = null;

        if (!current || timer) {
            return;
        }

        if (!closing) {
            close();
            return;
        }

        timer = setTimeout(close, closing);
    }

    // Spans, so it can be rendered inside running text. The surface is rendered only while it shows or plays its close.
    function render() {
        let popup = overlay.popup({
            contains: (_, node) => inside(node),
            dismissOn: interactive ? dismiss : undefined,
            ondismiss: (reason) => {
                let trigger = current?.trigger,
                    within = !!element?.contains(document.activeElement);

                if (reason === 'escape' && within) {
                    trigger?.focus();
                }

                // Return focus while this trigger is still current, so its focus handler cannot reopen the popup.
                close();
            },
            onclosed: hide,
            onopen: measure,
            persist,
            popover: true,
            presence: mounted,
            state: presentation
        });
        // Interactive content names itself (its trigger points at it through 'aria-controls') and takes the pointer
        // and focus. Kept out of the literal below, which compiles each handler to a listener even when unset.
        let mode: Attributes = interactive
            ? {
                onfocusout: (e: FocusEvent) => {
                    if (!inside(e.relatedTarget as Node | null)) {
                        release();
                    }
                },
                // Tab past either end hands focus back to the trigger; going forward, the browser then carries on to
                // whatever follows it.
                onkeydown: (e: KeyboardEvent) => {
                    if (e.key !== 'Tab' || !active?.element || !current) {
                        return;
                    }

                    let focusable = active.element.querySelectorAll<HTMLElement>(FOCUSABLE);

                    if (document.activeElement !== focusable[e.shiftKey ? 0 : focusable.length - 1]) {
                        return;
                    }

                    if (e.shiftKey) {
                        e.preventDefault();
                    }

                    current.trigger.focus();
                },
                onpointerout: (e: PointerEvent) => {
                    if (e.pointerType !== 'touch' && !inside(e.relatedTarget as Node | null)) {
                        release();
                    }
                },
                onpointerover: () => {
                    clearTimeout(timer);
                    timer = undefined;
                }
            }
            : { role: 'tooltip' };

        return html`${() => mounted.mounted && html`
            <span
                class='tooltip-shared --surface ${interactive && 'tooltip-shared--interactive'}'
                id='${id}'
                popover='manual'
                ${attributes}
                ${mode}
                ${{
                    class: () => [
                        view.gliding && 'tooltip-shared--gliding',
                        view.instant && 'tooltip-shared--instant',
                        view.side && `tooltip-shared--${view.side}`
                    ],
                    // Captured, so scrolling any container the trigger sits in moves the tooltip along with it.
                    onconnect: (_: HTMLElement, on) => {
                        on(window, 'scroll', () => {
                            if (shown) {
                                reposition();
                            }
                        }, { capture: true, passive: true });
                    },
                    onwindowresize: () => {
                        if (shown) {
                            reposition();
                        }
                    },
                    // Taken as it binds: a surface just mounted is measured and filled before 'onconnect' runs, a frame
                    // on.
                    style: (el: HTMLElement) => {
                        element = el;

                        return {
                            '--shared-height': view.height,
                            '--shared-origin': view.origin,
                            '--shared-width': view.width,
                            '--shared-x': view.x,
                            '--shared-y': view.y
                        };
                    }
                }}
                ${popup}
            >
                <span
                    class='tooltip-shared-box'
                    ${{
                        class: (el: HTMLElement) => {
                            box = el;
                        }
                    }}
                >${stack()}</span>
            </span>
        `}`;
    }

    // Out of sight: dropped, or kept for its trigger's next open.
    function retire(layer: Layer | null) {
        if (!layer) {
            return;
        }

        if (!persist) {
            drop(layer);
            return;
        }

        if (watched === layer) {
            unwatch();
        }

        layer.state.active = false;
        layer.state.leaving = false;
    }

    function reposition() {
        if (!current || !element) {
            return;
        }

        if (!current.trigger.isConnected) {
            close();
            return;
        }

        // Follows the trigger exactly; a glide would trail behind the scroll.
        measure();
        view.gliding = false;
    }

    // Opens on 'trigger' after the open delay. While showing, or still closing, it moves over at once; while a wait
    // is running, the wait keeps its time and opens on the latest trigger.
    function request(trigger: HTMLElement, content: Content, anchor: Anchor = () => trigger.getBoundingClientRect()) {
        clearTimeout(timer);
        timer = undefined;

        if (current?.trigger === trigger) {
            return;
        }

        let target = { anchor, content, trigger };

        if (shown) {
            show(target);
            return;
        }

        next = target;

        if (waiting) {
            return;
        }

        let stop = wait(opening, () => {
            waiting?.();
            waiting = undefined;

            if (next) {
                show(next);
            }
        });

        if (stop) {
            document.addEventListener('keydown', escape);
            waiting = () => {
                stop();
                document.removeEventListener('keydown', escape);
            };
        }
    }

    // Mounts the surface first, so the content renders into it and is measured before it opens.
    function show(target: Target) {
        if (!mounted.mounted) {
            mounted.preparing = true;
            flush();
        }

        if (!box || !element) {
            mounted.preparing = false;
            return;
        }

        let from = (current ?? last)?.anchor(),
            glide = shown,
            previous = current,
            same = last?.trigger === target.trigger;

        cancel();

        if (previous) {
            describe(previous.trigger, false);
        }

        shown = true;
        current = last = target;
        view.gliding = glide;
        view.instant = !glide && opening > 0 && warm();

        // Reopened on the same trigger before its close finished: the content is still there.
        if (!same || !active) {
            swap(target, from, glide);
        }

        mounted.preparing = false;

        if (!presentation.active) {
            presentation.active = true;
            // Overlay shows and places the popover before committing its closed styles and starting the entrance.
            flush();
        }
        else {
            measure();
        }

        state.index = indexOf(target.trigger);
        state.active = true;
        describe(target.trigger, true);
    }

    // Content moves with the trip between triggers, in any direction: the incoming layer starts displaced along it
    // and settles into place while the outgoing one carries on out the far side. No trip, as on a reopen, just fades.
    function swap(target: Target, from: DOMRect | undefined, animate: boolean) {
        if (!box) {
            return;
        }

        let to = target.anchor(),
            x = 0,
            y = 0;

        if (from) {
            let dx = to.left + to.width / 2 - (from.left + from.width / 2),
                dy = to.top + to.height / 2 - (from.top + from.height / 2),
                distance = Math.hypot(dx, dy);

            if (distance) {
                x = dx / distance;
                y = dy / distance;
            }
        }

        // Only the latest outgoing layer stays; a sweep across many triggers would otherwise stack them up.
        retire(leaving);
        leaving = null;

        if (active && animate) {
            let outgoing = active;

            outgoing.state.active = false;
            outgoing.state.leaving = true;
            outgoing.state.travel = { x, y };
            leaving = outgoing;

            // Once its classes have landed and started the exit.
            queueMicrotask(() => {
                if (outgoing.element) {
                    void finished(outgoing.element).then(() => {
                        if (leaving === outgoing) {
                            retire(outgoing);
                            leaving = null;
                        }
                    });
                }
            });
        }
        else {
            retire(active);
        }

        let travel = animate ? { x, y } : null,
            layer = kept.get(target.trigger);

        if (layer) {
            layer.state.travel = travel;
        }
        else {
            layer = create(box, target.content, travel);

            if (persist) {
                kept.set(target.trigger, layer);
            }
        }

        let node = layer.element;

        active = layer;

        if (!node) {
            return;
        }

        if (animate) {
            layer.state.travel = travel;
            flush();

            // Commits the start position, so the layer slides in from it.
            node.getBoundingClientRect();
        }

        layer.state.active = true;
        flush();

        // Content that changes size while showing (a live count, an image loading) resizes the box with it.
        unwatch();
        unobserve = observe(node, measure);
        watched = layer;
    }

    function unwatch() {
        unobserve?.();
        unobserve = undefined;
        watched = null;
    }

    onCleanup(() => {
        close();
        unwatch();
    });

    // Driven through 'state' from outside. Both return nothing on purpose: an effect's value is a dependency of
    // whatever renders this, which would re-render on every open and close.
    effect(() => {
        if (!state.active && current) {
            untrack(close);
        }
    });

    effect(() => {
        let index = state.index;

        untrack(() => {
            let showing = current ? indexOf(current.trigger) : -1;

            if (index === showing) {
                return;
            }

            if (index === -1) {
                close();
                return;
            }

            for (let [trigger, entry] of bound) {
                if (entry.index === index) {
                    // After this pass, so the content's start position commits before it slides in.
                    queueMicrotask(() => open(trigger, entry.content));
                    return;
                }
            }

            // No such trigger rendered: back to what is showing.
            state.index = showing;
        });
    });

    return { bind, close, delegate, open, release, render, request };
};


export default shared;
export type { Content, Delegate, Options, State };
