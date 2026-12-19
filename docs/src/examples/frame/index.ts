import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import type { Entry } from 'docs/types';
import 'docs/examples/frame/scss/index.scss';


let instance = 0,
    options: { mode: 'instant' | 'scroll' | 'slide' | 'swap'; axis?: string; title: string }[] = [
        { mode: 'instant', title: 'Default · Instant' },
        { mode: 'slide', title: 'frame--slide · Horizontal' },
        { mode: 'slide', axis: '--y: 1', title: 'frame--slide · Vertical, --y: 1 on each frame' },
        { mode: 'scroll', title: 'frame--scroll · Vertical' },
        { mode: 'scroll', axis: '--x: 1', title: 'frame--scroll · Horizontal, --x: 1 on each frame' },
        { mode: 'swap', title: 'frame--swap · Crossfade in place' },
        { mode: 'swap', axis: '--y: 1', title: 'frame--swap · Crossfade, drifting vertically, --y: 1 on each frame' }
    ];


function demo(option: typeof options[number]) {
    let id = `frame-demo-${++instance}`,
        state = reactive({ active: 0 }),
        labels = ['Tab 1', 'Tab 2', 'Tab 3'];

    return html`
        <section aria-label='${option.title}' style='display: grid; gap: var(--size-400); grid-template-columns: minmax(0, 1fr); width: 100%;'>
            <div role='tablist' aria-label='${option.title}' style='display: flex; gap: var(--size-300);'>
                ${labels.map((label, index) => html`
                    <div
                        class='button --surface ${() => state.active === index && '--active'}'
                        id='${id}-tab-${index}'
                        role='tab'
                        aria-controls='${id}-panel-${index}'
                        aria-selected='${() => String(state.active === index)}'
                        onclick='${() => state.active = index}'
                    >
                        ${label}
                    </div>
                `)}
            </div>
            <div class='${option.mode !== 'instant' && '--frame-container'}' style='${() => `--i: ${state.active}; overflow: hidden;`}'>
                ${labels.map((_, index) => html`
                    <div
                        class='frame ${option.mode !== 'instant' && `frame--${option.mode}`} ${() => state.active === index && '--active'}'
                        id='${id}-panel-${index}'
                        role='tabpanel'
                        style='--n: ${index}; ${option.axis ?? ''}'
                        aria-labelledby='${id}-tab-${index}'
                        aria-hidden='${() => String(state.active !== index)}'
                        inert='${() => state.active !== index}'
                        tabindex='${() => state.active === index ? 0 : -1}'
                    >
                        <div class='frame-demo-panel --surface' style='display: grid; place-items: center; width: 100%; height: 160px;'>
                            content ${index + 1}
                        </div>
                    </div>
                `)}
            </div>
        </section>
    `;
}

export default {
    name: 'frame',
    variants: options.map(option => ({
        render: () => demo(option),
        title: option.title
    }))
} satisfies Entry;
