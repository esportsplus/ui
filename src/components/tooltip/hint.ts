import { component, html, type Attributes } from '@esportsplus/template';
import onhover from './onhover';


type A = Omit<Parameters<typeof onhover>[0], 'content'> & {
    text: string;
};


// A label underlined to say it explains itself: hovering or focusing it shows 'text'.
export default component(({ text, ...attributes }: A, label) => onhover(
    {
        ...attributes,
        class: ['tooltip-hint', attributes.class ?? []].flat() as Attributes['class'],
        content: () => html`<span class='tooltip-content --surface tooltip-hint-content'>${text}</span>`,
        tabindex: '0'
    },
    label
));
