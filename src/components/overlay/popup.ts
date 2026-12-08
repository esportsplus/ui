import { dispose, effect, onCleanup, owner, reactive, root } from '@esportsplus/reactivity';
import { setProperties, type Attributes, type Element as Bound } from '@esportsplus/template';
import { finished } from '~/shared/animation';


type Lifecycle = {
    animations: () => HTMLElement | undefined;
    close?: VoidFunction;
    closed?: VoidFunction;
    open: VoidFunction;
    // Keeps the surface mounted once its close has played out, so only its first open renders it.
    persist?: boolean;
    presence: Presence;
    state: State;
    subtree?: boolean;
};

type Owner = ReturnType<typeof owner>;

type Popup = {
    contains?: (root: HTMLElement, node: Node | null) => boolean;
    dismiss?: boolean;
    // Clicks on matching content close after its own click handler has run.
    dismissOn?: string;
    escape?: boolean;
    onclosed?: VoidFunction;
    ondismiss?: (reason: 'escape' | 'outside') => void;
    onopen?: VoidFunction;
    // An open under way that hasn't reached 'state' yet (a hover delay, a morph's first frame), which can still be
    // dismissed.
    pending?: () => boolean;
    persist?: boolean;
    // Shows the surface 'target' returns in the top layer as it opens, when it carries a 'popover' attribute; one
    // without stays in flow.
    popover?: boolean;
    presence: Presence;
    state?: State;
    target?: (root: HTMLElement) => HTMLElement | undefined;
};

// Whether a surface is rendered: 'mounted' is the popup's, on from its open until its close has played out, and the
// host renders the surface only while it holds. An opener that lifts, places or measures the surface before it opens
// sets 'preparing' and flushes, which mounts it at once; clearing 'preparing' without opening lets the mount go.
type Presence = { mounted: boolean, preparing: boolean };

type State = { active: boolean };


const SURFACE_STATE = Symbol('popup.surface');

// Each host's current mount scope, for whatever binds onto its surface from outside any owner.
const SCOPES = new WeakMap<HTMLElement, () => Owner>();


// Both dialogs and popups mount their surface as they open, wait for its finite exit animations once closed, then
// unmount it; reopening before then invalidates the close and keeps the surface. Bindings made onto a mounted surface
// from outside its template belong to the mount scope, released with the mount. A 'persist' surface is closed the same
// way but stays mounted until its host goes.
function lifecycle({ animations, close, closed, open, persist = false, presence, state, subtree = false }: Lifecycle) {
    let generation = 0,
        mount: { dispose: VoidFunction, owner: Owner } | undefined,
        opened = false,
        parent = owner(),
        showing = false;

    function show() {
        showing = true;
        opened = true;
        open();
    }

    function unmount() {
        if (persist) {
            return;
        }

        mount?.dispose();
        mount = undefined;
        presence.mounted = false;
    }

    let stop = effect(() => {
        let active = state.active,
            current = ++generation,
            preparing = presence.preparing;

        if (active || preparing) {
            if (!mount) {
                mount = root((dispose) => ({ dispose, owner: owner() }), parent);
                presence.mounted = true;

                // Rendered as this pass settles, then opened a microtask on.
                if (active) {
                    queueMicrotask(() => {
                        if (generation === current) {
                            show();
                        }
                    });
                }

                return;
            }

            if (active && !showing) {
                show();
            }

            return;
        }

        showing = false;
        close?.();

        // A mount prepared for an open that never came.
        if (!opened) {
            if (mount) {
                closed?.();
                unmount();
            }

            return;
        }

        // A microtask on, so a close written through a binding (applied as this effect's pass settles) has
        // started the exit transitions it waits on.
        void Promise.resolve()
            .then(() => {
                let element = animations();

                return element && finished(element, { subtree });
            })
            .then(() => {
                if (generation === current) {
                    opened = false;
                    closed?.();
                    unmount();
                }
            });
    });

    return {
        scope: () => mount?.owner ?? parent,
        stop: () => {
            generation++;
            dispose(stop);
            mount?.dispose();
            mount = undefined;
        }
    };
}

// The surface 'target' returns may be the consumer's, so the popup marks it inert through a store bound on it. Seeded
// inert, its first write lands as it binds, before the open shows the surface. Bound in the mount scope, so it goes
// with the surface.
function surface(element: HTMLElement, scope: Owner) {
    let store = element as HTMLElement & { [SURFACE_STATE]?: { inert: boolean } };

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


// Registers 'element' as the host of a surface whose mount scope 'scope' returns, for 'scope(element)' to find.
const host = (element: HTMLElement, scope: () => Owner) => {
    SCOPES.set(element, scope);
};

const presence = (): Presence => reactive({ mounted: false, preparing: false });

// The mount scope of the popup hosted on 'element': bindings made under it are released as its surface unmounts.
const scope = (element: HTMLElement) => SCOPES.get(element)?.();

// Spread on a popup's host, which renders the surface while 'presence.mounted' holds. Inline surfaces retain their
// positioning and morph CSS; popovers use the top layer.
const popup = ({ contains = (root, node) => !!node && root.contains(node), dismiss = true, dismissOn, escape = true, onclosed, ondismiss, onopen, pending, persist = false, popover = false, presence, state = reactive({ active: false }), target = (root) => root }: Popup): Attributes => {
    let entering = 0,
        // '--active', a microtask behind the open, once the surface's closed styles are committed.
        local = reactive({ active: false }),
        root: HTMLElement | undefined;

    function dismissable() {
        return state.active || !!pending?.();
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

    let { scope, stop } = lifecycle({
        animations: () => root && (target(root) ?? root),
        close: () => {
            entering++;
            local.active = false;
            remove();

            let content = root && target(root);

            if (content) {
                surface(content, scope()).inert = true;
            }
        },
        closed: hide,
        open: () => {
            let content = root && target(root),
                current = ++entering,
                previous = document.activeElement;

            // Inert until the open has landed, so showing it focuses nothing it contains.
            if (content) {
                let state = surface(content, scope());

                if (popover && content.hasAttribute('popover') && !content.matches(':popover-open')) {
                    content.showPopover();
                }

                state.inert = false;
            }

            onopen?.();

            // A microtask on, the placement 'onopen' bound has been written; the closed styles it makes are committed
            // before '--active' starts the entrance from them.
            queueMicrotask(() => {
                if (current === entering) {
                    (root && target(root))?.getBoundingClientRect();
                    local.active = true;
                }
            });

            if (previous instanceof HTMLElement && previous !== document.activeElement) {
                previous.focus({ preventScroll: true });
            }

            remove();

            if (root) {
                opened.push(root);
            }
        },
        persist,
        presence,
        state,
        subtree: true
    });

    onCleanup(() => {
        entering++;
        stop();
        remove();
        hide();
    });

    return {
        // Taken as it binds: a host rendered with its surface is used before 'onconnect' runs, a frame on. Hosts compose
        // this binding with their own class bindings through the template runtime.
        class: (element: HTMLElement) => {
            root = element;
            host(element, scope);

            return local.active && '--active';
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
};


export { host, lifecycle, presence, scope };
export default popup;
export type { Popup, Presence };
