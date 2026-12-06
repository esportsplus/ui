import { reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import cmd from '@esportsplus/ui/svg/command.svg';
import icon from '~/components/icon';
import { mac } from '~/shared/platform';


type A = Attributes & {
    key: string;
    ontrigger?: () => void;
    onwindowblur?: never;
    onwindowkeydown?: never;
    onwindowkeyup?: never;
};

type Legend = string | (() => Renderable<unknown>);


// ⌘ is an icon, since most fonts lack the glyph and fall back to one that sits wrong in the keycap; a function so each
// keycap gets its own. Modifiers only take symbols on Apple keyboards; 'mod' is ⌘ there and Ctrl elsewhere.
const KEYS: Record<string, (apple: boolean) => [key: string, legend: Legend]> = {
    alt: (apple) => ['alt', apple ? '⌥' : 'Alt'],
    ctrl: (apple) => ['control', apple ? '⌃' : 'Ctrl'],
    down: () => ['arrowdown', '↓'],
    enter: () => ['enter', '↵'],
    escape: () => ['escape', 'esc'],
    left: () => ['arrowleft', '←'],
    meta: () => ['meta', () => icon({ 'aria-hidden': 'true', class: 'button-kbd-icon' }, cmd)],
    mod: (apple) => KEYS[apple ? 'meta' : 'ctrl'](apple),
    right: () => ['arrowright', '→'],
    shift: (apple) => ['shift', apple ? '⇧' : 'Shift'],
    space: () => [' ', '␣'],
    up: () => ['arrowup', '↑']
};


export default component(
    ({ key: name, ontrigger, ...attributes }: A, content?: Renderable<unknown>) => {
        let [key, legend] = KEYS[name.toLowerCase()]?.(mac()) ?? [name.toLowerCase(), name.length === 1 ? name.toUpperCase() : name],
            state = reactive({ code: '', keyboard: false, pointer: false });

        // Only going from up to down triggers, so holding the key fires once.
        function press(source: 'keyboard' | 'pointer') {
            let down = state.keyboard || state.pointer;

            state[source] = true;

            if (down) {
                return false;
            }

            ontrigger?.();

            return true;
        }

        function release() {
            state.pointer = false;
        }

        return html`
            <kbd
                class='button --surface button--kbd'
                ${attributes}
                ${{
                    // A pointer press shows through ':active'; a key held on the window has no such state.
                    class: () => state.keyboard && '--pressed',
                    onpointercancel: release,
                    onpointerdown: () => {
                        press('pointer');
                    },
                    onpointerleave: release,
                    onpointerup: release,
                    onwindowblur: () => {
                        state.keyboard = false;
                    },
                    onwindowkeydown: (e: KeyboardEvent) => {
                        if (e.key?.toLowerCase() !== key) {
                            return;
                        }

                        state.code = e.code;

                        // A keycap that only shows its key lights up without swallowing the press, so typing carries on.
                        if (press('keyboard') && ontrigger) {
                            e.preventDefault();
                        }
                    },
                    onwindowkeyup: (e: KeyboardEvent) => {
                        let name = e.key?.toLowerCase();

                        // Modifiers change 'key' mid-press (shift + '/' is '?'), 'code' is stable. macOS drops the keyup
                        // of every key released while Meta is held, so Meta's own keyup releases it too.
                        if (e.code === state.code || name === key || name === 'meta') {
                            state.keyboard = false;
                        }
                    }
                }}
            >
                ${content ?? (typeof legend === 'function' ? legend() : legend)}
            </kbd>
        `;
    }
);
