import { reactive, read, root, signal, write, type Signal } from '@esportsplus/reactivity';
import { component, html, setList, type Attributes, type Element as Rendered } from '@esportsplus/template';
import { ms } from '~/shared/animation';
import { observer, type Observer } from '~/shared/resize';
import './scss/index.scss';


type A = Attributes & {
    // Draws a border along one edge of the active item, over the fill or on its own.
    border?: 'bottom' | 'left' | 'right' | 'top';
    // Whether the active layer fills its item; off leaves only the border, if any.
    fill?: boolean;
    hover?: boolean;
    onconnect?: never;
    ondisconnect?: never;
    ondocumentanimationstart?: never;
    ondocumentfocusin?: never;
    ondocumentfocusout?: never;
    ondocumentkeydown?: never;
    ondocumentkeyup?: never;
    ondocumentpointercancel?: never;
    ondocumentpointerdown?: never;
    ondocumentpointerout?: never;
    ondocumentpointerover?: never;
    ondocumentpointerup?: never;
    ondocumenttransitionrun?: never;
    onwindowblur?: never;
    // Fills both layers from one surface stepped up from the container's, as on a group--surface track.
    surface?: boolean;
    // Selector for nested items to track; by default the highlight tracks its parent's direct children.
    target?: string;
};

type Container = {
    // Highlights in the container; the last to leave unmarks it.
    count: number;
    marked: Signal<boolean>;
    // Drops the class binding, once a later highlight replaces it.
    release: VoidFunction;
};

type Glide = {
    item: Element | null;
    slides: Slide[];
};

type Layer = {
    height: number;
    // The pointer layer's item is held: pressed, or its key down.
    pressed: boolean;
    radius: string;
    visible: boolean;
    width: number;
    x: number;
    y: number;
};

type Name = 'active' | 'pointer';

type Placement = {
    from?: number[];
    item: Element;
    layer: Layer;
    timing?: Timing;
};

type Slide = {
    animation: Animation;
    // Offset the slide set out from, as x, y, width, height; it eases back to nothing.
    from: number[];
};

type Timing = {
    easing: string;
    lead: number;
    tail: number;
};

// Whether a parent lays its children out from its start, read once per parent: alignment is set up, not toggled.
const ANCHORED = new WeakMap<Element, boolean>();

// Each container's '--highlight-container' mark, which positions it for the layers.
const CONTAINERS = new WeakMap<HTMLElement, Container>();

// Every highlight's layers and the box holding them, so one nested in another's container doesn't wake it with its own
// motion or class flips.
const LAYERS = new WeakSet<Element>();

// Transitions that only repaint can't move an item, so they never start following.
const PAINT = /^(?:backdrop-filter|background|box-shadow|clip-path|color|fill|filter|opacity|outline|stroke|text-decoration|text-shadow|visibility)(?:-|$)|-color$/;

// Whether a container keeps its items on one line from its start, read once per container like 'ANCHORED'.
const SINGLE = new WeakMap<Element, boolean>();

// Measure every queued highlight before any of them writes styles or starts a glide.
const pending = new Set<() => VoidFunction | undefined>();


// Something besides input is queued: connecting, a mutation, a resize or a motion followed frame by frame.
let eager = false,
    frame = 0,
    // The post-paint measure for a queue only input filled.
    settle: ReturnType<typeof setTimeout> | 0 = 0;


// Laid out from the start, a change past an item can't shift it; centered, end-aligned or reversed, it can.
function anchored(parent: Element) {
    let value = ANCHORED.get(parent);

    if (value === undefined) {
        let style = getComputedStyle(parent);

        value = !/around|between|center|end|evenly|reverse|right/.test(
            `${style.alignContent} ${style.flexDirection} ${style.flexWrap} ${style.justifyContent} ${style.textAlign}`
        );
        ANCHORED.set(parent, value);
    }

    return value;
}

// Whether 'node' holds 'item' or comes before it in the document, where a change to it can move the item. A node
// already taken out of the document can only hold it.
function before(node: Node, item: Element) {
    return node.contains(item) || (node.isConnected && !!(node.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING));
}

