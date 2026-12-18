import { computed, effect, reactive, read, ReactiveArray } from '@esportsplus/reactivity';
import { html, type Attributes, type Renderable } from '@esportsplus/template';
import highlight from '~/components/highlight';
import icon from '~/components/icon';
import field from '~/components/search/input';
import sortable, { type SortableOptions } from '~/components/sortable';
import tooltip from '~/components/tooltip';
import type { Item } from '~/components/tooltip/menu';
import scrollbar, { type Options as ScrollbarOptions } from '~/modifiers/scrollbar';
import { fixed, type Group, type Layout, type Surface } from './model';
import type state from './model';
import subtree from './subtree';
import close from '@esportsplus/ui/svg/close.svg';
import collapse from '@esportsplus/ui/svg/collapse.svg';
import expand from '@esportsplus/ui/svg/expand.svg';
import monitor from '@esportsplus/ui/svg/monitor.svg';
import phone from '@esportsplus/ui/svg/phone.svg';
import plus from '@esportsplus/ui/svg/plus.svg';
import '~/components/search/scss/index.scss';


type Catalog = Record<string, Kind>;

type Context = {
    // Rows closing every add menu, after the kinds.
    actions: Item[];
    // Opens a surface of the kind, in the group or wherever the layout puts it.
    add: (kind: string, group?: string) => void;
    // The kinds the add menu and launcher offer.
    addable: [string, Kind][];
    // Whether the add menu is open from the group's add button.
    adding: (group: string) => boolean;
    // Binds the group's body, which the active surface's long-lived host moves into while it shows.
    body: (group: string) => Attributes;
    catalog: Catalog;
    // Opens the add menu under the pressed button, adding to the group.
    choose: (e: MouseEvent, group: string) => void;
    // Whether the group's header shows the layout's mode: the main area's top right group's does.
    corner: (group: string) => boolean;
    // What an empty group or main area shows in place of the launcher.
    empty: ((group?: string) => Renderable<unknown>) | undefined;
    // Whether the press holds the modifier that picks tabs to zoom to: ⌘ on Apple platforms, Ctrl elsewhere.
    held: (e: MouseEvent) => boolean;
    // Given, every tab strip's highlight takes these options, such as 'surface' to fill from a surface of its own.
    highlight: Highlight | undefined;
    // The add menu's rows for the group, actions last: what its add button and its launcher both offer. A launcher's
    // 'query' narrows them to the rows it matches.
    items: (group?: string, query?: () => string) => Item[];
    // Whether a titled tab leads with its kind's icon; a tab that is its icon alone always shows it.
    icon: boolean;
    // Tabs show their kind's icon alone, closing from their menu.
    icons: boolean;
    // Whether the group's header clears a sidebar toggle sitting over that corner.
    inset: (group: string, edge: 'left' | 'right') => boolean;
    // Opens the tab context menu for the surface.
    menu: (e: MouseEvent, group: string, surface: string) => void;
    // Whether the add menu has a kind to offer the group, one it doesn't already hold.
    offering: (group: string) => boolean;
    // Picks or unpicks the group for the zoom made when the modifier is let go.
    pick: (group: string) => void;
    picked: (group: string) => boolean;
    // Each tab strip's scrollbar.
    scrollbar: ScrollbarOptions;
    // Given, the launcher leads with a search field taking these attributes, which narrows its menu, in place of its
    // plus.
    search: Search | undefined;
    // How a group's tab strip sorts, shared by every strip so tabs move between them; 'strip' is the group's tabs.
    sorting: (strip: ReactiveArray<Surface>, group: string) => SortableOptions<Surface>;
    state: ReturnType<typeof state>;
    // Starts a modifier-held press that picks every group it sweeps across, zooming to them when let go.
    sweep: (e: PointerEvent, group: string) => void;
};

