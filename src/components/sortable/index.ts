import { flush, reactive, read, signal, write, type ReactiveArray, type Signal } from '@esportsplus/reactivity';
import { html, setProperties, type Attributes, type Renderable } from '@esportsplus/template';
import { finished, measure, slides, timing } from '~/shared/animation';
import { bound } from '~/shared/bound';
import { claim, coast, sample, velocity, type Direction, type Fling } from '~/shared/drag';
import press from '~/shared/press';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


// Letting a dragged item go over the middle of another hands the two to 'oncombine' instead of sorting them; from the
// moment the pointer reaches the middle, the other is marked 'sortable-item--target'. Read from the list the pointer is
// over. Sorting waits for the pointer to settle near an item's edge, so it can cross to the middle.
type Combine<T> = {
    accepts?: (item: T, target: HTMLElement) => boolean;
    // The item is out of 'source', where it sat at 'from', by now; its copy lands on 'target' once this returns.
    oncombine: (item: T, target: HTMLElement, items: ReactiveArray<T>, from: number, source: ReactiveArray<T>) => void;
};

// One container's list. A dragged item moves through the lists live, standing in its own place; the copy that
// follows the pointer belongs to the list it was picked up from.
type List<T> = {
    accepts?: (item: T) => boolean;
    combine?: Combine<T>;
    container?: HTMLElement;
    // The item dragged out of this list, shown by its copy until it has landed.
    dragging: Signal<T | null>;
    // The copy, in the top layer.
    ghost?: HTMLElement;
    // The dragged item while it sits in this list.
    held: Signal<T | null>;
    items: ReactiveArray<T>;
    motion: Motion;
    press: ReturnType<typeof press>;
    // Shows the dropped item again, once its copy starts to fade.
    reveal?: VoidFunction;
    // The dropped item while it shows again with every transition off.
    revealing: Signal<T | null>;
};

// Where the copy is drawn: the box it was picked up from, then the pointer's offset from there and the swing.
type Motion = {
    angle: number;
    dropping: boolean;
    height: number;
    left: number;
    origin: string;
    radius: string;
    // Thrown out of its list: how much further it coasts, and for how long.
    throw: Fling | null;
    top: number;
    width: number;
    x: number;
    y: number;
};

type Options<T> = {
    // Whether an item dragged in from another list of the group may enter this one; every item when omitted. A list
    // that turns the item down is passed over as though it weren't there.
    accepts?: (item: T) => boolean;
    combine?: Combine<T>;
    // Items that stay where they are: a press on one starts no drag, though others still sort past it.
    disabled?: (item: T) => boolean;
    // Renders the copy that follows the pointer; the item's own template when omitted.
    drag?: (item: T) => Renderable<unknown>;
    // Containers sharing a group name trade items; the list the drag started in receives 'onsort'.
    group?: string;
    // Selector for the part of an item that starts a drag; the whole item when omitted.
    handle?: string;
    // Once the dragged item has landed, after 'onsort', or the drag has stopped with its list gone.
    onland?: (item: T) => void;
    // As a drag lifts the item, its copy now following the pointer.
    onlift?: (item: T) => void;
    onsort?: (item: T, from: number, to: number, source: ReactiveArray<T>, target: ReactiveArray<T>) => void;
    // Let go outside every list, the item is thrown out of the one it was in, its copy coasting on and fading to
    // nothing; called once the copy has gone. Without it, the item lands back in its place.
    onthrow?: (item: T, from: number, items: ReactiveArray<T>) => void;
    outside?: Outside<T>;
};

// Drop targets that aren't lists. While the pointer is over no list, 'over' names the target under the viewport point,
// which carries '--over'; letting go there takes the item out of the list it sits in and hands it to 'ondrop', its copy
// landing on the target's middle. A list with targets always hit-tests, even alone in its group.
type Outside<T> = {
    // The item is out of 'source', where it sat at 'from', by now.
    ondrop: (item: T, target: HTMLElement, from: number, source: ReactiveArray<T>) => void;
    over: (item: T, x: number, y: number) => HTMLElement | null;
};

// 'index' is the item's place in its list.
type Rect = {
    bottom: number;
    element: HTMLElement;
    index: number;
    left: number;
    list: List<unknown>;
    right: number;
    top: number;
};


