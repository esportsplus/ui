import { component, html, setProperties, type Attributes, type Renderable } from '@esportsplus/template';
import { flush, onCleanup, reactive } from '@esportsplus/reactivity';
import overlay from '~/components/overlay';
import { presence } from '~/components/overlay/popup';
import { bound } from '~/shared/bound';
import { content as find, cool, lift, morph, morphs, position, wait, warm, type Axis, type Delay } from './utilities';


type A = Attributes & Options & {
    onanimationcancel?: never,
    onanimationend?: never,
    onanimationstart?: never,
    ondocumentkeydown?: never,
    onfocusin?: never,
    onfocusout?: never,
    onmouseout?: never,
    onmouseover?: never,
    onpointermove?: never,
    ontransitioncancel?: never,
    ontransitionend?: never,
    ontransitionrun?: never
};

type Options = {
    // Keeps the content beside the trigger ('x'), above and below it ('y'), or centered over it ('c'); left out, beside
    // or above and below.
    axis?: Axis,
    // The surface, a '.tooltip-content' or '.tooltip-message', rendered afresh on every open unless 'persist' keeps it.
    content: () => Renderable<unknown>,
    // Keyboard focus never waits for the open delay.
    delay?: Delay,
    // Renders the content on its first open and keeps it, hidden, through every close after.
    persist?: boolean,
    state?: { active: boolean }
};

type Point = [number, number];


const SAFE_STATE = Symbol('tooltip.safe');


// The cone a lifted surface draws on its own backdrop.
function cone(surface: HTMLElement) {
    return bound(surface, SAFE_STATE, (element) => {
        let state = reactive({ area: '' });

        setProperties(element, { style: () => state.area && `--safe-area: ${state.area}` });

        return state;
    });
}

function cross(o: Point, a: Point, b: Point) {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

// Andrew's monotone chain: convex hull of the pointer and the tooltip corners.
function hull(points: Point[]) {
    let lower: Point[] = [],
        upper: Point[] = [];

    points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

    for (let i = 0, n = points.length; i < n; i++) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], points[i]) <= 0) {
            lower.pop();
        }

        lower.push(points[i]);
    }

    for (let i = points.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], points[i]) <= 0) {
            upper.pop();
        }

        upper.push(points[i]);
    }

    lower.pop();
    upper.pop();

    return lower.concat(upper);
}

function safe(element: HTMLElement, x: number, y: number) {
    let rect = element.getBoundingClientRect();

    // Only follow the pointer while it is over the trigger; once it enters the
    // cone the apex stays put, so drifting sideways leaves the shape and closes.
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
        return;
    }

    let tooltip = find(element);

    if (!tooltip) {
        return;
    }

    let box = tooltip.getBoundingClientRect(),
        left = Math.min(x, box.left),
        points = hull([[x, y], [box.left, box.top], [box.right, box.top], [box.right, box.bottom], [box.left, box.bottom]]),
        polygon = '',
        top = Math.min(y, box.top);

    // Lifted content draws the cone on its own backdrop, in viewport coordinates, from the top layer: a box on the
    // trigger reaching out to it would stretch a scrolling ancestor, which a wheel over the trigger then scrolls.
    if (tooltip.matches(':popover-open')) {
        for (let i = 0, n = points.length; i < n; i++) {
            polygon += `${i ? ', ' : ''}${points[i][0]}px ${points[i][1]}px`;
        }

        cone(tooltip).area = `polygon(${polygon})`;

        return '';
    }

    for (let i = 0, n = points.length; i < n; i++) {
        polygon += `${i ? ', ' : ''}${points[i][0] - left}px ${points[i][1] - top}px`;
    }

    return `
        --safe-area: polygon(${polygon});
        --safe-height: ${Math.max(y, box.bottom) - top}px;
        --safe-left: ${left - rect.left - element.clientLeft}px;
        --safe-top: ${top - rect.top - element.clientTop}px;
        --safe-width: ${Math.max(x, box.right) - left}px;
    `;
}


