import { component, html, type Attributes } from '@esportsplus/template';
import { computed, effect, onCleanup, reactive, ReactiveArray, read, untrack } from '@esportsplus/reactivity';
import tooltip from '~/components/tooltip';
import { deadline } from '~/shared/deadline';
import { viewport } from '~/shared/viewport';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


type A = Attributes & {
    [RELATIVE_TIME_TOOLTIP]?: Attributes;
    // Abbreviated, with no 'ago': '12s', '5m', '3h', '6d', '2mo', '1y', for tight spots such as a table's cells.
    compact?: boolean;
    date: Value;
    onanimationcancel?: never;
    onanimationend?: never;
    onanimationstart?: never;
    ondocumentkeydown?: never;
    ondocumentvisibilitychange?: never;
    onfocusin?: never;
    onfocusout?: never;
    onmouseout?: never;
    onmouseover?: never;
    onpointermove?: never;
    ontransitioncancel?: never;
    ontransitionend?: never;
    ontransitionrun?: never;
    state?: State;
};

// A digit slot (holding its digits), a digit or the rest of the text; one rolling away keeps where it stood.
type Item = {
    element?: HTMLElement;
    entering: boolean;
    glyphs?: ReactiveArray<Item>;
    list: ReactiveArray<Item>;
    state: { exiting: boolean, left: number, top: number };
    text: string;
};

type State = {
    date: Value;
    // Pins "now" to this moment instead of the live clock (tests, replays); null follows the clock.
    now: number | null;
};

type Value = Date | number | string | null;


const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

const DAY = 24 * 60 * 60 * 1000;

const HOUR = 60 * 60 * 1000;

const LEADING_DIGITS = /^(\d+)(.*)$/;

const MIN = 60 * 1000;

const MONTH = 30 * DAY;

const RELATIVE_TIME_TOOLTIP = Symbol.for('@esportsplus/ui/relative-time.tooltip');

const SEC = 1000;

// Lands just past the boundary so floor() has definitely moved.
const SETTLE = 20;

// The first tooltip waits so passing over text doesn't flash it; neighbours then open instantly while warm.
const TOOLTIP_DELAY = 400;

const TOOLTIP_FORMAT = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    month: 'short',
    weekday: 'short',
    year: 'numeric'
});

const VIEWPORT_GUTTER = 8;

const WEEK = 7 * DAY;

const YEAR = 365 * DAY;


let uid = 0;


// The compact form: always the largest whole unit, so it never falls back to a date. A date ahead reads as '0s'.
function abbreviated(diff: number) {
    if (diff < MIN) {
        return `${Math.max(0, Math.floor(diff / SEC))}s`;
    }

    if (diff < HOUR) {
        return `${Math.floor(diff / MIN)}m`;
    }

    if (diff < DAY) {
        return `${Math.floor(diff / HOUR)}h`;
    }

    if (diff < MONTH) {
        return `${Math.floor(diff / DAY)}d`;
    }

    if (diff < YEAR) {
        return `${Math.floor(diff / MONTH)}mo`;
    }

    return `${Math.floor(diff / YEAR)}y`;
}

// What an item renders as: rolling in when it arrives, and once leaving, out of the flow where it stood, until its
// own exit ends.
function bind(item: Item, block: string): Attributes {
    return {
        class: () => item.state.exiting && `${block}--exiting`,
        onanimationcancel: (e: AnimationEvent) => retire(item, e),
        onanimationend: (e: AnimationEvent) => retire(item, e),
        // The element is taken as it binds: 'onconnect' waits on a frame, which a background tab doesn't run, and an item
        // leaving before it had one would never be retired.
        style: (element: HTMLElement) => {
            item.element = element;

            return item.state.exiting && `--leave-left: ${item.state.left}px; --leave-top: ${item.state.top}px;`;
        }
    };
}

function digit(text: string, entering: boolean, slots: ReactiveArray<Item>) {
    let glyphs = new ReactiveArray<Item>(),
        slot = item('', entering, slots);

    glyphs.push(item(text, false, glyphs));
    slot.glyphs = glyphs;

    return slot;
}

function glyph(item: Item, block: string) {
    return html`<span class='${block} ${item.entering && `${block}--entering`}' ${bind(item, block)}>${item.text}</span>`;
}

