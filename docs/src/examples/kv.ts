import { icon, kv, tooltip } from '@esportsplus/ui/components';
import { html } from '@esportsplus/template';
import bolt from '@esportsplus/ui/svg/bolt.svg';


const WIDTH = 'width: min(100%, 320px);';


export default {
    name: 'kv',
    variants: [
        {
            render: () => html`
                <div style='display: flex; gap: var(--size-600);'>
                    ${kv({ key: 'Market Cap', [kv.value]: { class: 'kv-value--primary' }, value: '$36.8K' })}
                    ${kv({ class: 'kv--center', key: '24H Vol.', [kv.value]: { class: 'kv-value--primary' }, value: '$231.5K' })}
                    ${kv({ class: 'kv--end', key: 'Change', [kv.value]: { class: 'kv-value--primary kv-value--green' }, value: '+4.22%' })}
                </div>
            `,
            title: 'stack'
        },
        {
            render: () => html`
                <div class='kv'>
                    <span class='kv-key' style='display: flex; gap: var(--size-100);'>
                        <span>Acme Token</span>
                        <span style='color: var(--color-green-400); display: flex; gap: 2px;'>
                            ${icon({ 'aria-hidden': 'true' }, bolt)}
                            <span>1h</span>
                        </span>
                    </span>
                    <span class='kv-value kv-value--primary'>ACME</span>
                </div>
            `,
            title: 'stack · a line of parts'
        },
        {
            render: () => {
                let tip = tooltip.hint.shared();

                return html`
                    <div class='group group--list' style='${WIDTH}' ${tip.delegate()}>
                        ${kv({ class: 'kv--row', hint: 'Wallets holding the token', key: 'Holders', value: '469' })}
                        ${kv({ class: 'kv--row', hint: 'Share of supply held by the ten largest wallets', key: 'Top 10', [kv.value]: { class: 'kv-value--green' }, value: '12.85%' })}
                        ${kv({ class: 'kv--row', key: 'Snipers', [kv.value]: { class: 'kv-value--red' }, value: '3.97%' })}
                        ${kv({ class: 'kv--row', key: 'Dex paid', [kv.value]: { class: 'kv-value--yellow' }, value: 'Unpaid' })}
                        ${kv({ class: 'kv--row', key: 'Supply', [kv.value]: { class: 'kv-value--secondary' }, value: '1B' })}
                    </div>
                    ${tip.render()}
                `;
            },
            title: 'row · in a group list'
        },
        {
            render: () => {
                let tip = tooltip.hint.shared({ class: 'tooltip-shared--wrap' });

                return html`
                    <div class='group group--list' style='width: min(100%, 240px);' ${tip.delegate()}>
                        ${kv({ class: 'kv--row', key: 'Largest wallet holds at most 8.00%', [kv.value]: { class: 'kv-value--primary' }, value: '8.86%' })}
                        ${kv({ class: 'kv--row', hint: 'Share of supply held by the ten largest wallets', key: 'Top 10 wallets hold at most 35.0%', [kv.value]: { class: 'kv-value--primary' }, value: '12.85%' })}
                        ${kv({ class: 'kv--row', key: 'Not renounced', [kv.value]: { class: 'kv-value--primary' }, value: 'No' })}
                    </div>
                    ${tip.render()}
                `;
            },
            title: 'row · a key cut short shows in full on hover'
        }
    ]
};
