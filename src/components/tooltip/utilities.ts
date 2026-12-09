import { flush, onCleanup, reactive, root } from '@esportsplus/reactivity';
import { html, render, setProperties, type Element as Bound } from '@esportsplus/template';
import { scope } from '~/components/overlay/popup';
import { follow } from '~/shared/follow';
import { center, expand, margin, place, type Axis as Beside, type Corner, type Side } from '~/shared/placement';
import { viewport } from '~/shared/viewport';


// Beside the trigger ('x'), above and below it ('y'), or over it, centered on its center ('c').
type Axis = 'c' | Beside;

// Milliseconds the pointer rests on a trigger before it opens, and is away before it closes; either left out is instant.
type Delay = {
    close?: number,
    open?: number
};

// Where 'position()' put in-flow content, in its trigger's box: its corner, the width it measured at, the room it has,
// and the point it scales from. 'side' (it travels in from there) and an expanding one's 'corner' are where it last
// opened, which it keeps while it still fits.
type Placed = {
    // Lifted content's trigger, the point on its border box in the viewport that its place is measured from.
    anchorX: number | undefined;
    anchorY: number | undefined;
    corner: Corner | undefined;
    maxHeight: number | undefined;
    maxWidth: number | undefined;
    origin: string | undefined;
    // Where that point sits across and down the trigger (0, 0.5 or 1): the edge the content lines up with, so it stays
    // put when the trigger's own size changes, like a figure growing a digit.
    pinX: number;
    pinY: number;
    placed: boolean;
    // Transitions are off while it moves, so it never slides between places.
    placing: boolean;
    side: Side | undefined;
    width: number | undefined;
    x: number;
    y: number;
};

// The shape a morph grows out of and closes onto, as insets on the tooltip's own box, and whether its transitions are
// off while that shape is put in place.
type Shape = {
    bottom: string | undefined;
    instant: boolean;
    left: string | undefined;
    radius: string | undefined;
    right: string | undefined;
    top: string | undefined;
};


// Surfaces that cover their trigger and grow out of it.
const EXPANDING = '.tooltip-content--expand, .tooltip-menu-panel--expand, .tooltip-message--expand';

// Referenced by '.tooltip.tooltip--morphing' in CSS; a missing reference is ignored until this exists.
const GOO = 'tooltip-morph-goo';

const MORPH_STATE = Symbol('tooltip.morph');

const PLACED_STATE = Symbol('tooltip.placed');

const TRAVEL: Record<Side, [number, number]> = { e: [1, 0], n: [0, -1], s: [0, 1], w: [-1, 0] };

// Just after a delayed tooltip closes, the next one skips its delay: the reader is browsing, not passing through.
const WARM_FOR = 500;


// Shared by every delayed tooltip, so the handoff works across separate triggers, groups and shared tooltips.
let closedAt = 0;


// Builds the content's bindings once and keeps them under 'key', owned by its popup host's mount scope so they are
// released as the content unmounts. An open usually starts in an event handler, under no owner, which would otherwise
// leave them bound to content the template has already removed.
function bind<T>(tooltip: HTMLElement, key: symbol, fn: () => T): T {
    let store = tooltip as HTMLElement & { [key: symbol]: T | undefined };

    return store[key] ??= root(() => {
        onCleanup(() => {
            store[key] = undefined;
        });

        return fn();
    }, scope(tooltip.closest<HTMLElement>('.tooltip, .tooltip-menu--layer') ?? tooltip));
}

function content(element: HTMLElement) {
    let candidates = element.querySelectorAll<HTMLElement>('.tooltip-content, .tooltip-message');

    for (let i = 0, n = candidates.length; i < n; i++) {
        if (candidates[i].closest('.tooltip') === element) {
            return candidates[i];
        }
    }
}

// Called when a delayed tooltip closes while open; starts the window 'warm()' reads.
function cool() {
    closedAt = Date.now();
}

// Blur then threshold the alpha so nearby shapes melt into one blob (the neck between trigger
// and tooltip), then lay the original 'over' it: the union keeps the trigger's own border-radius
// and only adds goo where the originals don't reach ('atop' would reshape them to the goo's
// rounder outline). The threshold's midpoint is alpha 0.5 so straight goo edges sit on the
// originals instead of just outside them. The region is fixed and oversized because the
// default one is the trigger's box, which would crop the tooltip.
function goo() {
    if (document.getElementById(GOO)) {
        return;
    }

    render(document.body, () => html`
        <svg aria-hidden='true' height='0' style='position: absolute;' width='0'>
            <filter color-interpolation-filters='sRGB' filterUnits='userSpaceOnUse' height='4000' id='${GOO}' width='4000' x='-2000' y='-2000'>
                <feGaussianBlur in='SourceGraphic' result='blur' stdDeviation='8' />
                <feColorMatrix in='blur' result='goo' type='matrix' values='1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -12' />
                <feComposite in='SourceGraphic' in2='goo' operator='over' />
            </filter>
        </svg>
    `);
}