function item(text: string, entering: boolean, list: ReactiveArray<Item>): Item {
    return { entering, list, state: reactive({ exiting: false, left: 0, top: 0 }), text };
}

function label(diff: number, time: number) {
    if (diff < 10 * SEC) {
        return 'just now';
    }

    if (diff < MIN) {
        return `${Math.floor(diff / SEC)} sec ago`;
    }

    if (diff < HOUR) {
        return `${Math.floor(diff / MIN)} min ago`;
    }

    if (diff < DAY) {
        return `${Math.floor(diff / HOUR)} hr ago`;
    }

    if (diff < 2 * DAY) {
        return 'yesterday';
    }

    if (diff < WEEK) {
        return `${Math.floor(diff / DAY)} days ago`;
    }

    return DATE_FORMAT.format(time);
}

// Takes items out of the flow where they stand, so what replaces them takes their place while they roll away. All are
// measured before any moves, so the batch costs one layout.
function leave(items: Item[]) {
    let offsets = items.map(({ element }) => [element?.offsetLeft ?? 0, element?.offsetTop ?? 0]);

    for (let i = 0, n = items.length; i < n; i++) {
        let state = items[i].state;

        state.exiting = true;
        state.left = offsets[i][0];
        state.top = offsets[i][1];
    }
}

// Keyed from the right, so 9 -> 10 rolls the ones and brings a new tens digit in beside it.
function render(slots: ReactiveArray<Item>, rests: ReactiveArray<Item>, text: string) {
    let match = text.match(LEADING_DIGITS),
        next = match ? match[1] : '',
        suffix = match ? match[2] : text;

    if (!rests.length) {
        for (let i = 0, n = next.length; i < n; i++) {
            slots.push(digit(next[i], false, slots));
        }

        rests.push(item(suffix, false, rests));
        return;
    }

    let current = settled(slots),
        leaving: Item[] = [];

    for (let key = 1, n = Math.max(current.length, next.length); key <= n; key++) {
        let char = next[next.length - key],
            slot = current[current.length - key];

        if (!slot) {
            slots.unshift(digit(char, true, slots));
        }
        else if (char === undefined) {
            leaving.push(slot);
        }
        else {
            swap(slot.glyphs!, char, leaving);
        }
    }

    swap(rests, suffix, leaving);
    leave(leaving);
}

// Cancelled too (an ancestor hidden mid-roll), or the item would linger out of the flow.
function retire(item: Item, e: AnimationEvent) {
    if (e.animationName !== 'relative-time-exit' || e.target !== item.element) {
        return;
    }

    let index = item.list.indexOf(item);

    if (index !== -1) {
        item.list.splice(index, 1);
    }
}

// Items still in the flow; ones rolling away are on their way out.
function settled(list: ReactiveArray<Item>) {
    let out: Item[] = [];

    for (let i = 0, n = list.length; i < n; i++) {
        if (!list[i].state.exiting) {
            out.push(list[i]);
        }
    }

    return out;
}

function swap(list: ReactiveArray<Item>, text: string, leaving: Item[]) {
    let current = settled(list)[0];

    if (current?.text === text) {
        return;
    }

    if (current) {
        leaving.push(current);
    }

    list.push(item(text, true, list));
}

function timeOf(value: Value) {
    return value === null ? null : new Date(value).getTime();
}

// Milliseconds until label() would return something different, so the element wakes once per visible change. The
// compact form changes every second, minute, hour and day in turn; past a month, a daily wake is soon enough.
function untilChange(diff: number, compact: boolean) {
    if (diff < 0) {
        return -diff;
    }

    if (compact) {
        let unit = diff < MIN ? SEC : diff < HOUR ? MIN : diff < DAY ? HOUR : DAY;

        return unit - (diff % unit);
    }

    if (diff < 10 * SEC) {
        return 10 * SEC - diff;
    }

    if (diff >= WEEK) {
        return HOUR;
    }

    let unit = diff < MIN ? SEC : diff < HOUR ? MIN : diff < DAY ? HOUR : DAY;

    return unit - (diff % unit);
}


