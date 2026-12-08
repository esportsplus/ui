import { effect, flush, onCleanup, reactive } from '@esportsplus/reactivity';
import { html, type Attributes, type Renderable } from '@esportsplus/template';
import button from '~/components/button';
import error from '~/components/error';
import icon from '~/components/icon';
import { mac as apple } from '~/shared/platform';
import { observe } from '~/shared/resize';
import cmd from '@esportsplus/ui/svg/command.svg';
import '~/components/frame/scss/index.scss';
import '~/components/input/scss/index.scss';
import './scss/index.scss';


type A = Attributes & {
    // Shown where the error opens; the error takes its place while it shows.
    description?: () => Renderable<unknown>;
    limit?: number;
    state?: { error: string, value: string };
    taken?: (shortcut: string) => string | null | undefined;
    value?: string;
};

type Key = {
    animation: '' | 'enter' | 'settle';
    index: number;
    token: string;
};


const ARROWS: Record<string, string> = {
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑'
};

const ERROR_DURATION = 2200;

const FUNCTION_KEY = /^F\d{1,2}$/;

const MODIFIER_KEYS = new Set(['Alt', 'Control', 'Meta', 'OS', 'Shift']);

// Tokens are joined with '+' and the Plus key is itself '+', so tokens sit at every other match.
const TOKEN = /[^+]+|\+/g;


function glyph(token: string, mac: boolean): Renderable<unknown> {
    if (token === 'Alt') {
        return mac ? '⌥' : 'Alt';
    }

    if (token === 'Ctrl') {
        return '⌃';
    }

    // ⌘ is an icon, since most fonts lack the glyph and fall back to one that sits wrong in the keycap.
    if (token === 'Mod') {
        return mac ? icon({ 'aria-hidden': 'true', class: 'button-kbd-icon' }, cmd) : 'Ctrl';
    }

    if (token === 'Shift') {
        return mac ? '⇧' : 'Shift';
    }

    return token;
}

// Reads the physical key, so Option+K on a Mac records K rather than '˚'.
function keyName(e: KeyboardEvent) {
    if (e.code.startsWith('Key')) {
        return e.code.slice(3);
    }

    if (e.code.startsWith('Digit')) {
        return e.code.slice(5);
    }

    if (e.key in ARROWS) {
        return ARROWS[e.key];
    }

    if (e.key === ' ') {
        return 'Space';
    }

    if (e.key === 'Enter') {
        return '↵';
    }

    if (e.key.length === 1) {
        return e.key.toUpperCase();
    }

    return e.key;
}

