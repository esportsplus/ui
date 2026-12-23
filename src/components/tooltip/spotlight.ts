import { onCleanup, reactive } from '@esportsplus/reactivity';
import type { Attributes } from '@esportsplus/template';
import { follow } from '~/shared/follow';


type Options = {
    // The scroller the rows sit in: the cut-out stops at its edges.
    clip?: string;
    // What sticks over the rows inside it: the cut-out starts below it.
    header?: string;
    // The one control in a row that opens it for the keyboard; a press on any other link or button is its own.
    trigger?: string;
};

type Spotlight<T> = {
    // For the tooltip's '[tooltip.onclick.backdrop]'.
    backdrop: Attributes;
    // 'open' is the value of the row that is open, null while none is.
    focus: { open: T | null };
    // One row, named by 'value': what goes on it, and the 'state' its tooltip opens by, with 'manual' on.
    row: (value: T) => { attributes: Attributes; state: { active: boolean } };
};


// A press on the open row closes it as the press lands, before its click, which would otherwise open it again (ms).
const REOPEN = 300;


// The viewport less the row, as a clip-path. The backdrop sits in the top layer, which nothing outside it can rise
// above, so the row shows through a hole instead.
function hole(element: HTMLElement, { clip, header }: Options) {
    let rect = element.getBoundingClientRect(),
        scroll = clip ? element.closest(clip) : null,
        frame = scroll?.getBoundingClientRect(),
        head = header ? scroll?.querySelector(header)?.getBoundingClientRect() : undefined,
        bottom = Math.min(rect.bottom, frame?.bottom ?? rect.bottom),
        left = Math.max(rect.left, frame?.left ?? rect.left),
        outer = `M0 0H${innerWidth}V${innerHeight}H0Z`,
        right = Math.min(rect.right, frame?.right ?? rect.right),
        top = Math.max(rect.top, frame?.top ?? rect.top, head?.bottom ?? rect.top);

    if (bottom <= top || right <= left) {
        return `path(evenodd, '${outer}')`;
    }

    let r = Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0, (bottom - top) / 2, (right - left) / 2);

    return `path(evenodd, '${outer} M${left + r} ${top}H${right - r}A${r} ${r} 0 0 1 ${right} ${top + r}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${left + r}A${r} ${r} 0 0 1 ${left} ${bottom - r}V${top + r}A${r} ${r} 0 0 1 ${left + r} ${top}Z')`;
}


// Rows a press anywhere on opens a 'tooltip.onclick' from: the open one stays lit, the backdrop cut out around it, while
// the rest of the page dims. One spotlight for all the rows of a table, as one is open at a time.
export default <T>(options: Options = {}): Spotlight<T> => {
    let focus = reactive({ hole: '', open: null as unknown }) as { hole: string; open: T | null },
        stop: VoidFunction | undefined;

    function light(value: T | null, element?: HTMLElement) {
        stop?.();
        stop = undefined;
        focus.open = value;

        if (!element) {
            focus.hole = '';
            return;
        }

        let update = () => {
            focus.hole = hole(element, options);
        };

        stop = follow(element, update);
        update();
    }

    return {
        backdrop: {
            style: () => focus.hole && `clip-path: ${focus.hole}`
        },
        focus,
        row: (value) => {
            let closed = -Infinity,
                element: HTMLElement | undefined,
                state = {
                    get active() {
                        return focus.open === value;
                    },
                    set active(active: boolean) {
                        if (active) {
                            if (element) {
                                light(value, element);
                            }
                        }
                        else if (focus.open === value) {
                            closed = performance.now();
                            light(null);
                        }
                    }
                };

            // A row dropped while open would otherwise leave the page behind a backdrop with nothing to close.
            onCleanup(() => {
                state.active = false;
            });

            return {
                attributes: {
                    class: () => state.active && '--active',
                    onclick: (e: MouseEvent) => {
                        let control = (e.target as Element).closest('a, button');

                        if (control && control !== element && element?.contains(control) && !(options.trigger && control.matches(options.trigger))) {
                            return;
                        }

                        if (state.active) {
                            state.active = false;
                        }
                        else if (performance.now() - closed > REOPEN) {
                            state.active = true;
                        }
                    },
                    onconnect: (node: HTMLElement) => {
                        element = node;
                    }
                },
                state
            };
        }
    };
};

export type { Spotlight };
