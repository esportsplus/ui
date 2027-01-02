import { button, group, icon } from '@esportsplus/ui/components';
import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import toast from 'docs/components/toaster';
import check from '@esportsplus/ui/svg/check.svg';
import code from '@esportsplus/ui/svg/code.svg';
import eye from '@esportsplus/ui/svg/eye.svg';
import page from '@esportsplus/ui/svg/document.svg';
import 'docs/examples/button/scss/index.scss';


let modifiers = [
        ['black', 'Black'],
        ['primary', 'Primary'],
        ['surface', 'Surface'],
        ['surface-primary', 'Surface primary'],
        ['white', 'White']
    ],
    row = 'display: flex; flex-wrap: wrap; gap: var(--size-400); align-items: center;',
    views = [
        { glyph: eye, label: 'Preview' },
        { glyph: code, label: 'Code' },
        { glyph: page, label: 'Docs' }
    ];


function segmented(glide: boolean, track = false, reveal = false) {
    let state = reactive({ active: 0 });

    return group(
        {
            [group.highlight]: glide ? (track ? { surface: true } : { class: 'highlight--primary' }) : undefined,
            'aria-label': 'View',
            class: [track && 'group--surface --surface', !glide && 'button-demo-group--static'],
            role: 'group'
        },
        views.map(({ glyph, label }, index) => html`
            <button
                class='button --surface button--group ${reveal && 'button--reveal'} ${() => state.active === index && '--active'}'
                onclick='${() => state.active = index}'
                type='button'
                ${{ 'aria-pressed': () => String(state.active === index) }}
            >
                ${icon({ 'aria-hidden': 'true' }, glyph)}
                ${reveal ? html`<span class='button-reveal'><span class='button-reveal-text'>${label}</span></span>` : label}
            </button>
        `)
    );
}

function split(highlight: boolean, border = false) {
    return html`
        <div style='${row}'>
            ${(['primary', 'surface', 'surface-primary'] as const).map((modifier) => button.split(
                {
                    [button.split.action]: { class: [`button--${modifier}`, border && 'button--border'], onclick: () => toast(() => 'Deployed to production.') },
                    [button.split.trigger]: { 'aria-label': 'Choose environment', class: [`button--${modifier}`, border && 'button--border'] },
                    highlight,
                    items: [
                        { label: 'Production', onselect: () => toast(() => 'Production selected.') },
                        { label: 'Staging', onselect: () => toast(() => 'Staging selected.') },
                        { disabled: true, label: 'Preview' }
                    ]
                },
                'Deploy'
            ))}
        </div>
    `;
}

function wait(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}


