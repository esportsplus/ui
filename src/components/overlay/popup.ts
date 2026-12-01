import { dispose, effect, onCleanup, owner, reactive, root } from '@esportsplus/reactivity';
import { setProperties, type Attributes, type Element as Bound } from '@esportsplus/template';
import { finished } from '~/shared/animation';


type Lifecycle = {
    animations?: () => HTMLElement;
    close?: VoidFunction;
    closed?: VoidFunction;
    open: VoidFunction;
    state: State;
    subtree?: boolean;
};

type Owner = ReturnType<typeof owner>;

type Popup = {
    // Pending hover delays can also be dismissed before a surface opens.
    canDismiss?: () => boolean;
    contains?: (root: HTMLElement, node: Node | null) => boolean;
    dismiss?: boolean;
    // Clicks on matching content close after its own click handler has run.
    dismissOn?: string;
    escape?: boolean;
    onclosed?: VoidFunction;
    ondismiss?: (reason: 'escape' | 'outside') => void;
    onopen?: VoidFunction;
    // Shows the surface 'target' returns in the top layer as it opens, when it carries a 'popover' attribute; one
    // without stays in flow.
    popover?: boolean;
    state?: State;
    target?: (root: HTMLElement) => HTMLElement | undefined;
};

type State = { active: boolean };


const SURFACE_STATE = Symbol('popup.surface');

// Each surface's host connect scope, for whatever else binds onto the surface later, from outside any owner.
const SCOPES = new WeakMap<HTMLElement, NonNullable<Owner>>();


// Both dialogs and popups wait for their finite exit animations and invalidate an earlier close on reopening.
function lifecycle(element: HTMLElement, { animations, close, closed, open, state, subtree = false }: Lifecycle) {
    let generation = 0,
        opened = false,
        stop = effect(() => {
            let active = state.active,
                current = ++generation;

            if (active) {
                open();
                opened = true;
                return;
            }

            close?.();

            if (!opened) {
                return;
            }

            // A microtask on, so a close written through a binding (applied as this effect's pass settles) has
            // started the exit transitions it waits on.
            void Promise.resolve()
                .then(() => finished(animations?.() ?? element, { subtree }))
                .then(() => {
                    if (generation === current && !state.active) {
                        opened = false;
                        closed?.();
                    }
                });
        });

    return () => {
        generation++;
        dispose(stop);
    };
}


// The surface 'target' returns may be the consumer's, so the popup marks it inert through a store bound on it. Seeded
// inert, its first write lands as it binds, before the first open shows the surface. The binding belongs to 'scope',
// the host's connect scope, not to the lifecycle run that first asks for it: it outlives that run and is released
// with the host.
function surface(element: HTMLElement, scope: Owner) {
    let store = element as HTMLElement & { [SURFACE_STATE]?: { inert: boolean } };

    if (scope) {
        SCOPES.set(element, scope);
    }

    return store[SURFACE_STATE] ??= root(() => {
        let state = reactive({ inert: true });

        setProperties(element as Bound, { inert: () => state.inert });
        onCleanup(() => {
            store[SURFACE_STATE] = undefined;
        });

        return state;
    }, scope);
}


let opened: HTMLElement[] = [];


// The connect scope of the host whose popup owns 'element', once it has connected; bindings made under it are released
// with the host.
function scope(element: HTMLElement) {
    return SCOPES.get(element);
}

// Spread on a popup's host. Inline surfaces retain their positioning and morph CSS; popovers use the top layer.
function popup({ canDismiss, contains = (root, node) => !!node && root.contains(node), dismiss = true, dismissOn, escape = true, onclosed, ondismiss, onopen, popover = false, state = reactive({ active: false }), target = (root) => root }: Popup = {}): Attributes {
    let entering = 0,
        // A popover's '--active', a microtask behind 'state.active' while opening.
        local = reactive({ active: false }),
        root: HTMLElement | undefined,
        stop: VoidFunction | undefined;

    function dismissable() {
        return state.active || !!canDismiss?.();
    }

    function dismissPopup(reason: 'escape' | 'outside') {
        ondismiss?.(reason);
        state.active = false;
    }

    function hide() {
        let element = root && target(root);

        if (popover && element?.matches(':popover-open')) {
            element.hidePopover();
        }

        onclosed?.();
    }

    function remove() {
        if (root) {
            let index = opened.indexOf(root);

            if (index !== -1) {
                opened.splice(index, 1);
            }
        }
    }

    return {
        // Hosts compose this binding with their own class bindings through the template runtime.
        class: popover ? () => local.active && '--active' : () => state.active && '--active',
        onconnect: (element: HTMLElement) => {
            let scope = owner();

            root = element;
            stop = lifecycle(element, {
                animations: () => target(element) ?? element,
                close: () => {
                    entering++;
                    local.active = false;
                    remove();

                    let content = target(element);

                    if (content) {
                        surface(content, scope).inert = true;
                    }
                },
                closed: hide,
                open: () => {
                    let content = target(element),
                        previous = document.activeElement;

                    // Inert until the open has landed, so showing it focuses nothing it contains.
                    if (content) {
                        let state = surface(content, scope);

                        if (popover && content.hasAttribute('popover') && !content.matches(':popover-open')) {
                            content.showPopover();
                        }

                        state.inert = false;
                    }

                    onopen?.();

                    // A microtask on, the placement 'onopen' bound has been written; the closed styles it makes are
                    // committed before '--active' starts the entrance from them.
                    if (popover) {
                        let current = ++entering;

                        queueMicrotask(() => {
                            if (current === entering) {
                                content?.getBoundingClientRect();
                                local.active = true;
                            }
                        });
                    }

                    if (previous instanceof HTMLElement && previous !== document.activeElement) {
                        previous.focus({ preventScroll: true });
                    }

                    remove();
                    opened.push(element);
                },
                state,
                subtree: true
            });
        },
        ondisconnect: () => {
            entering++;
            stop?.();
            remove();
            hide();
            root = undefined;
        },
        // Every popup sees every document event, so the cheap open check comes before any tree walk.
        ...(dismiss && {
            ondocumentpointerdown: (event: PointerEvent) => {
                if (root && dismissable() && !contains(root, event.target as Node | null)) {
                    dismissPopup('outside');
                }
            }
        }),
        ...(dismissOn && {
            ondocumentclick: (event: MouseEvent) => {
                if (!root || !dismissable()) {
                    return;
                }

                let match = (event.target as Element | null)?.closest?.(dismissOn);

                if (match && root.contains(match)) {
                    dismissPopup('outside');
                }
            }
        }),
        ...(escape && {
            ondocumentkeydown: (event: KeyboardEvent) => {
                if (event.key !== 'Escape' || event.defaultPrevented || !root || !dismissable()) {
                    return;
                }

                let modal = document.activeElement?.closest('dialog:modal') ?? document.querySelector('dialog:modal');

                if ((modal && !modal.contains(root) && !popover) || (opened.length && opened[opened.length - 1] !== root)) {
                    return;
                }

                event.preventDefault();
                dismissPopup('escape');
            }
        })
    };
}


export { lifecycle, scope };
export default popup;
export type { Popup };
