import { reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes, type Element } from '@esportsplus/template';
import form from '~/components/form';
import { observeSize } from '~/shared/resize';
import { trackTransition } from '~/shared/transition';
import '~/components/input/scss/index.scss';


type Autoresize = { height: { max: `${number}px`, min: `${number}px` } };

type Text = number | string | null | undefined;


export default component(function(
    this: { attributes?: Attributes },
    {
        autoresize: resize,
        state = reactive({ active: false, error: '' }),
        ...attributes
    }: Attributes & {
        autoresize?: Autoresize,
        state?: { active: boolean, error: string }
    }
) {
    attributes.value ??= '';

    let caller = attributes.oninput ?? this?.attributes?.oninput,
        field: HTMLTextAreaElement | undefined,
        // The owner's value the mirror last showed; any other change to the text is the field's own.
        last: unknown,
        limits = resize && `--max-height: ${resize.height.max}; --min-height: ${resize.height.min};`,
        measured = reactive({ height: 0, revision: 0, scrollable: false }),
        motion = trackTransition('height', (running, element) => {
            measured.scrollable = !!element && !running;
        }),
        placeholder = (attributes.placeholder ?? this?.attributes?.placeholder) as Text | ((element: HTMLElement) => Text),
        resetFrame: number | undefined;

    function reset() {
        // Form reset restores the value after the event has been dispatched.
        if (resetFrame !== undefined) {
            cancelAnimationFrame(resetFrame);
        }

        resetFrame = requestAnimationFrame(() => {
            resetFrame = undefined;
            measured.revision++;
        });
    }

    // What the mirror lays out: the field's text, or its placeholder while empty, as a content-sized field shows.
    function text(element: HTMLElement) {
        let source = attributes.value as Text | ((element: HTMLElement) => Text),
            value = typeof source === 'function' ? source(field ?? element) : source;

        measured.revision;

        let current = value !== last || !field ? String(value ?? '') : field.value;

        last = value;

        return current || String((typeof placeholder === 'function' ? placeholder(element) : placeholder) ?? '');
    }

    let content = html`
            <textarea
                class='input input--textarea'
                ${this?.attributes}
                ${attributes}
                ${resize && [motion.attributes, {
                    class: ['input--autoresize', () => measured.scrollable && 'input--scrollbar'],
                    onconnect: (element: Element<HTMLTextAreaElement>, on) => {
                        field = element;

                        // A form's reset never reaches the field's own bindings, so it is heard on the form.
                        if (element.form) {
                            on(element.form, 'reset', reset);
                        }
                    },
                    ondisconnect: () => {
                        if (resetFrame !== undefined) {
                            cancelAnimationFrame(resetFrame);
                            resetFrame = undefined;
                        }

                        field = undefined;
                    },
                    oninput: function(this: HTMLElement, event: InputEvent, dispose: VoidFunction) {
                        measured.revision++;
                        caller?.call(this, event, dispose);
                    },
                    style: [limits, () => measured.height && `--height: ${measured.height}px;`]
                }]}
                ${form.input.attributes(state)}
            ></textarea>
        `,
        observation = observeSize((size) => {
            if (measured.height !== size.height) {
                measured.scrollable = false;
                measured.height = size.height;
                motion.settle();
            }
        });

    if (!resize) {
        return content;
    }

    // The mirror holds the field's text in its own box, sized as the field would be to fit it; the field animates to
    // the height observed on it. Mirrors only what sizes the text: no name, id, validation or caller listeners.
    return html`
        <div class='input-resize'>
            ${content}
            <div
                aria-hidden='true'
                class='input input--measure input--textarea'
                inert
                ${observation}
                ${{
                    class: [
                        this?.attributes?.class,
                        attributes.class,
                        (attributes.wrap ?? this?.attributes?.wrap) === 'off' && 'input--measure-nowrap',
                        () => state.active && '--active'
                    ].flat(),
                    'data-value': text,
                    dir: attributes.dir ?? this?.attributes?.dir,
                    lang: attributes.lang ?? this?.attributes?.lang,
                    style: [this?.attributes?.style, attributes.style, limits].flat()
                }}
            ></div>
        </div>
    `;
});