export default {
    name: 'button',
    variants: [
        {
            render: () => html`
                <div style='${row}'>
                    ${modifiers.map(([modifier, label]) => html`
                        <button class='button --surface button--${modifier}' type='button'>
                            ${label}
                        </button>
                    `)}
                    ${button.kbd({ key: 'meta' })}
                    ${button.kbd({ key: 'k' })}
                </div>
            `,
            title: 'modifiers'
        },
        {
            render: () => html`
                <div style='${row}'>
                    ${modifiers.map(([modifier, label]) => html`
                        <button class='button --surface button--border button--${modifier}' type='button'>
                            ${label}
                        </button>
                    `)}
                </div>
            `,
            title: 'modifiers · border'
        },
        {
            render: () => html`
                <div style='${row}'>
                    ${button.copy({ class: 'button--surface', value: 'pnpm add @esportsplus/ui' })}
                    ${button.copy({ class: 'button--surface', label: 'Copy link', success: 'Link copied', timeout: 800, value: () => location.href })}
                    ${button.copy({ class: 'button--surface', label: 'Copy address', text: true, value: () => location.href })}
                </div>
            `,
            title: 'copy'
        },
        {
            render: () => {
                let follows = 0,
                    state = reactive({ status: 'idle' as 'error' | 'idle' | 'success' });

                // Every other follow fails, so both tones are one click apart.
                return html`
                    <button
                        class='button --surface button--feedback button--primary'
                        onclick='${() => {
                            state.status = state.status !== 'idle' ? 'idle' : follows++ % 2 === 1 ? 'error' : 'success';
                        }}'
                        type='button'
                    >
                        ${button.faces(() => state.status, [
                            { content: 'Follow', key: 'idle' },
                            { content: html`${icon({ 'aria-hidden': 'true', class: 'button-icon button-icon--draw' }, check)}Following`, key: 'success', tone: 'success' },
                            { content: 'Couldn\'t follow', key: 'error', tone: 'error' }
                        ])}
                        <span aria-live='polite' class='button-status' role='status'>
                            ${() => state.status === 'success' ? 'Following' : state.status === 'error' ? 'Couldn\'t follow' : ''}
                        </span>
                    </button>
                `;
            },
            title: 'faces'
        },
        {
            render: () => segmented(true),
            title: 'group'
        },
        {
            render: () => segmented(false),
            title: 'group without highlight'
        },
        {
            render: () => segmented(true, true),
            title: 'group with background'
        },
        {
            render: () => segmented(true, true, true),
            title: 'group · reveal'
        },
        {
            render: () => {
                let saves = 0;

                // Every other save fails, so both endings are one click apart.
                return button.morph.save({ class: 'button--primary --border-radius-curved', onsave: () => wait(1200).then(() => {
                    if (saves++ % 2 === 1) {
                        throw new Error('Docs: save failed');
                    }
                }) });
            },
            title: 'morph.save'
        },
        {
            render: () => {
                let state = reactive({ status: 'idle' as 'error' | 'idle' | 'loading' | 'success' });

                return html`
                    <div style='${row}'>
                        ${button.morph.save({ class: 'button--primary button-demo-morph --border-radius-curved', label: 'Publish', onsave: () => wait(1200), state, successFor: 2400 })}
                        <span style='color: var(--color-text-300); font-size: 14px;'>${() => state.status}</span>
                    </div>
                `;
            },
            title: 'morph.save, observed state'
        },
        {
            render: () => {
                let deploys = 0,
                    state = reactive({ status: 'idle' as 'error' | 'idle' | 'loading' | 'success' }),
                    text = (status: typeof state.status, label: string) => html`
                        <span class='button-morph-text ${() => state.status === status && '--active'}'>${label}</span>
                    `;

                // Every other deploy fails. The text swaps in place and the width never collapses to a circle.
                return button.morph(
                    {
                        announce: { error: 'Deploy failed', loading: 'Deploying', success: 'Deployed' },
                        class: 'button--primary --border-radius-curved',
                        compact: () => false,
                        onaction: () => wait(1200).then(() => {
                            if (deploys++ % 2 === 1) {
                                throw new Error('Docs: deploy failed');
                            }
                        }),
                        state,
                        [button.morph.content]: { 'aria-hidden': 'true' },
                        'aria-label': () => state.status === 'error' ? 'Retry deploy' : 'Deploy'
                    },
                    html`
                        ${text('idle', 'Deploy')}
                        ${text('loading', 'Deploying…')}
                        ${text('success', 'Deployed')}
                        ${text('error', 'Retry deploy')}
                    `
                );
            },
            title: 'morph, custom content'
        },
        {
            render: () => {
                let state = reactive({ processing: false });

                return html`
                    <div style='${row}'>
                        ${modifiers.map(([modifier, label]) => html`
                            <button
                                class='button --surface button--${modifier} ${() => state.processing && 'button--processing'}'
                                onclick='${() => {
                                    state.processing = true;
                                    setTimeout(() => state.processing = false, 1600);
                                }}'
                                type='button'
                                ${{ 'aria-busy': () => String(state.processing) }}
                            >
                                ${label}
                            </button>
                        `)}
                    </div>
                `;
            },
            title: 'processing'
        },
        {
            render: () => {
                let state = reactive({ left: true, right: false });

                return html`
                    <div style='${row}'>
                        ${(['left', 'right'] as const).map((side) => button.sidebar({
                            'aria-label': () => `${state[side] ? 'Hide' : 'Show'} ${side} panel`,
                            class: 'button --surface button--surface',
                            onclick: () => state[side] = !state[side],
                            open: () => state[side],
                            side,
                            style: '--border-radius: 999px; --padding-horizontal: 0; --padding-vertical: 0; height: var(--size-500); width: var(--size-500);'
                        }))}
                    </div>
                `;
            },
            title: 'sidebar'
        },
        {
            render: () => {
                let state = reactive({ direction: 'desc' as 'asc' | 'desc' | null, key: 'volume' });

                return html`
                    <div style='${row}'>
                        ${(['price', 'volume', 'holders'] as const).map((key) => button.sort({
                            'aria-label': () => state.key === key && state.direction ? `Sorted by ${key}, ${state.direction === 'desc' ? 'highest' : 'lowest'} first` : `Sort by ${key}`,
                            direction: () => state.key === key ? state.direction : null,
                            onclick: () => {
                                if (state.key !== key) {
                                    state.direction = 'desc';
                                    state.key = key;
                                }
                                else {
                                    state.direction = state.direction === 'desc' ? 'asc' : state.direction === 'asc' ? null : 'desc';
                                }
                            }
                        }, key[0].toUpperCase() + key.slice(1)))}
                    </div>
                `;
            },
            title: 'sort'
        },
        {
            render: () => {
                let state = reactive({ off: false, on: true });

                return html`
                    <div style='${row}'>
                        ${(['off', 'on'] as const).map((key) => button.bookmark({
                            active: () => state[key],
                            'aria-label': () => state[key] ? 'Remove bookmark' : 'Bookmark',
                            onclick: () => state[key] = !state[key]
                        }))}
                    </div>
                `;
            },
            title: 'bookmark'
        },
        {
            render: () => {
                let state = reactive({ off: false, on: true });

                return html`
                    <div style='${row}'>
                        ${(['off', 'on'] as const).map((key) => button.star({
                            active: () => state[key],
                            'aria-label': () => state[key] ? 'Unstar' : 'Star',
                            onclick: () => state[key] = !state[key]
                        }))}
                    </div>
                `;
            },
            title: 'star'
        },
        {
            render: () => split(true),
            title: 'split with highlight'
        },
        {
            render: () => split(false),
            title: 'split'
        },
        {
            render: () => split(true, true),
            title: 'split · border'
        },
        {
            render: () => html`
                <div style='border: var(--border-width-400) dashed var(--surface-border-default); border-radius: var(--border-radius-400); height: 120px; margin: var(--size-500); position: relative; width: 240px;'>
                    <button class='button --surface button--primary button--top-left' type='button'>New</button>
                    <button class='button --surface button--surface button--top-right' type='button'>3</button>
                </div>
            `,
            title: 'top-left · top-right'
        }
    ]
};
