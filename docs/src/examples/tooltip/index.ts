import { highlight, tooltip } from '@esportsplus/ui/components';
import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import ava from 'docs/examples/tooltip/ava.svg?url';
import ben from 'docs/examples/tooltip/ben.svg?url';
import cara from 'docs/examples/tooltip/cara.svg?url';
import type { Controller } from '@esportsplus/ui/components/tooltip/menu';
import type { Entry } from 'docs/types';
import 'docs/examples/tooltip/scss/index.scss';


type Profile = {
    avatar: string;
    bio: string;
    followers: number;
    following: number;
    handle: string;
    name: string;
};


// Menu levels; a branch's 'items' drill into a panel of their own.
let nested = [
        { hint: '⌘N', label: 'New file' },
        {
            items: [
                { label: 'Rename' },
                { label: 'Duplicate' },
                {
                    items: [
                        { label: 'Markdown' },
                        { label: 'PDF' },
                        {
                            items: [
                                { label: 'Letter' },
                                { label: 'A4' },
                                { disabled: true, label: 'Tabloid' }
                            ],
                            label: 'Paper size'
                        }
                    ],
                    label: 'Export as'
                }
            ],
            label: 'File actions'
        },
        {
            items: [
                { label: 'Invite members' },
                { items: [{ label: 'Viewer' }, { label: 'Editor' }, { label: 'Owner' }], label: 'Default role' }
            ],
            label: 'Share'
        },
        { disabled: true, label: 'Archive' },
        { danger: true, hint: '⌫', label: 'Delete' }
    ],
    people: Record<'ava' | 'ben' | 'cara', Profile> = {
        ava: {
            avatar: ava,
            bio: 'Design engineer. Writes about springs, gestures and the details nobody notices.',
            followers: 12840,
            following: 312,
            handle: '@ava',
            name: 'Ava Chen'
        },
        ben: {
            avatar: ben,
            bio: 'Builds input systems. Currently teaching trackpads to feel like glass.',
            followers: 4096,
            following: 188,
            handle: '@ben',
            name: 'Ben Ortiz'
        },
        cara: {
            avatar: cara,
            bio: 'Docs and developer experience. If it needs a paragraph, it needs a better API.',
            followers: 2731,
            following: 540,
            handle: '@cara',
            name: 'Cara Nwosu'
        }
    },
    // Each panel of the navigation bar, as its label and links.
    sections: [string, [string, string][]][] = [
        ['Products', [
            ['Hosting', 'Deploy any framework to a global edge network in seconds.'],
            ['SQL Database', 'A fully managed Postgres database that scales with you.'],
            ['CDN', 'Cache and serve assets from hundreds of locations worldwide.'],
            ['Storage', 'Store files and media close to your users.']
        ]],
        ['Solutions', [
            ['Startups', 'Everything you need to ship fast and scale when it matters.'],
            ['AI features', 'Add search, chat and recommendations powered by AI.'],
            ['Enterprise', 'Advanced security, SSO and SLAs for larger organizations.'],
            ['Security', 'Block threats early with built-in WAF and bot protection.'],
            ['Agencies', 'Manage unlimited client projects from a single dashboard.'],
            ['Performance', 'Speed up every page with smart caching and compression.']
        ]],
        ['Resources', [
            ['Documentation', 'Guides, references and examples for every feature.'],
            ['Blog', 'Product news, engineering deep dives and best practices.']
        ]]
    ],
    trigger = 'button tooltip-demo-trigger';


// Rows that claim their own right click, as a file tree's do, open one context menu through its controller. It opens
// where the row reports, and focus returns to that row as it closes.
function files() {
    let actions: Controller | undefined,
        state = reactive({ chosen: '', target: '' });

    return html`
        <div class='tooltip-files-demo'>
            <div aria-label='Files' class='tooltip-files-demo-list' role='group'>
                ${['index.ts', 'package.json', 'README.md'].map((name) => html`
                    <button
                        class='tooltip-files-demo-row'
                        type='button'
                        ${{
                            oncontextmenu: (event: MouseEvent) => {
                                let bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();

                                event.preventDefault();
                                state.target = name;

                                // Opened from the keyboard, there's no pointer to open at; open under the row instead.
                                actions?.open(event.button === 2
                                    ? { x: event.clientX, y: event.clientY }
                                    : { x: bounds.left, y: bounds.bottom });
                            }
                        }}
                    >
                        ${name}
                    </button>
                `)}
            </div>
            <span aria-live='polite' class='tooltip-files-demo-status'>
                ${() => state.chosen || 'Right click a file, or focus one and press Shift+F10'}
            </span>
            ${tooltip.context(
                {
                    controller: (value) => {
                        actions = value;
                    },
                    items: ['Open', 'Rename', 'Copy path', 'Delete'].map((label) => ({
                        danger: label === 'Delete',
                        label,
                        onselect: () => {
                            state.chosen = `${label}: ${state.target}`;
                        }
                    }))
                },
                ''
            )}
        </div>
    `;
}

