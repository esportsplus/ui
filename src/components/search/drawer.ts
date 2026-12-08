import { reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes, type On, type Renderable } from '@esportsplus/template';
import arrow from '@esportsplus/ui/svg/arrow.svg';
import enter from '@esportsplus/ui/svg/enter.svg';
import button from '~/components/button';
import icon from '~/components/icon';
import dim from '~/components/overlay/backdrop';
import { observeSize } from '~/shared/resize';
import input from './input';


type A = Attributes & {
    [SEARCH_DRAWER_BACKDROP]?: Attributes;
    [SEARCH_DRAWER_FIELD]?: Field;
    [SEARCH_DRAWER_PANEL]?: Attributes;
    // Dims the page behind the open drawer with 'overlay.backdrop'; a press on it closes the drawer. Its attributes,
    // such as the 'overlay-backdrop--glass' class, go under 'search.drawer.backdrop'.
    backdrop?: boolean;
    // Frosts what the panel opens over, through a fill that lets it show. Blurred by the panel itself, as a palette's
    // glass dialog is: the glass modifier makes its element relative, which would drop the panel into the flow.
    glass?: boolean;
    // Keycap legends on the frame under the body, as a palette's; only shown, the host binds the keys.
    hints?: Hint[];
    // Floats over the field's end, before its keycaps: a result count, or keycaps that change with the state.
    legend?: Renderable<unknown>;
    state?: State;
    // Always open and in the flow, for a host that shows and hides it itself (a palette's dialog); focus, Escape and
    // outside presses are then the host's.
    static?: boolean;
};

type Field = Parameters<typeof input>[0];

// Keys written as 'button.kbd' takes them; the arrows and Enter show as icons.
type Hint = { keys: string[]; label: string };

type State = { active: boolean };


const SEARCH_DRAWER_BACKDROP = Symbol.for('@esportsplus/ui/search.drawer.backdrop');

const SEARCH_DRAWER_FIELD = Symbol.for('@esportsplus/ui/search.drawer.field');

const SEARCH_DRAWER_PANEL = Symbol.for('@esportsplus/ui/search.drawer.panel');

const KEYCAP_ICONS: Record<string, { class: string; svg: string }> = {
    down: { class: 'button-kbd-icon icon--down', svg: arrow },
    enter: { class: 'button-kbd-icon', svg: enter },
    up: { class: 'button-kbd-icon icon--up', svg: arrow }
};


function footer(hints: Hint[]) {
    return html`
        <div aria-hidden='true' class='search-drawer-footer'>
            ${hints.map(({ keys, label }) => html`
                <span class='search-drawer-hint'>
                    <span class='search-drawer-keys'>${keys.map(keycap)}</span>
                    ${label}
                </span>
            `)}
        </div>
    `;
}

function inside(e: Event) {
    return !!(e.target as Element | null)?.closest?.('.search-drawer-field');
}


function keycap(key: string) {
    let glyph = KEYCAP_ICONS[key.toLowerCase()];

    return glyph
        ? button.kbd({ key }, icon({ 'aria-hidden': 'true', class: glyph.class }, glyph.svg))
        : button.kbd({ key });
}


// A search field whose panel opens around it, built as a palette is: a frame, and inset in it a body holding the field
// at the drawer's gap and the content below it, with the hints on the frame underneath. The field holds its place in
// the page while the panel fades in behind it. Opens on the field's focus or a press on it; Escape and a press outside
// close it. Bound on the drawer itself rather than delegated: delegation stops at the nearest element handling the
// event, so a host's own handler on the field would otherwise shadow the drawer's.
export default component(
    function(
        this: { attributes?: Attributes } | void,
        {
            [SEARCH_DRAWER_BACKDROP]: shade,
            [SEARCH_DRAWER_FIELD]: field = {},
            [SEARCH_DRAWER_PANEL]: panel,
            backdrop = false,
            glass = false,
            hints = [],
            legend,
            state = reactive({ active: false }),
            static: fixed = false,
            ...attributes
        }: A,
        content?: Renderable<unknown>
    ) {
        function close(host: HTMLElement) {
            if (!state.active) {
                return;
            }

            state.active = false;

            if (host.contains(document.activeElement)) {
                (document.activeElement as HTMLElement).blur();
            }
        }

        function open(e: Event) {
            if (inside(e)) {
                state.active = true;
            }
        }

        return html`
            <div
                class='search-drawer'
                ${this?.attributes}
                ${attributes}
                ${fixed
                    ? { class: 'search-drawer--static' }
                    : {
                        class: () => [state.active && '--active', backdrop && 'search-drawer--backdrop'],
                        onconnect: (element: HTMLElement, on: On) => {
                            on(element, 'click', open, { direct: true });
                            on(element, 'focusin', open, { direct: true });
                            on(element, 'keydown', (e: KeyboardEvent) => {
                                if (e.key !== 'Escape' || !state.active || e.defaultPrevented) {
                                    return;
                                }

                                e.preventDefault();
                                e.stopPropagation();
                                close(element);
                            }, { direct: true });
                            on(document, 'pointerdown', (e: PointerEvent) => {
                                let target = e.target as Element;

                                // The backdrop sits in the drawer, under the panel, so a press on it is outside.
                                if (state.active && (!element.contains(target) || target.classList.contains('overlay-backdrop'))) {
                                    close(element);
                                }
                            });
                        }
                    }}
            >
                ${backdrop && !fixed && dim({ ...shade, state })}
                <div
                    class='search-drawer-field --surface'
                    ${observeSize((size, element) => {
                        // The panel sits behind the field, so it is told how tall the field is to start its content below.
                        element.parentElement?.style.setProperty('--search-drawer-field', `${size.height}px`);
                    })}
                >
                    ${input({ ...(!fixed && { 'aria-expanded': () => String(state.active) }), ...field }, legend)}
                </div>
                <div
                    class='search-drawer-panel --surface ${glass && 'search-drawer-panel--glass'}'
                    ${panel}
                >
                    <div class='search-drawer-body --surface'>
                        ${content}
                    </div>
                    ${hints.length > 0 && footer(hints)}
                </div>
            </div>
        `;
    },
    {
        backdrop: SEARCH_DRAWER_BACKDROP,
        field: SEARCH_DRAWER_FIELD,
        panel: SEARCH_DRAWER_PANEL
    }
);
export type { Hint, State };
