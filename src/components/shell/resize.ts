import { onCleanup, reactive } from '@esportsplus/reactivity';
import { html, type Attributes } from '@esportsplus/template';


type Axis = 'x' | 'y';

type Drag = {
    // The separator's box at the press. It moves only along the drag, and the pill only across it, so the box the pill
    // is placed by holds for the whole drag without a layout read each move.
    bounds: DOMRect;
    delta: number;
    dirty: boolean;
    frame: number;
    moved: boolean;
    origin: number;
    pointer: number;
    target: HTMLElement;
    update: Update;
};

// Applies a drag's delta: each frame while the pointer moves, then once more with 'done' as the drag ends.
type Update = (delta: number, done: boolean) => void;


// The fractions after dragging the separator after 'index' by 'delta' pixels, trading space with the next pane only
// and keeping both above the minimum share.
const resized = (sizes: readonly number[], index: number, delta: number, length: number, minimum: number) => {
    if (length <= 0 || index < 0 || index >= sizes.length - 1) {
        return [...sizes];
    }

    let a = sizes[index],
        pair = a + sizes[index + 1],
        floor = Math.min(Math.max(0, minimum), pair / 2),
        next = [...sizes],
        size = Math.max(floor, Math.min(pair - floor, a + delta / length));

    next[index] = size;
    next[index + 1] = pair - size;

    return next;
};

// A separator dragged along 'axis', its pill following the pointer along it. 'start' reads the sizes the drag starts
// from and returns what applies each delta, at most once a frame, and the last once more as done: the caller shows the
// sizes in between and writes the layout only then, so a drag doesn't rewrite the layout, and rerun all that reads it,
// every frame. The drag holds the pointer, so the page keeps the separator's cursor and selects nothing without a
// page-wide rule, which would restyle every element on press and on release.
const separator = (axis: Axis, start: () => Update | null, attributes?: Attributes) => {
    let drag: Drag | null = null,
        pointer = reactive({ dragging: false, offset: 0 });

    function apply() {
        if (!drag?.dirty) {
            return;
        }

        drag.dirty = false;
        drag.update(drag.delta, false);
    }

    // Ending any way, a cancel or teardown included, keeps the size the drag reached, as the layout shows it.
    function release() {
        let current = drag;

        if (!current) {
            return;
        }

        drag = null;
        cancelAnimationFrame(current.frame);

        if (current.target.hasPointerCapture(current.pointer)) {
            current.target.releasePointerCapture(current.pointer);
        }

        pointer.dragging = false;

        if (current.moved) {
            current.update(current.delta, true);
        }
    }

    function stop(e: PointerEvent) {
        if (drag?.pointer === e.pointerId) {
            release();
        }
    }

    onCleanup(release);

    return html`
        <div
            aria-orientation='${axis === 'x' ? 'vertical' : 'horizontal'}'
            class='shell-handle --surface shell-handle--${axis}'
            role='separator'
            ${attributes}
            ${{
                class: () => pointer.dragging && 'shell-handle--dragging',
                onlostpointercapture: stop,
                onpointercancel: stop,
                onpointerdown: function(this: HTMLElement, e: PointerEvent) {
                    if (e.button !== 0 || drag) {
                        return;
                    }

                    let update = start();

                    if (!update) {
                        return;
                    }

                    this.setPointerCapture(e.pointerId);
                    e.preventDefault();
                    e.stopPropagation();
                    drag = {
                        bounds: this.getBoundingClientRect(),
                        delta: 0,
                        dirty: false,
                        frame: 0,
                        moved: false,
                        origin: axis === 'x' ? e.clientX : e.clientY,
                        pointer: e.pointerId,
                        target: this,
                        update
                    };
                    pointer.dragging = true;
                },
                onpointermove: function(this: HTMLElement, e: PointerEvent) {
                    let bounds = drag?.pointer === e.pointerId ? drag.bounds : this.getBoundingClientRect();

                    pointer.offset = axis === 'x'
                        ? e.clientY - bounds.top - bounds.height / 2
                        : e.clientX - bounds.left - bounds.width / 2;

                    if (drag?.pointer !== e.pointerId) {
                        return;
                    }

                    e.preventDefault();
                    drag.delta = (axis === 'x' ? e.clientX : e.clientY) - drag.origin;
                    drag.dirty = true;
                    drag.moved = true;
                    drag.frame ||= requestAnimationFrame(() => {
                        if (drag) {
                            drag.frame = 0;
                            apply();
                        }
                    });
                },
                onpointerup: (e: PointerEvent) => {
                    if (drag?.pointer !== e.pointerId) {
                        return;
                    }

                    release();
                },
                style: () => `--offset: ${pointer.offset}px;`
            }}
        ></div>
    `;
};


export { resized, separator };
