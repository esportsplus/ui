import { ReactiveArray } from '@esportsplus/reactivity';
import { html, type Attributes, type Renderable } from '@esportsplus/template';
import icon from '~/components/icon';
import sortable from '~/components/sortable';
import tooltip from '~/components/tooltip';
import help from '@esportsplus/ui/svg/help.svg';


type Options = {
    attributes?: Attributes;
    // Drag to reorder; on by default.
    sort?: boolean;
    // The shared tooltip every hint in the list opens.
    tooltip?: Parameters<typeof tooltip.shared>[0];
};

type Row = {
    hidden?: () => boolean;
    // Shown from a help icon after the label.
    hint?: string;
    label: Renderable<unknown>;
    tone?: () => '' | 'down' | 'up' | 'warn';
    value: Renderable<unknown>;
};


const row = ({ hidden, hint, label, tone, value }: Row, attributes: Attributes) => html`
    <div ${{ class: () => ['kv-row', hidden?.() && 'kv-row--hidden'] }} ${attributes}>
        <dt class='kv-label'>
            ${label}
            ${hint && icon({ 'aria-label': hint, class: 'kv-hint', 'data-tooltip': hint, role: 'img', tabindex: '0' }, help)}
        </dt>
        <dd ${{ class: () => ['kv-value', tone?.() && `kv-value--${tone()}`] }}>${value}</dd>
    </div>
`;


// A list of label and value lines, 'kv--row', each label running to its value along a leader.
export default (items: Row[], { attributes, sort = true, tooltip: options }: Options = {}) => {
    let list = sort ? sortable(new ReactiveArray(items), row) : null,
        tip = tooltip.shared({ axis: 'y', ...options });

    return html`
        <dl class='kv kv--row' ${attributes} ${list?.attributes} ${tip.delegate({ selector: '.kv-hint' })}>
            ${list ? list.render() : items.map((item) => row(item, {}))}
        </dl>
        ${tip.render()}
    `;
};

export type { Options as RowsOptions, Row };
