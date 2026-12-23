import response, { type Response } from '@esportsplus/action';
import { html, type Attributes, type Element, type Renderable } from '@esportsplus/template';
import input from './input';


// Nested by each field's dotted path; a path ending in '[]' gathers its values in a list.
type Bucket = { [key: string]: Bucket | FormDataEntryValue | FormDataEntryValue[] };

type Errors = { errors: Response<unknown>['errors'] };


function parse(input: ReturnType<FormData['entries']>) {
    let data: Bucket = {};

    for (let [path, value] of input) {
        let bucket = data,
            segments = path.indexOf('.') !== -1 ? path.split('.') : [path];

        for (let i = 0; i < segments.length - 1; i++) {
            bucket = (bucket[segments[i]] ||= {}) as Bucket;
        }

        let key = segments.at(-1)!;

        if (path.endsWith('[]')) {
            if (typeof value === 'string' && value.trim() === '') {
                continue;
            }

            ((bucket[key.slice(0, -2)] ??= []) as FormDataEntryValue[]).push(value);
        }
        else {
            bucket[key] = value;
        }
    }

    return data;
}


// oxlint-disable-next-line typescript/no-explicit-any -- an action that names no type reads its fields freely
export default <T extends object = Record<string, any>>(
    { action, state, ...attributes }: {
        action: (data: { input: T, response: typeof response }) => (Promise<Errors> | Errors),
        state?: { processing: boolean }
    } & Attributes,
    content: Renderable<unknown>
) => {
    async function submit(form: HTMLFormElement) {
        if (state) {
            state.processing = true;
        }

        // Also once 'action' throws, or the form would stay busy for good.
        try {
            let { errors } = await action({
                input: parse(new FormData(form).entries()) as T,
                response
            });

            for (let i = 0, n = errors.length; i < n; i++) {
                let { message, path } = errors[i],
                    reactive = input.get(form[path!] as Element | undefined);

                if (!reactive) {
                    continue;
                }

                reactive.error = `${message[0].toUpperCase()}${message.substring(1)}`;
            }
        }
        finally {
            if (state) {
                state.processing = false;
            }
        }
    }

    return html`
        <form
            class='form'
            ${attributes}
            ${{
                onclick: function(event) {
                    let trigger = event.target as HTMLButtonElement;

                    if (trigger?.type !== 'submit') {
                        return;
                    }

                    // On initial page load both events will be dispatched without preventDefault
                    event.preventDefault();

                    this.dispatchEvent(
                        new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: trigger })
                    );
                },
                onsubmit: function(this: HTMLFormElement, event: SubmitEvent) {
                    event.preventDefault();
                    void submit(this);
                }
            }}
        >
            ${content}
        </form>
    `;
};
