import { effect, reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes } from '@esportsplus/template';
import contrast from '@esportsplus/ui/svg/contrast.svg';
import copy from '~/components/button/copy';
import icon from '~/components/icon';
import input from '~/components/input';
import range from '~/components/range';
import { measure, slides, timing } from '~/shared/animation';
import { clamp } from '~/shared/clamp';
import { keystep } from '~/shared/keystep';
import '~/css-utilities/font/geist';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


type A = Attributes & {
    [COLOR_PICKER_ALPHA]?: Attributes;
    [COLOR_PICKER_COPY]?: Attributes;
    [COLOR_PICKER_HEX]?: Attributes;
    [COLOR_PICKER_HUE]?: Attributes;
    [COLOR_PICKER_PAD]?: Attributes;
    [COLOR_PICKER_PREVIEW]?: Attributes;
    [COLOR_PICKER_SWATCH]?: Attributes;
    [COLOR_PICKER_SWATCHES]?: Attributes;
    // The pad with upright opacity and hue rails under an hsl readout; no hex field or recent colors.
    compact?: boolean;
    recent?: false | string[];
    state?: { error: string, value: string };
    value: string;
};

type Channel = { active: boolean, error: string, value: number };

type Hsva = { a: number, h: number, s: number, v: number };

type Keys =
    | typeof COLOR_PICKER_ALPHA
    | typeof COLOR_PICKER_COPY
    | typeof COLOR_PICKER_HEX
    | typeof COLOR_PICKER_HUE
    | typeof COLOR_PICKER_PAD
    | typeof COLOR_PICKER_PREVIEW
    | typeof COLOR_PICKER_SWATCH
    | typeof COLOR_PICKER_SWATCHES;

type Parts = {
    swatches?: HTMLElement;
};


const COLOR_PICKER_ALPHA = Symbol.for('@esportsplus/ui/color-picker.alpha');

const COLOR_PICKER_COPY = Symbol.for('@esportsplus/ui/color-picker.copy');

const COLOR_PICKER_HEX = Symbol.for('@esportsplus/ui/color-picker.hex');

const COLOR_PICKER_HUE = Symbol.for('@esportsplus/ui/color-picker.hue');

const COLOR_PICKER_PAD = Symbol.for('@esportsplus/ui/color-picker.pad');

const COLOR_PICKER_PREVIEW = Symbol.for('@esportsplus/ui/color-picker.preview');

const COLOR_PICKER_SWATCH = Symbol.for('@esportsplus/ui/color-picker.swatch');

const COLOR_PICKER_SWATCHES = Symbol.for('@esportsplus/ui/color-picker.swatches');

const HEX_COLOR = /^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const HEX_PREFIX = /^#/;

// Wide enough for a useful history, narrow enough to stay one row at 320px.
const MAX_RECENT = 8;


let uid = 0;


// A rail's state, its value read from and written to the color it sets.
function channel(get: () => number, set: (value: number) => void): Channel {
    let flags = reactive({ active: false, error: '' });

    return {
        get active() {
            return flags.active;
        },
        set active(value) {
            flags.active = value;
        },
        get error() {
            return flags.error;
        },
        set error(value) {
            flags.error = value;
        },
        get value() {
            return get();
        },
        set value(value) {
            if (value !== get()) {
                set(value);
            }
        }
    };
}

function fromHex(hex: string, previous: Hsva): Hsva | null {
    let rgba = parse(hex);

    if (!rgba) {
        return null;
    }

    return { ...toHsv(rgba.r, rgba.g, rgba.b, previous), a: rgba.a };
}

function hsl({ a, h, s, v }: Hsva) {
    let l = v * (1 - s / 2),
        value = `${Math.round(h)}, ${Math.round((l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l)) * 100)}%, ${Math.round(l * 100)}%`;

    return a < 1 ? `hsla(${value}, ${Number(a.toFixed(2))})` : `hsl(${value})`;
}

