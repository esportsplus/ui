import { confirm } from '@esportsplus/ui/components';
import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import type { Entry } from 'docs/types';


export default {
    name: 'confirm',
    variants: [
        {
            render: () => {
                let dialog = confirm(),
                    state = reactive({ last: 'Nothing deleted yet' });

                return html`
                    <div style='align-items: center; display: flex; flex-direction: column; gap: var(--size-400);'>
                        <div style='display: flex; gap: var(--size-300);'>
                            ${['Draft', 'Invoice'].map((name) => html`
                                <button
                                    class='button --surface button--surface'
                                    type='button'
                                    ${{
                                        onclick: () => dialog.ask({
                                            action: 'Delete',
                                            onclick: (go) => {
                                                state.last = `${name} ${go ? 'deleted' : 'kept'}`;
                                            },
                                            text: `This deletes ${name} for good. It can't be undone.`,
                                            title: `Delete ${name}?`
                                        })
                                    }}
                                >
                                    Delete ${name}
                                </button>
                            `)}
                        </div>
                        <span>${() => state.last}</span>
                        ${dialog.render()}
                    </div>
                `;
            },
            title: 'default'
        }
    ]
} satisfies Entry;