// Whether a point lies outside the box around every item: past the first or last of them rather than in a gap between
// two, such as the empty end of a tab strip that runs wider than its tabs.
function beyond(parent: Element, self: Element | null, x: number, y: number, target?: string) {
    let items = target ? parent.querySelectorAll(target) : parent.children,
        bottom = -Infinity,
        left = Infinity,
        right = -Infinity,
        top = Infinity;

    for (let i = 0, n = items.length; i < n; i++) {
        let item = items[i];

        if (item === self) {
            continue;
        }

        let box = item.getBoundingClientRect();

        if (box.width === 0 && box.height === 0) {
            continue;
        }

        bottom = Math.max(bottom, box.bottom);
        left = Math.min(left, box.left);
        right = Math.max(right, box.right);
        top = Math.min(top, box.top);
    }

    return x < left || x > right || y < top || y > bottom;
}

// The box holding the highlight's layers is a sibling too; only tracked items define the group's ends.
function boundary(parent: Element, self: Element | null, item: Element, target?: string) {
    let items = target ? parent.querySelectorAll(target) : parent.children,
        first: Element | undefined,
        last: Element | undefined;

    for (let candidate of items) {
        if (candidate !== self) {
            first ??= candidate;
            last = candidate;
        }
    }

    return item === first || item === last;
}

// Connecting lands a frame after rendering, so a component that measures its container as it renders marks it in its
// own markup, and the mark stays the markup's. Otherwise the mark is a part of the template's class list rather than a
// classList write, so a consumer's reactive 'class' binding on the container keeps it when it rewrites the attribute.
// The binding gets a root of its own, as it outlives the highlight that made it; the next one to arrive after the last
// left replaces it.
function claim(container: HTMLElement) {
    let entry = CONTAINERS.get(container);

    if (entry && entry.count++ > 0) {
        return;
    }

    if (!entry && container.classList.contains('--highlight-container')) {
        return;
    }

    entry?.release();

    let marked = signal(true);

    root((release) => {
        CONTAINERS.set(container, { count: 1, marked, release });
        setList(container as unknown as Rendered, 'class', () => read(marked) && '--highlight-container');
    }, null);
}

// Inside a collapsed group, like a closed tree folder, an item keeps a box but can't be seen.
function concealed(item: Element, parent: Element) {
    for (let node: Element | null = item; node && node !== parent; node = node.parentElement) {
        if ((node as HTMLElement).inert) {
            return true;
        }
    }

    return false;
}

function dequeue(measure: () => VoidFunction | undefined) {
    pending.delete(measure);

    if (!pending.size) {
        cancelAnimationFrame(frame);
        clearTimeout(settle);
        eager = false;
        frame = 0;
        settle = 0;
    }
}

// Bound a sampled spring's bounce in pixels, keeping its approach and the shape of its settling motion.
// Short glides and timing functions without sampled overshoot keep their original easing.
function easing(value: string, distance: number, limit = 8) {
    if (!value.startsWith('linear(') || !distance) {
        return value;
    }

    let peak = 0,
        stops = value.slice(7, -1).split(',');

    for (let i = 0, n = stops.length; i < n; i++) {
        let progress = parseFloat(stops[i]);

        peak = Math.max(peak, progress - 1, -progress);
    }

    let scale = Math.min(1, Math.max(0, limit) / (distance * peak));

    if (!peak || scale === 1) {
        return value;
    }

    return `linear(${stops.map((stop) => {
        let progress = parseFloat(stop),
            bounded = Math.max(0, Math.min(1, progress));

        // Only change the output value; retain any explicit percentage positions on the stop.
        return stop.replace(/[^\s]+/, String(bounded + (progress - bounded) * scale));
    }).join(',')})`;
}

function empty(): Layer {
    return { height: 0, pressed: false, radius: '0px', visible: false, width: 0, x: 0, y: 0 };
}

// A queue only input filled ('late') is measured once the frame has painted. Input restyles ':hover', so reading
// geometry in the animation frame would force that recalculation early, and the layers' writes would make the frame
// recalculate again; after paint the read is free and the writes join the next frame's pass, one frame later.
// Anything else measures in the animation frame, so the layers keep up with drags and motion frame by frame.
function enqueue(measure: () => VoidFunction | undefined, late = false) {
    pending.add(measure);
    eager ||= !late;
    frame ||= requestAnimationFrame(() => {
        frame = 0;

        if (eager) {
            flush();
        }
        else {
            settle ||= setTimeout(flush);
        }
    });
}

