import { reactive } from '@esportsplus/reactivity';
import { change } from '@esportsplus/ui/components';
import { html } from '@esportsplus/template';


let live = reactive({ value: 4.21 });


export default {
    name: 'change',
    variants: [
        {
            render: () => html`
                <div style='align-items: center; display: flex; gap: var(--size-500);'>
                    ${change({ class: 'change--200', value: () => 12.5 })}
                    ${change({ class: 'change--300', value: () => -3.97 })}
                    ${change({ class: 'change--400', value: () => 0 })}
                </div>
            `,
            title: 'sizes · up · down'
        },
        {
            render: () => html`
                <div style='align-items: center; display: flex; gap: var(--size-400);'>
                    ${change({ class: 'change--400', value: () => live.value })}
                    <button class='button --surface' type='button' onclick='${() => {
                        live.value = Math.round((Math.random() * 40 - 20) * 100) / 100;
                    }}'>
                        Randomize
                    </button>
                </div>
            `,
            title: 'live'
        }
    ]
};
