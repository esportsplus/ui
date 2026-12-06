import { highlight } from '@esportsplus/ui/components';
import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import type { Entry } from 'docs/types';
import 'docs/examples/highlight/scss/index.scss';


let labels = ['Overview', 'Matches', 'Teams', 'Players', 'Settings'],
    radii = ['var(--border-radius-300)', '999px', '0px', 'var(--border-radius-500)', '999px', 'var(--border-radius-300)'],
    row = '--gap-horizontal: var(--size-200); --gap-vertical: var(--size-200);';


function tabs(border: 'bottom' | 'left', fill: boolean) {
    let state = reactive({ active: 0 });

    return html`
        <div
            aria-orientation='${border === 'left' ? 'vertical' : 'horizontal'}'
            class='highlight-demo-tabs --highlight-rail --highlight-rail-${border} ${border === 'left' && 'highlight-demo-tabs--vertical'}'
            role='tablist'
        >
            ${highlight({ border, class: 'highlight-demo-highlight highlight--rail', fill })}
            ${labels.map((label, index) => html`
                <button
                    class='highlight-demo-tab ${() => state.active === index && '--active'}'
                    onclick='${() => state.active = index}'
                    role='tab'
                    type='button'
                    ${{ 'aria-selected': () => String(state.active === index) }}
                >
                    ${label}
                </button>
            `)}
        </div>
    `;
}


export default {
    name: 'highlight',
    variants: [
        {
            render: () => html`
                <div class='highlight-demo-row' style='${row}'>
                    ${highlight()}
                    ${labels.map((label) => html`
                        <button class='button --surface' type='button'>${label}</button>
                    `)}
                </div>
            `,
            title: 'horizontal button group'
        },
        {
            render: () => html`
                <div class='highlight-demo-column' style='--gap-vertical: var(--size-200); width: 240px;'>
                    ${highlight()}
                    ${labels.map((label) => html`
                        <div
                            class='link'
                            style='--padding-horizontal: var(--size-400); border-radius: var(--border-radius-300);'
                            tabindex='0'
                        >
                            ${label}
                        </div>
                    `)}
                </div>
            `,
            title: 'vertical link list'
        },
        {
            render: () => {
                let state = reactive({ active: 0 });

                return html`
                    <div class='highlight-demo-row' style='${row}'>
                        ${highlight()}
                        ${labels.map((label, index) => html`
                            <button
                                class='button --surface ${() => state.active === index && '--active'}'
                                onclick='${() => state.active = index}'
                                style='border-radius: 999px;'
                                type='button'
                            >
                                ${label}
                            </button>
                        `)}
                    </div>
                `;
            },
            title: 'rests on --active'
        },
        {
            render: () => tabs('bottom', true),
            title: 'tabs · background + border'
        },
        {
            render: () => tabs('bottom', false),
            title: 'tabs · border only'
        },
        {
            render: () => tabs('left', true),
            title: 'vertical tabs · background + border'
        },
        {
            render: () => html`
                <div style='display: grid; gap: var(--size-200); grid-template-columns: repeat(3, 96px);'>
                    ${highlight()}
                    ${radii.map((radius, index) => html`
                        <button
                            class='button --surface'
                            style='border-radius: ${radius}; height: 64px;'
                            type='button'
                        >
                            ${index + 1}
                        </button>
                    `)}
                </div>
            `,
            title: 'wrapping grid · per-item radius'
        }
    ]
} satisfies Entry;
