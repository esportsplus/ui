import { html, type Attributes } from '@esportsplus/template';
import { effect, reactive } from '@esportsplus/reactivity';
import icon from '~/components/icon';
import arrow from '@esportsplus/ui/svg/arrow.svg';
import arrows from './arrows';
import cards from './cards';
import '~/components/button/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


// Sentinel page number rendered as an overflow ellipsis.
const DOTS = 0;


function range(start: number, end: number) {
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

// First, last, current, two ellipses and the siblings on each side of current; always the same count for a total, so
// the cells are rendered once and only relabelled.
function pages(page: number, siblings: number, total: number) {
    let slots = siblings * 2 + 5;

    if (total <= slots) {
        return range(1, total);
    }

    let edge = slots - 2,
        left = Math.max(page - siblings, 1),
        right = Math.min(page + siblings, total);

    if (left <= 3) {
        return [...range(1, edge), DOTS, total];
    }

    if (right >= total - 2) {
        return [1, DOTS, ...range(total - edge + 1, total)];
    }

    return [1, DOTS, ...range(left, right), DOTS, total];
}


const plain = ({ caption = false, onchange, siblings = 1, state: api = reactive({ page: 1 }), total, ...attributes }: Attributes & {
    // A 'Page n of total' line under the controls.
    caption?: boolean;
    onchange?: (page: number) => void;
    siblings?: number;
    state?: { page: number };
    total: number;
}) => {
    let cells = pages(api.page, siblings, total).map((value) => reactive({ value }));

    effect(() => pages(api.page, siblings, total), (values) => {
        for (let i = 0, n = values.length; i < n; i++) {
            cells[i].value = values[i];
        }
    });

    function go(page: number) {
        page = Math.min(Math.max(page, 1), total);

        if (page === api.page) {
            return;
        }

        api.page = page;
        onchange?.(page);
    }

    return html`
        <nav aria-label='Pagination' class='pagination' ${attributes}>
            <button
                aria-disabled='${() => String(api.page <= 1)}'
                class='button --surface pagination-control pagination-control--previous ${() => api.page <= 1 && '--disabled'}'
                onclick='${() => go(api.page - 1)}'
                type='button'
            >
                ${icon({ 'aria-hidden': 'true', class: 'pagination-control-icon icon--left' }, arrow)}
                Previous
            </button>

            <div class='pagination-pages'>
                ${cells.map((cell) => html`
                    <button
                        aria-current='${() => cell.value === api.page ? 'page' : 'false'}'
                        aria-hidden='${() => String(cell.value === DOTS)}'
                        class='button --surface pagination-page ${() => cell.value === DOTS ? 'pagination-page--dots' : cell.value === api.page && '--active'}'
                        onclick='${() => cell.value !== DOTS && go(cell.value)}'
                        tabindex='${() => cell.value === DOTS ? -1 : 0}'
                        type='button'
                    >
                        ${() => cell.value === DOTS ? '...' : cell.value}
                    </button>
                `)}
            </div>

            <button
                aria-disabled='${() => String(api.page >= total)}'
                class='button --surface pagination-control pagination-control--next ${() => api.page >= total && '--disabled'}'
                onclick='${() => go(api.page + 1)}'
                type='button'
            >
                Next
                ${icon({ 'aria-hidden': 'true', class: 'pagination-control-icon' }, arrow)}
            </button>

            ${caption && html`<span class='pagination-caption'>Page ${() => api.page} of ${total}</span>`}
        </nav>
    `;
};

const pagination: typeof plain & { arrows: typeof arrows, cards: typeof cards } = Object.assign(plain, { arrows, cards });


export default pagination;
export type { Link as PaginationLink } from './arrows';
