import { owner, root } from '@esportsplus/reactivity';
import type { Renderable } from '@esportsplus/template';


const UNSET = Symbol();


// Content in place, with no element of its own, that renders again only when 'key' returns something new, so bindings
// inside it that read other values update in place instead of rebuilding it and everything mounted within. The slot
// reruns with every change 'key' reads; handing back the content already shown leaves the DOM alone.
const subtree = (key: () => unknown, content: () => Renderable<unknown>) => {
    let last: unknown = UNSET,
        // What builds the subtree owns each content root, which goes with it, and keeps the slots inside the content
        // nested under the slots around it. The slot's own run must not: its next run, for an unchanged key, would
        // dispose the bindings of content it keeps in place.
        parent = owner(),
        release: VoidFunction | undefined,
        shown: Renderable<unknown>;

    return () => {
        let next = key();

        if (last !== UNSET && Object.is(next, last)) {
            return shown;
        }

        last = next;
        release?.();

        return shown = root((dispose) => {
            release = dispose;

            return content();
        }, parent);
    };
};


export default subtree;
