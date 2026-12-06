import { reactive } from '@esportsplus/reactivity';
import { on, setProperties, type Element as Bound } from '@esportsplus/template';
import { observer, type Observer } from '~/shared/resize';


// Where sections sit against one line across the scroller, as of the crossing last reported: 'above' holds those whose
// top is at or past it, 'reaches' those whose bottom is below it.
type Line = { above: Set<Element>; observer: IntersectionObserver; ready: boolean; reaches: Set<Element> };

// 'current' marks the last section scrolled past the top; 'visible' marks every section on screen.
type Mode = 'current' | 'visible';

type Section = { element: HTMLElement; index: number };

type Spy = ReturnType<typeof spy>;


// How far a line's box runs past the scroller's other edges, so a section stops fitting in it only by its top crossing
// the line, which the threshold at 1 reports.
const FAR = '100000px';

const LOCK_TIMEOUT = 1000;

const OVERFLOW = /auto|overlay|scroll/;

// How near its end the scroller counts as scrolled to it.
const SLACK = 2;

// An intersection a section only touches reports as one; the step to a sliver past it needs its own threshold to be
// reported at all.
const SLIVER = 1e-9;

const TOLERANCE = 8;


function container(element: Element) {
    let parent = element.parentElement;

    while (parent) {
        if (OVERFLOW.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) {
            return parent;
        }

        parent = parent.parentElement;
    }

    return (document.scrollingElement ?? document.documentElement) as HTMLElement;
}

function toggle(set: Set<Element>, element: Element, value: boolean) {
    if (value) {
        set.add(element);
    }
    else {
        set.delete(element);
    }
}


