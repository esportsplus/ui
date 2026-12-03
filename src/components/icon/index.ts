import { component, html, type Attributes } from '@esportsplus/template';
import './scss/index.scss';


export default component(
    function(this: { attributes?: Attributes } | void, attributes: Attributes, href: string) {
        return html`
            <svg class='icon' ${this?.attributes} ${attributes}>
                <use href='${href}' />
            </svg>
        `;
    }
);
