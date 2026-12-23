import { effect, reactive, untrack } from '@esportsplus/reactivity';
import { component, html, type Attributes } from '@esportsplus/template';
import svg from '@esportsplus/ui/svg/bell.svg';
import icon from '~/components/icon';
import panel, { type Options as Tooltip } from './tooltip';
import '~/components/button/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


type A = Attributes & {
    'aria-label'?: string,
    bell?: boolean,
    count?: number,
    counter?: boolean,
    max?: number,
    ring?: boolean,
    state?: { count: number },
    // Opens its items in a card from it; the root is then the tooltip around it, and the attributes stay on the bell.
    // oxlint-disable-next-line typescript/no-explicit-any -- items of any one type; the bell only hands them on
    tooltip?: Tooltip<any>
};


export default component(
    ({ 'aria-label': label = 'Notifications', bell = false, count = 0, counter = true, max = 99, ring = false, state: api = reactive({ count }), tooltip, ...attributes }: A) => {
        let announce = () => api.count > 0 ? `${label}, ${api.count} unread` : label,
            // Untracked, so a counter made inside a reactive render doesn't make that render rerun on every change.
            previous = untrack(() => api.count),
            render = reactive([] as { digit: boolean, value: string }[]),
            // Alternates between 1 and 2 so back-to-back increments swap keyframe
            // names, which restarts the swing without forcing a reflow.
            state = reactive({ ring: ring ? 1 : 0 });

        if (tooltip) {
            tooltip.state ??= reactive({ active: false });
        }

        let open = tooltip?.state;

        effect(() => {
            let count = api.count;

            untrack(() => {
                if (bell && count > previous) {
                    state.ring = state.ring === 1 ? 2 : 1;
                }

                previous = count;

                // Keep the last digits while the bubble scales out
                if (count <= 0 || !counter) {
                    return;
                }

                let values = (count > max ? `${max}+` : `${count}`).split('');

                for (let i = 0, n = values.length; i < n; i++) {
                    let value = values[i],
                        digit = value !== '+';

                    // Preserve the track so CSS can roll between digit positions.
                    if (render[i]?.digit === digit) {
                        render[i].value = value;
                    }
                    else {
                        let character = reactive({ digit, value });

                        render[i] = character;
                    }
                }

                if (render.length > values.length) {
                    render.splice(values.length);
                }
            });
        });

        let bubble = html`
                <span
                    class='notification ${!counter && 'notification--dot'}'
                    ${{ class: () => api.count > 0 && '--active' }}
                    ${bell ? { 'aria-hidden': 'true' } : { ...attributes, 'aria-label': announce, role: 'status' }}
                >
                    ${counter && html.reactive(render, function(character) {
                        // SVG text sits its baseline exactly where it's told, so the glyph centers the same in every
                        // browser; an HTML line box rounds the font's ascent, descent and leading, a different way in
                        // each engine. The hidden HTML copy only gives the character its width. The track that rolls
                        // is HTML around the SVG: Chrome animates 'translate' on an SVG element on the main thread, a
                        // full frame for every step of the roll.
                        if (!character.digit) {
                            return html`
                                <span aria-hidden='true' class='notification-character'>
                                    <span class='notification-character-width'>+</span>
                                    <span class='notification-character-glyphs'>
                                        <span class='notification-character-track'>
                                            <svg class='notification-character-strip'>
                                                <text class='notification-character-digit' x='50%' y='50%'>+</text>
                                            </svg>
                                        </span>
                                    </span>
                                </span>
                            `;
                        }

                        return html`
                            <span aria-hidden='true' class='notification-character'>
                                <span class='notification-character-width'>0</span>
                                <span class='notification-character-glyphs'>
                                    <span class='notification-character-track' style='${() => `--translateY: ${character.value}`}'>
                                        <svg class='notification-character-strip notification-character-strip--digits'>
                                            <text class='notification-character-digit' x='50%' y='5%'>0</text>
                                            <text class='notification-character-digit' x='50%' y='15%'>1</text>
                                            <text class='notification-character-digit' x='50%' y='25%'>2</text>
                                            <text class='notification-character-digit' x='50%' y='35%'>3</text>
                                            <text class='notification-character-digit' x='50%' y='45%'>4</text>
                                            <text class='notification-character-digit' x='50%' y='55%'>5</text>
                                            <text class='notification-character-digit' x='50%' y='65%'>6</text>
                                            <text class='notification-character-digit' x='50%' y='75%'>7</text>
                                            <text class='notification-character-digit' x='50%' y='85%'>8</text>
                                            <text class='notification-character-digit' x='50%' y='95%'>9</text>
                                        </svg>
                                    </span>
                                </span>
                            </span>
                        `;
                    })}
                </span>
            `;

        if (!bell) {
            return tooltip ? panel(tooltip, bubble) : bubble;
        }

        let button = html`
            <button
                class='button --surface notification-bell'
                type='button'
                ${{
                    'aria-label': announce,
                    class: [() => state.ring && `notification-bell--ring-${state.ring}`, () => open?.active && '--active'],
                    onanimationend: (e: AnimationEvent) => {
                        if (e.animationName.startsWith('notification-bell--ring')) {
                            state.ring = 0;
                        }
                    }
                }}
                ${attributes}
            >
                <span class='notification-bell-swing'>
                    ${icon({ 'aria-hidden': true, class: 'notification-bell-icon' }, svg)}
                </span>
                ${bubble}
            </button>
        `;

        return tooltip ? panel(tooltip, button) : button;
    }
);

export type { Tooltip };
