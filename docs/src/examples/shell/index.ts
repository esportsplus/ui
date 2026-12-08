import { effect, reactive, untrack } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import { icon, nav, shell } from '@esportsplus/ui/components';
import type { Catalog, Node, Placement, Surface } from '@esportsplus/ui/components/shell';
import type { Entry } from 'docs/types';
import arrow from '@esportsplus/ui/svg/arrow.svg';
import chevron from '@esportsplus/ui/svg/chevron.svg';
import file from '@esportsplus/ui/svg/file-text.svg';
import gear from '@esportsplus/ui/svg/gear.svg';
import inbox from '@esportsplus/ui/svg/inbox.svg';
import pencil from '@esportsplus/ui/svg/pencil.svg';
import 'docs/examples/shell/scss/index.scss';


// Each surface keeps its own state, so a count or a draft survives dragging its tab anywhere in the layout.
const catalog: Catalog = {
    counter: {
        description: 'A count that survives every move.',
        icon: gear,
        multiple: true,
        render: (surface) => {
            let state = reactive({ count: 0 });

            return html`
                <div class='shell-demo-surface'>
                    <span class='shell-demo-count'>${() => state.count}</span>
                    <button class='button --surface button--tactile' type='button' onclick='${() => state.count++}'>Increment ${surface.id}</button>
                </div>
            `;
        },
        shortcut: 'C',
        title: (surface) => surface.id ? `Counter ${surface.id.split('-')[1] ?? ''}`.trim() : 'Counter'
    },
    inbox: {
        description: 'A list to scroll through.',
        icon: inbox,
        render: () => html`
            <ul class='shell-demo-list'>
                ${Array.from({ length: 24 }, (_, i) => html`<li>Message ${i + 1}</li>`)}
            </ul>
        `,
        shortcut: 'I',
        title: 'Inbox'
    },
    notes: {
        description: 'A draft that keeps what you typed.',
        icon: pencil,
        render: () => html`<textarea aria-label='Notes' class='shell-demo-notes' placeholder='Type here, then drag this tab…'></textarea>`,
        shortcut: 'N',
        title: 'Notes'
    },
    readme: {
        description: 'Static text.',
        icon: file,
        render: () => html`
            <div class='shell-demo-surface shell-demo-surface--text'>
                <p>Drag a tab along the strip to reorder it, into another group to move it, onto a group's half to split
                it, or onto the strip along the left, right or bottom edge to dock it there. Drag a separator to resize,
                double-click a header to maximize. Hold Ctrl (⌘ on a Mac) and click groups, then let go, to focus on
                them. Sidebars open from their corner toggle, or by clicking or dragging their edge, and these two resize
                from their inner border.</p>
            </div>
        `,
        shortcut: 'R',
        title: 'Readme'
    }
};

// At or below this width (px) the demos' sidebars overlay the layout and the mobile tree shows; above it, they shrink
// the main area beside them. The demos' frames are narrower than an app's, so they turn mobile only at a phone's width.
const NARROW = 480;


function demo(root: Node | null = null, icons = false) {
    return html`
        <div class='shell-demo'>
            ${shell({ catalog, icons, state: responsive(shell.state({ root })) })}
        </div>
    `;
}

function docked(id: string, placement: Placement, surfaces: Surface[]) {
    return { active: surfaces[0].id, id, kind: 'group' as const, placement, surfaces };
}

// A left sidebar of frames: a menu of the app's own, whose last link slides over to the dock's tabbed groups. While
// the dock shows in the open sidebar, the bar's brand turns into a way back to the menu.
function frames() {
    let counters = 1,
        state = responsive(shell.state({
            frame: { left: 'menu' },
            root: {
                children: [
                    docked('group-1', 'left', [{ id: 'inbox', kind: 'inbox' }, { id: 'counter-1', kind: 'counter' }]),
                    { active: 'readme', id: 'group-2', kind: 'group', surfaces: [{ id: 'readme', kind: 'readme' }, { id: 'notes', kind: 'notes' }] }
                ],
                direction: 'row',
                id: 'split-1',
                kind: 'split',
                sizes: [0.25, 0.75]
            }
        })),
        back = () => state.layout.left.open && state.layout.left.frame === 'dock';

    function link(label: string, run: VoidFunction) {
        return {
            href: '#',
            label,
            onclick: run
        };
    }

    return html`
        <div class='shell-demo shell-demo--frames'>
            <div class='shell-demo-bar'>
                <button
                    class='button --surface shell-demo-back'
                    type='button'
                    ${{
                        'aria-label': () => back() ? 'Back to the menu' : 'Acme',
                        class: () => back() && '--active',
                        disabled: () => !back(),
                        onclick: () => state.frame('left', 'menu')
                    }}
                >
                    ${icon({ 'aria-hidden': 'true', class: 'shell-demo-back-icon' }, arrow)}
                    <span class='shell-demo-back-brand'>Acme</span>
                </button>
            </div>
            ${shell({
                catalog,
                sidebars: {
                    left: {
                        frames: [
                            {
                                key: 'menu',
                                render: () => html`
                                    <div
                                        class='shell-demo-menu'
                                        ${{
                                            // The docs router would follow the placeholder links; direct, so it runs before the router's document listener.
                                            onconnect: (element: HTMLElement, on) => {
                                                on(element, 'click', (e) => e.preventDefault(), { direct: true });
                                            }
                                        }}
                                    >
                                        ${nav.tree({
                                            sections: [{
                                                groups: [{
                                                    links: [
                                                        link('New counter', () => state.open({ id: `counter-${++counters}`, kind: 'counter' })),
                                                        link('Readme', () => state.open({ id: 'readme', kind: 'readme' })),
                                                        {
                                                            ...link('Workspace', () => state.frame('left', 'dock')),
                                                            content: html`
                                                                Workspace
                                                                ${icon({ 'aria-hidden': 'true', class: 'shell-demo-menu-caret' }, chevron)}
                                                            `
                                                        }
                                                    ]
                                                }],
                                                label: 'Menu'
                                            }]
                                        })}
                                    </div>
                                `
                            },
                            'dock'
                        ],
                        label: 'Menu',
                        resizable: true
                    }
                },
                state
            })}
        </div>
    `;
}

