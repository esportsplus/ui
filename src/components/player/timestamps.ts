import { component, html, type Attributes } from '@esportsplus/template';
import group from '~/components/group';
import type { Media } from './media';
import time from './time';


// Each of the video's moments, which plays on from there: when it is, beside what happens then. Drawn again for each
// video.
export default component(({ media, ...attributes }: Attributes & { media: Media }) => group(
    {
        'aria-label': media.labels.timestamps,
        role: 'group',
        ...attributes,
        class: ['group--list player-timestamps', attributes.class ?? []].flat()
    },
    media.item().timestamps?.map(({ seconds, text }, i) => html`
        <button
            aria-current='${() => media.view.timestamp === i ? 'step' : 'false'}'
            class='button --surface group-item player-timestamp ${() => media.view.timestamp === i && '--active'}'
            onclick='${() => media.play(seconds)}'
            type='button'
        >
            <span class='player-timestamp-time'>${time(seconds)}</span>
            <span>${text}</span>
        </button>
    `)
));
