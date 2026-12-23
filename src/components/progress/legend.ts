import { reactive } from '@esportsplus/reactivity';
import { html, type Attributes } from '@esportsplus/template';
import '~/components/kv/scss/index.scss';
import bar from './bar';


type A = Attributes & {
    // What the bar shows, for screen readers.
    label: string | (() => string);
    shares: Share[];
};

type Share = {
    color: string;
    label: string;
    // A press on the share, in the bar or by its name.
    onclick?: VoidFunction;
    // Colours the figure.
    tone?: () => 'green' | 'red' | 'yellow' | null;
    // Its share of the bar, weighed against the others'.
    value: number | (() => number);
    // The figure beside its name.
    text: () => string;
};


const amount = ({ value }: Share) => typeof value === 'function' ? value() : value;


// 'progress.bar' with every fill named under it. Pointing at a share, in the bar or by its name, fades the others in both.
export default ({ label, shares, ...attributes }: A) => {
    let hover = reactive({ index: -1 }),
        at = (e: Event) => {
            let item = (e.target as Element).closest('.progress-bar-fill, .progress-legend-item');

            return item ? [...item.parentElement!.children].indexOf(item) : -1;
        },
        faded = (index: number) => hover.index !== -1 && hover.index !== index && 'progress-legend--faded',
        pointing: Attributes = {
            onclick: (e: MouseEvent) => {
                shares[at(e)]?.onclick?.();
            },
            onpointerleave: () => {
                hover.index = -1;
            },
            // Between two of them the last one stays, so crossing the gap doesn't flash them all.
            onpointerover: (e: PointerEvent) => {
                let index = at(e);

                if (e.pointerType === 'mouse' && index !== -1) {
                    hover.index = index;
                }
            }
        };

    return html`
        <div class='progress-legend' ${attributes}>
            ${bar({
                'aria-label': label,
                class: () => `progress-legend-bar ${shares.every((share) => !amount(share)) ? 'progress-legend-bar--empty' : ''}`,
                fills: shares.map((share, i) => ({
                    class: ['progress-legend-fill', share.onclick && 'progress-legend--press', () => faded(i)],
                    style: `--background: ${share.color}`,
                    title: () => `${share.label} · ${share.text()}`,
                    // To a tenth, so a tick too small to see doesn't lay the bar out.
                    value: () => Math.round(amount(share) * 10) / 10
                })),
                role: 'img',
                ...pointing
            })}
            <dl class='progress-legend-items' ${pointing}>
                ${shares.map((share, i) => html`
                    <div class='kv kv--row progress-legend-item' ${{
                        class: [share.onclick && 'progress-legend--press', () => faded(i), () => hover.index === i && '--active']
                    }}>
                        <dt class='kv-key'>
                            <i class='progress-legend-swatch' style='--background: ${share.color}'></i>
                            ${share.onclick
                                ? html`<button class='progress-legend-button' type='button'>${share.label}</button>`
                                : html`<span>${share.label}</span>`}
                        </dt>
                        <dd class='kv-value kv-value--primary --text-numeric' ${{
                            class: () => {
                                let tone = share.tone?.();

                                return tone && `kv-value--${tone}`;
                            }
                        }}>${share.text}</dd>
                    </div>
                `)}
            </dl>
        </div>
    `;
};

export type { Share };
