import { effect, onCleanup, reactive, ReactiveArray, untrack, type Reactive } from '@esportsplus/reactivity';
import { html, type Attributes, type Renderable, type VirtualSlot } from '@esportsplus/template';
import group from '~/components/group';
import tooltip from '~/components/tooltip';
import type { Options as Tooltip } from '~/components/tooltip/onclick';
import scrollbar from '~/modifiers/scrollbar';
import '~/components/button/scss/index.scss';
import '~/components/card/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';


// A tab over the list, showing the items it matches; without 'match', every item.
type Tab<T> = {
    id: string,
    label: Renderable<unknown>,
    match?: (item: T) => boolean
};

type Options<T> = Attributes & Omit<Tooltip, 'content'> & {
    // Shown under the tabs while the open tab has no items.
    empty?: Renderable<unknown>,
    items: Reactive<T[]>,
    // The footer's button, with the open tab's id: everything it shows should be marked read.
    onread: (tab: string) => void,
    // Items that have shown in the list while it's open, each at least 'seen' of it in view.
    onseen: (items: T[]) => void,
    read?: Renderable<unknown>,
    // An item's content; the row around it is the list's.
    render: (item: T) => Renderable<unknown>,
    // How much of an item must show in the list for it to count as seen, from 0 to 1.
    seen?: number,
    tabs?: Tab<T>[],
    title?: Renderable<unknown>,
    unread: (item: T) => boolean
};


// Brings 'list' to 'next' by the fewest changes when items only come and go, so the virtual list keeps the rows being
// read still: those gone leave, then the new ones land in place. A reordered item moves by landing again.
function reconcile<T>(list: ReactiveArray<T>, next: T[]) {
    let kept = new Set(next);

    for (let i = list.length - 1; i >= 0; i--) {
        let end = i;

        while (i >= 0 && !kept.has(list[i])) {
            i--;
        }

        if (i < end) {
            list.splice(i + 1, end - i);
        }
    }

    for (let i = 0, n = next.length; i < n; i++) {
        let end = i;

        while (end < n && (i >= list.length || next[end] !== list[i])) {
            end++;
        }

        if (end > i) {
            list.splice(i, 0, ...next.slice(i, end));
            i = end - 1;
        }
    }

    if (list.length > next.length) {
        list.splice(next.length, list.length - next.length);
    }
}


