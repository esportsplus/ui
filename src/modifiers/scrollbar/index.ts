import { reactive } from '@esportsplus/reactivity';
import { type On } from '@esportsplus/template';
import { observer, type Observer } from '~/shared/resize';
import { overlay } from '../glass';
import './scss/index.scss';


type Axis = 'both' | 'horizontal' | 'vertical';

// How far past each edge the content runs, 0 to 1: one pair along a single axis, or one along each.
type Overflow = { end: number; start: number };

// Mirrors tokens' '$colors', which generates a '--scrollbar-<color>' class for each.
type Color = 'black' | 'blue' | 'green' | 'grey' | 'primary' | 'purple' | 'red' | 'text' | 'white' | 'yellow';

// Blur and fade are both edge effects, so a scroller takes one or the other; drag and wheel combine with either. A fade
// runs along the scroller's axis, or along both for 'both', which scrolls both ways and fades each edge with content past
// it.
type Options = {
    auto?: boolean;
    color?: Color;
    drag?: Axis | boolean;
    hidden?: boolean;
    horizontal?: boolean;
    hover?: boolean;
    snap?: boolean;
    wheel?: boolean;
} & (
    { blur?: boolean; fade?: never } |
    { blur?: never; fade?: boolean | 'both' }
);

type Press = {
    id: number;
    left: number;
    moved: boolean;
    top: number;
    x: number;
    y: number;
};


// Milliseconds a wheel turn keeps building on the last one's destination, rather than on where the smooth scroll has
// got to, so quick turns add up to their full distance.
const GLIDE = 500;

// Pixels per line, for wheels that report their turn in lines.
const LINE = 40;

// Up to this many pixels a press is still a click.
const SLOP = 4;


// Scrollers whose content changed, measured together in the next frame: every read before any write, so a frame costs
// one layout however many change. Each read reports whether its edges need restyling, and the write restyles them.
let frame = 0,
    queued = new Map<HTMLElement, { read: () => boolean; write: VoidFunction }>();


// The edges sit first and last among content the consumer renders into the scroller, so they can only be placed
// once it connects.
function blur(horizontal: boolean) {
    let scroll = edges('--scrollbar-blur-size', horizontal ? 'horizontal' : 'vertical');

    return {
        ...scroll,
        onconnect: (element: HTMLElement) => {
            if (!element.querySelector(':scope > .--scrollbar-blur-start')) {
                element.prepend(overlay('progressive', '--scrollbar-blur-edge --scrollbar-blur-start'));
            }

            if (!element.querySelector(':scope > .--scrollbar-blur-end')) {
                element.appendChild(overlay('progressive', '--scrollbar-blur-edge --scrollbar-blur-end'));
            }

            scroll.onconnect?.(element);
        }
    };
}

// Mouse only: touch, pen and trackpads already scroll natively, with their own momentum. The pointer is
// captured only once the press moves past the slop, so a plain click still reaches whatever it landed on.
function drag(axis: Axis) {
    let press: Press | null = null,
        state = reactive({ dragging: false });

    function end(e: PointerEvent) {
        if (press?.id !== e.pointerId) {
            return;
        }

        press = null;
        state.dragging = false;
    }

    return {
        class: ['--scrollbar-drag', () => state.dragging && '--dragging'],
        // Links and images would otherwise start a native drag-and-drop mid-scroll.
        ondragstart: (e: DragEvent) => {
            e.preventDefault();
        },
        onpointercancel: end,
        onpointerdown: function(this: HTMLElement, e: PointerEvent) {
            if (e.button !== 0 || e.pointerType !== 'mouse') {
                return;
            }

            press = { id: e.pointerId, left: this.scrollLeft, moved: false, top: this.scrollTop, x: e.clientX, y: e.clientY };
        },
        onpointermove: function(this: HTMLElement, e: PointerEvent) {
            if (press?.id !== e.pointerId) {
                return;
            }

            // Released outside the window before the capture, so no pointerup arrived.
            if (!e.buttons) {
                end(e);
                return;
            }

            let dx = axis === 'vertical' ? 0 : e.clientX - press.x,
                dy = axis === 'horizontal' ? 0 : e.clientY - press.y;

            if (!press.moved) {
                if (Math.abs(dx) <= SLOP && Math.abs(dy) <= SLOP) {
                    return;
                }

                press.moved = true;
                getSelection()?.removeAllRanges();
                state.dragging = true;
                this.setPointerCapture(e.pointerId);
            }

            if (axis !== 'vertical') {
                this.scrollLeft = press.left - dx;
            }

            if (axis !== 'horizontal') {
                this.scrollTop = press.top - dy;
            }
        },
        onpointerup: end
    };
}


