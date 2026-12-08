import header from 'docs/components/page/header';
import layout from 'docs/components/layout';
import { html, reactive, uri } from 'docs/app';
import { range } from '@esportsplus/ui/components';
import preview from 'docs/components/preview';
import type { Renderable, Router } from 'docs/app';
import type { Page, TocItem } from 'docs/types';
import 'docs/actions/surfaces/scss/index.scss';


type Mode = (typeof MODES)[number];


const DEPTHS = [
    { label: 'On the page', wrap: (menu: Renderable<unknown>) => menu },
    { label: 'Inside a card', wrap: (menu: Renderable<unknown>) => html`<div class='surfaces-card --surface'>${menu}</div>` },
    { label: 'Inside a dialog', wrap: (menu: Renderable<unknown>) => html`<div class='surfaces-dialog --surface-root'>${menu}</div>` }
];

const HIGHEST = 6;

const LOWEST = -3;

const MODES = ['light', 'dark'] as const;

const SCSS = `// <div class='menu --surface'>: a level above whatever it sits in, painting that level's background and shadow.
.menu {
    --surface-step: 1;
    background: var(--surface-background-default);
    box-shadow: var(--surface-shadow-default);
}

// <div class='toolbar --surface'>: a level below; a lowered layer casts no shadow.
.toolbar {
    --surface-step: -1;
    background: var(--surface-background-default);
}

// <div class='well --surface'>: any whole number of levels, changed per state or theme, with another shadow weight
// than its level's. Without a step a layer keeps its parent's level.
.well {
    --surface-shadow-weight: 0;
    --surface-step: -2;

    &:hover {
        --surface-step: 1;
    }
}

// <button class='chip --surface'>: its fill and shadow routed through its own states, stepping on hover and press.
.chip {
    @extend %background-state, %background-surface, %box-shadow-state, %box-shadow-surface;
    --surface-step: 1;
    background: var(--background);
    box-shadow: var(--box-shadow);
}

// <dialog class='dialog --surface-root'>: a fresh stack wherever it opens, level 0 moved by its step, with the heaviest
// shadow.
.dialog {
    background: var(--surface-background-default);
    box-shadow: var(--surface-shadow-default);
}`;

const TOC: TocItem[] = [
    { id: 'ladder', label: 'The ladder' },
    { id: 'levels', label: 'Move through levels' },
    { id: 'depth', label: 'Any depth' },
    { id: 'usage', label: 'Usage' },
    { id: 'tokens', label: 'Tokens' }
];

const TOKENS: [string, string][] = [
    ['--surface-level', 'The layer\'s level: 0 the page, each surface one above or below the one it sits in.'],
    ['--surface-background-{state}', 'The level\'s background, and the step hover, active and pressed move it.'],
    ['--surface-border-{state}', 'The matching state\'s background moved by the mode\'s border step (darker in light, lighter in dark), for lines, rings and edges.'],
    ['--surface-shadow-color', 'The color of a shadow falling on the layer, its background deepened at a 10% step\'s opacity; a component\'s own shadow or scrim scales its alpha, as in oklch(from var(--surface-shadow-color) l c h / calc(alpha * 2)).'],
    ['--surface-shadow-{state}','The shadow at the layer\'s Tailwind v4 step, 0 to 7: its level by default, lowered 0, dialogs 7; each state moves it by the levels that state moves the background, heavier on hover and active, lighter pressed.'],
    ['--surface-primary-{state}', 'A primary fill on the layer: the mode\'s primary levels below it in light and above it in dark, its states stepped from it as the layer\'s own are.']
];


function pin(level: number) {
    return `surfaces-pin--${level}`;
}

function ladder(mode: Mode) {
    let levels: number[] = [];

    for (let level = LOWEST; level <= HIGHEST; level++) {
        levels.push(level);
    }

    return html`
        <div class='surfaces-mode --surface' data-theme='${mode}' style='--surface-level: 0;'>
            <strong class='surfaces-mode-title'>${mode}</strong>
            <div class='surfaces-ladder'>
                ${levels.map((level) => html`<div class='surfaces-swatch --surface ${pin(level)}'></div>`)}
            </div>
        </div>
    `;
}

function menu() {
    return html`
        <div class='surfaces-menu --surface'>
            <span class='surfaces-menu-item surfaces-menu-item--active'>Favorites</span>
            <span class='surfaces-menu-item surfaces-menu-item--hover'>Recents</span>
            <span class='surfaces-menu-item'>Archived</span>
        </div>
    `;
}

// The slice 'low' to 'high', each layer a surface counting one above the one it sits in.
function nest(level: number, high: number): Renderable<unknown> {
    return html`
        <div class='surfaces-layer --surface'>
            ${level < high ? nest(level + 1, high) : ''}
        </div>
    `;
}

// In the page's own mode, so the whole width goes to the nest; the theme picker flips it.
function viewer(state: { high: number, low: number }) {
    return html`
        <div class='surfaces-mode --surface' style='--surface-level: 0;'>
            <div class='surfaces-stage'>
                ${() => html`
                    <div class='surfaces-layer --surface ${pin(state.low)}'>
                        ${state.low < state.high ? nest(state.low + 1, state.high) : ''}
                    </div>
                `}
            </div>
        </div>
    `;
}


