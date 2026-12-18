import { reactive } from '@esportsplus/reactivity';
import { toggle } from '@esportsplus/ui/components';
import { html } from '@esportsplus/template';


let state = reactive({ mode: 'price' as 'mcap' | 'price', unit: 'usd' as 'sol' | 'usd' });


export default {
    name: 'toggle',
    variants: [
        {
            render: () => html`
                <div style='align-items: center; display: flex; gap: var(--size-500);'>
                    ${toggle({
                        options: [{ label: 'Price', value: 'price' }, { label: 'MCap', value: 'mcap' }],
                        set: (mode) => {
                            state.mode = mode;
                        },
                        value: () => state.mode
                    })}
                    <span>${() => state.mode === 'price' ? 'Showing the price' : 'Showing the market cap'}</span>
                </div>
            `,
            title: 'default'
        },
        {
            render: () => toggle({
                'aria-label': () => state.unit === 'sol' ? 'In SOL, switch to USD' : 'In USD, switch to SOL',
                class: 'button--surface',
                options: [{ label: 'SOL', value: 'sol' }, { label: 'USD', value: 'usd' }],
                set: (unit) => {
                    state.unit = unit;
                },
                style: '--separator: "·";',
                value: () => state.unit
            }),
            title: 'filled · own separator and label'
        }
    ]
};