type Kind = {
    // Offered by the add menu and the launcher unless false, for kinds that only open from elsewhere.
    addable?: boolean;
    // Whether this kind's tabs keep the layout's close rows under its own menu; false for a kind that closes its tabs its
    // own way, whose menu then stands alone.
    defaults?: boolean;
    description?: string;
    icon?: string;
    // Rows for this kind's tabs, above the layout's close rows; 'subject' reads the group and surface it opened on, for
    // the state's close actions. Place a divider item where the two should be set apart.
    menu?: (subject: () => { group: string; surface: string }) => Item[];
    // Each open adds another surface of this kind, rather than showing the one already open.
    multiple?: boolean;
    render: (surface: Surface) => Renderable<unknown>;
    // A key the empty group's launcher opens it with.
    shortcut?: string;
    // Spread on the surface's tab after the layout's own bindings, what the tab shows after its title, and its icon in
    // place of the kind's.
    tab?: (surface: Surface) => { attributes?: Attributes; badges?: () => Renderable<unknown>; icon?: () => Renderable<unknown> };
    // The add menu offers it inside this entry of the layout's 'submenus', with the other kinds sharing it, where the
    // first of them would sit.
    submenu?: string;
    // Read reactively, so a title that follows a signal retitles the tab.
    title: string | ((surface: Surface) => string);
    // The tab's tooltip, its title unless set.
    tooltip?: (surface: Surface) => string;
};

type Live = () => { group: Group; layout: Layout };

// What the launcher's search field keeps for itself: its tie to the launcher and the text it narrows the menu by.
// What the tab strip's highlight keeps for itself: the tabs it tracks. Its class joins the strip's own.
type Highlight = Parameters<typeof highlight>[0] & {
    target?: never;
};

type Search = Omit<Parameters<typeof field>[0], 'onconnect' | 'query'> & {
    onconnect?: never;
    query?: never;
};

type Side = 'bottom' | 'left' | 'right' | 'top';


// A launcher stays out of the way of anything typed and of open dialogs and menus.
const BLOCKING = 'dialog[open], [popover]:popover-open';

const SIDES: Side[] = ['bottom', 'left', 'right', 'top'];


// The tab's copy that follows the pointer while it is dragged.
function copy(context: Context, surface: Surface) {
    let only = context.icons && !!context.catalog[surface.kind]?.icon;

    return html`
        <div class='button --surface shell-tab --active ${only ? 'shell-tab--icon' : ''}'>
            ${(only || context.icon) && glyph(context, surface)}
            ${!only && html`<span class='shell-tab-label'>${() => title(context, surface)}</span>`}
        </div>
    `;
}

function edge(side: Side) {
    return html`<div aria-hidden='true' class='shell-edge shell-edge--${side}' data-side='${side}'></div>`;
}

function glyph(context: Context, surface: Surface) {
    let kind = context.catalog[surface.kind];

    return kind?.icon && icon({ 'aria-hidden': 'true', class: 'shell-tab-icon' }, kind.icon);
}

function mode(context: Context) {
    let mobile = () => context.state.layout.mode === 'mobile',
        label = () => mobile() ? 'Mobile layout' : 'Desktop layout',
        hover = tooltip.onhover.trigger({
            content: () => html`<span class='tooltip-message --surface' role='tooltip'>${label}</span>`
        });

    // Keyed on the mode alone: a resize or focus rewrites the layout every frame, and each rebuild re-inserts the icon.
    return html`
        <span class='shell-mode tooltip' role='img' tabindex='0' ${hover.attributes} ${{ 'aria-label': label }}>
            ${subtree(mobile, () => icon({ 'aria-hidden': 'true' }, mobile() ? phone : monitor))}
            ${hover.surface}
        </span>
    `;
}

