import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import { reactive } from '@esportsplus/reactivity';
import { drag, INTERACTIVE, type Direction } from '~/shared/drag';
import '~/components/frame/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


type A = Attributes & {
    // Milliseconds per story; defaults to the stylesheet's '--duration'.
    duration?: number;
    label?: string;
    // Moving on from the last story returns to the first; otherwise it stops there, its bar full.
    repeat?: boolean;
    state?: State;
    stories: Renderable<unknown>[];
};

// A press: whether it has moved off the spot, which rules out a tap.
type Press = {
    moved: boolean;
    pointer: number;
    x: number;
    y: number;
};

type State = {
    // Set once the last story has run out or been moved past, and never unset.
    done: boolean;
    index: number;
    paused: boolean;
};


// Controls inside a story, and the bars, keep their own clicks.
const CONTROLS = `.story-bar, .story-slide :is(${INTERACTIVE}, [tabindex])`;

// The bar's fill, drawn by the '::after' inside it, is the story's timer.
const FILL = 'story-bar-fill';

// Shorter presses are taps that navigate; longer ones are holds that pause.
const HOLD = 200;

// Movement past this is no longer a tap.
const LOCK = 6;


function template(this: { attributes?: Partial<A> } | void, { duration, label = 'Stories', repeat = false, state = reactive({ done: false, index: 0, paused: false }), stories, ...attributes }: A) {
    let bars: HTMLElement[] = [],
        bound = this?.attributes,
        count = stories.length,
        dragged = false,
        hold: ReturnType<typeof setTimeout> | undefined,
        press: Press | null = null,
        // Where each slide last sat relative to the shown story, to tell a step from a leap.
        shown: number[] = [],
        // Taps split by the track's box: floated bars sit outside it, so the story's own box is taller.
        track: HTMLElement | undefined,
        // Auto-advancing stays silent; only stories the user moved to are announced.
        view = reactive({ dragging: false, held: false, hidden: false, hovering: false, manual: false, offset: 0, pressing: false });

    // The stories on either side are the ways a drag may leave by: toward the next is leftward, the previous
    // rightward. Dragged toward one that isn't there, it rubber-bands; with repeat, the first follows the last.
    // Vertical movement is the page's to scroll.
    let gesture = drag({
            begin: () => {
                let ways: Direction[] = [];

                if (state.index < count - 1 || (repeat && count > 1)) {
                    ways.push({ axis: 'x', sign: -1 });
                }

                if (state.index > 0) {
                    ways.push({ axis: 'x', sign: 1 });
                }

                return ways;
            },
            capture: () => {
                clearTimeout(hold);
                dragged = true;
                view.dragging = true;
                view.held = false;
            },
            move: (element, { x }) => {
                view.offset = x / element.offsetWidth;
            },
            // The story changes before the offset clears, so the first story, dragged in after the last, slides
            // home from where it was let go rather than from the far end of the track.
            release: (_, { x }, dismiss) => {
                view.dragging = false;

                if (dismiss) {
                    go(x < 0 ? 1 : -1);
                }

                view.offset = 0;
            }
        });

    // Going back from the first story replays it instead of wrapping to the last.
    function go(step: number) {
        if (step < 0) {
            jump(Math.max(state.index - 1, 0));
            return;
        }

        view.manual = true;
        next();
    }

    // Picking the story already playing starts it over.
    function jump(i: number) {
        view.manual = true;

        if (i === state.index) {
            replay(i);
        }
        else {
            state.index = i;
        }
    }

    function keydown(e: KeyboardEvent) {
        if (e.key === 'ArrowRight') {
            go(1);
        }
        else if (e.key === 'ArrowLeft') {
            go(-1);
        }
        else if (e.key === ' ' && !e.repeat) {
            state.paused = !state.paused;
        }
        else {
            return;
        }

        e.preventDefault();
    }

    // A slide moving more than one place cuts instead of sweeping across the stories in between.
    function leap(i: number) {
        let at = place(i) - state.index + view.offset,
            far = Math.abs(at - shown[i]) > 1;

        shown[i] = at;

        return far;
    }

    function next() {
        if (state.index < count - 1) {
            state.index++;
            return;
        }

        state.done = true;

        if (!repeat) {
            for (let animation of timers(state.index)) {
                animation.finish();
            }
        }
        else if (count > 1) {
            state.index = 0;
        }
        else {
            replay(0);
        }
    }

    // With repeat, the first story waits after the last while the last is dragged toward it.
    function place(i: number) {
        return repeat && i === 0 && count > 1 && state.index === count - 1 && view.offset < 0 ? count : i;
    }

    function replay(i: number) {
        for (let animation of timers(i)) {
            animation.currentTime = 0;
        }
    }

    function settle() {
        clearTimeout(hold);
        press = null;
        view.pressing = false;
    }

    // Only the fill: the bar's own width transition runs on the same element.
    function timers(i: number) {
        return (bars[i]?.getAnimations({ subtree: true }) ?? []).filter((animation) => animation instanceof CSSAnimation && animation.animationName === FILL);
    }

    return html`
        <div
            aria-label='${label}'
            aria-roledescription='stories'
            class='story'
            role='region'
            tabindex='0'
            ${bound}
            ${attributes}
            ${{
                class: () => (view.hovering || view.pressing || state.paused || view.hidden) && 'story--paused',
                oncontextmenu: (e: MouseEvent) => {
                    e.preventDefault();
                },
                ondisconnect: () => {
                    clearTimeout(hold);
                },
                ondocumentvisibilitychange: () => {
                    view.hidden = document.hidden;
                },
                onkeydown: keydown,
                onpointercancel: (e: PointerEvent) => {
                    gesture.onpointercancel(e);
                    settle();
                    view.held = false;
                },
                // The story itself is only the target in the gap a float leaves between the card and its bars.
                onpointerdown: (e: PointerEvent) => {
                    if (e.button !== 0 || e.target === e.currentTarget || (e.target as Element).closest(CONTROLS)) {
                        return;
                    }

                    dragged = false;
                    gesture.onpointerdown(e);

                    // Held from the press, so a tap or hold that ends beyond the story still reaches it.
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    press = { moved: false, pointer: e.pointerId, x: e.clientX, y: e.clientY };

                    // The fill freezes the moment you press; the dim waits until it is clearly a hold, so
                    // quick taps don't flicker.
                    view.pressing = true;
                    hold = setTimeout(() => {
                        view.held = true;
                    }, HOLD);
                },
                // Only a mouse hovers; touch and pen fire enter on contact, which the press already covers.
                onpointerenter: (e: PointerEvent) => {
                    if (e.pointerType === 'mouse') {
                        view.hovering = true;
                    }
                },
                onpointerleave: (e: PointerEvent) => {
                    if (e.pointerType === 'mouse') {
                        view.hovering = false;
                    }
                },
                onpointermove: (e: PointerEvent) => {
                    gesture.onpointermove(e);

                    if (press && press.pointer === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= LOCK) {
                        press.moved = true;
                    }
                },
                onpointerup: (e: PointerEvent) => {
                    let current = press;

                    gesture.onpointerup(e);
                    settle();

                    if (!current || current.pointer !== e.pointerId || dragged) {
                        return;
                    }

                    if (view.held) {
                        view.held = false;
                        return;
                    }

                    if (current.moved) {
                        return;
                    }

                    let box = (track ?? e.currentTarget as HTMLElement).getBoundingClientRect();

                    go(e.clientX < box.left + box.width / 3 ? -1 : 1);
                },
                style: duration !== undefined && `--duration: ${duration}ms`
            }}
        >
            <div class='story-bars'>
                ${stories.map((_, i) => html`
                    <button
                        aria-current='${() => i === state.index && 'step'}'
                        aria-label='${`Story ${i + 1} of ${count}`}'
                        class='story-bar ${() => i < state.index && 'story-bar--done'} ${() => i === state.index && '--active'}'
                        tabindex='-1'
                        type='button'
                        ${{
                            onanimationend: (e: AnimationEvent) => {
                                if (e.animationName !== FILL || i !== state.index) {
                                    return;
                                }

                                view.manual = false;
                                next();
                            },
                            onclick: () => jump(i),
                            onconnect: (element: HTMLElement) => {
                                bars[i] = element;
                            }
                        }}
                    >
                        <span class='story-bar-fill'></span>
                    </button>
                `)}
            </div>

            <div
                class='story-track --frame-container --surface ${() => (view.held || state.paused) && 'story-track--dimmed'}'
                onconnect='${(element: HTMLElement) => { track = element; }}'
                style='${() => `--i: ${state.index - view.offset}`}'
            >
                ${stories.map((story, i) => html`
                    <div
                        aria-label='${`${i + 1} of ${count}`}'
                        aria-roledescription='story'
                        class='story-slide frame frame--slide ${() => state.index === i && '--active'} ${() => (leap(i) || view.dragging) && 'story-slide--instant'}'
                        role='group'
                        style='${() => `--n: ${place(i)}`}'
                        ${{
                            'aria-hidden': () => String(state.index !== i),
                            inert: () => state.index !== i
                        }}
                    >
                        ${story}
                    </div>
                `)}
                <p aria-live='${() => view.manual ? 'polite' : 'off'}' class='story-sr'>
                    ${() => `Story ${state.index + 1} of ${count}`}
                </p>
            </div>

            <div class='story-zones'>
                <button
                    aria-label='Previous story'
                    class='story-zone'
                    tabindex='-1'
                    type='button'
                    onclick='${(e: MouseEvent) => e.detail === 0 && go(-1)}'
                ></button>
                <button
                    aria-label='Next story'
                    class='story-zone'
                    tabindex='-1'
                    type='button'
                    onclick='${(e: MouseEvent) => e.detail === 0 && go(1)}'
                ></button>
            </div>
        </div>
    `;
}


export default component(template);
export type { State as StoryState };