// Lifts the content into the top layer, where no clipping or transformed ancestor reaches it, and keeps it on its
// trigger while it's open; 'overlay.popup' hides it again once its close has played out. A morph stays in flow, as its
// goo bridge is a filter on the trigger that can't reach the top layer. Returns the stop, or nothing for content it
// leaves in flow. Raw DOM, as the content is the consumer's markup.
function lift(element: HTMLElement, tooltip = content(element)) {
    if (!tooltip || tooltip.matches('.tooltip-content--morph, .tooltip-message--morph')) {
        return;
    }

    if (!tooltip.hasAttribute('popover')) {
        setProperties(tooltip as unknown as Bound, { popover: 'manual' });
    }

    if (!tooltip.matches(':popover-open')) {
        tooltip.showPopover();
    }

    return follow(element, () => {
        let rect = element.getBoundingClientRect(),
            state = placed(tooltip);

        state.anchorX = rect.left + rect.width * state.pinX;
        state.anchorY = rect.top + rect.height * state.pinY;
    });
}

// Seeds expanding surfaces and '--morph' tooltips with the trigger's box, then calls 'open' once
// that start shape has been painted; the returned function cancels a pending open.
function morph(element: HTMLElement, open: VoidFunction, tooltip = content(element), anchor = element) {
    if (!tooltip?.matches(`${EXPANDING}, .tooltip-content--morph, .tooltip-message--morph`)) {
        open();
        return;
    }

    // Expanding surfaces overlap the trigger, so only morph tooltips need the goo bridge.
    if (tooltip.matches('.tooltip-content--morph, .tooltip-message--morph')) {
        goo();
    }

    let fresh = !(tooltip as HTMLElement & { [MORPH_STATE]?: Shape })[MORPH_STATE],
        box = tooltip.getBoundingClientRect(),
        cancelled = false,
        frame = 0,
        rect = anchor.getBoundingClientRect(),
        scale = box.width / tooltip.offsetWidth || 1,
        state = shape(tooltip);

    // Content just mounted closed has started the close it plays from open, with nothing to close from; a reopen
    // mid-close keeps its close running.
    if (fresh) {
        let animations = tooltip.getAnimations();

        for (let i = 0, n = animations.length; i < n; i++) {
            if ((animations[i] as CSSAnimation).animationName === 'tooltip-morph-close') {
                animations[i].finish();
            }
        }
    }

    // Jump straight to the new start shape instead of transitioning into it. The insets place
    // the clip over the trigger; negative values reach outside the tooltip's own box.
    state.bottom = `${(box.bottom - rect.bottom) / scale}px`;
    state.instant = true;
    state.left = `${(rect.left - box.left) / scale}px`;
    state.radius = getComputedStyle(anchor).borderTopLeftRadius;
    state.right = `${(box.right - rect.right) / scale}px`;
    state.top = `${(rect.top - box.top) / scale}px`;

    // Apply the start shape once it has landed, while transitions are off; otherwise it is first styled
    // after they're restored and animates into the start shape instead of out of it. Read a microtask on,
    // after the pass that writes it, whether or not one is already running.
    queueMicrotask(() => {
        if (cancelled) {
            return;
        }

        tooltip.getBoundingClientRect();

        // Open on the next frame, restoring transitions in the same step: the read above committed
        // the start shape, so the open transitions out of it with only one frame of latency.
        frame = requestAnimationFrame(() => {
            state.instant = false;
            open();
        });
    });

    return () => {
        cancelled = true;
        cancelAnimationFrame(frame);
        state.instant = false;
    };
}

// Trigger event handler for bubbled transition/animation events. The goo filter reshapes
// everything it touches, so it's only on while the shape is moving; at rest the trigger and
// tooltip keep their exact edges. Opening is a clip-path transition, closing the
// 'tooltip-morph-close' animation. 'state.morphing' is bound to the trigger's 'tooltip--morphing' class.
function morphing(state: { morphing: boolean }, active: boolean) {
    return (e: AnimationEvent | TransitionEvent) => {
        let element = e.currentTarget as HTMLElement,
            tooltip = e.target as HTMLElement;

        if (tooltip.closest('.tooltip') !== element || !tooltip.matches('.tooltip-content--morph, .tooltip-message--morph')) {
            return;
        }

        if ('propertyName' in e ? e.propertyName === 'clip-path' : e.animationName === 'tooltip-morph-close') {
            state.morphing = active;
        }
    };
}