// A throw may leave any way at all.
const ANYWHERE: Direction[] = [{ axis: 'x', sign: -1 }, { axis: 'x', sign: 1 }, { axis: 'y', sign: -1 }, { axis: 'y', sign: 1 }];

// Touch has to hold still briefly before a drag starts, otherwise swiping across the items could never scroll.
const DELAY = 180;

const ENTER = 0.15;

// Marks the element under the pointer while an item is carried.
const GRABBING = 'data-sortable-grabbing';

// Treats the item as hanging below the grab point, so a centered grab still swings.
const HANG = 0.5;

// How far in from each side an item's middle starts, as a share of its size.
const MIDDLE = 0.25;

// In a list that combines, how long the pointer rests, within 'SLOP', before the item sorts past another or moves into
// the list, ms. A pointer still on its way to an item's middle moves nothing out from under it.
const SETTLE = 200;

const SLOP = 6;

// Seconds; low-pass on pointer velocity so uneven pointer/frame timing doesn't jolt the swing.
const SMOOTHING = 0.04;

const SORTABLE_MARKS = Symbol('sortable.marks');

const SORTABLE_STATE = Symbol('sortable.root');


// Connected lists per group name, so a drag reaches every list it can drop into.
let groups = new Map<string, Set<List<unknown>>>();