function flush() {
    clearTimeout(settle);
    eager = false;
    settle = 0;

    let writes: (VoidFunction | undefined)[] = [];

    // Measuring never enqueues, so the set holds still while it is walked.
    for (let read of pending) {
        writes.push(read());
    }

    pending.clear();

    for (let i = 0, n = writes.length; i < n; i++) {
        writes[i]?.();
    }
}

function geometry(layer: Layer) {
    return `--border-radius: ${layer.radius}; --height: ${layer.height}px; --width: ${layer.width}px; --x: ${layer.x}px; --y: ${layer.y}px;`;
}

function glide(): Glide {
    return { item: null, slides: [] };
}

function halt(glide: Glide) {
    for (let i = 0, n = glide.slides.length; i < n; i++) {
        glide.slides[i].animation.cancel();
    }

    glide.slides = [];
}

// The item a state class marks: '--active' for the selection, '--hover' for what a script points at in place of the
// pointer, such as a listbox's keyboard highlight while focus stays on its combobox.
function marked(parent: Element, self: Element | null, state: '--active' | '--hover', target?: string) {
    if (target) {
        return parent.querySelector(`${target}.${state}`);
    }

    let children = parent.children;

    for (let i = 0, n = children.length; i < n; i++) {
        let child = children[i];

        if (child !== self && child.classList.contains(state)) {
            return child;
        }
    }

    return null;
}

// What is left of a glide's offset, eased: the layer shows at its target plus this.
function remaining(glide: Glide) {
    let left = [0, 0, 0, 0];

    for (let i = 0, n = glide.slides.length; i < n; i++) {
        let { animation, from } = glide.slides[i],
            progress = animation.playState === 'running' ? animation.effect?.getComputedTiming().progress : null;

        if (progress === null || progress === undefined) {
            continue;
        }

        for (let j = 0; j < 4; j++) {
            left[j] += from[j] * (1 - progress);
        }
    }

    return left;
}

function sibling(parent: Element, self: Element | null, node: EventTarget | null, target?: string) {
    // Every highlight sees every document event; most land outside it, and one native check skips their ancestry.
    if (!(node instanceof Element) || !parent.contains(node)) {
        return null;
    }

    let element: Element | null = node;

    if (target) {
        element = element.closest(target);

        if (element && !parent.contains(element)) {
            element = null;
        }
    }
    else {
        while (element && element.parentElement !== parent) {
            element = element.parentElement;
        }
    }

    if (!element || element === self || element.classList.contains('--disabled')) {
        return null;
    }

    return element;
}

// Whether resizing the container leaves its items in place: anchored at its start, on one unwrapped line, as a tab strip
// widening with a sidebar slide is. Only an item or one ahead of it resizing can move it then, and those are observed
// themselves; wrapped, a narrower container can push an item onto the next line without resizing it.
function single(container: Element) {
    let value = SINGLE.get(container);

    if (value === undefined) {
        let style = getComputedStyle(container);

        value = anchored(container) && style.display.includes('flex') && style.flexWrap === 'nowrap';
        SINGLE.set(container, value);
    }

    return value;
}

// The last highlight to leave its container unmarks it. The binding stays until it has run: a container leaving along
// with it parks the run, which the template replays should the container come back.
function vacate(container: HTMLElement) {
    let entry = CONTAINERS.get(container);

    if (entry && --entry.count === 0) {
        write(entry.marked, false);
    }
}