function template(this: { attributes?: Partial<A> } | void, { compact = false, date, state = reactive({ date, now: null as number | null }), ...attributes }: A) {
    let cancel: VoidFunction | undefined,
        clock = reactive({ tick: 0 }),
        id = `relative-time-${++uid}`,
        message: HTMLElement | undefined,
        rests = new ReactiveArray<Item>(),
        slots = new ReactiveArray<Item>(),
        time = computed(() => timeOf(state.date)),
        text = computed(() => {
            let value = read(time);

            clock.tick;

            if (value === null) {
                return null;
            }

            let diff = (state.now ?? Date.now()) - value;

            return compact ? abbreviated(diff) : label(diff, value);
        }),
        tip = reactive({ active: false, shift: 0 });

    // Starts centred on the text; nudged sideways only if that would poke past the viewport. Its unshifted box is
    // worked out rather than read, so no reset has to land first: centred on the host's padding box, as wide as its
    // unwrapped text, which the shift doesn't change.
    function nudge() {
        let host = message?.parentElement;

        if (!host || !message) {
            return;
        }

        let bounds = host.getBoundingClientRect(),
            center = bounds.left + host.clientLeft + host.clientWidth / 2,
            left = center - message.offsetWidth / 2,
            max = viewport().width - VIEWPORT_GUTTER,
            right = center + message.offsetWidth / 2;

        tip.shift = Math.round(left < VIEWPORT_GUTTER ? VIEWPORT_GUTTER - left : right > max ? max - right : 0);
    }

    // Every row waits in one shared queue, under one timer, for the moment its own label next changes.
    function schedule() {
        cancel?.();
        cancel = undefined;

        let value = read(time);

        if (value === null || state.now !== null) {
            return;
        }

        let now = Date.now();

        cancel = deadline(now + untilChange(now - value, compact) + SETTLE, tick);
    }

    function tick() {
        clock.tick++;
        schedule();
    }

    effect(() => {
        if (tip.active) {
            nudge();
        }
    });

    effect(() => {
        let value = read(text);

        if (value !== null) {
            untrack(() => render(slots, rests, value));
        }
    });

    effect(schedule);

    onCleanup(() => cancel?.());

    let hover = tooltip.onhover.trigger({
        content: () => html`
            <span
                class='tooltip-message --surface relative-time-tooltip'
                id='${id}'
                role='tooltip'
                ${this?.attributes?.[RELATIVE_TIME_TOOLTIP]}
                ${attributes[RELATIVE_TIME_TOOLTIP]}
                ${{
                    // Taken as it binds, so the open measures the message just mounted.
                    style: (element: HTMLElement) => {
                        message = element;

                        return { right: tip.shift ? `calc(50% - ${tip.shift}px)` : undefined };
                    }
                }}
            >
                ${() => {
                    let value = read(time);

                    return value !== null && TOOLTIP_FORMAT.format(value);
                }}
            </span>
        `,
        delay: { open: TOOLTIP_DELAY },
        state: tip
    });

    return html`
        <time
            class='relative-time tooltip'
            ${this?.attributes}
            ${attributes}
            ${hover.attributes}
            ${{
                'aria-describedby': () => tip.active && id,
                datetime: () => {
                    let value = read(time);

                    return value !== null && new Date(value).toISOString();
                },
                // Background tabs throttle timers; catch up the moment the page is seen.
                ondocumentvisibilitychange: () => {
                    if (document.visibilityState === 'visible') {
                        tick();
                    }
                },
                tabindex: () => state.date !== null && '0'
            }}
        >
            <span class='relative-time-sr'>${() => read(text) ?? ''}</span>
            <span
                aria-hidden='true'
                class='relative-time-roll ${() => state.date === null && 'relative-time-roll--placeholder'}'
            >
                <span class='relative-time-digits'>${html.reactive(slots, (slot) => html`<span class='relative-time-slot ${slot.entering && 'relative-time-slot--entering'}' ${bind(slot, 'relative-time-slot')}>${html.reactive(slot.glyphs!, (item) => glyph(item, 'relative-time-digit'))}</span>`)}</span>
                <span class='relative-time-rests'>${html.reactive(rests, (item) => glyph(item, 'relative-time-rest'))}</span>
            </span>
            ${hover.surface}
        </time>
    `;
}


export default component(template, { tooltip: RELATIVE_TIME_TOOLTIP });
export type { State as RelativeTimeState, Value as RelativeTimeValue };