function drag(source: List<unknown>, item: HTMLElement, value: unknown, e: PointerEvent, { group, onland, onlift, onsort, onthrow, outside }: Options<unknown>) {
    // The item in a combining list whose middle the pointer is over.
    let aiming: HTMLElement | null = null,
        // Whether this drag counts toward 'carrying'.
        carried = false,
        // 'current' is the list the item sits in now.
        current = source,
        // The element under the pointer, marked to show the grabbing cursor over its own.
        cursor: Element | null = null,
        frame = 0,
        from = source.items.indexOf(value),
        hole: Rect | null = null,
        // The pointer in the hovered list's own coordinates when it was last hit-tested.
        lastLeft = NaN,
        lastTop = NaN,
        layout: Rect[] = [],
        lists = group ? [...(groups.get(group) ?? [source])].filter((list) => list === source || (list.accepts?.(value) ?? true)) : [source],
        // The target outside every list the pointer is over.
        marked: HTMLElement | null = null,
        // Combined with another item, or delivered to a target, so the press no longer ends the drag.
        merged = false,
        motion = source.motion,
        originX = e.clientX,
        originY = e.clientY,
        // What a combining list waits for the pointer to rest on before sorting past it or entering it: an item, or the
        // list itself; since when, and from where.
        pending: { key: unknown, since: number, x: number, y: number } | null = null,
        previousX = e.clientX,
        previousY = e.clientY,
        // From the container's CSS, read on lift; no duration is no slide.
        shift: KeyframeAnimationOptions | null = null,
        swing: ReturnType<typeof inertia> | null = null,
        time = 0,
        // What a throw is let go at, sampled as an overlay's drag samples it.
        tracked = velocity(),
        x = e.clientX,
        y = e.clientY;

    function activate() {
        let rect = item.getBoundingClientRect(),
            computed = getComputedStyle(item);

        shift = timing(computed, 'shift');
        swing = inertia(computed, rect, originX - rect.left, originY - rect.top);

        reflow(() => {
            motion.angle = 0;
            motion.dropping = false;
            motion.height = rect.height;
            motion.left = rect.left;
            motion.origin = `${originX - rect.left}px ${originY - rect.top}px`;
            motion.radius = computed.borderRadius;
            motion.throw = null;
            motion.top = rect.top;
            motion.width = rect.width;
            motion.x = 0;
            motion.y = 0;
            write(source.dragging, value);
            write(source.held, value);
        });

        carry(true);
        onlift?.(value);
        frame = requestAnimationFrame(tick);
    }

    // Marks the item the pointer is over in a combining list, which letting go combines with.
    function aim(element: HTMLElement | null) {
        if (element === aiming) {
            return;
        }

        if (aiming) {
            marks(aiming).target = false;
        }

        aiming = element;

        if (element) {
            marks(element).target = true;
        }
    }

    // Marks the root from the lift until the copy starts landing. Not ':root:has(.sortable-drag)' in CSS: that makes
    // every DOM change anywhere on the page restyle the whole document.
    function carry(value: boolean) {
        if (carried === value) {
            return;
        }

        carried = value;
        page().carrying += value ? 1 : -1;
        grab(value ? document.elementFromPoint(x, y) : null);
    }

    // Takes the item out of its list for the target outside every list it was let go over, landing its copy on the
    // target's middle.
    function deliver(target: HTMLElement, ondrop: Outside<unknown>['ondrop']) {
        let ghost = source.ghost,
            list = current,
            from = list.items.indexOf(value);

        merged = true;
        mark(null);
        reflow(() => {
            list.items.splice(from, 1);
            write(list.held, null);
        });
        ondrop(value, target, from, list.items);
        flush();

        if (ghost) {
            let box = target.getBoundingClientRect();

            motion.angle = 0;
            motion.dropping = true;
            motion.x = box.left + (box.width - motion.width) / 2 - motion.left;
            motion.y = box.top + (box.height - motion.height) / 2 - motion.top;
            flush();
        }

        carry(false);

        void (ghost ? finished(ghost) : Promise.resolve()).then(() => {
            write(source.dragging, null);
            flush();
            onland?.(value);
        });
    }

    function drop() {
        let ghost = source.ghost,
            slot = hole?.element;

        if (ghost && slot) {
            // Its box where the copy lands, not partway through a shift.
            for (let animation of slot.getAnimations()) {
                animation.finish();
            }

            let box = slot.getBoundingClientRect();

            // CSS shrinks the copy onto it and fades it out, taking its size too, since another list can lay it out
            // differently.
            motion.angle = 0;
            motion.dropping = true;
            motion.height = box.height;
            motion.width = box.width;
            motion.x = box.left - motion.left;
            motion.y = box.top - motion.top;
            flush();
            carry(false);
        }

        // The item shows again under the copy as the copy starts to fade, three quarters through landing, so the two
        // cross; at the latest when the copy goes.
        let reveal = source.reveal = () => {
            if (read(current.held) === null) {
                return;
            }

            write(current.held, null);
            write(current.revealing, value);
            flush();

            // Restyled with its transitions off, it shows at once; they come back with nothing left to animate.
            slot?.getBoundingClientRect();
            write(current.revealing, null);
            flush();
        };

        // Its dropping style turns its animation off, so only the landing's transitions are left to wait for.
        void (ghost ? finished(ghost) : Promise.resolve()).then(() => {
            let to = current.items.indexOf(value);

            reveal();
            source.reveal = undefined;
            write(source.dragging, null);
            flush();
            carry(false);

            if (onsort && (current !== source || to !== from)) {
                onsort(value, from, to, source.items, current.items);
            }

            onland?.(value);
        });
    }

    // Into the list the pointer has crossed into, after its items that come before the pointer in reading order: the
    // rows above it, then those to its left in its own row.
    function enter(target: List<unknown>) {
        // The layout is still the last reflow's, in the list's own coordinates.
        let index = 0,
            { left, top } = local(target);

        for (let i = 0, n = layout.length; i < n; i++) {
            let rect = layout[i];

            if (rect.list === target && (rect.bottom <= top || (rect.top < top && rect.right <= left))) {
                index++;
            }
        }

        relocate(target, index);
    }

    // The root's cursor reaches only what sets none of its own, so the element under the pointer is marked as well.
    // Marking every element from the root instead would restyle the whole page on lift and again on drop.
    function grab(element: Element | null) {
        if (element === cursor) {
            return;
        }

        cursor?.removeAttribute(GRABBING);
        cursor = element;
        element?.setAttribute(GRABBING, '');
    }

    // A drag lands where it was let go; one whose list went with it just stops.
    function end(e: PointerEvent | null, started: boolean) {
        cancelAnimationFrame(frame);

        if (!started || merged) {
            return;
        }

        aim(null);

        if (e) {
            let list = over(),
                target = !list && outside ? outside.over(value, x, y) : null,
                combine = list?.combine,
                point = list && local(list),
                rect = list && point && combine ? under(list, point.left, point.top) : null;

            if (target) {
                deliver(target, outside!.ondrop);
            }
            else if (
                list && point && rect && middle(rect, point.left, point.top) &&
                (combine!.accepts?.(value, rect.element) ?? true)
            ) {
                merge(list, rect);
            }
            else if (onthrow && !hit()) {
                toss(onthrow);
            }
            else {
                drop();
            }

            return;
        }

        mark(null);
        write(current.held, null);
        write(source.dragging, null);
        carry(false);
        onland?.(value);
    }

    // The list under the pointer, among those in sight.
    function hit() {
        for (let i = 0, n = lists.length; i < n; i++) {
            let container = lists[i].container;

            // A list faded or hidden out of sight still holds its box, which can lie over another list's.
            if (!container?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
                continue;
            }

            let rect = container.getBoundingClientRect();

            if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
                return lists[i];
            }
        }

        return null;
    }

    // The pointer in a list's own coordinates, which its layout is measured in.
    function local(list: List<unknown>) {
        let bounds = list.container!.getBoundingClientRect();

        return { left: x - bounds.left + list.container!.scrollLeft, top: y - bounds.top + list.container!.scrollTop };
    }

    function mark(element: HTMLElement | null) {
        if (element === marked) {
            return;
        }

        if (marked) {
            marks(marked).over = false;
        }

        marked = element;

        if (element) {
            marks(element).over = true;
        }
    }

    // Hands the item to its list's 'oncombine' with the one under it. It leaves its own list first, so the others close
    // up, and its copy lands on the other as a drop lands on its slot.
    function merge(list: List<unknown>, rect: Rect) {
        let ghost = source.ghost,
            sitting = current,
            from = sitting.items.indexOf(value);

        merged = true;
        cancelAnimationFrame(frame);
        aim(null);
        reflow(() => {
            sitting.items.splice(from, 1);
            write(sitting.held, null);
        });

        // Where it rests once the others have closed up, not partway through sliding there.
        for (let animation of rect.element.getAnimations()) {
            animation.finish();
        }

        let box = rect.element.getBoundingClientRect();

        list.combine!.oncombine(value, rect.element, list.items, from, sitting.items);
        flush();

        if (ghost) {
            motion.angle = 0;
            motion.dropping = true;
            motion.height = box.height;
            motion.width = box.width;
            motion.x = box.left - motion.left;
            motion.y = box.top - motion.top;
            flush();
        }

        carry(false);

        void (ghost ? finished(ghost) : Promise.resolve()).then(() => {
            write(source.dragging, null);
            flush();
            onland?.(value);
        });
    }

    // Whether a point falls in an item's middle, where holding it combines rather than sorts.
    function middle(rect: Rect, left: number, top: number) {
        let insetX = (rect.right - rect.left) * MIDDLE,
            insetY = (rect.bottom - rect.top) * MIDDLE;

        return left > rect.left + insetX && left < rect.right - insetX && top > rect.top + insetY && top < rect.bottom - insetY;
    }

    function over() {
        return lists.length === 1 && !outside ? source : hit();
    }

    function reflow(mutate: VoidFunction) {
        for (let i = 0, n = lists.length; i < n; i++) {
            measure(lists[i].container?.children ?? []);
        }

        mutate();
        flush();

        // The held item by its place, since a move between lists renders it afresh.
        let at = current.items.indexOf(value);

        hole = null;
        lastLeft = NaN;
        layout.length = 0;

        let elements: HTMLElement[] = [],
            places: { index: number, left: number, list: List<unknown>, top: number }[] = [];

        for (let i = 0, n = lists.length; i < n; i++) {
            let list = lists[i],
                parent = list.container;

            if (!parent) {
                continue;
            }

            let bounds = parent.getBoundingClientRect(),
                index = 0,
                left = bounds.left - parent.scrollLeft,
                top = bounds.top - parent.scrollTop;

            for (let element of parent.children as HTMLCollectionOf<HTMLElement>) {
                // Only the items: the copy is a child too, out in the top layer, and a container may hold more than its
                // items.
                if (element.classList.contains('sortable-item')) {
                    elements.push(element);
                    places.push({ index: index++, left, list, top });
                }
            }
        }

        // Every list's items slide from where they were drawn, laid out where they slide to; one new to a list just is.
        let rects = slides(elements, shift);

        for (let i = 0, n = elements.length; i < n; i++) {
            let { index, left, list, top } = places[i],
                rect = rects[i],
                entry = {
                    bottom: rect.bottom - top,
                    element: elements[i],
                    index,
                    left: rect.left - left,
                    list,
                    right: rect.right - left,
                    top: rect.top - top
                };

            if (list === current && entry.index === at) {
                hole = entry;
            }

            layout.push(entry);
        }
    }

    // Whether the pointer has rested on 'key' for 'SETTLE', straying no further than 'SLOP' from where it settled.
    function rested(key: unknown, now: number) {
        let rest = pending;

        if (!rest || rest.key !== key || Math.hypot(x - rest.x, y - rest.y) > SLOP) {
            rest = pending = { key, since: now, x, y };
        }

        return now - rest.since >= SETTLE;
    }

    // Within its list the item is sorted into place, keeping its node and the touch dragging it; into another it is
    // spliced, rendering afresh there.
    function relocate(target: List<unknown>, to: number) {
        if (target === current) {
            let rest = target.items.filter((v) => v !== value);

            rest.splice(to, 0, value);

            let rank = new Map(rest.map((v, i) => [v, i]));

            target.items.sort((a, b) => rank.get(a)! - rank.get(b)!);
            return;
        }

        current.items.splice(current.items.indexOf(value), 1);
        write(current.held, null);
        write(target.held, value);
        target.items.splice(to, 0, value);
        current = target;
    }

    function sort(now: number) {
        let slot = hole,
            target = over();

        if (!target) {
            aim(null);
            mark(outside?.over(value, x, y) ?? null);
            pending = null;
            return;
        }

        mark(null);

        if (!slot) {
            aim(null);
            pending = null;
            return;
        }

        let combine = target.combine;

        // Into another list at once, unless it combines: then only once the pointer rests there, so one carried in
        // over an item's middle, to combine with it, doesn't push that item aside.
        if (target !== current && !combine) {
            reflow(() => enter(target));
            return;
        }

        let { left, top } = local(target);

        // Nothing moved under the pointer: not the pointer, the page or the list's own scroll. A combining list still
        // counts the time it rests.
        if (left === lastLeft && top === lastTop && !combine) {
            return;
        }

        lastLeft = left;
        lastTop = top;

        let rect = under(target, left, top);

        if (combine && rect && middle(rect, left, top) && (combine.accepts?.(value, rect.element) ?? true)) {
            aim(rect.element);
            pending = null;
            return;
        }

        aim(null);

        if (target !== current) {
            if (rested(target, now)) {
                reflow(() => enter(target));
            }

            return;
        }

        if (!rect) {
            pending = null;
            return;
        }

        if (combine && !rested(rect.element, now)) {
            return;
        }

        let row = rect.top < slot.bottom && rect.bottom > slot.top,
            depth = row
                ? (rect.left > slot.left ? left - rect.left : rect.right - left)
                : (rect.top > slot.top ? top - rect.top : rect.bottom - top),
            size = row ? rect.right - rect.left : rect.bottom - rect.top;

        // How far the pointer must travel into the hovered item (from the edge facing the held one) before they swap.
        // Same-size items swap almost on entry; a larger item needs half its surplus over the held one, which leaves
        // the pointer short of the swap-back point afterwards.
        if (depth > Math.max(0, (size - (row ? slot.right - slot.left : slot.bottom - slot.top)) / 2) + size * ENTER) {
            let index = rect.index;

            pending = null;
            reflow(() => relocate(target, index));
        }
    }

    function tick(now: number) {
        frame = requestAnimationFrame(tick);

        // Capped so a stalled tab resumes without the spring integrating one huge, unstable step.
        let dt = time ? Math.min((now - time) / 1000, 1 / 30) : 0,
            angle = swing ? swing(x - previousX, y - previousY, dt) : 0;

        previousX = x;
        previousY = y;
        time = now;
        motion.angle = angle;
        motion.x = x - originX;
        motion.y = y - originY;

        sort(now);
    }

    // Out of its list at once, so the items around it close up. The copy coasts on at the speed it was thrown,
    // shrinking and fading to nothing; without a coast (reduced motion) it fades where it is.
    function toss(thrown: NonNullable<Options<unknown>['onthrow']>) {
        let ghost = source.ghost,
            list = current,
            from = list.items.indexOf(value);

        if (ghost) {
            let fade = timing(getComputedStyle(ghost), 'throw-fade');

            motion.throw = coast(ghost, { ...tracked, directions: ANYWHERE, x: x - originX, y: y - originY })
                ?? { duration: (fade?.duration as number | undefined) ?? 0, easing: fade?.easing ?? 'linear', x: 0, y: 0 };
            flush();
            carry(false);
        }

        reflow(() => {
            list.items.splice(from, 1);
            write(list.held, null);
        });

        void (ghost ? finished(ghost) : Promise.resolve()).then(() => {
            write(source.dragging, null);
            flush();
            carry(false);
            thrown(value, from, list.items);
            onland?.(value);
        });
    }

    // The item of 'list' under a point in its coordinates, other than the one held.
    function under(list: List<unknown>, left: number, top: number) {
        for (let i = 0, n = layout.length; i < n; i++) {
            let rect = layout[i];

            if (rect !== hole && rect.list === list && left >= rect.left && left <= rect.right && top >= rect.top && top <= rect.bottom) {
                return rect;
            }
        }

        return null;
    }

    source.press.begin(e, {
        end,
        move: (e) => {
            x = e.clientX;
            y = e.clientY;
            sample(tracked, x - originX, y - originY);

            if (carried) {
                grab(e.target as Element);
            }
        },
        start: activate
    });
}

