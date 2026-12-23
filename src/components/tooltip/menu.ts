import { flush, onCleanup, reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import checkbox from '~/components/checkbox';
import highlight, { type A as HighlightAttributes } from '~/components/highlight';
import icon from '~/components/icon';
import overlay from '~/components/overlay';
import { presence } from '~/components/overlay/popup';
import scrollbar from '~/modifiers/scrollbar';
import { finished } from '~/shared/animation';
import { follow } from '~/shared/follow';
import { expand as cover, margin, place, type Corner, type Side } from '~/shared/placement';
import { viewport } from '~/shared/viewport';
import { morph, px } from './utilities';
import chevron from '@esportsplus/ui/svg/chevron.svg';


type A = Attributes & {
    [MENU_ITEM]?: Attributes;
    [MENU_PANEL]?: Attributes;
    [MENU_TRIGGER]?: Attributes & { onclick?: never };
    // Lines the menu up with the trigger's start or end edge; a context menu opens from the point.
    align?: 'end' | 'start';
    animate?: boolean;
    controller?: (controller: Controller) => void;
    // Grows out of the trigger over it rather than opening beside it, toward the corner with room.
    expand?: boolean;
    // A layer gliding between rows on hover and keyboard focus, in place of each item's own fill; an object configures
    // the highlight.
    highlight?: boolean | HighlightAttributes;
    // Shows the panel in place and always open, with no trigger: picking a row only folds any open submenu.
    inline?: boolean;
    items: Item[];
    ondocumentclick?: never;
    onkeydown?: never;
    onselect?: (item: Row) => void;
    openOn?: 'click' | 'hover';
    // Renders the menu on its first open and keeps it, hidden, through every close after; branch panels still render
    // as they are drilled into.
    persist?: boolean;
    state?: { active: boolean };
};

type Controller = {
    // Hands focus back only when it was inside the menu.
    close: () => void;
    // A context menu opens at 'position', a viewport point, beside it when it's an element, as a menu beside its
    // trigger, or by the focused element inside it when omitted; either way focus returns to whatever held it before. A
    // menu opens under its trigger and ignores 'position'.
    open: (position?: Element | Point) => void;
};

// A rule between rows; the keys pass over it.
type Divider = {
    divider: true;
    hidden?: Attributes['hidden'];
};

type Item = Divider | Row;

type MenuNode = {
    button?: HTMLElement;
    children: MenuNode[];
    divider?: Divider;
    item?: Row;
    panel?: HTMLElement;
    parent?: MenuNode;
    // A branch panel's place over its parent: 'top' in the parent's box, how far it is lifted above the row that opened
    // it to stay on screen, and the height it scrolls past. 'render' holds from drilling in until its close has played
    // out.
    state: { height: number | undefined, lift: number, open: boolean, render: boolean, settled: boolean, top: number };
};

type Point = { x: number, y: number };

type Row = {
    divider?: never;
    // A checkable item, led by a checkbox showing whether 'checked' holds; choosing it leaves the menu open, so several
    // can be toggled in one visit.
    checked?: () => boolean;
    // A section that starts folded.
    collapsed?: boolean;
    danger?: boolean;
    disabled?: boolean;
    hidden?: Attributes['hidden'];
    hint?: string;
    href?: string;
    // Factory because the icon renders twice for branches: in the row and in the panel header.
    icon?: () => Renderable<unknown>;
    items?: Item[];
    label: Renderable<unknown>;
    onselect?: (item: Row, event: MouseEvent) => void;
    // With 'items', a heading over them in the same panel that folds them away on a click, rather than a branch opening
    // a panel of its own. Its items are plain rows: neither branches nor sections.
    section?: boolean;
    target?: string;
    // A block of 'label' as prose rather than an option: it wraps, keeps the item's colour, and the keys pass over it;
    // it's never chosen.
    text?: boolean;
};


// How long (ms) a touch holds still on a context menu's host before it opens, as a long-press does natively.
const HOLD = 500;

const MENU_ITEM = Symbol.for('@esportsplus/ui/tooltip.menu.item');

const MENU_PANEL = Symbol.for('@esportsplus/ui/tooltip.menu.panel');

const MENU_TRIGGER = Symbol.for('@esportsplus/ui/tooltip.menu.trigger');

// How far (px) a holding touch may drift before it counts as a scroll or drag instead.
const SLOP = 10;




// A node with items that open a panel of their own; a section's show in place instead.
function branch(node: MenuNode) {
    return node.children.length > 0 && !node.item?.section;
}

function covered(node: MenuNode) {
    for (let i = 0, n = node.children.length; i < n; i++) {
        if (branch(node.children[i]) && node.children[i].state.open) {
            return true;
        }
    }

    return false;
}

function createMenu(context = false) {
    return component(
        ({ align = 'start', animate = true, controller, expand: expansion = false, highlight: highlighted = false, inline = false, items, onselect, openOn = 'click', persist = false, state = reactive({ active: inline }), ...attributes }: A, content) => {
            let following: VoidFunction | undefined,
                // A touch holding on a context menu's host: where it went down, and the timer that opens the menu there.
                holding: { point: Point, timer: ReturnType<typeof setTimeout> } | undefined,
                // Whether the current touch's hold opened the menu, so the native long-press and the tap that ends it
                // don't act a second time.
                held = false,
                host: HTMLElement | undefined,
                // Where the root panel last opened, kept while it still fits there.
                last: { corner?: Corner, side?: Side } = {},
                layer: HTMLElement | undefined,
                leaving: ReturnType<typeof setTimeout> | undefined,
                mounted = presence(),
                // Where a context menu was asked to open, as a viewport point.
                origin: Element | Point | undefined,
                pending: VoidFunction | undefined,
                // The root panel's place over the layer, the height it scrolls past, and the way an expanding one grows
                // across, 1 rightward and -1 leftward.
                placement = reactive({
                    direction: 1,
                    height: undefined as number | undefined,
                    x: undefined as number | undefined,
                    y: undefined as number | undefined
                }),
                root: MenuNode = { children: [], state: reactive({ height: undefined as number | undefined, lift: 0, open: true, render: true, settled: true, top: 0 }) },
                stack: MenuNode[] = [root],
                trigger: HTMLElement | undefined,
                // The host's border box in the viewport, which the layer covers while it's in the top layer.
                view = reactive({
                    height: undefined as number | undefined,
                    left: undefined as number | undefined,
                    top: undefined as number | undefined,
                    width: undefined as number | undefined
                });

            root.children = tree(items, root);

            onCleanup(() => {
                clearTimeout(leaving);
                following?.();
                release();
                host?.removeEventListener('click', swallow, true);
                pending?.();
            });

            controller?.({
                close: () => {
                    if (state.active || pending) {
                        close(!!root.panel?.contains(document.activeElement));
                    }
                },
                open: (position) => {
                    if (!context) {
                        open();
                    }
                    else if (position) {
                        at(position);
                    }
                    else if (host) {
                        let focused = document.activeElement;

                        at(anchor(focused && host.contains(focused) && !root.panel?.contains(focused) ? focused : host));
                    }
                }
            });

            // Below a focused element inside the host; over the host's own corner.
            function anchor(element: Element): Point {
                let bounds = element.getBoundingClientRect();

                return { x: bounds.left, y: element === host ? bounds.top : bounds.bottom };
            }

            // Places the root panel beside its trigger, or a context menu's point, on the side it last opened on while it
            // still fits there, else where there's room, capped to scroll past the room it has; an expanding panel
            // covers its trigger and grows out of it toward the corner it last grew toward, or one with room. Measured at its
            // natural size first; nothing paints in between.
            function arrange() {
                let element = root.panel;

                if (!element || !host || !layer) {
                    return;
                }

                placement.height = undefined;
                placement.x = undefined;
                placement.y = undefined;
                flush();

                let bounds = host.getBoundingClientRect(),
                    box = layer.getBoundingClientRect(),
                    height = element.offsetHeight,
                    space = margin(element),
                    width = element.offsetWidth;

                if (expansion) {
                    let grown = cover({ anchor: bounds, corner: last.corner, height, margin: space, width });

                    last.corner = grown.corner;
                    placement.direction = grown.corner[1] === 'e' ? 1 : -1;
                    placement.height = grown.maxHeight;
                    placement.x = grown.x - box.left;
                    placement.y = grown.y - box.top;
                    return;
                }

                let { maxHeight, side, x, y } = place({
                        align,
                        anchor: context && origin
                            ? origin instanceof Element ? origin.getBoundingClientRect() : new DOMRect(origin.x, origin.y, 0, 0)
                            : bounds,
                        gap: context && !(origin instanceof Element) ? 0 : parseFloat(getComputedStyle(element).getPropertyValue('--offset')) || 0,
                        height,
                        margin: space,
                        side: last.side,
                        width
                    });

                last.side = side;
                placement.height = maxHeight;
                placement.x = x - box.left;
                placement.y = y - box.top;
            }

            // Opens a context menu at 'point', or moves it there while open.
            function at(point: Element | Point) {
                if (!host) {
                    return;
                }

                let focused = document.activeElement;

                // Kept while focus is already in the menu, so moving an open menu still returns to the original holder.
                if (!root.panel?.contains(focused)) {
                    trigger = focused instanceof HTMLElement && focused !== document.body ? focused : host;
                }

                origin = point;

                if (state.active || pending) {
                    reset();
                    arrange();
                }

                open();
            }

            function close(focus: boolean) {
                if (inline) {
                    reset();
                    return;
                }

                stay();
                pending?.();
                pending = undefined;
                mounted.preparing = false;

                if (expansion && state.active) {
                    // Restore an interpolable clip before shrinking back into the trigger.
                    root.state.settled = false;
                    flush();
                    root.panel?.getBoundingClientRect();
                }

                state.active = false;

                if (!animate) {
                    reset();
                }

                if (focus) {
                    trigger?.focus({ preventScroll: true });
                }
            }

            function connect(element: HTMLElement) {
                host = element;
                trigger = element;
            }

            function contextmenu(event: MouseEvent) {
                if (!host || root.panel?.contains(event.target as Node)) {
                    return;
                }

                event.preventDefault();
                release();

                // Android's own long-press, arriving after the hold already opened the menu.
                if (held) {
                    held = false;
                    return;
                }

                // Synthetic events carry no point.
                if (event.clientX === 0 && event.clientY === 0) {
                    at(anchor(event.target instanceof Element ? event.target : host));
                }
                else {
                    at({ x: event.clientX, y: event.clientY });
                }
            }

            function drill(node: MenuNode) {
                if (!branch(node) || node.item?.disabled) {
                    return;
                }

                stack.push(node);

                if (node.state.render) {
                    expand(node);
                    return;
                }

                // A panel created already open has no closed state to transition from, so it would never
                // animate or settle; it renders closed and opens once that has painted.
                node.state.render = true;
            }

            // A holding touch that moves past the slop is a scroll or drag, not a long-press.
            function drift(event: PointerEvent) {
                if (holding && Math.hypot(event.clientX - holding.point.x, event.clientY - holding.point.y) > SLOP) {
                    release();
                }
            }

            function entry(node: MenuNode): Renderable<unknown> {
                if (node.divider) {
                    return html`<div class='tooltip-menu-divider' role='separator' ${{ hidden: node.divider.hidden }}></div>`;
                }

                if (node.item!.section) {
                    return section(node);
                }

                if (node.item!.text) {
                    return html`<div class='tooltip-menu-entry'><div class='tooltip-menu-text' role='none' ${{ hidden: node.item!.hidden }}>${node.item!.label}</div></div>`;
                }

                let nested = branch(node),
                    { checked, danger, disabled, hint, icon: glyph, items: _items, label, onselect: _onselect, ...itemAttributes } = node.item!,
                    contents = html`
                        ${checked && checkbox({ 'aria-hidden': 'true', class: 'tooltip-menu-check', inert: true, [checkbox.input]: { checked, tabindex: -1 } })}
                        ${glyph && html`<span class='tooltip-menu-icon'>${glyph()}</span>`}
                        <span class='tooltip-menu-label'>${label}</span>
                        ${hint && html`<span class='tooltip-menu-hint'>${hint}</span>`}
                        ${nested && icon({ 'aria-hidden': 'true', class: 'tooltip-menu-chevron icon--rotate' }, chevron)}
                    `,
                    bindings = {
                        'aria-checked': checked && (() => String(checked())),
                        'aria-disabled': disabled === true && 'true',
                        'aria-expanded': nested && (() => String(node.state.open)),
                        'aria-haspopup': nested && 'menu',
                        class: [
                            // Taken as it binds: a panel just mounted is navigated before 'onconnect' runs, a frame on.
                            (element: HTMLElement) => {
                                node.button = element;
                            },
                            () => nested && node.state.open && '--active'
                        ],
                        onclick: (event: MouseEvent) => {
                            if (disabled) {
                                event.preventDefault();
                                return;
                            }

                            if (nested) {
                                event.preventDefault();
                                drill(node);
                            }
                            else {
                                select(node, event);
                            }
                        }
                    };

                return html`
                    <div class='tooltip-menu-entry ${disabled && '--disabled'}'>
                        ${itemAttributes.href ? html`<a
                            class='tooltip-menu-item ${danger && 'tooltip-menu-item--danger'}'
                            role='menuitem'
                            tabindex='-1'
                            ${attributes[MENU_ITEM]}
                            ${itemAttributes}
                            ${bindings}
                        >${contents}</a>` : html`<button
                            class='tooltip-menu-item ${danger && 'tooltip-menu-item--danger'}'
                            role='${checked ? 'menuitemcheckbox' : 'menuitem'}'
                            tabindex='-1'
                            type='button'
                            ${attributes[MENU_ITEM]}
                            ${itemAttributes}
                            ${bindings}
                            ${{ disabled: disabled === true }}
                        >${contents}</button>`}
                    </div>
                `;
            }

            function expand(node: MenuNode) {
                nest(node);

                // No transitionend will settle it: either still open from a pending close, or motion is off
                node.state.settled = node.state.open || instant();
                node.state.open = true;
                flush();
                enabled(node)[0]?.button?.focus();
            }

            // Closes a branch's panel and unmounts it once its close has played out, unless it was drilled into again.
            function fold(node: MenuNode) {
                let element = node.panel;

                node.state.open = false;
                flush();

                if (!element) {
                    node.state.render = false;
                    return;
                }

                void finished(element, { subtree: true }).then(() => {
                    if (!node.state.open && !stack.includes(node)) {
                        node.state.render = false;
                    }
                });
            }

            // A touch held still on a context menu's host opens it where the finger is, as a right-click does: iOS fires
            // no 'contextmenu' on a long-press. The tap that ends the hold is swallowed, so it doesn't also press
            // whatever the finger rests on.
            function hold(event: PointerEvent) {
                release();
                held = false;
                host?.removeEventListener('click', swallow, true);

                if (event.pointerType !== 'touch' || !event.isPrimary || root.panel?.contains(event.target as Node)) {
                    return;
                }

                let point = { x: event.clientX, y: event.clientY };

                holding = {
                    point,
                    timer: setTimeout(() => {
                        holding = undefined;
                        held = true;
                        host?.addEventListener('click', swallow, { capture: true, once: true });
                        at(point);
                    }, HOLD)
                };
            }

            function inside(node: Node | null) {
                return !!node && (!!host?.contains(node) || !!layer?.contains(node));
            }

            // Reduced motion keeps the fades, so '--open-duration' stays set while the reveal clips snap.
            function instant() {
                return !root.panel
                    || parseFloat(getComputedStyle(root.panel).getPropertyValue('--open-duration')) === 0
                    || matchMedia('(prefers-reduced-motion: reduce)').matches;
            }

            function keydown(e: KeyboardEvent) {
                if (context && (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) {
                    e.preventDefault();

                    if (!root.panel?.contains(e.target as Node)) {
                        at(anchor(e.target as Element));
                    }

                    return;
                }

                if (!state.active) {
                    if (e.key === 'ArrowDown' && e.target === trigger) {
                        e.preventDefault();
                        open();
                    }

                    return;
                }

                let nodes = enabled(stack[stack.length - 1]),
                    index = nodes.findIndex((node) => node.button === document.activeElement),
                    n = nodes.length;

                switch (e.key) {
                    case 'ArrowDown':
                        nodes[(index + 1) % n]?.button?.focus();
                        break;
                    case 'ArrowUp':
                        nodes[index < 1 ? n - 1 : index - 1]?.button?.focus();
                        break;
                    // On an open section's heading, Left folds it; anywhere else it goes back a level.
                    case 'ArrowLeft':
                    case 'Backspace':
                        if (e.key === 'ArrowLeft' && nodes[index]?.item?.section && nodes[index].state.open) {
                            nodes[index].state.open = false;
                        }
                        else {
                            pop();
                        }
                        break;
                    case 'ArrowRight':
                        if (index === -1) {
                            break;
                        }

                        if (nodes[index].item?.section) {
                            nodes[index].state.open = true;
                        }
                        else {
                            drill(nodes[index]);
                        }
                        break;
                    case 'End':
                        nodes[n - 1]?.button?.focus();
                        break;
                    case 'Escape':
                        if (stack.length > 1) {
                            pop();
                        }
                        else {
                            close(true);
                        }
                        break;
                    case 'Home':
                        nodes[0]?.button?.focus();
                        break;
                    // An inline menu sits in the page's tab order, so Tab moves on from it as it would anywhere else.
                    case 'Tab':
                        if (inline) {
                            return;
                        }

                        close(true);
                        break;
                    // Enter and Space fall through to the native button click
                    default:
                        return;
                }

                e.preventDefault();
            }

            // Lays a branch's panel over its parent with its header on the row that opened it, lifted only as far as it
            // must be to stay on screen and capped to scroll past what is left.
            function nest(node: MenuNode) {
                let button = node.button,
                    element = node.panel,
                    parent = node.parent?.panel;

                if (!button || !element || !parent) {
                    return;
                }

                node.state.height = undefined;
                node.state.lift = 0;
                flush();

                let header = element.querySelector<HTMLElement>(':scope > .tooltip-menu-header'),
                    row = button.getBoundingClientRect(),
                    space = margin(element),
                    bottom = viewport().height - space,
                    top = row.top - (header?.offsetTop ?? 0),
                    lift = Math.max(0, Math.min(top + element.offsetHeight - bottom, top - space));

                node.state.height = bottom - top + lift;
                node.state.lift = lift;
                node.state.top = top - lift - parent.getBoundingClientRect().top - parent.clientTop;
            }

            function open(focus = true) {
                stay();

                if (state.active || pending) {
                    return;
                }

                // Rendered first, so it lays out to be placed before it opens.
                mounted.preparing = true;
                flush();
                raise();
                reset();
                root.state.settled = !expansion || instant();
                flush();
                arrange();
                // Lands the placement before 'morph()' measures the panel, which would otherwise seed its shape from
                // where the panel sat before it was placed.
                flush();

                function reveal() {
                    pending = undefined;
                    state.active = true;
                    mounted.preparing = false;
                    flush();

                    if (focus) {
                        enabled(root)[0]?.button?.focus({ preventScroll: true });
                    }
                }

                if (expansion && host && trigger) {
                    // A context menu's trigger is only where focus returns; it still expands out of its host.
                    pending = morph(host, reveal, root.panel, context ? host : trigger);
                }
                else {
                    reveal();
                }
            }

            // Items scroll inside the panel; a branch's panel sits over it, outside the scroller, so the scroller never
            // clips it.
            function panel(node: MenuNode): Renderable<unknown> {
                let item = node.item;

                return html`
                    <div
                        class='tooltip-menu-panel --surface ${node === root && expansion && 'tooltip-menu-panel--expand'}'
                        role='menu'
                        ${node === root && attributes[MENU_PANEL]}
                        ${{
                            class: [
                                () => (node === root ? state.active : node.state.open) && '--active',
                                () => covered(node) && 'tooltip-menu-panel--covered',
                                () => node.state.settled && 'tooltip-menu-panel--settled'
                            ],
                            inert: () => node === root ? !state.active : !node.state.open,
                            // Taken as it binds, so an open places the panel it has just mounted.
                            style: node === root
                                ? [attributes[MENU_PANEL]?.style, (element: HTMLElement) => {
                                    node.panel = element;

                                    return {
                                        '--expand-direction': expansion ? placement.direction : undefined,
                                        '--max-height': px(placement.height),
                                        left: px(placement.x),
                                        top: px(placement.y)
                                    };
                                }].flat()
                                : (element: HTMLElement) => {
                                    node.panel = element;

                                    return {
                                        '--lift': `${node.state.lift}px`,
                                        '--max-height': px(node.state.height),
                                        top: `${node.state.top}px`
                                    };
                                },
                            // A dimmed parent panel's scrim takes the click; return to that level
                            onclick: (event: MouseEvent) => {
                                if (event.target === node.panel && node !== stack[stack.length - 1]) {
                                    popTo(node);
                                }
                            },
                            onfirstpaint: () => {
                                if (node !== root && stack.includes(node)) {
                                    expand(node);
                                }
                            },
                            // The scrim and a branch's header aren't focusable, so pressing them would hand focus to the
                            // page, and losing focus closes the menu before their click can go back a level.
                            onmousedown: (event: MouseEvent) => {
                                let target = event.target as Element;

                                if (target === node.panel || target.closest('.tooltip-menu-header')) {
                                    event.preventDefault();
                                }
                            },
                            ontransitionend: (e: TransitionEvent) => {
                                if (e.target !== node.panel) {
                                    return;
                                }

                                // Collapse the stack once the closing fade finishes so the next open starts at the root.
                                if (node === root) {
                                    if (e.propertyName === 'opacity' && !state.active) {
                                        reset();
                                    }
                                    else if (e.propertyName === 'clip-path' && state.active) {
                                        root.state.settled = true;
                                    }
                                }
                                // The reveal clip would also clip nested panels, so it's dropped once the panel is open.
                                else if (e.propertyName === 'clip-path' && node.state.open) {
                                    node.state.settled = true;
                                }
                            }
                        }}
                    >
                        ${item && html`
                            <div class='tooltip-menu-header' onclick='${pop}'>
                                ${item.icon && html`<span class='tooltip-menu-icon'>${item.icon()}</span>`}
                                <span class='tooltip-menu-title'>
                                    <span class='tooltip-menu-title-regular'>${item.label}</span>
                                    <span aria-hidden='true' class='tooltip-menu-title-bold'>${item.label}</span>
                                </span>
                                ${icon({ 'aria-hidden': 'true', class: 'tooltip-menu-chevron tooltip-menu-chevron--down icon--rotate' }, chevron)}
                            </div>
                        `}

                        <div class='tooltip-menu-scroller ${highlighted && '--highlight-container'}' ${scrollbar({ fade: true })}>
                            ${node.children.map(entry)}
                            ${highlighted && highlight(highlighted === true ? { target: '.tooltip-menu-entry' } : { ...highlighted, target: '.tooltip-menu-entry' })}
                        </div>

                        ${node.children.map((child) => branch(child) && html`${() => child.state.render && panel(child)}`)}
                    </div>
                `;
            }

            function pop() {
                if (stack.length < 2) {
                    return;
                }

                let node = stack.pop()!;

                node.state.settled = false;
                node.button?.focus();

                // Restore the clip before closing: 'none' can't interpolate, so closing straight from
                // the settled state would snap shut instead of animating.
                requestAnimationFrame(() => {
                    if (!stack.includes(node)) {
                        fold(node);
                    }
                });
            }

            function popTo(node: MenuNode) {
                while (stack.length > 1 && stack[stack.length - 1] !== node) {
                    pop();
                }
            }

            // Into the top layer before anything measures the panels, which lay out only once it shows, over the host's
            // box and kept there while it's shown.
            function raise() {
                if (layer && !layer.matches(':popover-open')) {
                    layer.showPopover();
                }

                track();

                if (host) {
                    following ??= follow(host, track);
                }
            }

            function release() {
                if (holding) {
                    clearTimeout(holding.timer);
                    holding = undefined;
                }
            }

            function reset() {
                while (stack.length > 1) {
                    let node = stack.pop()!;

                    node.state.settled = false;
                    fold(node);
                }
            }

            // A heading over its items in the same panel; a click folds or unfolds them. Folded, they're inert, so
            // neither the pointer nor the keys reach them.
            function section(node: MenuNode): Renderable<unknown> {
                return html`
                    <div ${{ class: () => ['tooltip-menu-section', node.state.open && '--open'] }}>
                        <div class='tooltip-menu-entry'>
                            <button
                                class='tooltip-menu-item tooltip-menu-item--heading'
                                role='menuitem'
                                tabindex='-1'
                                type='button'
                                ${{
                                    'aria-expanded': () => String(node.state.open),
                                    class: (element: HTMLElement) => {
                                        node.button = element;
                                    },
                                    onclick: () => {
                                        node.state.open = !node.state.open;
                                    }
                                }}
                            >
                                ${node.item!.icon && html`<span class='tooltip-menu-icon'>${node.item!.icon()}</span>`}
                                <span class='tooltip-menu-label'>${node.item!.label}</span>
                                ${icon({ 'aria-hidden': 'true', class: 'tooltip-menu-chevron icon--rotate' }, chevron)}
                            </button>
                        </div>
                        <div class='tooltip-menu-section-items' role='group' ${{ inert: () => !node.state.open }}>
                            <div class='tooltip-menu-section-inner'>${node.children.map(entry)}</div>
                        </div>
                    </div>
                `;
            }

            function select(node: MenuNode, event: MouseEvent) {
                let item = node.item!;

                if (item.disabled) {
                    return;
                }

                if (!item.checked) {
                    close(true);
                }

                item.onselect?.(item, event);
                onselect?.(item);
            }

            function swallow(event: MouseEvent) {
                event.preventDefault();
                event.stopPropagation();
            }

            function stay() {
                clearTimeout(leaving);
                leaving = undefined;
            }

            // Lays the layer over the host's box as it stands now.
            function track() {
                if (!host) {
                    return;
                }

                let bounds = host.getBoundingClientRect();

                view.height = bounds.height;
                view.left = bounds.left;
                view.top = bounds.top;
                view.width = bounds.width;
            }

            if (inline) {
                return html`
                    <div class='tooltip-menu tooltip-menu--inline' ${attributes} ${{ onkeydown: keydown }}>
                        ${panel(root)}
                    </div>
                `;
            }

            let hover = !context && openOn === 'hover',
                popup = overlay.popup({
                    contains: (_, node) => inside(node),
                    // Out of the top layer once the close has played out. The layer and its panels unmount with the
                    // root's, so every branch starts unrendered on the next open; a persisted layer stays, and only
                    // its branches go.
                    onclosed: () => {
                        if (layer?.matches(':popover-open')) {
                            layer.hidePopover();
                        }

                        following?.();
                        following = undefined;

                        if (persist) {
                            stack.length = 1;
                        }
                        else {
                            layer = undefined;
                        }

                        unrender(root, persist);
                    },
                    ondismiss: (reason) => close(reason === 'escape'),
                    pending: () => !!pending,
                    persist,
                    presence: mounted,
                    state,
                    target: (element) => element.querySelector<HTMLElement>(':scope > .tooltip-menu-panel') ?? undefined
                }),
                // The trigger and the layer are siblings, so whatever spans the menu listens on both: the panel sits in
                // the layer, not in the trigger, and the layer is laid over the trigger's box.
                spanning = {
                    onfocusout: (event: FocusEvent) => {
                        if ((state.active || pending) && !inside(event.relatedTarget as Node | null)) {
                            close(false);
                        }
                    },
                    onkeydown: keydown,
                    onpointerenter: hover ? ((event: PointerEvent) => {
                        if (event.pointerType !== 'touch') {
                            open(false);
                        }
                    }) : undefined,
                    onpointerleave: hover ? ((event: PointerEvent) => {
                        if (event.pointerType !== 'touch') {
                            leaving = setTimeout(() => close(false), 150);
                        }
                    }) : undefined
                };

            return html`
                ${context
                    ? html`
                        <div
                            class='tooltip tooltip--context'
                            ${attributes}
                            ${spanning}
                            ${{
                                class: () => state.active && '--active',
                                oncontextmenu: contextmenu,
                                onconnect: connect,
                                onpointercancel: release,
                                onpointerdown: hold,
                                onpointermove: drift,
                                onpointerup: release
                            }}
                        >
                            ${content}
                        </div>
                    `
                : html`
                    <button
                        aria-haspopup='menu'
                        class='tooltip'
                        type='button'
                        ${attributes}
                        ${attributes[MENU_TRIGGER]}
                        ${spanning}
                        ${{
                            'aria-expanded': () => String(state.active),
                            class: () => state.active && '--active',
                            onclick: () => {
                                if (state.active || pending) {
                                    close(false);
                                }
                                else {
                                    open();
                                }
                            },
                            onconnect: connect
                        }}
                    >
                        ${content}
                    </button>
                `}

                ${() => mounted.mounted && html`
                    <div
                        class='tooltip-menu tooltip-menu--layer ${!animate && 'tooltip-menu--instant'}'
                        popover='manual'
                        ${{
                            onwindowresize: () => {
                                if (state.active) {
                                    track();
                                    arrange();
                                }
                            },
                            // Taken as it binds: an open raises the layer it has just mounted.
                            style: (element: HTMLElement) => {
                                layer = element;

                                return {
                                    height: px(view.height),
                                    left: px(view.left),
                                    top: px(view.top),
                                    width: px(view.width)
                                };
                            }
                        }}
                        ${popup}
                        ${spanning}
                    >
                        ${panel(root)}
                    </div>
                `}
            `;
        },
        { item: MENU_ITEM, panel: MENU_PANEL, trigger: MENU_TRIGGER }
    );
}

// The rows the keys move through, in order: an open section's items follow its heading.
function enabled(node: MenuNode) {
    let nodes: MenuNode[] = [];

    for (let i = 0, n = node.children.length; i < n; i++) {
        let child = node.children[i];

        if (!child.button || child.button.hidden || child.item?.disabled) {
            continue;
        }

        nodes.push(child);

        if (child.item?.section && child.state.open) {
            nodes.push(...enabled(child));
        }
    }

    return nodes;
}

function tree(items: Item[], parent?: MenuNode) {
    let nodes: MenuNode[] = [];

    for (let i = 0, n = items.length; i < n; i++) {
        let item = items[i],
            state = { height: undefined as number | undefined, lift: 0, open: false, render: false, settled: false, top: 0 };

        if (item.divider) {
            nodes.push({ children: [], divider: item, parent, state });
            continue;
        }

        // A section shows its items unless it starts collapsed; a branch's panel starts closed.
        state.open = item.section === true && item.collapsed !== true;

        let node: MenuNode = { children: [], item, parent, state: reactive(state) };

        node.children = tree(item.items ?? [], node);
        nodes.push(node);
    }

    return nodes;
}

// 'keep' leaves the rows and panels still mounted bound, closing only the branches.
function unrender(node: MenuNode, keep = false) {
    if (!keep) {
        node.button = undefined;
        node.panel = undefined;
    }

    for (let i = 0, n = node.children.length; i < n; i++) {
        let child = node.children[i];

        if (branch(child)) {
            child.state.open = false;
            child.state.render = false;
            child.state.settled = false;
        }

        unrender(child, keep);
    }
}


const context = createMenu(true);

const menu = createMenu();


export default menu;
export { context };
export type { A, Controller, Divider, Item, Row };
