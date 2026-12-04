import { component, html, type Attributes } from '@esportsplus/template';
import icon from '~/components/icon';
import caret from '@esportsplus/ui/svg/caret.svg';
import './scss/index.scss';


type A = Attributes & {
    // Digits after the point.
    decimals?: number;
    // A percentage: a caret shows its direction, so the figure drops its sign.
    value: () => number;
};


export default component(({ decimals = 2, value, ...attributes }: A) => html`
    <span class='change' ${attributes} ${{ class: () => value() >= 0 ? 'change--up' : 'change--down' }}>
        ${icon({ 'aria-hidden': 'true', class: 'change-icon' }, caret)}
        <span class='change-text'>${() => `${Math.abs(value()).toFixed(decimals)}%`}</span>
    </span>
`);