const page = (): Page => {
    let state = reactive({ high: 4, low: 0 });

    return {
        render: () => html`
            <div class='page surfaces'>
                ${header({ breadcrumb: [{ href: uri('installation'), label: 'Getting Started' }, { href: uri('surfaces'), label: 'Surfaces' }], title: 'Surfaces', description: 'Layers count their level from whatever they sit in and paint themselves from it, so menus, popovers and dialogs stay distinct at any depth, in light and dark.' })}

                <section class='page-section' id='ladder'>
                    <h2>The ladder</h2>
                    <p>
                        Every layer sits on a level: <code>0</code> is the page, each raised surface one above whatever
                        holds it and each lowered one below. Raised levels step lighter and lowered ones darker, by each
                        mode's <code>surface</code> theme tokens: light mode climbs to white and then leaves elevation to the
                        shadow, and dark mode stops 6 levels above the page. A raised layer's shadow takes the Tailwind v4
                        step matching its level, in the color of what it falls on; lowered levels cast none.
                    </p>
                    ${preview(preview.stage(() => html`
                        <div class='surfaces-modes surfaces-modes--stack'>${MODES.map(ladder)}</div>
                    `))}
                </section>

                <section class='page-section' id='levels'>
                    <h2>Move through levels</h2>
                    <p>
                        Drag both knobs to choose which slice of the ladder to nest. The outer layer is pinned to the low
                        knob; every layer inside is an ordinary surface that counts one above the one it sits in. Switch
                        the theme to see the same slice in the other mode.
                    </p>
                    ${preview(preview.stage(() => html`
                        <div class='surfaces-viewer'>
                            ${viewer(state)}
                            ${range.filter({
                                format: (value: number) => String(value),
                                label: 'Levels',
                                max: HIGHEST,
                                min: LOWEST,
                                prefix: '',
                                state,
                                step: 1,
                                ticks: HIGHEST - LOWEST + 1,
                                value: [state.low, state.high]
                            })}
                        </div>
                    `))}
                </section>

                <section class='page-section' id='depth'>
                    <h2>Any depth</h2>
                    <p>
                        A component never names its level. The same menu opened on the page, inside a card or inside a
                        dialog lifts one step off whatever it opened in, and its hover and selected rows step from that.
                    </p>
                    ${preview(preview.stage(() => html`
                        <div class='surfaces-modes'>
                            ${MODES.map((mode) => html`
                                <div class='surfaces-mode --surface' data-theme='${mode}' style='--surface-level: 0;'>
                                    <strong class='surfaces-mode-title'>${mode}</strong>
                                    <div class='surfaces-depths'>
                                        ${DEPTHS.map(({ label, wrap }) => html`
                                            <div class='surfaces-depth'>
                                                <span class='surfaces-depth-label'>${label}</span>
                                                ${wrap(menu())}
                                            </div>
                                        `)}
                                    </div>
                                </div>
                            `)}
                        </div>
                    `))}
                </section>

                <section class='page-section' id='usage'>
                    <h2>Usage</h2>
                    <p>
                        An element becomes a layer with the <code>--surface</code> class, which counts and colors it
                        without painting, at its parent's level. Set <code>--surface-step</code> in its styles to move it
                        any whole number of levels up or down, per state or theme as needed, and
                        <code>--surface-shadow-weight</code> to give it another shadow step than its level's.
                        <code>--surface-root</code> starts a fresh stack for dialogs at level 0, moved by its step. The
                        surface rules are written once, in the modifier's stylesheet, which the components load. Paint with
                        the surface variables directly, or through <code>%background-surface</code>,
                        <code>%border-surface</code> and <code>%box-shadow-surface</code> for fills that step with the
                        state.
                    </p>
                    ${preview([
                        preview.header({ title: 'menu.scss' }),
                        preview.code({ label: 'Copy menu.scss', language: 'scss', value: SCSS })
                    ])}
                </section>

                <section class='page-section' id='tokens'>
                    <h2>Tokens</h2>
                    <p>
                        Each surface sets these for its own level, so whatever sits inside reads its colors from the level it
                        shows. States follow the names components use: <code>default</code>, <code>hover</code>,
                        <code>active</code> and <code>pressed</code>.
                    </p>
                    <div class='card --surface spec-table-scroll'><table class='spec-table'>
                        <thead class='spec-table-head --surface'>
                            <tr>
                                <th class='spec-table-heading'>Token</th>
                                <th class='spec-table-heading'>Meaning</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${TOKENS.map(([name, meaning]) => html`
                                <tr class='spec-table-row'>
                                    <td class='spec-table-cell spec-table-cell--name'>${name}</td>
                                    <td class='spec-table-cell'>${meaning}</td>
                                </tr>
                            `)}
                        </tbody>
                    </table></div>
                </section>
            </div>
        `,
        toc: TOC
    };
};


export default (r: Router) => r
    .get({ name: 'surfaces', path: '/surfaces', responder: () => layout(page()) });