// The card is rendered afresh on every open; the follow state lives here so it outlasts each render.
function mention(profile: Profile, tip: ReturnType<typeof tooltip.shared>) {
    let state = reactive({ following: false });

    return html`
        <button
            class='tooltip-card-demo-trigger'
            type='button'
            ${tip.bind(() => html`
                <span aria-label='${profile.name}, ${profile.handle}' class='tooltip-card-demo-profile' role='group'>
                    <span class='tooltip-card-demo-top'>
                        <span class='tooltip-card-demo-avatar --surface'>
                            <img alt='' class='tooltip-card-demo-avatar-image' src='${profile.avatar}' />
                        </span>
                        <button
                            aria-label='Follow ${profile.name}'
                            class='tooltip-card-demo-follow --surface ${() => state.following && '--active'}'
                            type='button'
                            ${{
                                'aria-pressed': () => state.following ? 'true' : 'false',
                                onclick: () => {
                                    state.following = !state.following;
                                }
                            }}
                        >
                            <span class='tooltip-card-demo-follow-label'>Follow</span>
                            <span aria-hidden='true' class='tooltip-card-demo-follow-label tooltip-card-demo-follow-label--following'>Following</span>
                        </button>
                    </span>
                    <span class='tooltip-card-demo-name'>${profile.name}</span>
                    <span class='tooltip-card-demo-handle'>${profile.handle}</span>
                    <span class='tooltip-card-demo-bio'>${profile.bio}</span>
                    <span class='tooltip-card-demo-stats'>
                        <span>
                            <strong class='tooltip-card-demo-count'>${() => (profile.followers + (state.following ? 1 : 0)).toLocaleString('en-US')}</strong>
                            followers
                        </span>
                        <span>
                            <strong class='tooltip-card-demo-count'>${profile.following.toLocaleString('en-US')}</strong>
                            following
                        </span>
                    </span>
                </span>
            `)}
        >
            ${profile.handle}
        </button>
    `;
}

// 'dismiss' closes the panel as a link is followed,
// and 'state.index' rests the highlight on the open section.
function navigation() {
    let state = reactive({ active: false, index: -1 }),
        tip = tooltip.shared({ axis: 'y', class: 'tooltip-nav-demo-surface', delay: { close: 150, open: 50 }, dismiss: 'a[href]', interactive: true, state });

    return html`
        <nav
            aria-label='Main'
            class='tooltip-nav-demo'
            ${{
                // The docs router would follow the placeholder links; direct, so the triggers' own clicks don't stop it.
                onconnect: (element: HTMLElement, on) => {
                    on(element, 'click', (e) => e.preventDefault(), { direct: true });
                }
            }}
        >
            ${highlight({ class: 'tooltip-nav-demo-highlight', target: '.tooltip-nav-demo-trigger' })}
            ${sections.map(([label, links], index) => html`
                <button
                    class='tooltip-nav-demo-trigger ${() => state.index === index && '--active'}'
                    type='button'
                    ${tip.bind(() => html`
                        <span class='tooltip-nav-demo-panel'>
                            ${links.map(([title, description]) => html`
                                <a class='tooltip-nav-demo-link' href='#'>
                                    <span class='tooltip-nav-demo-title'>${title}</span>
                                    <span class='tooltip-nav-demo-description'>${description}</span>
                                </a>
                            `)}
                        </span>
                    `)}
                >
                    ${label}
                </button>
            `)}
            <a class='tooltip-nav-demo-trigger' href='#'>Pricing</a>
            ${tip.render()}
        </nav>
    `;
}

function toolbar(axis: 'x' | 'y', buttons: [string, string][], column = false) {
    let tip = tooltip.shared({ axis });

    return html`
        <div
            class='tooltip-toolbar-demo ${column && 'tooltip-toolbar-demo--column'}'
            ${tip.delegate({ edge: true })}
        >
            ${buttons.map(([label, hint]) => html`
                <button class='${trigger}' data-tooltip='${hint}' type='button'>${label}</button>
            `)}
            ${tip.render()}
        </div>
    `;
}