// Under-damped spring pulling the item's angle toward a lean set by pointer velocity: it swings while
// dragged, overshoots and wobbles when the pointer stops or turns, then comes to rest. The lean is the
// inertial torque of the item's center about the grab point, so vertical motion swings off-center grabs too.
function inertia(computed: CSSStyleDeclaration, rect: DOMRect, grabX: number, grabY: number) {
    let angle = 0,
        damping = parseFloat(computed.getPropertyValue('--swing-damping')),
        max = parseFloat(computed.getPropertyValue('--swing-angle')),
        size = Math.max(rect.width, rect.height),
        leverX = (rect.width / 2 - grabX) / size,
        leverY = (rect.height / 2 - grabY) / size + HANG,
        spin = 0,
        stiffness = parseFloat(computed.getPropertyValue('--swing-stiffness')),
        strength = parseFloat(computed.getPropertyValue('--swing-strength')),
        vx = 0,
        vy = 0;

    return (dx: number, dy: number, dt: number) => {
        if (dt <= 0) {
            return angle;
        }

        let smoothing = 1 - Math.exp(-dt / SMOOTHING);

        vx += (dx / dt - vx) * smoothing;
        vy += (dy / dt - vy) * smoothing;

        let lean = Math.max(-max, Math.min(max, (leverY * vx - leverX * vy) * strength));

        spin += (stiffness * (lean - angle) - damping * spin) * dt;
        angle += spin * dt;

        return angle;
    };
}