// Rows of counters, each in a group of its own, to pick and zoom to.
function grid(rows: number, columns: number): Node {
    let n = 0;

    return {
        children: Array.from({ length: rows }, (_, row) => ({
            children: Array.from({ length: columns }, () => {
                let id = `counter-${++n}`;

                return { active: id, id: `group-${n}`, kind: 'group' as const, surfaces: [{ id, kind: 'counter' }] };
            }),
            direction: 'row' as const,
            id: `split-${row + 2}`,
            kind: 'split' as const,
            sizes: Array.from({ length: columns }, () => 1 / columns)
        })),
        direction: 'column',
        id: 'split-1',
        kind: 'split',
        sizes: Array.from({ length: rows }, () => 1 / rows)
    };
}

// Each demo picks its sidebars' style and its tree from its own width.
function responsive(state: ReturnType<typeof shell.state>) {
    effect(() => {
        let width = state.width;

        if (width === 0) {
            return;
        }

        let narrow = width <= NARROW,
            style = narrow ? 'overlay' as const : 'shrink' as const;

        untrack(() => {
            state.mode(narrow ? 'mobile' : 'desktop');
            state.style('left', style);
            state.style('right', style);
        });
    });

    return state;
}

// A static navigation on the left, a single surface that stays put, and a tabbed sidebar on the right that peeks
// while the pointer rests on its edge.
function sidebars() {
    return html`
        <div class='shell-demo'>
            ${shell({
                catalog: {
                    ...catalog,
                    navigation: {
                        render: () => html`
                            <nav class='shell-demo-navigation'>
                                ${['Inbox', 'Projects', 'Calendar', 'Settings'].map((item) => html`<a class='shell-demo-navigation-link' href='#'>${item}</a>`)}
                            </nav>
                        `,
                        title: 'Navigation'
                    }
                },
                sidebars: { left: { label: 'Navigation', resizable: true }, right: { hover: true, label: 'Details', resizable: true } },
                state: responsive(shell.state({
                    open: { right: false },
                    root: {
                        children: [
                            docked('group-1', 'left', [{ id: 'navigation', kind: 'navigation', sortable: false }]),
                            {
                                active: 'readme',
                                id: 'group-2',
                                kind: 'group',
                                surfaces: [{ id: 'readme', kind: 'readme' }, { id: 'notes', kind: 'notes' }]
                            },
                            docked('group-3', 'right', [{ id: 'inbox', kind: 'inbox' }, { id: 'counter-1', kind: 'counter' }])
                        ],
                        direction: 'row',
                        id: 'split-1',
                        kind: 'split',
                        sizes: [0.2, 0.6, 0.2]
                    }
                }))
            })}
        </div>
    `;
}


export default {
    name: 'shell',
    variants: [
        {
            render: () => demo({
                children: [
                    {
                        active: 'readme',
                        id: 'group-1',
                        kind: 'group',
                        surfaces: [{ id: 'readme', kind: 'readme' }, { id: 'notes', kind: 'notes' }]
                    },
                    {
                        active: 'counter-1',
                        id: 'group-2',
                        kind: 'group',
                        surfaces: [{ id: 'counter-1', kind: 'counter' }, { id: 'inbox', kind: 'inbox' }]
                    }
                ],
                direction: 'row',
                id: 'split-1',
                kind: 'split',
                sizes: [0.5, 0.5]
            }),
            title: 'workspace'
        },
        {
            render: sidebars,
            title: 'sidebars'
        },
        {
            render: frames,
            title: 'sidebar frames'
        },
        {
            render: () => demo(grid(2, 3)),
            title: 'zoom'
        },
        {
            render: () => demo({
                active: 'readme',
                id: 'group-1',
                kind: 'group',
                surfaces: [
                    { id: 'readme', kind: 'readme' },
                    { id: 'notes', kind: 'notes' },
                    { id: 'counter-1', kind: 'counter' },
                    { id: 'inbox', kind: 'inbox' }
                ]
            }, true),
            title: 'icons'
        },
        {
            render: () => demo(),
            title: 'empty'
        }
    ]
} satisfies Entry;