// A notification's items, opened from it in a card: a title and tabs over a list of them, with a button marking them
// read below. Only the rows near the view render, and one observer on the list watches each of those for 'onseen'; rows
// can connect before the list holding them. What opens it, and when, is the caller's, through 'state' and the tooltip's
// own options.
export default <T>(
    {
        empty = 'No notifications yet.',
        items,
        onread,
        onseen,
        read = 'Mark all as read',
        render,
        seen = 0.6,
        state = reactive({ active: false }),
        tabs = [],
        title = 'Notifications',
        unread,
        ...attributes
    }: Options<T>,
    trigger: Renderable<unknown>
) => {
    let local = reactive({ tab: tabs[0]?.id ?? '' }),
        observer: IntersectionObserver | undefined,
        rows = new Map<Element, T>(),
        scroller: HTMLElement | undefined,
        slot: VirtualSlot<T> | undefined,
        // The items showing in the list, seen as they show while it's open, or the moment it finishes opening.
        visible = new Set<T>();

    // The items in a tab, or only its unread ones.
    function count(id: string, unseen = false) {
        let match = tabs.find((tab) => tab.id === id)?.match,
            n = 0;

        for (let i = 0, length = items.length; i < length; i++) {
            let item = items[i];

            if ((!match || match(item)) && (!unseen || unread(item))) {
                n++;
            }
        }

        return n;
    }

    // The items in the open tab.
    function shown() {
        let match = tabs.find((tab) => tab.id === local.tab)?.match,
            out: T[] = [];

        for (let i = 0, length = items.length; i < length; i++) {
            let item = items[i];

            if (!match || match(item)) {
                out.push(item);
            }
        }

        return out;
    }

    // The content renders while the card is still opening, before it counts as open, so what already shows is seen here.
    effect(() => {
        if (state.active) {
            untrack(() => visible.size > 0 && onseen([...visible]));
        }
    });

    onCleanup(() => {
        observer?.disconnect();
    });

    let observed = {
            onconnect: (element: HTMLElement) => {
                scroller = element;
                observer = new IntersectionObserver((entries) => {
                    let shown: T[] = [];

                    for (let i = 0, n = entries.length; i < n; i++) {
                        let entry = entries[i],
                            item = rows.get(entry.target);

                        if (item === undefined) {
                            continue;
                        }

                        if (entry.isIntersecting) {
                            visible.add(item);
                            shown.push(item);
                        }
                        else {
                            visible.delete(item);
                        }
                    }

                    if (shown.length > 0 && state.active) {
                        onseen(shown);
                    }
                }, { root: element, threshold: seen });

                for (let row of rows.keys()) {
                    observer.observe(row);
                }
            },
            ondisconnect: () => {
                observer?.disconnect();
                observer = undefined;
                scroller = undefined;
                visible.clear();
            }
        },
        row = (item: T) => {
            let element: Element | undefined;

            return html`
                <div class='card --surface group-item notification-tooltip-item' ${{
                    class: () => unread(item) && '--unread',
                    onconnect: (e: HTMLElement) => {
                        element = e;
                        rows.set(e, item);
                        observer?.observe(e);
                    },
                    ondisconnect: () => {
                        if (element) {
                            observer?.unobserve(element);
                            rows.delete(element);
                        }

                        visible.delete(item);
                    }
                }}>
                    ${render(item)}
                </div>
            `;
        },
        // Disabled only while it has nothing in it; read or not, a tab with items opens.
        tab = ({ id, label }: Tab<T>) => html`
            <button
                class='button --surface button--group notification-tooltip-tab'
                type='button'
                ${{
                    'aria-selected': () => String(local.tab === id),
                    class: [() => local.tab === id && '--active', () => count(id) === 0 && '--disabled'],
                    disabled: () => count(id) === 0,
                    // A tab opens at its newest item, wherever the last one was scrolled to.
                    onclick: () => {
                        if (local.tab === id) {
                            return;
                        }

                        local.tab = id;
                        slot?.flush();
                        slot?.scrollTo(0);

                        // The slot stops at its first row; the list's own padding is above that.
                        if (scroller) {
                            scroller.scrollTop = 0;
                        }
                    },
                    role: 'tab'
                }}
            >
                <span class='notification-tooltip-tab-label'>${label}</span>
                ${() => {
                    let n = count(id);

                    return n > 0 && html`<span class='notification-tooltip-tab-count'>${n}</span>`;
                }}
            </button>
        `;

    // Clicks inside would otherwise reach the tooltip's own toggle; the content's no-op stops them there.
    return tooltip.onclick(
        {
            axis: 'y',
            backdrop: true,
            toggle: true,
            ...attributes,
            class: ['notification-tooltip', ...[attributes.class ?? []].flat()],
            content: () => {
                let list = new ReactiveArray<T>();

                // Its first run fills the list before the slot exists, so the first rows don't read as arriving.
                effect(() => {
                    let next = shown();

                    untrack(() => reconcile(list, next));
                });
                slot = html.virtual(list, row);

                return html`
                    <div class='tooltip-content --surface notification-tooltip-content' ${{ onclick: () => {} }}>
                        <div class='--surface notification-tooltip-body'>
                            <div class='notification-tooltip-head'>
                                <span class='notification-tooltip-title'>${title}</span>
                                ${tabs.length > 0 && group(
                                    { [group.highlight]: { surface: true }, class: 'group--surface --surface notification-tooltip-tabs', role: 'tablist' },
                                    tabs.map(tab)
                                )}
                            </div>
                            <div class='group group--list notification-tooltip-list' ${scrollbar()} ${observed}>
                                ${slot.fragment}
                            </div>
                            ${() => count(local.tab) === 0 && html`<p class='notification-tooltip-empty'>${empty}</p>`}
                        </div>
                        <div class='notification-tooltip-foot'>
                            <button
                                class='button notification-tooltip-read'
                                type='button'
                                ${{
                                    class: () => count(local.tab, true) === 0 && '--disabled',
                                    disabled: () => count(local.tab, true) === 0,
                                    onclick: () => onread(local.tab)
                                }}
                            >
                                ${read}
                            </button>
                        </div>
                    </div>
                `;
            },
            state
        },
        trigger
    );
};

export type { Options, Tab };
