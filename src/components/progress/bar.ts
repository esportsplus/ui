import { html, type Attributes, type Renderable } from '@esportsplus/template';


type A = Attributes & {
    fills: Fill[];
};

type Fill = Attributes & {
    content?: Renderable<unknown>;
    // The fill's share of the bar, weighed against the other fills' rather than out of 100.
    value: number | (() => number);
};


export default ({ fills, ...attributes }: A) => html`
    <div class='progress-bar' ${attributes}>
        ${fills.map(({ content, value, ...attributes }) => html`
            <span
                class='progress-bar-fill'
                style='${() => `--fill-value: ${typeof value === 'function' ? value() : value}`}'
                ${attributes}
            >
                ${content}
            </span>
        `)}
    </div>
`;