export default {
    name: 'tooltip',
    variants: [
        {
            render: () => tooltip.onhover(
                {
                    class: trigger,
                    content: () => html`
                        <div class='tooltip-message --surface'>
                            Tooltip shown on hover
                        </div>
                    `
                },
                'hover me'
            ),
            title: 'onhover'
        },
        {
            render: () => html`
                <span>
                    Market cap ${tooltip.hint({ text: 'Market cap at its all-time high' }, 'ATH')}
                </span>
            `,
            title: 'hint'
        },
        // Labels with a help icon, sharing one hint that glides between them; '--wrap' keeps its sentences narrow.
        {
            render: () => {
                let tip = tooltip.hint.shared({ class: 'tooltip-shared--wrap' });

                return html`
                    <span style='display: flex; gap: var(--size-500);' ${tip.delegate()}>
                        ${tooltip.hint.term({ text: 'Value pooled against the token, which trades fill from' }, 'Liquidity')}
                        ${tooltip.hint.term({ text: 'How far the price may move against a trade before it fails' }, 'Slippage')}
                    </span>
                    ${tip.render()}
                `;
            },
            title: 'hint.term'
        },
        // Inside a box that clips its overflow, and scrolls: both open in the top layer over its edges, beside the trigger
        // and covering it as '--expand' content does, and stay on their triggers as the box scrolls.
        {
            render: () => html`
                <div style='display: flex; gap: var(--size-400); max-width: 260px; overflow: auto; padding: var(--size-400); border: 1px dashed var(--surface-border-default); border-radius: var(--border-radius-400);'>
                    ${tooltip.onhover(
                        {
                            class: trigger,
                            tabindex: '0',
                            content: () => html`
                                <div class='tooltip-message --surface'>
                                    Over the box around its trigger
                                </div>
                            `
                        },
                        'beside'
                    )}
                    ${tooltip.onhover(
                        {
                            class: trigger,
                            tabindex: '0',
                            content: () => html`
                                <div class='tooltip-content --surface tooltip-content--expand' style='--background: var(--surface-background-default); --width: 240px; color: var(--color-text-500); padding: var(--size-400) var(--size-500); white-space: normal;'>
                                    In the top layer, over the box around its trigger.
                                </div>
                            `
                        },
                        'expand'
                    )}
                    <span style='flex: none; width: 200px;'></span>
                </div>
            `,
            title: 'onhover (clipping box)'
        },
        {
            render: () => tooltip.onclick(
                {
                    class: trigger,
                    content: () => html`
                        <div class='tooltip-message --surface'>
                            Tooltip toggled on click
                        </div>
                    `
                },
                'click me'
            ),
            title: 'onclick'
        },
        {
            render: () => tooltip.onclick(
                {
                    class: trigger,
                    content: () => html`
                        <div class='tooltip-message --surface'>
                            Rendered on the first open, then kept through every close
                        </div>
                    `,
                    persist: true
                },
                'click me'
            ),
            title: 'onclick (persist)'
        },
        {
            render: () => tooltip.onclick(
                {
                    [tooltip.onclick.backdrop]: { class: 'overlay-backdrop--glass' },
                    backdrop: true,
                    class: trigger,
                    content: () => html`
                        <div class='tooltip-message --surface'>
                            The page dims behind it; a click there closes it
                        </div>
                    `
                },
                'click me'
            ),
            title: 'onclick (glass backdrop)'
        },
        {
            render: () => tooltip.menu(
                { items: [{ label: 'Profile' }, { label: 'Settings' }, { label: 'Docs ↗', href: '#' }], [tooltip.menu.trigger]: { class: trigger } },
                'open menu'
            ),
            title: 'menu'
        },
        // Grows out of the trigger over it, toward whichever corner has room.
        {
            render: () => tooltip.menu(
                { expand: true, items: nested, [tooltip.menu.trigger]: { class: trigger } },
                'expand menu'
            ),
            title: 'menu (expand)'
        },
        {
            render: () => tooltip.onclick(
                {
                    class: trigger,
                    content: () => html`
                        <div class='tooltip-content --surface tooltip-content--expand' style='--background: var(--surface-background-default); --width: 240px; color: var(--color-text-500); padding: var(--size-400) var(--size-500); white-space: normal;'>
                            Covers the button and grows out of it, toward whichever corner has room.
                        </div>
                    `
                },
                'click me'
            ),
            title: 'expand (onclick)'
        },
        {
            render: () => tooltip.menu(
                { items: nested, openOn: 'hover', [tooltip.menu.trigger]: { class: trigger } },
                'hover for menu'
            ),
            title: 'menu (onhover)'
        },
        {
            render: () => tooltip.menu(
                { highlight: true, items: nested, [tooltip.menu.trigger]: { class: trigger } },
                'highlight menu'
            ),
            title: 'menu (highlight)'
        },
        // A long menu capped by its panel's '--height', scrolling its rows past six and a half of them.
        {
            render: () => tooltip.menu(
                {
                    items: Array.from({ length: 20 }, (_, i) => ({ label: `Row ${i + 1}` })),
                    [tooltip.menu.panel]: { style: '--height: calc(var(--item-height) * 6.5);' },
                    [tooltip.menu.trigger]: { class: trigger }
                },
                'capped menu'
            ),
            title: 'menu (--height)'
        },
        // Sections fold their rows away in place; checked rows stay open while several are toggled.
        {
            render: () => {
                let shown = reactive({ ids: '1m,5m,1h' }),
                    has = (id: string) => shown.ids.split(',').includes(id),
                    row = (id: string, label: string) => ({
                        checked: () => has(id),
                        label,
                        onselect: () => {
                            shown.ids = has(id) ? shown.ids.split(',').filter((value) => value !== id).join(',') : `${shown.ids},${id}`;
                        }
                    });

                return tooltip.menu(
                    {
                        items: [
                            { items: [row('1s', '1 second'), row('15s', '15 seconds')], label: 'Seconds', section: true },
                            { items: [row('1m', '1 minute'), row('5m', '5 minutes'), row('15m', '15 minutes')], label: 'Minutes', section: true },
                            { collapsed: true, items: [row('1h', '1 hour'), row('4h', '4 hours')], label: 'Hours', section: true }
                        ],
                        [tooltip.menu.trigger]: { class: trigger }
                    },
                    'sections menu'
                );
            },
            title: 'menu (sections)'
        },
        {
            // The region is the only thing it acts on, so it takes focus itself; Shift+F10 opens it from the keyboard.
            render: () => tooltip.context(
                { items: nested, class: 'tooltip-context-demo', style: 'border: 1px dashed currentColor; height: 160px; width: 320px;', tabindex: 0 },
                'right click here'
            ),
            title: 'context'
        },
        {
            render: files,
            title: 'context (programmatic open)'
        },
        ...([
            [true, 'menu (drill down)'],
            [false, 'menu (instant)']
        ] as const).map(([animate, title]) => ({
            render: () => tooltip.menu(
                { animate, items: nested, [tooltip.menu.trigger]: { class: trigger } },
                'open menu'
            ),
            title
        })),
        ...[
            ['tooltip-message--scale', 'scale'],
            ['tooltip-message--scale-spring', 'scale + spring'],
            ['tooltip-message--spring', 'spring']
        ].map(([variant, title]) => ({
            render: () => tooltip.onhover(
                {
                    class: trigger,
                    content: () => html`
                        <div class='tooltip-message --surface ${variant}'>
                            ${title}
                        </div>
                    `
                },
                'hover me'
            ),
            title
        })),
        {
            render: () => tooltip.onhover(
                {
                    class: trigger,
                    content: () => html`
                        <div class='tooltip-message --surface tooltip-message--morph'>Morphs out of the button, then deblurs</div>
                    `
                },
                'hover me'
            ),
            title: 'morph (onhover)'
        },
        // Rich content: a 'tooltip-content' styled as the surface, wrapping instead of the message's single line.
        {
            render: () => tooltip.onclick(
                {
                    class: trigger,
                    content: () => html`
                        <div
                            class='tooltip-content --surface tooltip-content--morph'
                            style='--background: var(--color-primary-400); --width: 280px; color: var(--surface-background-default); padding: var(--size-400) var(--size-500); white-space: normal;'
                        >
                            <div class='tooltip-morph-demo-body' style='--gap-vertical: var(--size-200);'>
                                <strong style='--color: var(--surface-background-default);'>Liquid tooltip</strong>
                                <span>Grows out from behind the button, springs open, and shrinks back on close.</span>
                            </div>
                        </div>
                    `
                },
                'click me'
            ),
            title: 'morph (onclick)'
        },
        {
            render: () => tooltip.onhover(
                {
                    class: trigger,
                    content: () => html`
                        <div class='tooltip-message --surface tooltip-message--morph'>Plain text message, no wrapper</div>
                    `
                },
                'hover me'
            ),
            title: 'morph message (onhover)'
        },
        // Delegate: every '[data-tooltip]' in the container is a trigger. 'edge' lines the tooltip up past the
        // container's edge, and the content slides the way the tooltip travels.
        {
            render: () => toolbar('y', [
                ['B', 'Bold'],
                ['I', 'Italic'],
                ['U', 'Underline'],
                ['Link', 'Insert link'],
                ['Clear', 'Clear all formatting']
            ]),
            title: 'shared.delegate (toolbar, edge, y)'
        },
        {
            render: () => toolbar('x', [
                ['Home', 'Dashboard'],
                ['Inbox', '3 unread messages'],
                ['Teams', 'Teams'],
                ['Settings', 'Account & preferences']
            ], true),
            title: 'shared.delegate (vertical, edge, x)'
        },
        // Anchored on each item, with a template per item; moving diagonally slides the content diagonally.
        {
            render: () => {
                let swatches = [300, 400, 500].flatMap((shade) =>
                        ['black', 'blue', 'green', 'purple', 'red', 'yellow'].map((color) => `${color}-${shade}`)
                    ),
                    tip = tooltip.shared({ axis: 'y' });

                return html`
                    <div
                        style='display: grid; gap: var(--size-200); grid-template-columns: repeat(6, 28px);'
                        ${tip.delegate({
                            content: (swatch) => html`--color-<strong>${swatch.dataset.swatch}</strong>`,
                            selector: '[data-swatch]'
                        })}
                    >
                        ${swatches.map((swatch) => html`
                            <div
                                aria-label='${swatch}'
                                data-swatch='${swatch}'
                                style='aspect-ratio: 1; background: var(--color-${swatch}); border-radius: var(--border-radius-300);'
                                tabindex='0'
                            ></div>
                        `)}
                        ${tip.render()}
                    </div>
                `;
            },
            title: 'shared.delegate (grid, template)'
        },
        // Shared: one tooltip for any triggers bound to it, wherever they sit; it renders where 'render()' is placed.
        {
            render: () => {
                let tip = tooltip.shared({ delay: { open: 300 } });

                return html`
                    <div class='tooltip-shared-demo'>
                        ${[
                            ['Copy', 'Copy the link'],
                            ['Duplicate', 'Make a copy of this draft'],
                            ['Share', 'Share with your team'],
                            ['Archive', 'Hide it from the list'],
                            ['Delete', 'Delete for everyone']
                        ].map(([label, hint]) => html`
                            <button class='${trigger}' type='button' ${tip.bind(hint)}>${label}</button>
                        `)}
                        ${tip.render()}
                    </div>
                `;
            },
            title: 'shared (labels, open delay)'
        },
        {
            render: () => {
                let tip = tooltip.shared({ axis: 'y', class: 'tooltip-card-demo-card', delay: { close: 150, open: 500 }, interactive: true });

                return html`
                    <div>
                        <p class='tooltip-card-demo'>
                            Last week ${mention(people.ava, tip)} shipped the new motion guidelines,
                            ${mention(people.ben, tip)} rebuilt the gesture system on top of them, and
                            ${mention(people.cara, tip)} is already writing the docs.
                            <span class='tooltip-card-demo-hint'>Hover a name to meet them.</span>
                        </p>
                        ${tip.render()}
                    </div>
                `;
            },
            title: 'shared (interactive cards, open + close delay)'
        },
        {
            render: () => navigation(),
            title: 'shared (navigation: dismiss, state.index)'
        },
        // Spotlight: a press anywhere on a row opens its tooltip, the page dimmed around the row.
        {
            render: () => {
                let spot = tooltip.spotlight<string>({ clip: '[data-rows]', trigger: '[data-open]' });

                return html`
                    <div class='group group--list' data-rows style='height: 160px; overflow: auto; width: 280px;'>
                        ${Object.values(people).map(({ bio, name }) => {
                            let row = spot.row(name);

                            return html`
                                <div class='button --surface group-item' style='flex-shrink: 0; justify-content: space-between;' ${row.attributes}>
                                    ${name}
                                    ${tooltip.onclick(
                                        {
                                            [tooltip.onclick.backdrop]: spot.backdrop,
                                            axis: 'y',
                                            backdrop: true,
                                            content: () => html`<div class='tooltip-content' style='--width: 240px; padding: var(--size-400);' ${{ onclick: (e: MouseEvent) => e.stopPropagation() }}>${bio}</div>`,
                                            manual: true,
                                            state: row.state
                                        },
                                        html`<button aria-label='About ${name}' class='button' data-open type='button'>⌄</button>`
                                    )}
                                </div>
                            `;
                        })}
                    </div>
                `;
            },
            title: 'spotlight (rows)'
        }
    ]
} satisfies Entry;