// Every 'morphing' handler a trigger spreads: starts turn the goo on, ends and cancels turn it off.
function morphs(state: { morphing: boolean }) {
    let start = morphing(state, true),
        stop = morphing(state, false);

    return {
        onanimationcancel: stop,
        onanimationend: stop,
        onanimationstart: start,
        ontransitioncancel: stop,
        ontransitionend: stop,
        ontransitionrun: start
    };
}

// Where content is placed from, in client pixels: inside the trigger's border in flow; lifted, the point on the trigger's
// border box at the edge it lines up with, which 'lift()' keeps current.
function pin(anchor: DOMRect, element: HTMLElement, lifted: boolean, scale: number, x: number, y: number, state: Placed) {
    if (!lifted) {
        return { left: anchor.left + element.clientLeft * scale, top: anchor.top + element.clientTop * scale };
    }

    state.pinX = x;
    state.pinY = y;

    return { left: anchor.left + anchor.width * x, top: anchor.top + anchor.height * y };
}

// Bound to the content's class and style once, the first time 'position()' places it.
function placed(tooltip: HTMLElement) {
    return bind(tooltip, PLACED_STATE, () => {
        let state: Placed = reactive({
                anchorX: undefined as number | undefined,
                anchorY: undefined as number | undefined,
                corner: undefined as Corner | undefined,
                maxHeight: undefined as number | undefined,
                maxWidth: undefined as number | undefined,
                origin: undefined as string | undefined,
                pinX: 0,
                pinY: 0,
                placed: false,
                placing: false,
                side: undefined as Side | undefined,
                width: undefined as number | undefined,
                x: 0,
                y: 0
            });

        setProperties(tooltip as Bound, {
            class: () => state.placed && '--placed',
            style: () => state.placed && {
                '--anchor-x': px(state.anchorX),
                '--anchor-y': px(state.anchorY),
                '--place-max-height': px(state.maxHeight),
                '--place-max-width': px(state.maxWidth),
                '--place-origin': state.origin,
                '--place-travel-x': state.side ? TRAVEL[state.side][0] : 0,
                '--place-travel-y': state.side ? TRAVEL[state.side][1] : 0,
                '--place-width': px(state.width),
                '--place-x': `${state.x}px`,
                '--place-y': `${state.y}px`,
                transition: state.placing ? 'none' : undefined
            }
        });

        return state;
    });
}

