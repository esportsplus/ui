import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import { flush, onCleanup, reactive } from '@esportsplus/reactivity';
import overlay from '~/components/overlay';
import { presence } from '~/components/overlay/popup';
import { content as surface, lift, morph, morphs, position, type Axis } from './utilities';


type A = Attributes & {
    [TOOLTIP_BACKDROP]?: Attributes,
    // Keeps the content beside the trigger ('x'), above and below it ('y'), or centered over it ('c'); left out, beside
    // or above and below.
    axis?: Axis,
    // Dims the page behind the open content with 'overlay.backdrop'; a click on it closes the tooltip.
    backdrop?: boolean,
    // The surface, a '.tooltip-content' or '.tooltip-message', rendered afresh on every open unless 'persist' keeps it.
    content: () => Renderable<unknown>,
    // Controlled triggers handle their own clicks while sharing the tooltip's visibility and dismissal.
    manual?: boolean,
    onanimationcancel?: never,
    onanimationend?: never,
    onanimationstart?: never,
    onclick?: never,
    ondocumentclick?: never,
    ontransitioncancel?: never,
    ontransitionend?: never,
    ontransitionrun?: never,
    // Renders the content on its first open and keeps it, hidden, through every close after.
    persist?: boolean,
    state?: { active: boolean },
    toggle?: boolean
};


const TOOLTIP_BACKDROP = Symbol.for('@esportsplus/ui/tooltip.backdrop');


// Into the top layer just ahead of the content 'lift()' raises, so it lies under it.
function raise(host: HTMLElement) {
    let backdrop = host.querySelector<HTMLElement>(':scope > .overlay-backdrop');

    if (backdrop && !backdrop.matches(':popover-open')) {
        backdrop.showPopover();
    }
}


export default component(
    ({ [TOOLTIP_BACKDROP]: dim, axis, backdrop = false, content, manual = false, persist = false, state = reactive({ active: false }), toggle = false, ...attributes }: A, trigger: Renderable<unknown>) => {
        let cancel: VoidFunction | undefined,
            following: VoidFunction | undefined,
            host: HTMLElement | undefined,
            local = reactive({ morphing: false }),
            mounted = presence();

        onCleanup(() => {
            cancel?.();
            following?.();
        });

        let popup = overlay.popup({
            ondismiss: () => {
                cancel?.();
                cancel = undefined;
                mounted.preparing = false;
            },
            // Stops following once the close has played out and the content has left the top layer. A persisted backdrop
            // outlives the close, so it leaves the top layer here too.
            onclosed: () => {
                following?.();
                following = undefined;

                let backdrop = host?.querySelector<HTMLElement>(':scope > .overlay-backdrop');

                if (backdrop?.matches(':popover-open')) {
                    backdrop.hidePopover();
                }
            },
            // A controlled trigger opens through 'state' alone, so its content is lifted and placed as it shows.
            onopen: () => {
                if (manual && host) {
                    following?.();
                    raise(host);
                    following = lift(host);
                    position(host, axis);
                }
            },
            pending: () => !!cancel,
            persist,
            popover: true,
            presence: mounted,
            state,
            target: (element) => {
                host = element;

                return surface(element);
            }
        });

        return html`
            <div
                class='tooltip tooltip--lift'
                ${attributes}
                ${popup}
                ${morphs(local)}
                ${{ class: () => local.morphing && 'tooltip--morphing' }}
                ${!manual && { onclick: function(this: HTMLElement, e: MouseEvent) {
                    let active = this === e.target || toggle ? !state.active : true;

                    cancel?.();
                    cancel = undefined;

                    // Rendered first, so it is lifted, placed and seeded before it opens.
                    if (active && !state.active) {
                        mounted.preparing = true;
                        flush();
                        following?.();
                        raise(this);
                        following = lift(this);
                        position(this, axis);
                        cancel = morph(this, () => {
                            cancel = undefined;
                            state.active = true;
                            mounted.preparing = false;
                        });
                        return;
                    }

                    state.active = active;
                    mounted.preparing = false;
                } }}
            >
                ${trigger}
                ${backdrop && (() => mounted.mounted && overlay.backdrop({
                    ...dim,
                    onclick: (e: MouseEvent) => {
                        e.stopPropagation();
                        state.active = false;
                    },
                    popover: 'manual',
                    state
                }))}
                ${() => mounted.mounted && content()}
            </div>
        `;
    },
    { backdrop: TOOLTIP_BACKDROP }
);
