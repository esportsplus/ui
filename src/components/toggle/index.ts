import { html, type Attributes } from '@esportsplus/template';
import '~/components/button/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


type A<T> = Attributes & {
    onclick?: never;
    // The two it switches between, in the order shown.
    options: [Option<T>, Option<T>];
    // Called with the other option's value on a click. Not 'onchange', which the element's own event already types.
    set: (value: T) => void;
    value: () => T;
};

type Option<T> = {
    label: string;
    value: T;
};


// A button showing both of its options with a separator between: the chosen one is lit, and a click takes the other.
// Its accessible name says which is chosen and which a click switches to, so the labels themselves are hidden.
export default <const T>({ 'aria-label': label, options, set, value, ...attributes }: A<T>) => {
    let chosen = () => value() === options[0].value ? 0 : 1;

    return html`
        <button
            class='button --surface toggle'
            type='button'
            ${attributes}
            ${{
                'aria-label': label ?? (() => `${options[chosen()].label}, switch to ${options[1 - chosen()].label}`),
                onclick: () => set(options[1 - chosen()].value)
            }}
        >
            ${options.map((option) => html`
                <span aria-hidden='true' class='toggle-label ${() => value() === option.value && '--active'}'>${option.label}</span>
            `)}
        </button>
    `;
};