function tab(context: Context, live: Live, surface: Surface, attributes: Attributes) {
    let active = () => live().group.active === surface.id,
        { group } = live(),
        kind = context.catalog[surface.kind],
        label = () => title(context, surface),
        only = context.icons && !!kind?.icon,
        own = kind?.tab?.(surface);

    return html`
        <div
            aria-selected='${() => String(active())}'
            class='button --surface shell-tab'
            data-surface='${surface.id}'
            role='tab'
            ${attributes}
            ${{
                class: [
                    () => active() && '--active',
                    only && 'shell-tab--icon'
                ],
                onauxclick: (e: MouseEvent) => {
                    if (e.button === 1) {
                        e.preventDefault();
                        void context.state.close(surface.id);
                    }
                },
                onclick: () => context.state.activate(surface.id, false),
                oncontextmenu: (e: MouseEvent) => context.menu(e, group.id, surface.id),
                onkeydown: (e: KeyboardEvent) => {
                    if (e.key === 'Delete') {
                        e.preventDefault();
                        void context.state.close(surface.id);
                    }
                    else if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        context.state.activate(surface.id, false);
                    }
                },
                // A middle press would start autoscroll before the auxclick closes the tab.
                onmousedown: (e: MouseEvent) => {
                    if (e.button === 1) {
                        e.preventDefault();
                    }
                },
                tabindex: () => active() ? 0 : -1,
                title: () => kind?.tooltip?.(surface) ?? label()
            }}
            ${own?.attributes}
        >
            ${own?.icon ?? ((only || context.icon) && glyph(context, surface))}
            ${!only && html`
                <span class='shell-tab-label'>${label}</span>
                ${own?.badges}
                <button
                    class='button --surface button--surface-primary shell-tab-close'
                    tabindex='-1'
                    type='button'
                    ${{
                        'aria-label': () => `Close ${label()}`,
                        onclick: (e: MouseEvent) => {
                            e.stopPropagation();
                            void context.state.close(surface.id);
                        },
                        onpointerdown: (e: PointerEvent) => e.stopPropagation()
                    }}
                >
                    ${icon({ 'aria-hidden': 'true' }, close)}
                </button>
            `}
        </div>
    `;
}

function title(context: Context, surface: Surface) {
    let kind = context.catalog[surface.kind];

    if (!kind) {
        return surface.id;
    }

    return typeof kind.title === 'function' ? kind.title(surface) : kind.title;
}


// The default panel: what an empty group or layout shows, the add menu itself, open in place in the middle of the
// group; each kind's key opens it while this group is focused. With the layout's search attributes, a field over the
// menu narrows it: '/' focuses the field, the arrows step from it into the rows and Enter opens the first row left.
const launcher = (context: Context, group?: string) => {
    if (context.empty) {
        return context.empty(group);
    }

    let input: HTMLInputElement | undefined,
        kinds = context.addable,
        searching = context.search ? reactive({ query: '' }) : undefined;

    function current() {
        return group === undefined || context.state.layout.active === group;
    }

    return html`
        <div
            aria-label='Open a panel'
            class='shell-launcher'
            tabindex='0'
            ${{
                onconnect: (element: HTMLElement) => {
                    let active = document.activeElement;

                    // A layout change can remount the launcher; only claim focus nobody else holds.
                    if (current() && (!active || active === document.body || !active.isConnected)) {
                        element.focus({ preventScroll: true });
                    }
                },
                // From the launcher itself, or its search field, the arrows step into the menu, which moves between its
                // rows from there; Enter in a field holding text opens the first row it left.
                onkeydown: (e: KeyboardEvent) => {
                    let enter = e.key === 'Enter' && e.target === input && !!searching?.query.trim();

                    if (
                        (e.target !== e.currentTarget && e.target !== input) ||
                        e.defaultPrevented ||
                        e.isComposing ||
                        (!enter && e.key !== 'ArrowDown' && e.key !== 'ArrowUp')
                    ) {
                        return;
                    }

                    let rows = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
                            '.tooltip-menu--inline > .tooltip-menu-panel > .tooltip-menu-scroller .tooltip-menu-item:not(:disabled)'
                        )].filter((row) => row.checkVisibility());

                    e.preventDefault();

                    if (enter) {
                        rows[0]?.click();
                    }
                    else {
                        rows[e.key === 'ArrowDown' ? 0 : rows.length - 1]?.focus();
                    }
                },
                onwindowkeydown: (e: KeyboardEvent) => {
                    if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || !current()) {
                        return;
                    }

                    let target = e.target as HTMLElement;

                    if (document.querySelector(BLOCKING) || target.closest?.('input, select, textarea, [contenteditable]')) {
                        return;
                    }

                    if (input && e.key === '/') {
                        e.preventDefault();
                        input.focus({ preventScroll: true });
                        return;
                    }

                    let entry = kinds.find(([, kind]) => kind.shortcut?.toLowerCase() === e.key.toLowerCase());

                    if (entry) {
                        e.preventDefault();
                        context.add(entry[0], group);
                    }
                }
            }}
        >
            <div class='shell-launcher-content ${searching ? 'shell-launcher-content--compact' : ''}'>
                ${searching
                    ? field({
                        'aria-label': 'Search panels',
                        kbd: ['/'],
                        placeholder: 'Search panels',
                        ...context.search,
                        onconnect: (element: HTMLInputElement) => {
                            input = element;
                        },
                        query: searching
                    })
                    : html`<span aria-hidden='true' class='button --surface shell-launcher-add'>${icon({ 'aria-hidden': 'true' }, plus)}</span>`
                }
                ${tooltip.menu({
                    inline: true,
                    items: context.items(group, searching && (() => searching.query)),
                    [tooltip.menu.panel]: { 'aria-label': 'Add panel' }
                }, '')}
            </div>
        </div>
    `;
};

