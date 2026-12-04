import { reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes } from '@esportsplus/template';
import './scss/index.scss';


type A = Attributes & {
    state?: { active: boolean };
};


// The dim a modal overlay draws as its '::backdrop', as an element for surfaces that aren't dialogs: toasters and
// tooltips. Both read the same variables, so every backdrop is the same opaque black, or with '--glass' the same glass.
// It covers the page only while 'state.active' holds; what a click on it does is the caller's.
export default component(({ state = reactive({ active: false }), ...attributes }: A) => html`
    <div
        aria-hidden='true'
        class='overlay-backdrop'
        ${attributes}
        ${{ class: () => state.active && '--active' }}
    ></div>
`);