// Places in-flow content beside its trigger on the side it last opened on while it still fits there, else where there's
// room; '--expand' content covers the trigger instead, growing out of it toward the corner it last grew toward, or one
// with room. Either way it is capped to the room it has and kept off the viewport's edges. Measured at its natural
// width at the trigger's corner, which it then keeps wherever it lands; nothing paints in between. 'axis' keeps it beside
// the trigger ('x'), above and below it ('y'), or centered over it ('c'); '--expand' content given 'x' or 'y' grows only
// that way, centered on the trigger along the other. Content lifted into the top layer is placed from the trigger's
// border box in the viewport, which nothing scales; it moves along as 'lift()' updates that box's corner.
function position(element: HTMLElement, axis?: Axis, tooltip = content(element)) {
    if (!tooltip) {
        return;
    }

    let state = placed(tooltip);

    state.anchorX = undefined;
    state.anchorY = undefined;
    state.maxHeight = undefined;
    state.maxWidth = undefined;
    state.placed = true;
    state.placing = true;
    state.width = undefined;
    state.x = 0;
    state.y = 0;
    flush();

    let anchor = element.getBoundingClientRect(),
        lifted = tooltip.matches(':popover-open'),
        // A transformed ancestor (a dialog scaling open) skews client rects; scale back to layout pixels.
        scale = lifted ? 1 : anchor.width / element.offsetWidth || 1,
        height = tooltip.offsetHeight * scale,
        space = margin(tooltip),
        width = tooltip.offsetWidth;

    if (tooltip.matches(EXPANDING)) {
        let along = axis === 'c' ? undefined : axis,
            grown = expand({ anchor, axis: along, corner: state.corner, height, margin: space, width: width * scale }),
            edge = pin(
                anchor,
                element,
                lifted,
                scale,
                along === 'y' ? 0.5 : grown.corner[1] === 'e' ? 0 : 1,
                along === 'x' ? 0.5 : grown.corner[0] === 's' ? 0 : 1,
                state
            );

        state.corner = grown.corner;
        state.maxHeight = grown.maxHeight / scale;
        state.maxWidth = (viewport().width - space * 2) / scale;
        // Grows from the trigger's corner it covers, or from the middle of its edge when centered across it.
        state.origin = `${along === 'y' ? 'center' : grown.corner[1] === 'e' ? 'left' : 'right'} ${along === 'x' ? 'center' : grown.corner[0] === 's' ? 'top' : 'bottom'}`;
        state.x = (grown.x - edge.left) / scale;
        state.y = (grown.y - edge.top) / scale;
    }
    else if (axis === 'c') {
        let centered = center({ anchor, height, margin: space, width: width * scale }),
            edge = pin(anchor, element, lifted, scale, 0.5, 0.5, state),
            x = (centered.x - edge.left) / scale,
            y = (centered.y - edge.top) / scale;

        state.maxHeight = centered.maxHeight / scale;
        state.maxWidth = centered.maxWidth / scale;
        // Scales out of the trigger's center, even when the content is pushed off it to stay on screen.
        state.origin = `${(anchor.left + anchor.width / 2 - edge.left) / scale - x}px ${(anchor.top + anchor.height / 2 - edge.top) / scale - y}px`;
        state.side = undefined;
        state.x = x;
        state.y = y;
    }
    else {
        let { maxHeight, maxWidth, side, x, y } = place({
                anchor,
                axis,
                gap: (parseFloat(getComputedStyle(tooltip).getPropertyValue('--spacer')) || 0) * scale,
                height,
                margin: space,
                side: state.side,
                width: width * scale
            });

        let edge = pin(anchor, element, lifted, scale, side === 'e' ? 1 : side === 'w' ? 0 : 0.5, side === 's' ? 1 : side === 'n' ? 0 : 0.5, state);

        x = (x - edge.left) / scale;
        y = (y - edge.top) / scale;

        state.maxHeight = maxHeight / scale;
        state.maxWidth = maxWidth / scale;
        // Scales out of the trigger itself, even when the content is pushed sideways.
        state.origin = side === 'n' || side === 's'
            ? `${(anchor.left + anchor.width / 2 - edge.left) / scale - x}px ${side === 'n' ? '100%' : '0%'}`
            : `${side === 'e' ? '0%' : '100%'} ${(anchor.top + anchor.height / 2 - edge.top) / scale - y}px`;
        state.side = side;
        state.x = x;
        state.y = y;
    }

    state.anchorX = lifted ? anchor.left + anchor.width * state.pinX : undefined;
    state.anchorY = lifted ? anchor.top + anchor.height * state.pinY : undefined;
    state.width = width;
    flush();

    // The closed state at its new place commits with transitions off, so the open travels out from the trigger rather
    // than sliding over from wherever the content last rested.
    tooltip.getBoundingClientRect();
    state.placing = false;
    flush();
}

function px(value: number | undefined) {
    return value === undefined ? undefined : `${value}px`;
}

// The tooltip's morph shape, bound to its style once, the first time anything shapes it; 'morph()' seeds it and a
// closing owner may move it.
function shape(tooltip: HTMLElement) {
    return bind(tooltip, MORPH_STATE, () => {
        let state: Shape = reactive({
                bottom: undefined as string | undefined,
                instant: false,
                left: undefined as string | undefined,
                radius: undefined as string | undefined,
                right: undefined as string | undefined,
                top: undefined as string | undefined
            });

        setProperties(tooltip as Bound, {
            style: () => ({
                '--morph-bottom': state.bottom,
                '--morph-left': state.left,
                '--morph-radius': state.radius,
                '--morph-right': state.right,
                '--morph-top': state.top,
                transition: state.instant ? 'none' : undefined
            })
        });

        return state;
    });
}

// Runs 'open' after 'delay', or at once when there is none or while warm; returns a cancel for a pending open.
function wait(delay: number, open: VoidFunction) {
    if (!delay || warm()) {
        open();
        return;
    }

    let timer = setTimeout(open, delay);

    return () => clearTimeout(timer);
}

function warm() {
    return Date.now() - closedAt < WARM_FOR;
}


export { content, cool, lift, morph, morphs, position, px, shape, wait, warm };
export type { Axis, Delay };
