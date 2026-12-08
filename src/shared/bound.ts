import { root } from '@esportsplus/reactivity';
import type { Element as Bound } from '@esportsplus/template';


// What 'bind' makes for an element, made once under 'key' and handed back to everyone who asks again. 'bind' sets the
// element's attributes through the template's own setters, from state it returns, so a class, style or attribute
// written from an event handler joins what the template writes to the element instead of being overwritten by it.
// Bound in its own root: the first caller's scope ending doesn't take the binding from the others.
const bound = <T>(element: Element, key: symbol, bind: (element: Bound) => T): T => {
    let host = element as Element & Record<symbol, T | undefined>;

    return host[key] ??= root(() => bind(element as unknown as Bound));
};


export { bound };