// Two layers: one rests on the '--active' item in '--background-active', the other follows hover and keyboard focus
// in '--background-hover' ('--background-pressed' while its item is held), so the pointer never takes the selection's place.
//
// Items may differ in size and sit at any depth, so one highlight can serve nested rows. Moving to another item
// glides; the same item moving or resizing under it, like rows shifting as a folder above opens, is followed frame
// by frame, and a glide still under way carries on toward the item where it now is.
//
// Each edge glides on its own: the edge facing the move leads with '--glide' and the one behind trails with
// '--glide-tail', so a longer tail stretches the layer toward the new item before it gathers there.
export default component<A>(
    ({ border, fill = true, hover = true, surface, target, ...attributes }) => {
        let focused: Element | null = null,
            following = false,
            // Just observed after a mutation added them; their first size report is the insertion, already weighed.
            fresh = new WeakSet<Element>(),
            glides = { active: glide(), pointer: glide() },
            hovered: Element | null = null,
            layers = { active: reactive(empty()), pointer: reactive(empty()) },
            motions = new Set<Animation>(),
            mutations: MutationObserver | undefined,
            nodes: Record<Name, HTMLElement | null> = { active: null, pointer: null },
            parent: HTMLElement | null = null,
            resize: Observer | undefined,
            self: Element | null = null,
            // Motion near the items that started since the last frame, by element: what each transition moved
            // ('t:' and its property) or which animation ran ('a:' and its name).
            started = new Map<Element, Set<string>>();

        // Takes up the motion 'follow' noted, in the frame's read phase: looking animations up forces a style
        // recalculation, which in the event's own task runs once per event and then again for the frame.
        function adopt() {
            for (let [element, fired] of started) {
                for (let animation of element.getAnimations()) {
                    let key = animation instanceof CSSTransition
                        ? `t:${animation.transitionProperty}`
                        : `a:${(animation as CSSAnimation).animationName}`;

                    if (fired.has(key) && animation.timeline instanceof DocumentTimeline && animation.effect?.getComputedTiming().endTime !== Infinity) {
                        motions.add(animation);
                    }
                }
            }

            started.clear();

            if (motions.size) {
                following = true;
            }
        }

        // Over an item, the pointer layer follows it. Off one but still within the group, it keeps the last item across a
        // gap between two, and lets it go once the pointer is past the items' ends.
        function enter(e: PointerEvent) {
            let item = hover && parent ? sibling(parent, self, e.target, target) : null;

            if (!item) {
                if (hovered && parent?.contains(e.target as Node | null) && beyond(parent, self, e.clientX, e.clientY, target)) {
                    hovered = null;
                    schedule(true);
                }

                return;
            }

            if (item === hovered) {
                return;
            }

            hovered = item;
            schedule(true);
        }

        // Animations and transitions near the items, a folder opening or a dialog scaling in, can move them without
        // resizing anything observed, so the layers are re-placed every frame until they finish. Only the motion
        // that fired is followed, and only if it ends: a looping spinner nearby would otherwise keep this per-frame.
        // A scroll-driven animation, like a scroller's fade edges, reports a finite end yet runs for as long as its
        // scroller does, so only motion on a document timeline counts.
        function follow(e: AnimationEvent | TransitionEvent) {
            let element = e.target,
                property = 'propertyName' in e ? e.propertyName : null;

            if (!(element instanceof Element) || !near(element) || (property && PAINT.test(property))) {
                return;
            }

            // An ancestor's motion, a sidebar sliding the page or a dialog scaling in, moves the items only by resizing
            // what the observer watches, or by a transform that carries the layers with them. It matters only while
            // the active layer waits for a box to appear on.
            if (element !== parent && element.contains(parent) && layers.active.visible) {
                return;
            }

            let fired = started.get(element);

            if (!fired) {
                started.set(element, fired = new Set());
            }

            fired.add(property ? `t:${property}` : `a:${(e as AnimationEvent).animationName}`);
            schedule();
        }

        function measure(name: Name, item: Element | null, box: DOMRect): Placement | null {
            let glide = glides[name],
                layer = layers[name];

            // An unrendered container (a closed dialog) has nothing to measure; staying hidden lets it enter in place.
            if (!item || !parent || !box.width || concealed(item, parent)) {
                return null;
            }

            let rect = item.getBoundingClientRect(),
                // A transformed ancestor (a dialog scaling open) skews client rects; scale back to layout pixels.
                // 'offsetWidth' rounds to a whole pixel, so within that rounding the box is untransformed: dividing by
                // a fractional width would wobble every layer by a fraction of a pixel on each resize frame.
                scale = Math.abs(parent.offsetWidth - box.width) < 1 ? 1 : parent.offsetWidth / box.width,
                height = rect.height * scale,
                width = rect.width * scale,
                x = (rect.left - box.left) * scale - parent.clientLeft + parent.scrollLeft,
                y = (rect.top - box.top) * scale - parent.clientTop + parent.scrollTop,
                from: number[] | undefined,
                timing: Timing | undefined;

            if (layer.visible && glide.item && glide.item !== item) {
                let left = remaining(glide);

                from = [layer.x + left[0] - x, layer.y + left[1] - y, layer.width + left[2] - width, layer.height + left[3] - height];

                let node = nodes[name];

                if (node) {
                    let style = getComputedStyle(node),
                        easing = boundary(parent, self, item, target) ? '--glide-timing-function-edge' : '--glide-timing-function';

                    timing = {
                        easing: style.getPropertyValue(easing).trim() || 'ease',
                        lead: ms(style.getPropertyValue('--glide')),
                        tail: ms(style.getPropertyValue('--glide-tail'))
                    };
                }
            }

            return {
                from,
                item,
                layer: {
                    height,
                    pressed: name === 'pointer' && item.matches(':active'),
                    radius: getComputedStyle(item).borderRadius,
                    visible: true,
                    width,
                    x,
                    y
                },
                timing
            };
        }

        function moving() {
            let running = false;

            // Animation lookup forces style recalculation. Remember the animations when they start instead.
            for (let animation of motions) {
                if (animation.playState === 'running' || animation.pending) {
                    running = true;
                }
                else {
                    motions.delete(animation);
                }
            }

            return running;
        }

        function near(element: Element) {
            // Any highlight's layers sit out of flow, so their own fades and glides never move an item.
            return !!parent && !LAYERS.has(element) && (parent.contains(element) || element.contains(parent));
        }

        function place(name: Name, measured: Placement | null) {
            let glide = glides[name],
                layer = layers[name];

            if (!measured) {
                halt(glide);
                glide.item = null;
                layer.pressed = false;
                layer.visible = false;
                return;
            }

            // Entering from hidden snaps into place, so a glide left over from before it hid is dropped.
            if (!layer.visible) {
                halt(glide);
            }
            else if (measured.from && measured.timing) {
                slide(name, measured.from, measured.timing);
            }

            glide.item = measured.item;
            Object.assign(layer, measured.layer);
        }

        // Whether a mutation could move one of 'items' or change which item is active. Recycled rows, their own class
        // flips and anything rebuilt inside them leave a resting highlight alone; an item marked active, one taken
        // out, or anything changed ahead of one (an insert above, a reorder) is measured.
        // A press or release that could start or end a hold on the pointer layer's item, whose ':active' the next read
        // picks up; the browser sets it once the event has run. Keys only hold a button by Space. The window's own blur
        // targets the window, which is no node and so holds nothing.
        function press(e: Event) {
            if (!parent) {
                return;
            }

            let origin = e.target;

            if (layers.pointer.pressed || (origin instanceof Node && parent.contains(origin) && (!(e instanceof KeyboardEvent) || e.key === ' '))) {
                schedule(true);
            }
        }

        function relevant(record: MutationRecord, items: Element[]) {
            let host = record.target as Element,
                owner = target ? host.parentElement?.closest(target) : host.parentElement === parent ? null : host.parentElement;

            // Within an item that holds none of them: it only reaches the others through its own observed size.
            if (owner && parent?.contains(owner) && owner !== parent && !items.some((item) => owner.contains(item))) {
                return false;
            }

            if (record.type === 'attributes') {
                // 'inert' only conceals what it holds; a class can also reflow whatever follows.
                return items.some((item) => record.attributeName === 'inert' ? host.contains(item) : before(host, item));
            }

            for (let nodes of [record.addedNodes, record.removedNodes]) {
                for (let node of nodes) {
                    if (items.some((item) => node.contains(item))) {
                        return true;
                    }
                }
            }

            // The change sits just before 'nextSibling', or at the end of its parent.
            return items.some((item) =>
                (record.nextSibling ? before(record.nextSibling, item) : !host.contains(item) && before(host, item)) ||
                (host.contains(item) && !anchored(host))
            );
        }

        function schedule(late = false) {
            enqueue(update, late);
        }

        // The layer's box always sits on its item; a glide is an offset added on top, easing to nothing, so the item
        // can keep moving underneath without restarting it.
        function slide(name: Name, from: number[], timing: Timing) {
            let glide = glides[name],
                node = nodes[name];

            halt(glide);

            if (!node || from.every((value) => Math.abs(value) < 0.5)) {
                return;
            }

            let lead = [0, 0, 0, 0],
                tail = [0, 0, 0, 0];

            // Per axis the start edge (left, top) is offset by the position and the end edge by position plus size;
            // the offset points back to where the layer was, so a negative one is a move toward the end.
            for (let axis = 0; axis < 2; axis++) {
                let start = from[axis],
                    end = start + from[axis + 2],
                    forward = start + end < 0,
                    a = forward ? tail : lead,
                    b = forward ? lead : tail;

                // The start edge moves by shifting the layer and giving the size back, so the end edge stays put.
                a[axis] += start;
                a[axis + 2] -= start;
                b[axis + 2] += end;
            }

            // Limit the spring by edge travel, including size changes and any interrupted glide's remainder.
            let distance = Math.max(Math.abs(from[0]), Math.abs(from[1]), Math.abs(from[0] + from[2]), Math.abs(from[1] + from[3])),
                curve = easing(timing.easing, distance),
                slides = [[lead, timing.lead], [tail, timing.tail]] as const;

            for (let i = 0, n = slides.length; i < n; i++) {
                let [offset, duration] = slides[i];

                if (!duration || offset.every((value) => Math.abs(value) < 0.5)) {
                    continue;
                }

                glide.slides.push({
                    animation: node.animate(
                        [
                            {
                                '--slide-height': `${offset[3]}px`,
                                '--slide-width': `${offset[2]}px`,
                                '--slide-x': `${offset[0]}px`,
                                '--slide-y': `${offset[1]}px`
                            },
                            { '--slide-height': '0px', '--slide-width': '0px', '--slide-x': '0px', '--slide-y': '0px' }
                        ],
                        { composite: 'add', duration, easing: curve }
                    ),
                    from: offset
                });
            }
        }

        // What a change has to reach to matter: the items the layers rest on or are headed for, and the active one.
        function tracked() {
            let items = [
                glides.active.item,
                glides.pointer.item,
                hovered,
                focused,
                parent && marked(parent, self, '--active', target),
                parent && marked(parent, self, '--hover', target)
            ];

            return items.filter((item): item is Element => !!item);
        }

        function update() {
            if (!parent) {
                return;
            }

            // Items re-rendered away take their hover and focus with them.
            if (hovered && !parent.contains(hovered)) {
                hovered = null;
            }

            if (focused && !parent.contains(focused)) {
                focused = null;
            }

            // Animation inspection and both layers' geometry belong to the read phase too.
            adopt();
            following = following && moving();

            let box = parent.getBoundingClientRect(),
                container = parent,
                current = marked(parent, self, '--active', target),
                item = hovered || focused || marked(parent, self, '--hover', target),
                pointer = measure('pointer', item, box),
                selected = measure('active', current, box);

            return () => {
                if (parent !== container) {
                    return;
                }

                place('active', selected);
                // The pointer layer sits beneath the active one, so over the active item it stays put under it.
                place('pointer', pointer);

                if (following) {
                    schedule();
                }
            };
        }

        // The layers restyle on every glide frame, so everything that holds still (the caller's classes and attributes,
        // the surface, the border's edge) sits on the box holding them, which they inherit resolved once. Both layers
        // sit at the same z-index, so the hover layer comes first to paint beneath the active one; hover always fills,
        // 'fill' only decides the active layer.
        return html`
            <div
                class='highlight ${surface && '--surface'} ${border && `highlight--border highlight--border-${border}`}'
                ${attributes}
                ${{
                    onconnect: (element: HTMLElement) => {
                        let container = element.parentElement;

                        LAYERS.add(element);
                        self = element;

                        if (!container) {
                            return;
                        }

                        // Before anything measures, so the layers are placed against the container from the start.
                        claim(container);
                        parent = container;

                        mutations = new MutationObserver((records) => {
                            let changed = false,
                                items = tracked();

                            for (let i = 0, n = records.length; i < n; i++) {
                                let record = records[i];

                                // Layers' class flips are mutations too; reacting to our own would loop.
                                if (LAYERS.has(record.target as Element)) {
                                    continue;
                                }

                                // Only items and the container's children, as on connect; anything deeper that moves
                                // them resizes one of those.
                                for (let node of record.addedNodes) {
                                    if (
                                        node instanceof Element &&
                                        !LAYERS.has(node) &&
                                        (node.parentElement === container || (target && node.matches(target)))
                                    ) {
                                        fresh.add(node);
                                        resize?.observe(node);
                                    }
                                }

                                for (let node of record.removedNodes) {
                                    if (node instanceof Element) {
                                        resize?.unobserve(node);
                                    }
                                }

                                changed ||= relevant(record, items);
                            }

                            if (changed) {
                                schedule();
                            }
                        });
                        mutations.observe(container, { attributeFilter: ['class', 'inert'], attributes: true, childList: true, subtree: true });

                        // A size change moves an item only from ahead of it, around it, or past it in a parent that
                        // isn't laid out from its start; a virtual list's rows and trailing spacer resizing below a
                        // resting highlight don't.
                        resize = observer((entries) => {
                            let items: Element[] | undefined;

                            for (let i = 0, n = entries.length; i < n; i++) {
                                let node = entries[i].target,
                                    host = node.parentElement;

                                if (fresh.delete(node)) {
                                    continue;
                                }

                                items ??= tracked();

                                if (
                                    node === container
                                        ? !single(container)
                                        : items.some((item) => before(node, item) || (!!host && host.contains(item) && !anchored(host)))
                                ) {
                                    schedule();
                                    return;
                                }
                            }
                        });
                        resize.observe(container);

                        for (let child of container.children) {
                            if (child !== element) {
                                resize.observe(child);
                            }
                        }

                        // Nested items too, as mutations add them, so one shown or resized is seen wherever it sits.
                        if (target) {
                            for (let item of container.querySelectorAll(target)) {
                                resize.observe(item);
                            }
                        }

                        schedule();
                    },
                    ondisconnect: () => {
                        mutations?.disconnect();
                        mutations = undefined;
                        resize?.disconnect();
                        resize = undefined;

                        dequeue(update);
                        following = false;
                        motions.clear();
                        started.clear();

                        for (let name of ['active', 'pointer'] as const) {
                            halt(glides[name]);
                            glides[name] = glide();
                        }

                        if (parent) {
                            vacate(parent);
                        }

                        focused = null;
                        hovered = null;
                        parent = null;
                    },
                    ondocumentanimationstart: follow,
                    ondocumentfocusin: (e: FocusEvent) => {
                        if (!parent || !parent.contains(e.target as Node | null)) {
                            return;
                        }

                        focused = (e.target as Element).matches(':focus-visible') ? sibling(parent, self, e.target, target) : null;
                        schedule(true);
                    },
                    ondocumentfocusout: (e: FocusEvent) => {
                        if (!parent?.contains(e.target as Node | null) || parent.contains(e.relatedTarget as Node | null)) {
                            return;
                        }

                        focused = null;
                        schedule(true);
                    },
                    ondocumentkeydown: press,
                    ondocumentkeyup: press,
                    ondocumentpointercancel: press,
                    // Content re-rendered under a still pointer sends no 'pointerover', so a press claims the item too.
                    ondocumentpointerdown: (e: PointerEvent) => {
                        enter(e);
                        press(e);
                    },
                    // Crossing gaps between siblings keeps the last one so the highlight glides instead of snapping back.
                    ondocumentpointerout: (e: PointerEvent) => {
                        if (!hover || !parent?.contains(e.target as Node | null) || parent.contains(e.relatedTarget as Node | null)) {
                            return;
                        }

                        hovered = null;
                        schedule(true);
                    },
                    ondocumentpointerover: enter,
                    ondocumentpointerup: press,
                    ondocumenttransitionrun: follow,
                    onwindowblur: press
                }}
            >
                <div
                    aria-hidden='true'
                    class='highlight-hover'
                    ${{
                        class: [
                            () => layers.pointer.pressed && 'highlight-hover--pressed',
                            () => layers.pointer.visible && 'highlight-hover--visible'
                        ],
                        onconnect: (element: HTMLElement) => {
                            LAYERS.add(element);
                            nodes.pointer = element;
                        },
                        style: () => geometry(layers.pointer)
                    }}
                ></div>
                <div
                    aria-hidden='true'
                    class='highlight-active ${fill && 'highlight-active--fill'}'
                    ${{
                        class: () => layers.active.visible && 'highlight-active--visible',
                        onconnect: (element: HTMLElement) => {
                            LAYERS.add(element);
                            nodes.active = element;
                        },
                        style: () => geometry(layers.active)
                    }}
                ></div>
            </div>
        `;
    }
);
export type { A };
