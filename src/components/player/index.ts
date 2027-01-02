import { component, html, type Attributes } from '@esportsplus/template';
import media, { type Item, type Labels, type Options } from './media';
import screen from './screen';
import state, { type State } from './state';
import timestamps from './timestamps';
import '~/components/button/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


type A = Attributes & Omit<Options, 'state'> & {
    // Its close button's own, such as what a press on it does. It has no close button without them.
    close?: Attributes;
    // Given to its title, to name whatever holds the player.
    id?: string;
    state?: State;
};


// A video over its title, what happens in it and any content of its own. Going on to another video changes only what's
// that video's, so the button pressed for it keeps its focus.
const player = component(({ close, id, items, labels, onend, state: playing = state(), ...attributes }: A) => {
    let playback = media({ items, labels, onend, state: playing });

    return html`
        <div class='player' ${attributes}>
            ${screen({ close, media: playback })}
            <div class='player-about'>
                <h2 class='player-title' ${id !== undefined && { id }}>${() => playback.item().title}</h2>
                ${() => playback.item().timestamps?.length && timestamps({ media: playback })}
                ${() => {
                    let { content } = playback.item();

                    return content && html`<div class='player-content'>${content()}</div>`;
                }}
            </div>
        </div>
    `;
});

const layout: typeof player & { state: typeof state } = Object.assign(player, { state });


export default layout;
export type { Item as PlayerItem, Labels as PlayerLabels, State as PlayerState };
