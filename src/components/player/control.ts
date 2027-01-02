import { component, html, type Attributes } from '@esportsplus/template';
import group from '~/components/group';
import icon from '~/components/icon';


type A = Attributes & { label: string | (() => string) };


// Just its icon, named for a screen reader and on hover.
const control = component(({ label, ...attributes }: A, content) => html`
    <button
        class='button --surface player-button'
        type='button'
        ${{ 'aria-label': label, title: label }}
        ${attributes}
    >${content}</button>
`);

const glyph = (svg: string, type = '') => icon({ 'aria-hidden': 'true', class: type }, svg);

// Holds a few controls together over the video.
const pill = component((attributes: Attributes, content) => group(
    { ...attributes, class: ['group--row group--surface --surface player-pill', attributes.class ?? []].flat() },
    content
));


export { control, glyph, pill };
