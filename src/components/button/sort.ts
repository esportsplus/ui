import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import chevron from '@esportsplus/ui/svg/chevron.svg';
import icon from '~/components/icon';


type A = Attributes & {
    // The way the list runs by this button's key, or null while it runs by another or its own order.
    direction: () => 'asc' | 'desc' | null;
};


// A column's label beside the chevron turned up over the chevron turned down; the one pointing the way the list runs
// lights up.
export default component(
    ({ direction, ...attributes }: A, content: Renderable<unknown>) => html`
        <button
            class='button button--sort'
            type='button'
            ${attributes}
            ${{ class: [() => direction() !== null && '--active', () => direction() !== null && `button--sort-${direction()}`] }}
        >
            ${content}
            <span aria-hidden='true' class='button-sort'>
                ${icon({ class: 'button-sort-caret button-sort-caret--up icon--up' }, chevron)}
                ${icon({ class: 'button-sort-caret button-sort-caret--down icon--down' }, chevron)}
            </span>
        </button>
    `
);
