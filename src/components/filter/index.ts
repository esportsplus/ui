import { effect, flush, onCleanup, reactive } from '@esportsplus/reactivity';
import { timing } from '~/shared/animation';
import { viewport } from '~/shared/viewport';
import type { Attributes } from '@esportsplus/template';
import './scss/index.scss';


type Filter<T> = {
    id: string;
    label: string;
    match: (item: T) => boolean;
};

type Options<T> = {
    filters: Filter<T>[];
    height?: boolean;
    items: T[];
    label: string;
    state?: { active: string };
};

type Origin = {
    left: number;
    top: number;
};

// How an item shows: hidden outright, or lifted out of flow where it stood while it fades out; undefined boxes leave
// it in flow.
type View = {
    height: string | undefined;
    hidden: boolean;
    left: string | undefined;
    top: string | undefined;
    width: string | undefined;
};


// Items further than this outside the viewport snap into place instead of animating.
const OVERSCAN = 200;


let instance = 0;


function near(rect: DOMRect, view: { height: number, width: number }) {
    return rect.bottom > -OVERSCAN
        && rect.right > -OVERSCAN
        && rect.left < view.width + OVERSCAN
        && rect.top < view.height + OVERSCAN;
}


export default <T>({ filters, height = false, items, label, state = reactive({ active: filters[0]?.id ?? '' }) }: Options<T>) => {
    let animations = new Map<HTMLElement, Animation>(),
        buttons: (HTMLElement | undefined)[] = [],
        counts: Record<string, number> = {},
        elements: (HTMLElement | undefined)[] = [],
        // How items come, go and move, from the list's CSS; null where it has no duration.
        enter: KeyframeAnimationOptions | null = null,
        // What items grow from and shrink to as they come and go.
        enterScale = '1',
        heldFocus = false,
        id = `filter-${++instance}`,
        leave: KeyframeAnimationOptions | null = null,
        // Items lifted out of flow while they fade out.
        leaving = new Set<number>(),
        leaveScale = '1',
        list: HTMLElement | undefined,
        move: KeyframeAnimationOptions | null = null,
        resize: Animation | undefined,
        // Each update's own number, so a later one supersedes the part of an earlier one still waiting to run.
        pass = 0,
        shown: boolean[] = [],
        status = reactive({ visible: 0 }),
        views: View[] = items.map(() => reactive({
            height: undefined as string | undefined,
            hidden: false,
            left: undefined as string | undefined,
            top: undefined as string | undefined,
            width: undefined as string | undefined
        }));

    for (let i = 0, n = filters.length; i < n; i++) {
        let filter = filters[i];

        counts[filter.id] = items.filter((item) => filter.match(item)).length;
    }

    function cancel(element: HTMLElement) {
        animations.get(element)?.cancel();
        animations.delete(element);
    }

    function current() {
        return filters.find((filter) => filter.id === state.active) ?? filters[0];
    }

    // The second half of 'update()': reads the new boxes once the filter has landed, and animates from the old ones.
    function flip(first: Map<HTMLElement, DOMRect>, from: number, view: { height: number, width: number }) {
        if (!list) {
            return;
        }

        // Every box is read before any animation starts: starting one dirties styles, so a read after it lays out again.
        let lasts: (DOMRect | undefined)[] = [];

        if (height && move) {
            resize?.cancel();
        }

        let to = list.getBoundingClientRect().height;

        for (let i = 0, n = elements.length; i < n; i++) {
            let element = elements[i];

            lasts.push(element && shown[i] ? element.getBoundingClientRect() : undefined);
        }

        if (height && move) {
            if (Math.abs(from - to) > 0.5) {
                let keyframes: Keyframe[] = [
                    { boxSizing: 'border-box', height: `${from}px` },
                    { boxSizing: 'border-box', height: `${to}px` }
                ];

                if (getComputedStyle(list).overflowY === 'visible') {
                    keyframes[0].overflow = keyframes[1].overflow = 'hidden';
                }

                resize = list.animate(keyframes, move);
            }
        }

        for (let i = 0, n = elements.length; i < n; i++) {
            let element = elements[i],
                last = lasts[i];

            if (!element || !last) {
                continue;
            }

            let rect = first.get(element);

            if (!rect) {
                if (enter && near(last, view)) {
                    play(element, [{ opacity: 0, transform: `scale(${enterScale})` }, { opacity: 1, transform: 'scale(1)' }], enter);
                }

                continue;
            }

            if (!move || (!near(last, view) && !near(rect, view))) {
                continue;
            }

            let h = last.height ? rect.height / last.height : 1,
                w = last.width ? rect.width / last.width : 1,
                x = rect.left - last.left,
                y = rect.top - last.top;

            if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(w - 1) < 0.005 && Math.abs(h - 1) < 0.005) {
                continue;
            }

            play(element, [
                { transform: `translate(${x}px, ${y}px) scale(${w}, ${h})`, transformOrigin: '0 0' },
                { transform: 'none', transformOrigin: '0 0' }
            ], move);
        }
    }

    function keydown(event: KeyboardEvent, index: number) {
        let n = filters.length,
            next: number;

        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowRight':
                next = index + 1;
                break;
            case 'ArrowLeft':
            case 'ArrowUp':
                next = index - 1;
                break;
            case 'End':
                next = n - 1;
                break;
            case 'Home':
                next = 0;
                break;
            default:
                return;
        }

        event.preventDefault();
        next = (next + n) % n;

        buttons[next]?.focus();
        select(filters[next].id);
    }

    function play(element: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
        let animation = element.animate(keyframes, options);

        animation.onfinish = () => {
            if (animations.get(element) === animation) {
                animations.delete(element);
            }
        };
        animations.set(element, animation);

        return animation;
    }

    // Back into flow.
    function release(index: number) {
        let view = views[index];

        leaving.delete(index);
        view.height = undefined;
        view.left = undefined;
        view.top = undefined;
        view.width = undefined;
    }

    function select(key: string) {
        heldFocus = !!list && list !== document.activeElement && list.contains(document.activeElement);
        state.active = key;
    }

    function settle() {
        if (!heldFocus || !list) {
            return;
        }

        heldFocus = false;

        if (!list.contains(document.activeElement)) {
            list.focus({ preventScroll: true });
        }
    }

    // FLIP: read every box, apply the filter, read again, then animate from old boxes to new ones. Items show and hide
    // through their bindings, which land at the end of the pass this runs in, so the second read waits a microtask for
    // them; still before the frame paints.
    function update(animate: boolean) {
        let filter = current(),
            first = new Map<HTMLElement, DOMRect>(),
            from = 0,
            lifts = new Map<HTMLElement, Origin>(),
            matched: boolean[] = [],
            parents = new Map<Element, Origin>(),
            token = ++pass,
            view = viewport(),
            visible = 0;

        for (let i = 0, n = items.length; i < n; i++) {
            matched.push(!filter || filter.match(items[i]));
        }

        // Reads are batched ahead of any write so the browser lays out once per phase.
        if (animate && list) {
            from = list.getBoundingClientRect().height;

            for (let i = 0, n = elements.length; i < n; i++) {
                let element = elements[i];

                if (!element || (!shown[i] && !leaving.has(i))) {
                    continue;
                }

                let rect = element.getBoundingClientRect();

                first.set(element, rect);

                if (!shown[i] || matched[i] || !near(rect, view)) {
                    continue;
                }

                let parent = element.offsetParent as HTMLElement | null;

                if (!parent) {
                    continue;
                }

                let origin = parents.get(parent);

                if (!origin) {
                    let bounds = parent.getBoundingClientRect();

                    origin = {
                        left: bounds.left + parent.clientLeft - parent.scrollLeft,
                        top: bounds.top + parent.clientTop - parent.scrollTop
                    };
                    parents.set(parent, origin);
                }

                lifts.set(element, origin);
            }
        }

        for (let i = 0, n = items.length; i < n; i++) {
            let element = elements[i],
                entry = views[i];

            if (matched[i]) {
                visible++;
                shown[i] = true;
                entry.hidden = false;

                if (element) {
                    cancel(element);
                    release(i);
                }

                continue;
            }

            if (!element) {
                shown[i] = false;
                entry.hidden = true;
                continue;
            }

            // Already fading out from a previous change; let it finish.
            if (!shown[i]) {
                continue;
            }

            shown[i] = false;
            cancel(element);

            let origin = lifts.get(element),
                rect = first.get(element);

            if (!leave || !origin || !rect || !near(rect, view)) {
                entry.hidden = true;
                continue;
            }

            // Pop out of flow at its current spot so the remaining items can close the gap.
            leaving.add(i);
            entry.height = `${rect.height}px`;
            entry.left = `${rect.left - origin.left}px`;
            entry.top = `${rect.top - origin.top}px`;
            entry.width = `${rect.width}px`;

            play(element, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: `scale(${leaveScale})` }], leave).onfinish = () => {
                animations.delete(element);
                release(i);
                entry.hidden = true;
                // Out of any pass here, so it lands before the finished fade's last frame would show it again.
                flush();

                if (leaving.size === 0) {
                    settle();
                }
            };
        }

        status.visible = visible;

        if (leaving.size === 0) {
            settle();
        }

        if (!animate || !list) {
            return;
        }

        queueMicrotask(() => {
            if (token === pass) {
                flip(first, from, view);
            }
        });
    }

    effect(() => state.active, () => {
        let computed = list && getComputedStyle(list);

        enter = computed ? timing(computed, 'enter') : null;
        enterScale = computed?.getPropertyValue('--enter-scale').trim() || '1';
        leave = computed ? timing(computed, 'leave') : null;
        leaveScale = computed?.getPropertyValue('--leave-scale').trim() || '1';
        move = computed ? timing(computed, 'move') : null;
        update(!!(enter || leave || move));
    });

    onCleanup(() => {
        pass++;
        resize?.cancel();

        for (let animation of animations.values()) {
            animation.cancel();
        }
    });

    return {
        announcer: {
            'aria-live': 'polite',
            class: 'filter-announcer',
            textContent: () => `${current()?.label ?? ''}: ${status.visible} of ${items.length} shown`
        } as Attributes,
        counts,
        item: (index: number): Attributes => ({
            onconnect: (element: HTMLElement) => {
                elements[index] = element;
            },
            ondisconnect: (element: HTMLElement) => {
                if (elements[index] !== element) {
                    return;
                }

                cancel(element);
                release(index);
                elements[index] = undefined;
            },
            style: () => {
                let view = views[index],
                    lifted = view.left !== undefined;

                return {
                    'box-sizing': lifted ? 'border-box' : undefined,
                    display: view.hidden ? 'none' : undefined,
                    height: view.height,
                    left: view.left,
                    margin: lifted ? '0' : undefined,
                    'pointer-events': lifted ? 'none' : undefined,
                    position: lifted ? 'absolute' : undefined,
                    top: view.top,
                    width: view.width
                };
            }
        }),
        list: {
            class: 'filter',
            id,
            onconnect: (element: HTMLElement) => {
                list = element;
            },
            tabindex: '-1'
        } as Attributes,
        select,
        state,
        status,
        // Whether the active filter matches the item: read when needed rather than bound, as it changes with the filter
        // before the item finishes fading out.
        visible: (index: number) => shown[index] !== false,
        trigger: (filter: Filter<T>, index: number): Attributes => ({
            'aria-checked': () => String(state.active === filter.id),
            'aria-label': `${filter.label}, ${counts[filter.id]} of ${items.length}`,
            class: () => state.active === filter.id && '--active',
            onclick: () => select(filter.id),
            onconnect: (element: HTMLElement) => {
                buttons[index] = element;
            },
            onkeydown: (event: KeyboardEvent) => keydown(event, index),
            role: 'radio',
            tabindex: () => state.active === filter.id ? '0' : '-1',
            type: 'button'
        }),
        triggers: {
            'aria-controls': id,
            'aria-label': label,
            role: 'radiogroup'
        } as Attributes
    };
};


export type { Filter };