// 'Mod' is ⌘ on a Mac and Ctrl elsewhere, so one saved shortcut works on both.
// Held modifiers follow the order each platform prints them in.
function modifiers(e: KeyboardEvent, mac: boolean) {
    let tokens = mac
        ? [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Mod']
        : [e.ctrlKey && 'Mod', e.altKey && 'Alt', e.shiftKey && 'Shift'];

    return tokens.filter((token): token is string => !!token);
}

function parse(value: string) {
    return (value.match(TOKEN) ?? []).filter((_, i) => i % 2 === 0);
}


export default ({ description, limit, taken, value = '', state = reactive({ error: '', value }), ...attributes }: A) => {
    let chord: string[] = [],
        connected = false,
        // The keycaps and the placeholder, the two faces the box swaps between, and the width of the one it shows.
        faces: [HTMLElement | undefined, HTMLElement | undefined] = [undefined, undefined],
        field: HTMLElement | undefined,
        keys = reactive([] as Key[]),
        mac = apple(),
        pressed: string[] = [],
        size = reactive({ width: 0 }),
        status = reactive({ recording: false });

    function commit(held: string[]) {
        let shortcut = chord.join('+'),
            owner = shortcut === state.value ? null : taken?.(shortcut);

        chord = [];
        pressed = [];

        if (owner) {
            fail(`Used by ${owner}`);
            show(held, 'enter');
            return;
        }

        state.value = shortcut;
        stop();
    }

    // A repeat is cleared and flushed first, so the error sees a new failure and shakes the field again.
    function fail(text: string) {
        if (state.error === text) {
            state.error = '';
            flush();
        }

        state.error = text;
    }

    // Every change of face changes the keycaps, so watching both faces' sizes catches each switch as well as each resize.
    function measure() {
        let face = faces[keys.length ? 0 : 1];

        if (face) {
            size.width = face.offsetWidth;
        }
    }

    function onaway(e: Event) {
        if (status.recording && (e.type === 'blur' || !field?.contains(e.target as Node | null))) {
            stop();
        }
    }

    // While recording every key belongs to the field, taken before the page's own shortcuts can act on it.
    // Keys gather into one chord until a key is released, or until the chord reaches 'limit' when one is set.
    function onkeydown(e: KeyboardEvent) {
        e.preventDefault();
        e.stopImmediatePropagation();

        if (e.repeat) {
            return;
        }

        // The next attempt takes the field back, so an error never sits over keys being pressed.
        state.error = '';

        let held = modifiers(e, mac);

        if (!MODIFIER_KEYS.has(e.key)) {
            if (!held.length && !pressed.length && e.key === 'Escape') {
                stop();
                return;
            }

            if (!held.length && !pressed.length && (e.key === 'Backspace' || e.key === 'Delete')) {
                state.value = '';
                stop();
                return;
            }

            let key = keyName(e);

            if (!held.length && !FUNCTION_KEY.test(key) && !pressed.some((token) => FUNCTION_KEY.test(token))) {
                fail(`Add ${mac ? '⌘, ⌥ or ⇧' : 'Ctrl, Alt or Shift'}`);
                return;
            }

            if (limit && held.length + pressed.length >= limit) {
                fail(`Up to ${limit} ${limit === 1 ? 'key' : 'keys'}`);
                return;
            }

            if (!pressed.includes(key)) {
                pressed.push(key);
            }
        }

        let tokens = [...held, ...pressed];

        show(tokens, 'enter');

        if (!pressed.length) {
            return;
        }

        chord = tokens;

        if (tokens.length === limit) {
            commit(held);
        }
    }

    // macOS drops keyup for keys pressed while ⌘ is held, so releasing any key, modifiers included, ends the chord.
    function onkeyup(e: KeyboardEvent) {
        e.stopImmediatePropagation();

        let held = modifiers(e, mac);

        if (chord.length) {
            commit(held);
            return;
        }

        show(held, 'enter');
    }

    // Recording keeps caps that are still held in place so only the new ones animate in.
    function show(tokens: string[], animation: Key['animation']) {
        if (animation !== 'enter') {
            keys.splice(0, keys.length, ...tokens.map((token, index) => ({ animation, index, token })));
            return;
        }

        for (let i = keys.length - 1; i >= 0; i--) {
            if (!tokens.includes(keys[i].token)) {
                keys.splice(i, 1);
            }
        }

        for (let i = 0, n = tokens.length; i < n; i++) {
            if (keys[i]?.token !== tokens[i]) {
                keys.splice(i, 0, { animation, index: i, token: tokens[i] });
            }
        }

        if (keys.length > tokens.length) {
            keys.splice(tokens.length);
        }
    }

    function start() {
        chord = [];
        pressed = [];
        status.recording = true;
        state.error = '';
    }

    function stop() {
        status.recording = false;
        state.error = '';
    }

    effect(() => status.recording ? [] : parse(state.value), (tokens) => show(tokens, connected ? 'settle' : ''));

    // The error slides open on a line of its own in whatever row the recorder sits in.
    return html`
        <div class='shortcut-recorder-field ${() => state.error && 'shortcut-recorder-field--error'}'>
            <button
                aria-pressed='${() => status.recording ? 'true' : 'false'}'
                class='input shortcut-recorder'
                type='button'
                ${attributes}
                ${{
                    'aria-invalid': () => state.error ? 'true' : undefined,
                    class: () => status.recording && '--active',
                    onclick: () => {
                        if (status.recording) {
                            stop();
                        }
                        else {
                            start();
                        }
                    },
                    onconnect: (element: HTMLElement, on) => {
                        connected = true;
                        field = element;
                        // Capture, so keys are taken before the page's own shortcuts see them.
                        on(window, 'keydown', (e) => {
                            if (status.recording) {
                                onkeydown(e);
                            }
                        }, { capture: true });
                        on(window, 'keyup', (e) => {
                            if (status.recording) {
                                onkeyup(e);
                            }
                        }, { capture: true });
                    },
                    ondocumentpointerdown: onaway,
                    onwindowblur: onaway
                }}
            >
                <span
                    class='shortcut-recorder-faces --frame-container'
                    ${{
                        style: () => `--i: ${keys.length ? 0 : 1};${size.width ? ` --face-width: ${size.width}px;` : ''}`
                    }}
                >
                    <span
                        class='frame frame--swap shortcut-recorder-face'
                        style='--n: 0'
                        ${{
                            class: () => keys.length && '--active',
                            onconnect: (element: HTMLElement) => {
                                faces[0] = element;
                                onCleanup(observe(element, measure));
                            }
                        }}
                    >
                        ${html.reactive(keys, (key) => html`${button.kbd(
                            {
                                class: ['shortcut-recorder-key', key.animation && `shortcut-recorder-key--${key.animation}`],
                                key: key.token,
                                style: `--index: ${key.index}`
                            },
                            glyph(key.token, mac)
                        )}`)}
                    </span>
                    <span
                        class='frame frame--swap shortcut-recorder-face shortcut-recorder-face--placeholder'
                        style='--n: 1'
                        ${{
                            class: () => !keys.length && '--active',
                            onconnect: (element: HTMLElement) => {
                                faces[1] = element;
                                onCleanup(observe(element, measure));
                            }
                        }}
                    >
                        ${() => status.recording
                            ? html`<span aria-hidden='true' class='shortcut-recorder-dot'></span>Press keys...`
                            : 'None'}
                    </span>
                </span>
            </button>
            ${error({ description, duration: ERROR_DURATION, state })}
        </div>
    `;
};
