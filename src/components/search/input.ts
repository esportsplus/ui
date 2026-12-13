import { component, html, type On, type Renderable } from '@esportsplus/template';
import group from '~/components/group';
import input from '~/components/input';
import { glass, legend } from './parts';


type A = NonNullable<Field> & {
    // Shortcut legends shown at the end, written like 'button.kbd' keys; 'Mod' is ⌘ on Apple platforms and Ctrl
    // elsewhere. Only shown: the host binds the shortcut itself.
    kbd?: string[];
    // Holds the field's text, as its 'query': the field shows it and writes what is typed back to it, and Escape clears
    // it while it holds any, taking the key's default so whatever Escape would close stays open until the next press.
    query?: Query;
};

type Field = Parameters<typeof input>[0];

type Query = { query: string };


// A search field: an 'input' with the magnifier at its start and keycaps at its end, floating over it so the whole
// field is one target.
export default component(
    function(this: { attributes?: Field } | void, { kbd = [], query: state, ...attributes }: A, content?: Renderable<unknown>) {
        attributes['aria-label'] ??= 'Search';
        attributes.placeholder ??= 'Search';

        if (state) {
            let host = attributes.onconnect as ((element: HTMLInputElement, on: On) => void) | undefined;

            attributes.value = () => state.query;
            // Bound on the field itself, beside the host's own handlers rather than in place of them: an element keeps
            // one handler per event of the kind a spread binds.
            attributes.onconnect = (element: HTMLInputElement, on: On) => {
                host?.(element, on);
                on(element, 'input', () => {
                    state.query = element.value;
                }, { direct: true });
                on(element, 'keydown', (e: KeyboardEvent) => {
                    if (e.key !== 'Escape' || state.query === '' || e.defaultPrevented) {
                        return;
                    }

                    e.preventDefault();
                    state.query = '';
                }, { direct: true });
            };
        }

        return group({ class: 'search' }, html`
            ${glass()}
            ${input.call(this, {
                autocomplete: 'off',
                enterkeyhint: 'search',
                type: 'search',
                ...attributes,
                class: ['search-input --surface', attributes.class].flat()
            })}
            ${legend(kbd, content)}
        `);
    }
);
export type { Query };
