import { flush, reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';


let box = '--padding-horizontal: var(--size-500); --padding-vertical: var(--size-500); --border-radius: var(--border-radius-400); --width: 200px;',
    layers = [
        'Short',
        'A longer layer that wraps onto a few lines, so the card grows taller as well as wider.',
        'A medium length layer'
    ];


function morph() {
    let shell: HTMLElement | undefined,
        rendered: HTMLElement[] = [],
        state = reactive({ active: 0 });

    function select(index: number) {
        let layer = rendered[index];

        state.active = index;
        flush();

        if (!shell || !layer) {
            return;
        }

        shell.style.setProperty('--morph-height', `${layer.offsetHeight}px`);
        shell.style.setProperty('--morph-width', `${layer.offsetWidth}px`);
    }

    return html`
        <div style='align-items: flex-start; display: flex; flex-direction: column; gap: var(--size-400); height: 200px;'>
            <div style='display: flex; gap: var(--size-200);'>
                ${layers.map((_, index) => html`
                    <button class='button --surface' onclick='${() => select(index)}' type='button'>Layer ${index + 1}</button>
                `)}
            </div>
            <div
                class='card --surface card--morph'
                style='--padding-horizontal: var(--size-500); --padding-vertical: var(--size-500); --border-radius: var(--border-radius-400);'
                ${{
                    onconnect: (element: HTMLElement) => {
                        shell = element;
                        select(state.active);
                    }
                }}
            >
                <div class='card-morph-viewport --frame-container' style='${() => `--i: ${state.active}`}'>
                    ${layers.map((text, index) => html`
                        <div
                            class='card-morph-layer frame frame--swap ${() => state.active === index && '--active'}'
                            inert='${() => state.active !== index}'
                            style='--n: ${index}'
                            ${{
                                onconnect: (element: HTMLElement) => {
                                    rendered[index] = element;
                                }
                            }}
                        >
                            <div class='preview-text' style='max-width: 240px;'>${text}</div>
                        </div>
                    `)}
                </div>
            </div>
        </div>
    `;
}


export default {
    name: 'card',
    variants: [
        {
            render: () => html`
                <div class='card --surface' style='${box}'>
                    <div class='preview-text'>Card with shadow</div>
                </div>
            `,
            title: 'default'
        },
        {
            render: () => html`
                <div class='card --surface card--border card--surface' style='${box}'>
                    <div class='preview-text'>Card with a surface border</div>
                </div>
            `,
            title: 'card--border'
        },
        {
            render: () => html`
                <div class='card --surface card--border card--surface' style='--border-radius: var(--border-radius-400); --padding-horizontal: 0px; --padding-vertical: 0px; --width: 280px;'>
                    <div class='card-header --surface' style='--border-radius: calc(var(--border-radius-400) - var(--border-width-400));'>
                        <div class='preview-text'>Header</div>
                    </div>
                    <div class='preview-text' style='padding: var(--size-500);'>Card with a header strip</div>
                </div>
            `,
            title: 'card-header'
        },
        {
            render: morph,
            title: 'card--morph'
        }
    ]
};
