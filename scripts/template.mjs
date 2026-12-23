import { registerHooks } from 'node:module';


// Vite compiles the library's templates and their runtime needs a DOM, so neither runs here. Tests of what a component
// does with its elements import this before it: 'html' gives back the values written into the template, and the test
// connects its own elements to them and calls their handlers.
const STUB = `data:text/javascript,${encodeURIComponent(`
    export const component = (template) => (attributes = {}) => template(attributes);
    export const html = (_strings, ...values) => values;
    export const setList = () => {};
`)}`;


registerHooks({
    resolve(specifier, context, next) {
        return specifier === '@esportsplus/template' ? { shortCircuit: true, url: STUB } : next(specifier, context);
    }
});
