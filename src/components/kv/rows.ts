import { ReactiveArray } from '@esportsplus/reactivity';
import { html, type Attributes, type Renderable } from '@esportsplus/template';
import sortable from '~/components/sortable';
import tooltip from '~/components/tooltip';


type Options = {
    attributes?: Attributes;
    // Drag to reorder; on by default.
    sort?: boolean;
    // The shared tooltip every hint in the list opens.
    tooltip?: Parameters<typeof tooltip.hint.shared>[0];
};

type Row = {
    hidden?: () => boolean;
    // Shown from the label and the help icon after it.
    hint?: string;
    label: Renderable<unknown>;
    tone?: () => '' | 'green' | 'primary' | 'red' | 'secondary' | 'yellow';
    value: Renderable<unknown>;
};


const row = ({ hidden, hint, label, tone, value }: Row, attributes: Attributes) => html`
    <div ${{ class: () => ['kv-row', hidden?.() && 'kv-row--hidden'] }} ${attributes}>
        <dt class='kv-label'>
            ${hint ? tooltip.hint.term({ text: hint }, label) : label}
        </dt>
        <dd ${{ class: () => ['kv-value', tone?.() && `kv-value--${tone()}`] }}>${value}</dd>
    </div>
`;


// A list of label and value lines, 'kv--row', each label running to its value along a leader.
export default (items: Row[], { attributes, sort = true, tooltip: options }: Options = {}) => {
    let list = sort ? sortable(new ReactiveArray(items), row) : null,
        tip = tooltip.hint.shared(options);

    return html`
        <dl class='kv kv--row' ${attributes} ${list?.attributes} ${tip.delegate()}>
            ${list ? list.render() : items.map((item) => row(item, {}))}
        </dl>
        ${tip.render()}
    `;
};

export type { Options as RowsOptions, Row };
