import { effect, reactive, untrack } from '@esportsplus/reactivity';
import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import { presence } from '~/components/overlay/popup';
import { finished } from '~/shared/animation';
import { observeSize } from '~/shared/resize';
import { trackTransition } from '~/shared/transition';
import group, { settle, type Group } from './group';
import './scss/index.scss';


type A = Attributes & {
    [ACCORDION_CONTENT]?: Attributes,
    group?: Group,
    lines?: number,
    state?: { active: boolean | number, expandable?: boolean }
};


// Attributes for the clipped content element, which the accordion renders around what it's given.
const ACCORDION_CONTENT = Symbol.for('@esportsplus/ui/accordion.content');


// The attributes are typed on the parameter rather than as a type argument, which would stop the 'group' static
// from being inferred.
export default component(
    function({ [ACCORDION_CONTENT]: inner, group, lines, state = reactive({ active: false, expandable: false }), ...attributes }: A, content: () => Renderable<unknown>) {
        let a: Attributes | undefined,
            c: Attributes | undefined,
            generation = 0,
            property = lines === undefined ? 'grid-template-rows' : 'height',
            // A clamped accordion always shows its first lines, so only a collapsing one mounts its content while open.
            shown = lines === undefined ? presence() : undefined,
            ui = reactive({ scrollable: false }),
            viewport: HTMLElement | undefined;

        let motion = trackTransition(property, (running, element) => {
            ui.scrollable = !!state.active && !!element && !running;
        });

        effect(() => {
            let active = !!state.active;

            ui.scrollable = false;

            // Scroll position survives the height change; reset it as soon as closing starts.
            if (!active) {
                viewport?.scrollTo({ behavior: 'instant', top: 0 });
            }

            motion.settle();
        });

        // Unmounted once the close has played out, unless it reopened meanwhile. A microtask on, the close's class is
        // written, so the transition it waits on has started.
        if (shown) {
            effect(() => {
                let current = ++generation;

                if (state.active) {
                    shown.mounted = true;
                    return;
                }

                void Promise.resolve()
                    .then(() => viewport && finished(viewport))
                    .then(() => {
                        if (generation === current) {
                            shown.mounted = false;
                        }
                    });
            });
        }

        // Only this member's own state is tracked; the rest of the group is read and written as it stands.
        if (group) {
            effect(() => {
                state.active;

                untrack(() => {
                    if (group.members.has(state)) {
                        settle(group, state);
                    }
                });
            });
        }

        if (lines !== undefined) {
            let measured = reactive({ height: 0, instant: true });

            a = {
                class: ['accordion--more', () => measured.instant && 'accordion--more-instant'],
                // The size measured on connect is written after the box was styled once, so the height holds still
                // until that first measured frame has painted, or it would play from the unmeasured height.
                onfirstpaint: () => {
                    measured.instant = false;
                },
                style: [
                    () => measured.height && `--height: ${measured.height}px;`,
                    `--lines: ${lines};`
                ]
            };
            c = observeSize(({ height }, element) => {
                let computed = getComputedStyle(element),
                    line = parseFloat(computed.lineHeight) || parseFloat(computed.fontSize) * 1.2;

                state.expandable = height > Math.ceil(line * lines);
                measured.height = height;
            });
        }

        function body() {
            return html`<div class='accordion-content' ${inner} ${c}>${content()}</div>`;
        }

        return html`
            <div
                class='accordion'
                ${attributes}
                ${a}
                ${motion.attributes}
                ${{
                    class: [
                        () => state.active && '--active',
                        () => state.active && ui.scrollable && 'accordion--scrollable'
                    ],
                    inert: () => lines === undefined && !state.active,
                    // Members join while mounted, so a removed one never closes or holds open the rest.
                    onconnect: (element: HTMLElement) => {
                        viewport = element;

                        if (group) {
                            group.members.add(state);
                            settle(group, state);
                        }
                    },
                    ondisconnect: () => {
                        group?.members.delete(state);
                        viewport = undefined;
                    }
                }}
            >
                ${() => (!shown || shown.mounted) && untrack(body)}
            </div>
        `;
    },
    { content: ACCORDION_CONTENT, group }
);


export type { Group };