function parse(value: string) {
    let hex = value.trim().replace(HEX_PREFIX, '');

    if (!HEX_COLOR.test(hex)) {
        return null;
    }

    let full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;

    function byte(i: number) {
        return parseInt(full.slice(i, i + 2), 16);
    }

    return {
        a: full.length === 8 ? byte(6) / 255 : 1,
        b: byte(4),
        g: byte(2),
        r: byte(0)
    };
}

function rgb({ h, s, v }: Hsva) {
    function f(n: number) {
        let k = (n + h / 60) % 6;

        return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
    }

    return [f(5), f(3), f(1)] as const;
}

function toHex(color: Hsva) {
    let alpha = Math.round(color.a * 255);

    function pair(n: number) {
        return n.toString(16).padStart(2, '0');
    }

    return ('#' + rgb(color).map(pair).join('') + (alpha < 255 ? pair(alpha) : '')).toUpperCase();
}

// Grey has no hue and black no saturation, so both keep what the user had instead of snapping to 0; that is
// what stops the hue thumb jumping home when a hex like #808080 or #000 comes in.
function toHsv(r: number, g: number, b: number, previous: Hsva) {
    let R = r / 255,
        G = g / 255,
        B = b / 255,
        max = Math.max(R, G, B),
        d = max - Math.min(R, G, B),
        h = previous.h;

    if (d !== 0) {
        let sector = max === R
            ? ((G - B) / d) % 6
            : max === G
                ? (B - R) / d + 2
                : (R - G) / d + 4;

        h = (sector * 60 + 360) % 360;
    }

    return { h, s: max === 0 ? previous.s : d / max, v: max };
}