// What a drag marks an element as: the one it is over, and the one letting go would combine with.
function marks(element: HTMLElement) {
    return bound(element, SORTABLE_MARKS, (element) => {
        let state = reactive({ over: false, target: false });

        setProperties(element, { class: () => [state.over && '--over', state.target && 'sortable-item--target'] });

        return state;
    });
}

// Drags carrying an item and not yet dropping it, counted across every list; the root grabs while there are any.
function page() {
    return bound(document.documentElement, SORTABLE_STATE, (element) => {
        let state = reactive({ carrying: 0 });

        setProperties(element, { class: () => state.carrying > 0 && 'sortable-grabbing' });

        return state;
    });
}


// Spread 'attributes' on the container and render the items inside it; each item renders one element, with the
// attributes its template is handed spread on it, which mark it 'sortable-item'. Other children of the container stay
// where they are. Dropping reorders 'items', or moves an item between the lists of a group. A move between lists
// splices it out of one array and into the other, so a reactive object moved that way is disposed with its old place.
export default <T>(
    items: ReactiveArray<T>,
    template: (item: T, attributes: Attributes) => Renderable<unknown>,
    { accepts, combine, disabled, drag: copy, group, handle, onland, onlift, onsort, onthrow, outside }: Options<T> = {}
) => {
    let list: List<T> = {
            accepts,
            combine,
            dragging: signal<T | null>(null),
            held: signal<T | null>(null),
            items,
            motion: reactive({ angle: 0, dropping: false, height: 0, left: 0, origin: '', radius: '', throw: null, top: 0, width: 0, x: 0, y: 0 } as Motion),
            press: press(DELAY),
            revealing: signal<T | null>(null)
        };

    // Follows the pointer from the top layer, so no ancestor clips it or becomes its containing block.
    function ghost(item: T) {
        let motion = list.motion;

        return html`
            <div
                class='sortable-drag --surface'
                inert
                popover='manual'
                ${{
                    class: [() => motion.dropping && 'sortable-drag--dropping', () => motion.throw && 'sortable-drag--thrown'],
                    onconnect: (element: HTMLElement) => {
                        list.ghost = element;
                        element.showPopover();
                    },
                    // Its own fade, not one bubbling up from the content (the overlay fades too).
                    ontransitionstart: (e: TransitionEvent) => {
                        if (e.target === e.currentTarget && e.propertyName === 'opacity') {
                            list.reveal?.();
                        }
                    },
                    style: [
                        () => `--sortable-height: ${motion.height}px; --sortable-left: ${motion.left}px; --sortable-origin: ${motion.origin}; --sortable-radius: ${motion.radius}; --sortable-top: ${motion.top}px; --sortable-width: ${motion.width}px;`,
                        () => `--sortable-angle: ${motion.angle}deg; --sortable-x: ${motion.x}px; --sortable-y: ${motion.y}px;`,
                        () => motion.throw && `--sortable-throw-duration: ${motion.throw.duration}ms; --sortable-throw-easing: ${motion.throw.easing}; --sortable-throw-x: ${motion.throw.x}px; --sortable-throw-y: ${motion.throw.y}px;`
                    ]
                }}
            >
                ${copy ? copy(item) : template(item, {})}
            </div>
        `;
    }

    // Spread on the item's element. Only the held item reads the selector's true, so lift and drop restyle it alone. A
    // press goes to the nearest element with a pointerdown handler, so a nested list's item, or a control inside an
    // item with its own, keeps the press from this one.
    function hold(item: T): Attributes {
        return {
            class: [
                'sortable-item',
                () => signal.selector(list.held, item)
                    ? 'sortable-item--held'
                    : signal.selector(list.revealing, item) && 'sortable-item--revealing'
            ],
            onpointerdown: (e: PointerEvent) => {
                let element = e.currentTarget as HTMLElement;

                if (e.button !== 0 || !e.isPrimary || list.press.busy() || read(list.dragging) !== null || disabled?.(item)) {
                    return;
                }

                if (handle && !element.contains((e.target as Element).closest(handle))) {
                    return;
                }

                // Kept from any drag-to-dismiss around the list, such as a sidebar or overlay it sits in.
                claim(e);
                drag(list as List<unknown>, element, item, e, {
                    group,
                    onland: onland as Options<unknown>['onland'],
                    onlift: onlift as Options<unknown>['onlift'],
                    onsort: onsort as Options<unknown>['onsort'],
                    onthrow: onthrow as Options<unknown>['onthrow'],
                    outside: outside as Options<unknown>['outside']
                });
            }
        };
    }

    return {
        attributes: [list.press.attributes, {
            class: 'sortable',
            onconnect: (element: HTMLElement) => {
                list.container = element;

                if (!group) {
                    return;
                }

                let joined = groups.get(group);

                if (!joined) {
                    joined = new Set();
                    groups.set(group, joined);
                }

                joined.add(list as List<unknown>);
            },
            ondisconnect: () => {
                list.press.cancel();

                if (!group) {
                    return;
                }

                let joined = groups.get(group);

                joined?.delete(list as List<unknown>);

                if (joined?.size === 0) {
                    groups.delete(group);
                }
            }
        }] as Attributes[],
        render: () => html`${html.reactive(items, (item) => html`${template(item, hold(item))}`)}${() => {
            let item = read(list.dragging);

            return item !== null && ghost(item);
        }}`
    };
};


// Whether 'node' sits in a connected list of 'group', so what hosts one list can treat a press in the others as its own.
const within = (group: string, node: Node | null) => {
    let joined = groups.get(group);

    if (!joined || !node) {
        return false;
    }

    for (let list of joined) {
        if (list.container?.contains(node)) {
            return true;
        }
    }

    return false;
};


export { within };
export type { Combine as SortableCombine, Options as SortableOptions, Outside as SortableOutside };
