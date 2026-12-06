import { reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes } from '@esportsplus/template';
import check from '@esportsplus/ui/svg/check.svg';
import copy from '@esportsplus/ui/svg/copy.svg';
import write from '~/components/clipboard/write';
import icon from '~/components/icon';
import './scss/index.scss';


type A = Attributes & {
    error?: string;
    label?: string;
    onclick?: never;
    ondisconnect?: never;
    success?: string;
    timeout?: number;
    value: string | (() => string);
};


export default component(
    ({ error = 'Copy failed', label = 'Copy', success = 'Copied', timeout = 3000, value, ...attributes }: A) => {
        let request = 0,
            state = reactive({ status: 'idle' as 'error' | 'idle' | 'success' }),
            text = () => state.status === 'success' ? success : state.status === 'error' ? error : label,
            timer: ReturnType<typeof setTimeout> | undefined;

        return html`
            <button
                class='button --surface button--copy'
                type='button'
                ${attributes}
                ${{
                    'aria-label': text,
                    onclick: async (e: MouseEvent) => {
                        e.preventDefault();
                        e.stopPropagation();

                        let current = ++request,
                            copied = await write(typeof value === 'function' ? value() : value);

                        // A second click can land while the first is still writing; only the last one's timer runs.
                        if (current !== request) {
                            return;
                        }

                        clearTimeout(timer);
                        state.status = copied ? 'success' : 'error';
                        timer = setTimeout(() => {
                            state.status = 'idle';
                        }, timeout);
                    },
                    ondisconnect: () => {
                        request++;
                        clearTimeout(timer);
                    },
                    title: text
                }}
            >
                ${() => state.status === 'success'
                    ? icon({ 'aria-hidden': 'true', class: 'button-icon button-icon--check' }, check)
                    : icon({ 'aria-hidden': 'true', class: 'button-icon' }, copy)}
            </button>
        `;
    }
);