function template(
    this: { attributes?: Pick<A, Keys> } | void,
    {
        compact = false,
        recent: initial = [],
        state = reactive({ error: '', value: '' }),
        value,
        ...attributes
    }: A
) {
    let start = fromHex(state.value || value, { a: 1, h: 0, s: 0, v: 0 });

    if (!start) {
        throw new Error(`Color picker: '${state.value || value}' is not a valid hex color`);
    }

    // The rails read and write the color itself, so it stays the one source of truth.
    let alpha = channel(() => Math.round(color.a * 100), (value) => update({ a: value / 100 })),
        color = reactive({ a: start.a, h: start.h, s: start.s, v: start.v }),
        dirty = { alpha: false, hue: false, pad: false },
        history = initial !== false && !compact,
        hue = channel(() => Math.round(color.h), (value) => update({ h: value })),
        id = `color-picker-${++uid}`,
        // Stand-ins for swatches pushed out of the recent list, fading out where they stood.
        leaving = reactive([] as { hex: string, left: number, top: number }[]),
        parts: Parts = {},
        // 'text' is the hex field's own value, which only follows the color while the field isn't being typed in.
        picker = reactive({ active: '', focused: false, invalid: false, text: toHex(start) }),
        pointer = { alpha: false, hue: false, pad: -1 },
        presets = this?.attributes,
        recent = reactive((initial || []).map((hex) => hex.toUpperCase()));

    state.value = toHex(color);

    function apply(leaving: boolean) {
        let next = fromHex(picker.text, read());

        if (!next) {
            // Enter keeps the text so it can be fixed; leaving the field puts the real value back rather than
            // stranding a broken one.
            if (leaving) {
                picker.text = toHex(read());
            }

            picker.invalid = !leaving;
            return;
        }

        let changed = toHex(next) !== toHex(read());

        picker.invalid = false;
        update(next);
        picker.text = toHex(next);

        if (changed) {
            commit();
        }
    }

    // Recents update when a change settles, so a drag adds one swatch rather than one per frame.
    function commit() {
        let hex = toHex(read());

        picker.active = hex;

        if (!history || recent[0] === hex) {
            return;
        }

        let container = parts.swatches,
            dropped: { hex: string, rect: DOMRect }[] = [],
            index = recent.indexOf(hex),
            kept = recent.filter((c) => c !== hex).slice(0, MAX_RECENT - 1);

        // Swatches lead the container in 'recent' order, ghosts after them.
        if (container) {
            measure(container.children);

            for (let i = 0, n = recent.length; i < n; i++) {
                if (recent[i] !== hex && !kept.includes(recent[i])) {
                    dropped.push({ hex: recent[i], rect: container.children[i].getBoundingClientRect() });
                }
            }
        }

        if (index !== -1) {
            recent.splice(index, 1);
        }

        recent.unshift(hex);

        if (recent.length > MAX_RECENT) {
            recent.splice(MAX_RECENT);
        }

        if (container) {
            requestAnimationFrame(() => flip(container, dropped));
        }
    }

    function css() {
        let [r, g, b] = rgb(read());

        return `--alpha: ${color.a}; --hue: ${color.h}; --rgb: ${r} ${g} ${b};`;
    }

    // Runs after the swatch list has re-rendered: survivors slide from where they were, newcomers grow in and
    // the dropped ones fade out from a stand-in, since their own nodes are already gone.
    function flip(container: HTMLElement, dropped: { hex: string, rect: DOMRect }[]) {
        let box = container.getBoundingClientRect(),
            computed = getComputedStyle(container),
            enter = timing(computed, 'enter'),
            from = {
                filter: `blur(${computed.getPropertyValue('--blur').trim()})`,
                opacity: 0,
                scale: computed.getPropertyValue('--scale').trim()
            },
            move = timing(computed, 'shift');

        slides([...container.children].slice(0, recent.length), move, (element) => {
            if (enter) {
                element.animate([from, { filter: 'blur(0px)', opacity: 1, scale: '1' }], enter);
            }
        });

        for (let { hex, rect } of dropped) {
            leaving.push({ hex, left: rect.left - box.left, top: rect.top - box.top });
        }
    }

    // A part's own attributes go last, since a later handler replaces an earlier one; classes join instead.
    function part<T extends Attributes>(key: Keys, own: T): T {
        let given = attributes[key],
            preset = presets?.[key];

        return { ...preset, ...given, ...own, class: [own.class, preset?.class, given?.class].flat() };
    }

    // Pointer capture keeps the drag alive outside the pad, so the point is clamped back onto it.
    function pick(pad: HTMLElement, e: PointerEvent) {
        let rect = pad.getBoundingClientRect();

        update({
            s: clamp((e.clientX - rect.left) / rect.width, 0, 1),
            v: 1 - clamp((e.clientY - rect.top) / rect.height, 0, 1)
        });
    }

    function read(): Hsva {
        return { a: color.a, h: color.h, s: color.s, v: color.v };
    }

    function slide(channel: 'alpha' | 'hue', e: KeyboardEvent) {
        let delta = keystep(e, 1),
            target = channel === 'hue' ? hue : alpha;

        pointer[channel] = false;

        if (delta === null) {
            return;
        }

        dirty[channel] = true;

        // Native ranges already step by one; only the Shift jump needs handling here.
        if (!e.shiftKey || !e.key.startsWith('Arrow')) {
            return;
        }

        e.preventDefault();
        target.value = clamp(target.value + delta, 0, Number((e.currentTarget as HTMLInputElement).max));
    }

    function update(patch: Partial<Hsva>) {
        if (patch.a !== undefined) {
            color.a = patch.a;
        }

        if (patch.h !== undefined) {
            color.h = patch.h;
        }

        if (patch.s !== undefined) {
            color.s = patch.s;
        }

        if (patch.v !== undefined) {
            color.v = patch.v;
        }

        let hex = toHex(read());

        if (picker.active !== hex) {
            picker.active = '';
        }

        state.value = hex;

        if (!picker.focused) {
            picker.text = hex;
        }
    }

    effect(() => state.value, (next) => {
        let parsed = next && toHex(read()) !== next.toUpperCase() ? fromHex(next, read()) : null;

        if (parsed) {
            update(parsed);
        }
    });

    let alphaChannel = range(part(COLOR_PICKER_ALPHA, {
        'aria-label': 'Opacity',
        'aria-valuetext': () => `${alpha.value}%`,
        class: 'color-picker-channel color-picker-channel--alpha',
        max: 100,
        min: 0,
        onblur: () => {
            if (dirty.alpha && !pointer.alpha) {
                commit();
            }

            dirty.alpha = false;
        },
        onchange: () => {
            if (pointer.alpha) {
                commit();
            }
        },
        onkeydown: (e: KeyboardEvent) => slide('alpha', e),
        onpointerdown: () => {
            pointer.alpha = true;
        },
        orientation: compact ? 'vertical' : 'horizontal',
        state: alpha,
        step: 1
    }));

    let hueChannel = range(part(COLOR_PICKER_HUE, {
        'aria-label': 'Hue',
        'aria-valuetext': () => `${hue.value} degrees`,
        class: 'color-picker-channel color-picker-channel--hue',
        max: 360,
        min: 0,
        onblur: () => {
            if (dirty.hue && !pointer.hue) {
                commit();
            }

            dirty.hue = false;
        },
        onchange: () => {
            if (pointer.hue) {
                commit();
            }
        },
        onkeydown: (e: KeyboardEvent) => slide('hue', e),
        onpointerdown: () => {
            pointer.hue = true;
        },
        orientation: compact ? 'vertical' : 'horizontal',
        state: hue,
        step: 1
    }));

    let pad = html`
        <div
            aria-label='Saturation and brightness'
            aria-roledescription='2D slider'
            aria-valuemax='100'
            aria-valuemin='0'
            class='color-picker-pad'
            role='slider'
            tabindex='0'
            ${presets?.[COLOR_PICKER_PAD]}
            ${attributes[COLOR_PICKER_PAD]}
            ${{
                'aria-valuenow': () => Math.round(color.s * 100),
                'aria-valuetext': () => `Saturation ${Math.round(color.s * 100)}%, brightness ${Math.round(color.v * 100)}%`,
                onblur: () => {
                    if (dirty.pad) {
                        commit();
                    }

                    dirty.pad = false;
                },
                onkeydown: (e: KeyboardEvent) => {
                    let delta = keystep(e, 0.01);

                    if (delta === null) {
                        return;
                    }

                    e.preventDefault();
                    dirty.pad = true;

                    // Left and right move saturation, the rest brightness, matching the axes on screen.
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                        update({ s: clamp(color.s + delta, 0, 1) });
                    }
                    else {
                        update({ v: clamp(color.v + delta, 0, 1) });
                    }
                },
                onpointercancel: (e: PointerEvent) => {
                    if (e.pointerId === pointer.pad) {
                        pointer.pad = -1;
                        commit();
                    }
                },
                // Only the first pointer counts, so a second finger can't make the handle jump.
                onpointerdown: function(this: HTMLElement, e: PointerEvent) {
                    if (pointer.pad !== -1 || (e.pointerType === 'mouse' && e.button !== 0)) {
                        return;
                    }

                    pointer.pad = e.pointerId;
                    this.setPointerCapture(e.pointerId);
                    pick(this, e);
                },
                onpointermove: function(this: HTMLElement, e: PointerEvent) {
                    if (e.pointerId === pointer.pad) {
                        pick(this, e);
                    }
                },
                onpointerup: (e: PointerEvent) => {
                    if (e.pointerId === pointer.pad) {
                        pointer.pad = -1;
                        commit();
                    }
                }
            }}
        >
            <span
                class='color-picker-thumb'
                style='${() => `--pick-x: ${color.s * 100}%; --pick-y: ${(1 - color.v) * 100}%;`}'
            ></span>
        </div>
    `;

    if (compact) {
        return html`
            <div class='color-picker --surface color-picker--compact' ${this?.attributes} ${attributes} ${{ style: css }}>
                <div class='color-picker-header'>
                    ${icon({ 'aria-hidden': 'true', class: 'color-picker-icon' }, contrast)}
                    <span class='color-picker-value'>${() => hsl(read())}</span>
                </div>
                <div class='color-picker-body'>
                    ${pad}
                    ${alphaChannel}
                    ${hueChannel}
                </div>
            </div>
        `;
    }

    return html`
        <div class='color-picker --surface' ${this?.attributes} ${attributes} ${{ style: css }}>
            ${pad}

            <div class='color-picker-channels'>
                <div class='color-picker-sliders'>
                    ${hueChannel}
                    ${alphaChannel}
                </div>
                <span
                    aria-hidden='true'
                    class='color-picker-preview'
                    ${presets?.[COLOR_PICKER_PREVIEW]}
                    ${attributes[COLOR_PICKER_PREVIEW]}
                ></span>
            </div>

            <div class='color-picker-fields'>
                <div class='color-picker-field'>
                    ${input(part(COLOR_PICKER_HEX, {
                        'aria-invalid': () => picker.invalid ? 'true' : 'false',
                        'aria-label': 'Hex color',
                        autocapitalize: 'characters',
                        autocomplete: 'off',
                        class: 'color-picker-hex',
                        maxlength: 9,
                        onblur: () => {
                            picker.focused = false;
                            apply(true);
                        },
                        onfocus: function(this: HTMLInputElement) {
                            picker.focused = true;
                            this.select();
                        },
                        oninput: function(this: HTMLInputElement) {
                            picker.invalid = false;
                            picker.text = this.value;
                        },
                        onkeydown: (e: KeyboardEvent) => {
                            if (e.key === 'Enter') {
                                apply(false);
                            }
                            else if (e.key === 'Escape') {
                                picker.invalid = false;
                                picker.text = toHex(read());
                            }
                        },
                        spellcheck: false,
                        value: () => picker.text
                    }))}
                    ${copy(part(COLOR_PICKER_COPY, {
                        class: 'color-picker-copy',
                        label: 'Copy hex color',
                        success: 'Hex color copied',
                        value: () => toHex(read())
                    }))}
                </div>
                <span aria-hidden='true' class='input color-picker-alpha'>${() => `${Math.round(color.a * 100)}%`}</span>
                <span aria-live='polite' class='color-picker-status'>${() => picker.invalid && 'Not a valid hex color'}</span>
            </div>

            ${history && html`
                <div class='color-picker-recent' ${{ hidden: () => recent.length === 0 }}>
                    <p class='color-picker-recent-label' id='${id}-recent'>Recent</p>
                    <div
                        aria-labelledby='${id}-recent'
                        class='color-picker-swatches'
                        role='group'
                        ${presets?.[COLOR_PICKER_SWATCHES]}
                        ${attributes[COLOR_PICKER_SWATCHES]}
                        ${{
                            onconnect: (element: HTMLElement) => {
                                parts.swatches = element;
                            }
                        }}
                    >
                        ${html.reactive(recent, (hex) => html`
                            <button
                                aria-label='Use ${hex}'
                                class='color-picker-swatch'
                                style='--value: ${hex};'
                                type='button'
                                ${presets?.[COLOR_PICKER_SWATCH]}
                                ${attributes[COLOR_PICKER_SWATCH]}
                                ${{
                                    'aria-pressed': () => picker.active === hex ? 'true' : 'false',
                                    class: () => picker.active === hex && '--active',
                                    onclick: () => {
                                        let next = fromHex(hex, read());

                                        if (!next) {
                                            return;
                                        }

                                        // Applies without reordering, so the swatch under the cursor stays put.
                                        update(next);
                                        picker.active = hex;
                                        picker.invalid = false;
                                    }
                                }}
                            ></button>
                        `)}
                        ${html.reactive(leaving, (ghost) => html`
                            <span
                                aria-hidden='true'
                                class='color-picker-swatch color-picker-swatch--leaving'
                                style='--leave-x: ${ghost.left}px; --leave-y: ${ghost.top}px; --value: ${ghost.hex};'
                                ${{
                                    onanimationend: () => {
                                        let at = leaving.indexOf(ghost);

                                        if (at !== -1) {
                                            leaving.splice(at, 1);
                                        }
                                    }
                                }}
                            ></span>
                        `)}
                    </div>
                </div>
            `}
        </div>
    `;
}


export default component(template, {
    alpha: COLOR_PICKER_ALPHA,
    copy: COLOR_PICKER_COPY,
    hex: COLOR_PICKER_HEX,
    hue: COLOR_PICKER_HUE,
    pad: COLOR_PICKER_PAD,
    preview: COLOR_PICKER_PREVIEW,
    swatch: COLOR_PICKER_SWATCH,
    swatches: COLOR_PICKER_SWATCHES
});