// The hover behaviour without an element of its own: spread 'attributes' on any '.tooltip' element and render
// 'surface' inside it, which holds the content while it shows.
function trigger({ axis, content, delay: { close: closing = 0, open: opening = 0 } = {}, persist = false, state = reactive({ active: false }) }: Options) {
    let following: VoidFunction | undefined,
        leaving: ReturnType<typeof setTimeout> | undefined,
        local = reactive({ instant: false, morphing: false, safe: '' }),
        morphed: VoidFunction | undefined,
        mounted = presence(),
        pending: VoidFunction | undefined,
        surface: HTMLElement | undefined,
        x = 0,
        y = 0;

    function close() {
        clearTimeout(leaving);
        leaving = undefined;
        morphed?.();
        morphed = undefined;
        pending?.();
        pending = undefined;
        if (surface) {
            cone(surface).area = '';
        }

        surface = undefined;

        if (opening && state.active) {
            cool();
        }

        state.active = false;
        mounted.preparing = false;
    }

    // Rendered first, so it is lifted, placed and seeded before it opens.
    function open(element: HTMLElement) {
        pending = undefined;
        mounted.preparing = true;
        flush();
        following?.();
        following = lift(element);
        surface = find(element);
        position(element, axis);
        morphed = morph(element, () => {
            morphed = undefined;
            state.active = true;
            mounted.preparing = false;
        });
    }

    // A wait that hasn't opened yet is dropped at once; only a showing tooltip waits out the close delay.
    function release() {
        pending?.();
        pending = undefined;

        if (!closing || !(state.active || morphed)) {
            close();
            return;
        }

        leaving ??= setTimeout(close, closing);
    }

    function stay() {
        clearTimeout(leaving);
        leaving = undefined;
    }

    onCleanup(() => {
        clearTimeout(leaving);
        following?.();
        morphed?.();
        pending?.();
    });

    let handlers = morphs(local),
        popup = overlay.popup({
            // Stops following once the close has played out and the content has left the top layer.
            onclosed: () => {
                following?.();
                following = undefined;
            },
            ondismiss: close,
            pending: () => !!(pending || morphed),
            persist,
            popover: true,
            presence: mounted,
            state,
            target: find
        });

    let attributes = [popup, handlers, {
        class: [
            () => state.active && local.instant && 'tooltip--instant',
            () => local.morphing && 'tooltip--morphing',
            'tooltip--lift'
        ],
        onfocusin: (e: FocusEvent) => {
            stay();

            if (state.active || morphed || !(e.target as Element).matches(':focus-visible')) {
                return;
            }

            pending?.();
            local.instant = false;
            open(e.currentTarget as HTMLElement);
        },
        onfocusout: (e: FocusEvent) => {
            if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) {
                release();
            }
        },
        onmouseout: (e: MouseEvent) => {
            if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) {
                release();
            }
        },
        onmouseover: (e: MouseEvent) => {
            let element = e.currentTarget as HTMLElement;

            // Moving between the trigger and its own children isn't entering it.
            if (element.contains(e.relatedTarget as Node | null)) {
                return;
            }

            stay();

            if (state.active || morphed || pending) {
                return;
            }

            local.instant = opening > 0 && warm();
            pending = wait(opening, () => open(element));
        },
        onpointermove: (e: PointerEvent) => {
            let element = e.currentTarget as HTMLElement;

            x = e.clientX;
            y = e.clientY;

            if (state.active) {
                local.safe = safe(element, x, y) ?? local.safe;
            }
        },
        // Content animates in; re-measure once it settles so the cone targets its final position.
        ontransitionend: (e: TransitionEvent) => {
            handlers.ontransitionend(e);

            if (state.active) {
                local.safe = safe(e.currentTarget as HTMLElement, x, y) ?? local.safe;
            }
        },
        style: () => local.safe
    }];

    return { attributes, surface: () => mounted.mounted && content() };
}


export default component(
    ({ axis, content, delay, persist, state, ...attributes }: A, label) => {
        let hover = trigger({ axis, content, delay, persist, state });

        return html`
            <div class='tooltip' ${attributes} ${hover.attributes}>
                ${label}
                ${hover.surface}
            </div>
        `;
    },
    { trigger }
);
