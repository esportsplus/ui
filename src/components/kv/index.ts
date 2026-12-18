import { component, html, type Attributes, type Renderable } from '@esportsplus/template';
import tooltip from '~/components/tooltip';
import './scss/index.scss';


type A = Attributes & {
    [KV_KEY]?: Attributes;
    [KV_VALUE]?: Attributes;
    // Shown from the key and the help icon after it, by the shared hint tooltip of whatever holds the pair.
    hint?: string;
    key: Renderable<unknown>;
    value: Renderable<unknown>;
};


const KV_KEY = Symbol.for('@esportsplus/ui/kv.key');

const KV_VALUE = Symbol.for('@esportsplus/ui/kv.value');


// One key and its value: stacked, or with 'class: "kv--row"' on one line, a leader running from the key to the value.
const kv = ({ hint, key, value, ...attributes }: A) => html`
    <div class='kv' ${attributes}>
        <span class='kv-key' ${attributes[KV_KEY]}>
            ${hint ? tooltip.hint.term({ text: hint }, key) : key}
        </span>
        <span class='kv-value' ${attributes[KV_VALUE]}>${value}</span>
    </div>
`;


export default component(kv, { key: KV_KEY, value: KV_VALUE });
