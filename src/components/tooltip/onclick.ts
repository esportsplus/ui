import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import { flush, onCleanup, reactive } from '@esportsplus/reactivity';
import overlay from '~/components/overlay';
import { presence } from '~/components/overlay/popup';
import { follow } from '~/shared/follow';
import { content as surface, lift, morph, morphs, position, type Axis } from './utilities';


type A = Attributes & Options;

type Options = {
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


// Raises the trigger, the host's first element, into the top layer over the backdrop, so the whole of it shows and
// takes its own clicks, a toggle's included: fixed where it sat, with the host holding its room. The content 'lift()'
// raises after it lies over it. Kept on the host while it's open; returns the stop, which sets it back. Raw DOM, as the
// trigger is the consumer's markup and its place is measured.
function hoist(host: HTMLElement, trigger: HTMLElement) {
    let box = host.getBoundingClientRect(),
        rect = trigger.getBoundingClientRect(),
        x = rect.left - box.left,
        y = rect.top - box.top,
        update = () => {
            let { left, top } = host.getBoundingClientRect();

            trigger.style.setProperty('--tooltip-trigger-x', `${left + x}px`);
            trigger.style.setProperty('--tooltip-trigger-y', `${top + y}px`);
        };

    host.style.setProperty('--tooltip-trigger-height', `${box.height}px`);
    host.style.setProperty('--tooltip-trigger-width', `${box.width}px`);
    trigger.style.setProperty('--tooltip-trigger-height', `${trigger.offsetHeight}px`);
    trigger.style.setProperty('--tooltip-trigger-width', `${trigger.offsetWidth}px`);
    update();
    // Marked by attribute: the host's and the trigger's classes are bound, and a binding rewrites the whole list.
    trigger.setAttribute('data-tooltip-raised', '');
    trigger.setAttribute('popover', 'manual');
    trigger.showPopover();

    let stop = follow(host, update);

    return () => {
        stop();

        if (trigger.matches(':popover-open')) {
            trigger.hidePopover();
        }

        trigger.removeAttribute('data-tooltip-raised');
        trigger.removeAttribute('popover');

        for (let name of ['--tooltip-trigger-height', '--tooltip-trigger-width', '--tooltip-trigger-x', '--tooltip-trigger-y']) {
            host.style.removeProperty(name);
            trigger.style.removeProperty(name);
        }
    };
}

// Into the top layer just ahead of the content 'lift()' raises, so it lies under it, with the trigger raised over it.
// Only a trigger that is one element can be raised; text beside it would stay behind, dimmed. Returns the stop for the
// trigger.
function raise(host: HTMLElement) {
    let backdrop = host.querySelector<HTMLElement>(':scope > .overlay-backdrop');

    if (!backdrop) {
        return;
    }

    let content = surface(host),
        nodes = host.childNodes,
        parts = 0,
        trigger: Node | undefined;

    if (!backdrop.matches(':popover-open')) {
        backdrop.showPopover();

        // A kept surface is shown by 'overlay.popup' before this runs, which leaves it under the backdrop; shown again,
        // it lies over it.
        if (content?.matches(':popover-open')) {
            content.hidePopover();
            content.showPopover();
        }
    }

    for (let i = 0, n = nodes.length; i < n; i++) {
        let node = nodes[i];

        if (node === backdrop || node === content) {
            continue;
        }

        if (node.nodeType === Node.ELEMENT_NODE || (node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) {
            parts++;
            trigger = node;
        }
    }

    if (parts === 1 && trigger instanceof HTMLElement && !trigger.matches(':popover-open')) {
        return hoist(host, trigger);
    }
}


export default component(
    ({ [TOOLTIP_BACKDROP]: dim, axis, backdrop = false, content, manual = false, persist = false, state = reactive({ active: false }), toggle = false, ...attributes }: A, trigger: Renderable<unknown>) => {
        let cancel: VoidFunction | undefined,
            following: VoidFunction | undefined,
            host: HTMLElement | undefined,
            lit: VoidFunction | undefined,
            local = reactive({ morphing: false }),
            mounted = presence();

        onCleanup(() => {
            cancel?.();
            following?.();
            lit?.();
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
                lit?.();
                lit = undefined;

                let backdrop = host?.querySelector<HTMLElement>(':scope > .overlay-backdrop');

                if (backdrop?.matches(':popover-open')) {
                    backdrop.hidePopover();
                }
            },
            // A controlled trigger opens through 'state' alone, so its content is lifted and placed as it shows.
            onopen: () => {
                if (manual && host) {
                    following?.();
                    lit?.();
                    lit = raise(host);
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
                        lit?.();
                        lit = raise(this);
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

export type { Options };