// One group: its tabs, the add menu and group actions, then the active surface, with a drop zone on each half while a
// tab is dragged. A static group shows its surface alone, without a header; in a sidebar it takes no drops at all.
// 'attributes' are a split's, when the group is one of its panes.
const group = (context: Context, live: Live, attributes: Attributes = {}) => {
    // Tabs and placement render once from this snapshot: a change to either is structural and rebuilds the tree,
    // whereas reading the live layout would rebuild every tab when a press focuses the group, mid-press.
    let { group } = live(),
        // What the header and body rebuild on: each a value the layout settles on, not the layout itself, which a
        // resize or focus rewrites every frame.
        collapsed = () => {
            let { group: current, layout } = live();

            return current.placement !== 'bottom' && layout.maximized !== null && layout.maximized !== current.id;
        },
        corner = () => context.corner(group.id),
        maximized = () => live().layout.bottom.maximized,
        stationary = fixed(group),
        selected = computed(() => live().group.active),
        strip = new ReactiveArray<Surface>(group.surfaces),
        tabs: HTMLElement | undefined,
        // Without a tab, the body shows the launcher.
        vacant = () => live().group.surfaces.length === 0,
        list = sortable(strip, (surface, attributes) => tab(context, live, surface, attributes), {
            ...context.sorting(strip, group.id),
            drag: (surface) => copy(context, surface)
        });

    // Steps back a view, out of a maximized group or a zoom, from any group's header; with nothing to step out of,
    // maximizes this group. A tab that handles its own double click takes it, and one on a button in the header (an
    // action, the add tab, a tab's close) is that button's.
    function maximize(e: MouseEvent) {
        if (e.defaultPrevented || (e.target as HTMLElement).closest('button')) {
            return;
        }

        if (!context.state.back()) {
            context.state.maximize(group.id);
        }
    }

    // Selecting a tab brings it into view; reading only the selection keeps focus changes from scrolling the strip.
    effect(() => {
        read(selected);
        queueMicrotask(() => {
            tabs?.querySelector('.shell-tab.--active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });
    });

    return html`
        <section
            class='shell-group'
            data-group='${group.id}'
            ${attributes}
            ${{
                class: [
                    // Not the shared '--active': rules across ui key descendants off it, so toggling it on a group
                    // rechecks those descendants in the whole group.
                    () => context.state.layout.active === group.id && 'shell-group--active',
                    group.placement && `shell-group--${group.placement}`,
                    stationary && 'shell-group--static',
                    () => context.inset(group.id, 'left') && 'shell-group--inset-left',
                    () => context.inset(group.id, 'right') && 'shell-group--inset-right',
                    () => context.picked(group.id) && 'shell-group--picked'
                ],
                // Listened to directly: the tabs bind presses of their own, which delegation would stop at.
                onconnect: (element: HTMLElement, on) => {
                    // Presses act on the innermost group, so a layout nested inside a group handles its own.
                    let own = (e: Event) => (e.target as Element | null)?.closest?.('.shell-group') === element;

                    // A press on a collapsed group's strip expands it in place of the maximized one. Read here: focusing
                    // first would re-render the strip out from under its own handler.
                    on(element, 'pointerdown', (e) => {
                        if (own(e) && (e.target as Element).closest('.shell-expand')) {
                            context.state.maximize(group.id);
                        }
                        else {
                            context.state.focus(group.id);
                        }
                    }, { direct: true });
                    // Captured, so a picking press and click reach neither the tabs, which would lift, nor the surface.
                    on(element, 'pointerdown', (e) => {
                        if (context.held(e) && own(e)) {
                            e.preventDefault();
                            e.stopPropagation();
                            context.sweep(e, group.id);
                        }
                    }, { capture: true });
                    on(element, 'click', (e) => {
                        if (context.held(e) && own(e)) {
                            e.preventDefault();
                            e.stopPropagation();
                            context.pick(group.id);
                        }
                    }, { capture: true });
                }
            }}
        >
            ${!stationary && html`<div class='shell-header' ${{ ondblclick: maximize }}>
                <div
                    aria-label='Tabs'
                    class='shell-tabs --highlight-container'
                    role='tablist'
                    ${scrollbar(context.scrollbar)}
                    ${list.attributes}
                    ${{
                        onconnect: (element: HTMLElement) => {
                            tabs = element;
                        }
                    }}
                >
                    ${highlight({
                        ...context.highlight,
                        class: ['shell-tabs-highlight', context.highlight?.class ?? []].flat(),
                        target: '.shell-tab'
                    })}
                    ${list.render()}
                    ${(context.actions.length > 0 || context.addable.length > 0) && html`
                        <button
                            aria-haspopup='menu'
                            aria-label='Add panel'
                            class='button --surface shell-tab shell-tab--icon'
                            title='Add panel'
                            type='button'
                            ${{
                                'aria-expanded': () => String(context.adding(group.id)),
                                class: () => context.adding(group.id) && '--active',
                                // Out of the strip once the group holds every kind it could add, and while the
                                // launcher below already shows the same menu open.
                                hidden: () => !context.offering(group.id) || (vacant() && !context.empty),
                                onclick: (e: MouseEvent) => context.choose(e, group.id)
                            }}
                        >
                            ${icon({ 'aria-hidden': 'true', class: 'shell-tab-icon' }, plus)}
                        </button>
                    `}
                </div>
                ${group.placement === undefined && subtree(corner, () => corner() && mode(context))}
                ${group.placement === 'bottom' && html`
                    <button
                        class='button --surface shell-action'
                        type='button'
                        ${{
                            'aria-label': () => maximized() ? 'Restore panel size' : 'Maximize panel',
                            'aria-pressed': () => String(maximized()),
                            onclick: () => context.state.maximize(group.id),
                            title: () => maximized() ? 'Restore panel size' : 'Maximize panel'
                        }}
                    >
                        ${subtree(maximized, () => icon({ 'aria-hidden': 'true' }, maximized() ? collapse : expand))}
                    </button>
                `}
            </div>`}
            <div class='shell-body' ${context.body(group.id)}>
                ${subtree(vacant, () => vacant() && launcher(context, group.id))}
                ${subtree(collapsed, () => collapsed() && html`
                    <button
                        aria-label='Expand this group'
                        class='shell-expand'
                        type='button'
                    ></button>
                `)}
            </div>
            ${!(stationary && group.placement) && SIDES.map(edge)}
        </section>
    `;
};


export { group, launcher };
export type { Catalog, Context, Highlight, Kind, Search };
