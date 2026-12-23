import { component, html, type Attributes } from '@esportsplus/template';
import icon from '~/components/icon';
import help from '@esportsplus/ui/svg/help.svg';
import onhover from './onhover';
import surface from './shared';


type A = Omit<Parameters<typeof onhover>[0], 'content'> & {
    text: string;
};

type Shared = Parameters<typeof surface>[0] & {
    // What the pointer leaves to close the hint: the container holding the labels, so it stays open across the gaps
    // between them, or the label itself.
    leave?: 'container' | 'label';
};

type Term = Attributes & {
    text: string;
};


const CLIPPED = '.tooltip--hint-clipped';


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
// finds each 'term()' by default, and each '.tooltip--hint-clipped': text that trims with an ellipsis, which it shows in
// full only while it is cut short. A hint around such text comes first. Hints of a sentence or two take
// 'class: "tooltip-shared--wrap"'.
const shared = ({ leave = 'container', ...options }: Shared = {}) => {
    let tip = surface({ axis: 'y', swap: false, ...options });

    return {
        ...tip,
        delegate: ({ selector = '.tooltip--hint', ...options }: Parameters<typeof tip.delegate>[0] = {}) => {
            let hints = tip.delegate({ selector, ...options }),
                whole = tip.delegate({ content: (trigger) => trigger.textContent ?? '', edge: options.edge, selector: CLIPPED });

            return {
                ...hints,
                onpointerover: (e: PointerEvent) => {
                    let node = e.target as Element | null,
                        text = node?.closest?.<HTMLElement>(CLIPPED);

                    if (leave === 'label' && !text && !node?.closest?.(selector)) {
                        tip.release();
                    }
                    else if (!text || node?.closest?.(selector)) {
                        (hints.onpointerover as (e: PointerEvent) => void)(e);
                    }
                    else if (text.scrollWidth > text.clientWidth) {
                        (whole.onpointerover as (e: PointerEvent) => void)(e);
                    }
                    // Whole, it has nothing more to say, and the last one's text isn't its own.
                    else {
                        tip.release();
                    }
                }
            };
        }
    };
};

// A label with a help icon after it in place of the underline, the two a single trigger. It carries 'text' as its
// 'data-tooltip', for the shared hint of whatever holds it; the icon takes the keyboard's focus and names the hint.
// Short of room, the label trims with an ellipsis and the icon stays.
const term = component(({ text, ...attributes }: Term, label) => html`
    <span class='tooltip--hint' data-tooltip='${text}' ${attributes}>
        <span class='tooltip-hint-label'>${label}</span>
        ${icon({ 'aria-label': text, class: 'tooltip-hint-icon', role: 'img', tabindex: '0' }, help)}
    </span>
`);


export default Object.assign(hint, { shared, term });