// Tracks which of the elements with these ids are in view, within whichever ancestor scrolls them. Intersection
// observers report each crossing from the browser's own rendering step, so scrolling reads no layout; what places their
// lines (the scroller, scroll margins, how far it is to the end) is read when a size changes, in the resize observer's
// callback, after layout. Navigating locks the active range on the target until the smooth scroll settles, so sections
// passed on the way don't flash active.
const spy = (ids: string[], mode: Mode = 'current') => {
    let below = new Set<Element>(),
        config = '',
        elements: Section[] = [],
        end: Line | undefined,
        frame = 0,
        lines = new Map<number, Line>(),
        locked = false,
        offsets: number[] = [],
        resize: Observer | undefined,
        root: HTMLElement | undefined,
        state = reactive({ end: 0, start: 0 }),
        stop: VoidFunction | undefined,
        timer: ReturnType<typeof setTimeout> | undefined,
        view: IntersectionObserver | undefined,
        viewing = false,
        // The scroller and its children, apart from the sections, which can be among them.
        watch: Observer | undefined;

    // The scroller and its children, observed a frame later: observing them inside the resize callback, shallower than
    // the sections it was delivered for, would leave their first delivery undelivered, which the browser reports as an
    // error.
    function attach(next: HTMLElement) {
        detach();
        root = next;

        let target: EventTarget = next === document.scrollingElement ? window : next;

        stop = on(target, 'scrollend', scrollend, { direct: true });
        frame = requestAnimationFrame(() => {
            frame = 0;

            if (root !== next || !watch) {
                return;
            }

            watch.observe(next);

            for (let child of next.children) {
                watch.observe(child);
            }
        });
    }

    function detach() {
        cancelAnimationFrame(frame);
        frame = 0;
        stop?.();
        stop = undefined;

        watch?.disconnect();
        root = undefined;
        release();
    }

    function highlight(start: number, end: number) {
        if (state.start !== start) {
            state.start = start;
        }

        if (state.end !== end) {
            state.end = end;
        }
    }

    // Observes 'targets' against a line 'offset' pixels below the top of the scroller's padding box. Root margins resolve to
    // whole pixels, so every offset is rounded before it gets here.
    function line(offset: number, targets: Section[]) {
        let entry: Line = {
                above: new Set(),
                observer: new IntersectionObserver((entries) => {
                    for (let i = 0, n = entries.length; i < n; i++) {
                        let { boundingClientRect, isIntersecting, rootBounds, target } = entries[i];

                        toggle(entry.above, target, !!rootBounds && boundingClientRect.top <= rootBounds.top);
                        toggle(entry.reaches, target, isIntersecting);
                    }

                    entry.ready = true;
                    update();
                }, { root: scroller(), rootMargin: `${-offset}px ${FAR} ${FAR} ${FAR}`, threshold: [0, 1] }),
                ready: false,
                reaches: new Set()
            };

        for (let i = 0, n = targets.length; i < n; i++) {
            entry.observer.observe(targets[i].element);
        }

        return entry;
    }

    function lock() {
        clearTimeout(timer);
        locked = true;
        timer = setTimeout(unlock, LOCK_TIMEOUT);
    }

    // Runs in the resize observer's callback, where layout is already up to date, and rebuilds the observers only when
    // a line moved.
    function measure() {
        let first = elements[0]?.element;

        if (!first?.isConnected || !resize) {
            return;
        }

        let next = container(first);

        if (next !== root) {
            attach(next);
        }

        let page = next === document.scrollingElement,
            // The observers' box is the scroller's padding box; the lines are placed from its border box, as the
            // scroll margins they add to are.
            border = page ? 0 : next.clientTop,
            top = page ? 0 : next.getBoundingClientRect().top + border,
            last = elements[elements.length - 1].element,
            // Where the last section's top will be once scrolled to within 'SLACK' of the end; scrolling moves both
            // ends of that sum by the same amount, so it holds until a size changes.
            ending = Math.round(last.getBoundingClientRect().top - top - (next.scrollHeight - next.clientHeight - next.scrollTop) + SLACK),
            // The border box's bottom edge, under the padding box's: the bottom border and any horizontal scrollbar.
            floor = page ? 0 : Math.round(next.offsetHeight - next.clientHeight - border);

        offsets = elements.map(({ element }) => Math.round((parseFloat(getComputedStyle(element).scrollMarginTop) || 0) + TOLERANCE - border));

        let key = `${offsets.join()}/${ending}/${floor}`;

        if (key === config) {
            return;
        }

        release();
        config = key;

        for (let offset of new Set(offsets)) {
            lines.set(offset, line(offset, elements));
        }

        end = line(ending, [elements[elements.length - 1]]);

        if (mode === 'visible') {
            view = new IntersectionObserver((entries) => {
                for (let i = 0, n = entries.length; i < n; i++) {
                    let { boundingClientRect, rootBounds, target } = entries[i];

                    toggle(below, target, !!rootBounds && boundingClientRect.top >= rootBounds.bottom);
                }

                viewing = true;
                update();
            }, { root: scroller(), rootMargin: `0px 0px ${floor}px 0px`, threshold: [0, SLIVER] });

            for (let i = 0, n = elements.length; i < n; i++) {
                view.observe(elements[i].element);
            }
        }
    }

    function release() {
        for (let entry of lines.values()) {
            entry.observer.disconnect();
        }

        end?.observer.disconnect();
        view?.disconnect();
        below.clear();
        config = '';
        end = undefined;
        lines.clear();
        view = undefined;
        viewing = false;
    }

    function scrollend() {
        if (locked) {
            unlock();
        }
    }

    function scroller() {
        return root === document.scrollingElement ? document : root;
    }

    function sections() {
        let elements: Section[] = [];

        for (let i = 0, n = ids.length; i < n; i++) {
            let element = document.getElementById(ids[i]);

            if (element) {
                elements.push({ element, index: i });
            }
        }

        return elements;
    }

    function unlock() {
        clearTimeout(timer);
        locked = false;
        update();
    }

    // Works from the crossings last reported, once every observer has reported its first.
    function update() {
        if (locked || !end?.ready || (mode === 'visible' && !viewing)) {
            return;
        }

        let current = elements[0].index,
            finish = -1,
            start = -1;

        for (let i = 0, n = elements.length; i < n; i++) {
            let { element, index } = elements[i],
                entry = lines.get(offsets[i]);

            if (!entry?.ready) {
                return;
            }

            if (entry.above.has(element)) {
                current = index;
            }

            if (mode === 'visible' && !below.has(element) && (i + 1 < n ? !entry.above.has(elements[i + 1].element) : entry.reaches.has(element))) {
                if (start === -1) {
                    start = index;
                }

                finish = index;
            }
        }

        let last = elements[elements.length - 1];

        if (end.above.has(last.element)) {
            current = last.index;
        }

        if (start === -1) {
            highlight(current, current);
        }
        else {
            highlight(start, finish);
        }
    }

    return {
        active: (index: number) => state.start <= index && index <= state.end,
        connect: () => {
            elements = sections();

            if (!elements.length) {
                return () => {};
            }

            resize = observer(measure);
            watch = observer(measure);

            for (let i = 0, n = elements.length; i < n; i++) {
                resize.observe(elements[i].element);
            }

            return () => {
                clearTimeout(timer);
                detach();
                resize?.disconnect();
                elements = [];
                locked = false;
                resize = undefined;
                watch = undefined;
            };
        },
        navigate: (index: number) => {
            let element = document.getElementById(ids[index]);

            if (!element) {
                return;
            }

            lock();
            highlight(index, index);

            // The target is the page's heading, made focusable so the move reaches assistive tech; written at once, before
            // the focus below, and never taken back.
            if (!element.hasAttribute('tabindex')) {
                setProperties(element as Bound, { tabindex: -1 });
            }

            element.focus({ preventScroll: true });
            element.scrollIntoView({
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
                block: 'start'
            });
        }
    };
};


export default spy;
export type { Mode, Spy };
