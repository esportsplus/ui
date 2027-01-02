import { reactive } from '@esportsplus/reactivity';
import { component, html, type Attributes } from '@esportsplus/template';
import icon from '~/components/icon';


type A = Attributes & {
    // Whether it's filled.
    active: () => boolean;
    'aria-pressed'?: never;
    // The SVG drawn in place of the star: an outline, which fills as the star does.
    icon?: string;
    onclick: (e: MouseEvent) => void;
    onpointerdown?: never;
};


// A star outlined until 'active' holds, then filled. Pressing squashes it and releasing springs it back. The spring
// arms on the first press (or keyboard click), so a star that renders active stays still.
export default component(
    ({ active, icon: glyph, onclick, ...attributes }: A) => {
        let state = reactive({ armed: false });

        return html`
            <button
                class='button --surface button--star'
                type='button'
                ${attributes}
                ${{
                    'aria-pressed': () => String(active()),
                    class: [() => active() && '--active', () => state.armed && 'button--star-spring'],
                    onclick: (e: MouseEvent) => {
                        state.armed = true;
                        onclick(e);
                    },
                    // Armed before ':active' applies, so the first press squashes too.
                    onpointerdown: () => {
                        state.armed = true;
                    }
                }}
            >
                ${glyph ? icon({ 'aria-hidden': 'true' }, glyph) : html`
                    <svg aria-hidden='true' class='icon' focusable='false' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.66667' viewBox='0 0 18 17'>
                        <path d='M8.09037 1.51974C8.28244 1.13063 8.37848 0.936068 8.50885 0.873906C8.62228 0.819823 8.75407 0.819823 8.8675 0.873906C8.99787 0.936068 9.09391 1.13063 9.28598 1.51974L11.1082 5.21138C11.1649 5.32626 11.1933 5.38369 11.2347 5.42829C11.2714 5.46778 11.3154 5.49977 11.3643 5.5225C11.4195 5.54816 11.4828 5.55743 11.6096 5.57596L15.6857 6.17173C16.1149 6.23447 16.3295 6.26584 16.4288 6.37067C16.5152 6.46189 16.5559 6.58722 16.5394 6.71179C16.5205 6.85496 16.3651 7.00629 16.0544 7.30896L13.106 10.1807C13.0141 10.2702 12.9682 10.3149 12.9385 10.3682C12.9123 10.4153 12.8954 10.4672 12.8889 10.5207C12.8816 10.5812 12.8924 10.6445 12.9141 10.7709L13.6098 14.8271C13.6832 15.2549 13.7199 15.4688 13.6509 15.5957C13.5909 15.7062 13.4843 15.7836 13.3607 15.8065C13.2187 15.8329 13.0266 15.7319 12.6424 15.5298L8.99848 13.6135C8.88494 13.5538 8.82817 13.5239 8.76836 13.5122C8.71541 13.5018 8.66094 13.5018 8.60799 13.5122C8.54818 13.5239 8.49141 13.5538 8.37787 13.6135L4.73393 15.5298C4.34976 15.7319 4.15767 15.8329 4.01564 15.8065C3.89206 15.7836 3.78543 15.7062 3.72544 15.5957C3.65649 15.4688 3.69318 15.2549 3.76656 14.8271L4.46223 10.7709C4.48392 10.6445 4.49477 10.5812 4.48743 10.5207C4.48093 10.4672 4.46409 10.4153 4.43783 10.3682C4.40818 10.3149 4.36222 10.2702 4.27032 10.1807L1.32196 7.30896C1.01121 7.00629 0.85584 6.85496 0.836933 6.71179C0.820483 6.58722 0.861122 6.46189 0.947537 6.37067C1.04686 6.26584 1.26147 6.23447 1.6907 6.17173L5.76675 5.57596C5.89351 5.55743 5.95689 5.54816 6.01209 5.5225C6.06096 5.49977 6.10496 5.46778 6.14165 5.42829C6.18308 5.38369 6.21144 5.32626 6.26814 5.21138L8.09037 1.51974Z' />
                    </svg>
                `}
            </button>
        `;
    }
);


export type { A };
