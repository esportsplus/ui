import { onCleanup, reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import group from '~/components/group';
import { glass, legend } from './parts';


type A = Attributes & {
    // Shortcut legends shown at the end, written like 'button.kbd' keys; 'Mod' is ⌘ on Apple platforms and Ctrl
    // elsewhere. Only shown: the host binds the shortcut itself.
    kbd?: string[];
    label?: string;
};


// The classes that hold a button down on their own; a tactile one sinks for them as it does while ':active'.
const HELD = ['--active', '--pressed'];


// A button dressed as 'search.input', for opening a search that lives elsewhere: the label sits where the field's
// placeholder would, and the magnifier and keycaps float over it the same way, so presses land on the button.
export default component(
    function({ kbd = [], label = 'Search', ...attributes }: A, content?: Renderable<unknown>) {
        // A tactile button held by a class sinks the group with it. The group mirrors the hold rather than reading it
        // through ':has()', which, naming a state class every component toggles, would restyle the ancestors of every
        // element that toggles it.
        let local = reactive({ sunk: false });

        return group({ class: ['search', () => local.sunk && 'search--sunk'] }, html`
            ${glass()}
            <button
                class='button --surface search-button'
                type='button'
                ${attributes}
                ${{
                    onconnect: (element: HTMLElement) => {
                        let read = () => {
                                let list = element.classList;

                                local.sunk = list.contains('button--tactile') && HELD.some((name) => list.contains(name));
                            },
                            watch = new MutationObserver(read);

                        read();
                        watch.observe(element, { attributeFilter: ['class'] });
                        onCleanup(() => watch.disconnect());
                    }
                }}
            >
                ${label}
            </button>
            ${legend(kbd, content)}
        `);
    }
);
