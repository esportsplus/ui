import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import { flush, onCleanup, reactive } from '@esportsplus/reactivity';
import overlay from '~/components/overlay';
import { presence } from '~/components/overlay/popup';
import { content as surface, lift, morph, morphs, position, type Axis } from './utilities';


type A = Attributes & {
    // Keeps the content beside the trigger ('x'), above and below it ('y'), or centered over it ('c'); left out, beside
    // or above and below.
    axis?: Axis,
    // The surface, a '.tooltip-content' or '.tooltip-message', rendered afresh on every open.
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
    state?: { active: boolean },
    toggle?: boolean
};


export default component<A>(
    ({ axis, content, manual = false, state = reactive({ active: false }), toggle = false, ...attributes }, trigger) => {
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
            // Stops following once the close has played out and the content has left the top layer.
            onclosed: () => {
                following?.();
                following = undefined;
            },
            // A controlled trigger opens through 'state' alone, so its content is lifted and placed as it shows.
            onopen: () => {
                if (manual && host) {
                    following?.();
                    following = lift(host);
                    position(host, axis);
                }
            },
            pending: () => !!cancel,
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
                ${() => mounted.mounted && content()}
            </div>
        `;
    }
);