// 'size' names the effect's registered length, which computes to pixels: like the scroll-driven animation ranges,
// each edge reaches full strength once the content has scrolled that far past it. Along both axes, the fallback also
// measures the horizontal bar, which only takes room while the content is wider than the scroller.
//
// Where the timeline drives the edges, only whether each axis overflows at all is measured: Chromium keeps a
// scroll-driven animation's last value once its timeline goes inactive, so an edge shown while the content overflowed
// would stay after the scroller grows to fit it. The stylesheet scales the edges by that flag.
function edges(size: string, axis: Axis) {
    if (typeof CSS === 'undefined') {
        return {};
    }

    let bar = 0,
        mutation: MutationObserver | undefined,
        ramp = 1,
        resize: Observer | undefined,
        scrollable = { x: 0, y: 0 },
        state = reactive({ toggle: false }),
        timeline = CSS.supports('animation-timeline: scroll()'),
        x: Overflow = { end: 0, start: 0 },
        y: Overflow = { end: 0, start: 0 };

    function fit(element: HTMLElement) {
        let horizontal = axis !== 'vertical' && element.scrollWidth > element.clientWidth ? 1 : 0,
            vertical = axis !== 'horizontal' && element.scrollHeight > element.clientHeight ? 1 : 0;

        if (horizontal === scrollable.x && vertical === scrollable.y) {
            return false;
        }

        scrollable.x = horizontal;
        scrollable.y = vertical;

        return true;
    }

    function measure(element: HTMLElement) {
        if (timeline) {
            return fit(element);
        }

        ramp = parseFloat(getComputedStyle(element).getPropertyValue(size)) || 1;

        return update(element);
    }

    function restyle() {
        state.toggle = !state.toggle;
    }

    // Writes the axis's overflow, reporting whether it changed. Both settle at 0 or 1 away from the ends, so most
    // scroll events have nothing to rewrite.
    function settle(overflow: Overflow, offset: number, range: number) {
        let end = range > 0 ? Math.min(1, (range - offset) / ramp) : 0,
            start = range > 0 ? Math.min(1, offset / ramp) : 0;

        if (end === overflow.end && start === overflow.start) {
            return false;
        }

        overflow.end = end;
        overflow.start = start;

        return true;
    }

    function update(element: HTMLElement) {
        let changed = false;

        if (axis !== 'vertical') {
            let range = element.scrollWidth - element.clientWidth,
                track = range > 0 ? element.offsetHeight - element.clientHeight - element.clientTop * 2 : 0;

            changed = settle(x, Math.abs(element.scrollLeft), range) || changed;

            if (axis === 'both' && track !== bar) {
                bar = track;
                changed = true;
            }
        }

        if (axis !== 'horizontal') {
            changed = settle(y, element.scrollTop, element.scrollHeight - element.clientHeight) || changed;
        }

        return changed;
    }

    function style() {
        if (timeline) {
            return axis === 'both'
                ? `--scrollbar-scrollable-x: ${scrollable.x}; --scrollbar-scrollable-y: ${scrollable.y};`
                : `--scrollbar-scrollable: ${axis === 'horizontal' ? scrollable.x : scrollable.y};`;
        }

        if (axis === 'both') {
            return `--scrollbar-overflow-x-end: ${x.end}; --scrollbar-overflow-x-start: ${x.start}; ` +
                `--scrollbar-overflow-y-end: ${y.end}; --scrollbar-overflow-y-start: ${y.start}; --scrollbar-track-x: ${bar}px;`;
        }

        let overflow = axis === 'horizontal' ? x : y;

        return `--scrollbar-overflow-end: ${overflow.end}; --scrollbar-overflow-start: ${overflow.start};`;
    }

    // Returned as a reactive style, not set imperatively, because the template rewrites the whole
    // style attribute whenever any other reactive style on the element changes. The class attaches the scroll-driven
    // fade only while there is content to scroll.
    return {
        class: () => state.toggle !== undefined && timeline && (scrollable.x || scrollable.y) === 1 && '--scrollbar-overflowing',
        onconnect: (element: HTMLElement) => {
            mutation?.disconnect();
            resize?.disconnect();
            // Delivered after layout, so reading here costs nothing extra.
            resize = observer(() => {
                if (measure(element)) {
                    restyle();
                }
            });
            resize.observe(element);

            for (let i = 0, n = element.children.length; i < n; i++) {
                resize.observe(element.children[i]);
            }

            // Content rendered after connecting changes the range too, so it joins the observed children.
            mutation = new MutationObserver((records) => {
                for (let i = 0, n = records.length; i < n; i++) {
                    let { addedNodes, removedNodes } = records[i];

                    for (let j = 0, m = addedNodes.length; j < m; j++) {
                        let node = addedNodes[j];

                        if (node instanceof Element) {
                            resize?.observe(node);
                        }
                    }

                    for (let j = 0, m = removedNodes.length; j < m; j++) {
                        let node = removedNodes[j];

                        if (node instanceof Element) {
                            resize?.unobserve(node);
                        }
                    }
                }

                // Delivered at the end of the task that changed the content, before layout, where reading would force
                // it; a removed child resizes nothing observed, so this is the only word of the range shrinking.
                schedule(element, () => timeline ? fit(element) : update(element), restyle);
            });
            mutation.observe(element, { childList: true });
        },
        ondisconnect: (element: HTMLElement) => {
            queued.delete(element);
            mutation?.disconnect();
            mutation = undefined;
            resize?.disconnect();
            resize = undefined;
        },
        onscroll: function(this: HTMLElement) {
            if (!timeline && update(this)) {
                restyle();
            }
        },
        style: () => state.toggle !== undefined && style()
    };
}

