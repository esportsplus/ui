import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import { player } from '@esportsplus/ui/components';
import type { PlayerItem } from '@esportsplus/ui/components';
import demo from './demo.webm';


const ITEM: PlayerItem = { seconds: 12, src: demo, title: 'Three notes' };

const QUEUE: PlayerItem[] = [
    {
        ...ITEM,
        timestamps: [
            { seconds: 0, text: 'The first note, low and blue.' },
            { seconds: 4, text: 'A third up, turning violet.' },
            { seconds: 8, text: 'The fifth, which closes the chord.' }
        ]
    },
    {
        ...ITEM,
        content: () => html`<p>Anything can go under a video, such as notes to read along with it.</p>`,
        title: 'Three notes, with something to read'
    }
];


function press(label: string | (() => string), onclick: () => void) {
    return html`<button class='button --surface' onclick='${onclick}' type='button'>${label}</button>`;
}


export default {
    name: 'player',
    variants: [
        {
            render: () => player({ items: [ITEM] }),
            title: 'player'
        },
        {
            render: () => {
                let view = reactive({ open: true });

                return html`${() => view.open
                    ? player({ close: { onclick: () => { view.open = false; } }, items: QUEUE })
                    : press('Open player', () => { view.open = true; })
                }`;
            },
            title: 'queue, timestamps and close button'
        },
        {
            render: () => {
                let state = player.state({ muted: true, speed: 1.5, time: 4 });

                return html`
                    <div style='display: flex; flex-direction: column; gap: 16px; width: 100%;'>
                        ${player({ items: [ITEM], state })}
                        <div style='align-items: center; display: flex; flex-wrap: wrap; gap: 8px;'>
                            ${press(() => state.paused ? 'Play' : 'Pause', () => { state.paused = !state.paused; })}
                            ${press(() => state.muted ? 'Unmute' : 'Mute', () => { state.muted = !state.muted; })}
                            ${press('Restart', () => { state.time = 0; })}
                            ${press(() => `Speed ${state.speed}×`, () => { state.speed = state.speed === 1 ? 2 : 1; })}
                            <span>${() => `${state.time.toFixed(1)}s of ${state.length.toFixed(1)}s`}</span>
                        </div>
                    </div>
                `;
            },
            title: 'controlled'
        },
        {
            render: () => player({ items: [{ ...ITEM, silent: true }] }),
            title: 'silent'
        }
    ]
};
