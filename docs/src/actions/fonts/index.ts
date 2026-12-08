import { html, uri } from 'docs/app';
import { fonts } from 'docs/data/scss';
import type { Router } from 'docs/app';
import type { Page, TocItem } from 'docs/types';
import 'docs/actions/fonts/scss/index.scss';
import header from 'docs/components/page/header';
import layout from 'docs/components/layout';


type Face = {
    family: string;
    formats: string;
    style: string;
    weight: string;
};

type Family = {
    faces: Face[];
    family: string;
    id: string;
    weights: string[];
};


const FONT_FACE = /@font-face\s*\{[^}]*\}/g;

const FONT_FAMILY = /font-family:\s*['"]?([^;'"]+)['"]?\s*;/;

const FONT_STYLE = /font-style:\s*([^;]+);/;

const FONT_WEIGHT = /font-weight:\s*([^;]+);/;

const FONT_FORMATS = /format\(['"]([^'"]+)['"]\)/g;

const FONT_FORMAT = /format\(['"]([^'"]+)['"]\)/;

const WHITESPACE = /\s+/g;

const WEIGHT_SEPARATOR = /\s+/;


function faces(source: string): Face[] {
    let blocks = source.match(FONT_FACE) ?? [],
        out: Face[] = [];

    for (let i = 0, n = blocks.length; i < n; i++) {
        let block = blocks[i],
            family = block.match(FONT_FAMILY),
            style = block.match(FONT_STYLE),
            weight = block.match(FONT_WEIGHT);

        out.push({
            family: family ? family[1].trim() : '',
            formats: (block.match(FONT_FORMATS) ?? [])
                .map((token) => token.replace(FONT_FORMAT, '$1'))
                .join(', '),
            style: style ? style[1].trim() : 'normal',
            weight: weight ? weight[1].trim() : '400'
        });
    }

    return out;
}

function families(): Family[] {
    return fonts().flatMap((font) => {
        let grouped = new Map<string, Face[]>();

        for (let face of faces(font.source)) {
            let group = grouped.get(face.family) ?? [];

            group.push(face);
            grouped.set(face.family, group);
        }

        return Array.from(grouped, ([family, parsed]) => {
            parsed.sort((a, b) => parseFloat(a.weight) - parseFloat(b.weight) || a.style.localeCompare(b.style));

            let weights: string[] = [],
                id = family.toLowerCase().replace(WHITESPACE, '-');

            for (let face of parsed) {
                if (face.style !== 'normal') {
                    continue;
                }

                let [start, end = start] = face.weight.split(WEIGHT_SEPARATOR).map(Number);

                for (let weight = start; weight <= end; weight += 100) {
                    if (!weights.includes(String(weight))) {
                        weights.push(String(weight));
                    }
                }
            }

            return { faces: parsed, family, id, weights };
        });
    });
}


const page = (): Page => {
    let rendered = families(),
        toc: TocItem[] = rendered.map((family) => ({ id: family.id, label: family.family }));

    return {
        render: () => html`
            <div class='page'>
                ${header({ breadcrumb: [{ href: uri('installation'), label: 'Getting Started' }, { href: uri('fonts'), label: 'Fonts' }], title: 'Fonts', description: 'The typefaces bundled with the library, with a live specimen at every available weight and the raw @font-face definitions read from source.' })}

                ${rendered.map((family) => html`
                    <section
                        id='${family.id}'
                        class='page-section fonts-${family.id}'
                        style='font-family: var(--font-family); font-weight: var(--font-weight-400);'
                    >
                        <h2>${family.family}</h2>

                        <div style='display: grid; gap: var(--size-400);'>
                            ${family.weights.map((weight) => html`
                                <div>
                                    <div class='spec-value'>${weight}</div>
                                    <div style="font-size: var(--font-size-500); font-weight: ${weight};">The quick brown fox jumps over the lazy dog</div>
                                </div>
                            `)}
                        </div>

                        <div class='card --surface spec-table-scroll'><table class='spec-table'>
                            <thead class='spec-table-head --surface'>
                                <tr><th class='spec-table-heading'>Weight</th><th class='spec-table-heading'>Style</th><th class='spec-table-heading'>Formats</th></tr>
                            </thead>
                            <tbody>
                                ${family.faces.map((face) => html`
                                    <tr class='spec-table-row'>
                                        <td class='spec-table-cell spec-table-cell--name'>${face.weight}</td>
                                        <td class='spec-table-cell'>${face.style}</td>
                                        <td class='spec-table-cell spec-table-cell--value'>${face.formats}</td>
                                    </tr>
                                `)}
                            </tbody>
                        </table></div>
                    </section>
                `)}
            </div>
        `,
        toc
    };
};


export default (r: Router) => r
    .get({ name: 'fonts', path: '/fonts', responder: () => layout(page()) });