function flush() {
    let entries = [...queued],
        writes: VoidFunction[] = [];

    frame = 0;
    queued.clear();

    for (let i = 0, n = entries.length; i < n; i++) {
        let [element, { read, write }] = entries[i];

        if (element.isConnected && read()) {
            writes.push(write);
        }
    }

    for (let i = 0, n = writes.length; i < n; i++) {
        writes[i]();
    }
}

function schedule(element: HTMLElement, read: () => boolean, write: VoidFunction) {
    queued.set(element, { read, write });
    frame ||= requestAnimationFrame(flush);
}

// A mouse wheel's turn scrolls the content sideways, down toward its end, while it overflows sideways only. Sideways
// input (trackpads, shift) and zoom stay native, and once the content can go no further that way the turn is left to
// the browser. Bound directly and not passive, as only a cancelable listener can keep the page from scrolling too.
function wheel(element: HTMLElement, on: On) {
    let last = 0,
        target = -1;

    on(element, 'scrollend', () => {
        target = -1;
    }, { direct: true });

    on(element, 'wheel', (e: WheelEvent) => {
        if (e.ctrlKey || e.shiftKey || e.deltaY === 0 ||Math.abs(e.deltaX) >= Math.abs(e.deltaY)) {
            return;
        }

        let range = element.scrollWidth - element.clientWidth;

        if (range <= 0 || element.scrollHeight > element.clientHeight) {
            return;
        }

        // Measured from the start in either direction: a right-to-left scroller's 'scrollLeft' runs negative.
        let from = target >= 0 && e.timeStamp - last < GLIDE ? target : Math.abs(element.scrollLeft),
            to = Math.min(range, Math.max(0, from + e.deltaY * (e.deltaMode === 1 ? LINE : e.deltaMode === 2 ? element.clientWidth : 1)));

        if (to === from) {
            return;
        }

        e.preventDefault();
        last = e.timeStamp;
        target = to;
        element.scrollTo({ left: getComputedStyle(element).direction === 'rtl' ? -to : to });
    }, { direct: true, passive: false });
}


// One scroller's attributes: the bar and its variants, an edge effect if asked for, mouse drag along 'drag''s axis,
// both when true, and the wheel scrolling sideways if asked for. One object, so a consumer can spread it; the effect's
// and the wheel's connects run from a single 'onconnect'.
const scrollbar = ({
    auto,
    blur: blurred,
    color,
    drag: dragged,
    fade: faded,
    hidden,
    horizontal = false,
    hover,
    snap,
    wheel: wheeled
}: Options = {}) => {
    let classes: (string | (() => false | string))[] = ['--scrollbar'],
        effect = blurred
            ? blur(horizontal)
            : faded
                ? edges('--scrollbar-fade-size', faded === 'both' ? 'both' : horizontal ? 'horizontal' : 'vertical')
                : {},
        grab = dragged ? drag(dragged === true ? 'both' : dragged) : null,
        variants = { auto, blur: blurred, fade: faded, hidden, horizontal, hover, snap };

    if (color) {
        classes.push(`--scrollbar-${color}`);
    }

    for (let [variant, on] of Object.entries(variants)) {
        if (on) {
            classes.push(`--scrollbar-${variant}`);
        }
    }

    if (faded === 'both') {
        classes.push('--scrollbar-fade-both');
    }

    if ('class' in effect && effect.class) {
        classes.push(effect.class);
    }

    let attributes = grab ? { ...effect, ...grab, class: [...classes, ...grab.class] } : { ...effect, class: classes };

    if (!wheeled) {
        return attributes;
    }

    return {
        ...attributes,
        onconnect: (element: HTMLElement, on: On) => {
            if ('onconnect' in effect) {
                effect.onconnect?.(element);
            }

            wheel(element, on);
        }
    };
};


export default scrollbar;
export type { Axis, Color, Options };
