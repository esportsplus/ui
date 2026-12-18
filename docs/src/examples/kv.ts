import { icon, kv } from '@esportsplus/ui/components';
import { html } from '@esportsplus/template';
import bolt from '@esportsplus/ui/svg/bolt.svg';


const WIDTH = 'width: min(100%, 320px);';


export default {
    name: 'kv',
    variants: [
        {
            render: () => html`
                <div class='kv' style='font-size: var(--font-size-300);'>
                    <span class='kv-row' style='font-size: var(--font-size-500); font-weight: var(--font-weight-600);'>ACME</span>
                    <span class='kv-row'>
                        <span class='kv-row-item'>Acme Token</span>
                        <span class='kv-row-item' style='color: var(--color-green-400); display: flex; gap: 2px;'>
                            ${icon({ 'aria-hidden': 'true' }, bolt)}
                            <span>1h</span>
                        </span>
                    </span>
                </div>
            `,
            title: 'stack · items'
        },
        {
            render: () => html`
                <div style='${WIDTH}'>
                    ${kv.rows([
                        { hint: 'Wallets holding the token', label: 'Holders', value: '469' },
                        { hint: 'Share of supply held by the ten largest wallets', label: 'Top 10', tone: () => 'green', value: '12.85%' },
                        { label: 'Snipers', tone: () => 'red', value: '3.97%' },
                        { label: 'Dex paid', tone: () => 'yellow', value: 'Unpaid' },
                        { label: 'Supply', value: '1B' }
                    ])}
                </div>
            `,
            title: 'rows · drag to reorder'
        }
    ]
};
