import { component, html, type Attributes } from '@esportsplus/template';
import icon from '~/components/icon';
import help from '@esportsplus/ui/svg/help.svg';
import onhover from './onhover';
import surface from './shared';


type A = Omit<Parameters<typeof onhover>[0], 'content'> & {
    text: string;
};

type Term = Attributes & {
    text: string;
};


// A label underlined to say it explains itself: hovering or focusing it shows 'text'.
const hint = component(({ text, ...attributes }: A, label) => onhover(
    {
        ...attributes,
        class: ['tooltip--hint', attributes.class ?? []].flat() as Attributes['class'],
        content: () => html`<span class='tooltip-message --surface'>${text}</span>`,
        tabindex: '0'
    },
    label
));

// The one tooltip every hint in a container opens, gliding between them, above or below its trigger. Its 'delegate()'
// finds each 'term()' by default. Hints of a sentence or two take 'class: "tooltip-shared--wrap"'.
const shared = (options: Parameters<typeof surface>[0] = {}) => {
    let tip = surface({ axis: 'y', swap: false, ...options });

    return {
        ...tip,
        delegate: (options: Parameters<typeof tip.delegate>[0] = {}) => tip.delegate({ selector: '.tooltip--hint', ...options })
    };
};

// A label with a help icon after it in place of the underline, the two a single trigger. It carries 'text' as its
// 'data-tooltip', for the shared hint of whatever holds it; the icon takes the keyboard's focus and names the hint.
const term = component(({ text, ...attributes }: Term, label) => html`
    <span class='tooltip--hint' data-tooltip='${text}' ${attributes}>
        ${label}
        ${icon({ 'aria-label': text, class: 'tooltip-hint-icon', role: 'img', tabindex: '0' }, help)}
    </span>
`);


export default Object.assign(hint, { shared, term });
