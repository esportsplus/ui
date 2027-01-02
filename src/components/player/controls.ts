import { component, html, type Attributes } from '@esportsplus/template';
import range from '~/components/range';
import tooltip from '~/components/tooltip';
import { control, glyph, pill } from './control';
import type { Media } from './media';
import time from './time';
import captions from '@esportsplus/ui/svg/captions.svg';
import collapse from '@esportsplus/ui/svg/collapse.svg';
import expand from '@esportsplus/ui/svg/expand.svg';
import gear from '@esportsplus/ui/svg/gear.svg';
import off from '@esportsplus/ui/svg/volume-off.svg';
import pause from '@esportsplus/ui/svg/pause.svg';
import play from '@esportsplus/ui/svg/play.svg';
import replay from '@esportsplus/ui/svg/rotate-ccw.svg';
import skip from '@esportsplus/ui/svg/skip.svg';
import volume from '@esportsplus/ui/svg/volume.svg';


const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];


// The line a video is played along, over what plays it.
export default component(({ media, ...attributes }: Attributes & { media: Media }) => {
    let { items, labels, menu, state } = media,
        at = () => time(Math.floor(state.time)),
        length = () => time(Math.round(state.length)),
        // What the lines are at, and where they're dragged to.
        loudness = {
            active: false,
            error: '',
            get value() {
                return state.muted ? 0 : state.volume;
            },
            set value(value: number) {
                state.muted = !value;
                state.volume = value;
            }
        },
        seeker = {
            active: false,
            error: '',
            get value() {
                return state.length ? state.time / state.length : 0;
            },
            set value(value: number) {
                media.seek(value * state.length);
            }
        },
        silent = () => state.muted || !state.volume;

    return html`
        <div class='player-controls' ${attributes}>
            ${range({
                'aria-label': labels.seek,
                'aria-valuetext': () => `${at()} / ${length()}`,
                class: 'range--slider player-seek',
                max: 1,
                min: 0,
                state: seeker,
                step: 'any',
                style: () => `--buffered: ${state.length ? state.buffered / state.length * 100 : 0}%`
            })}
            <div class='player-row'>
                ${pill(control({
                    label: () => state.ended ? labels.replay : state.paused ? labels.play : labels.pause,
                    onclick: media.toggle
                }, () => glyph(state.ended ? replay : state.paused ? play : pause)))}
                ${items.length > 1 && pill(html`
                    ${control({
                        disabled: () => !media.has(-1),
                        label: labels.previous,
                        onclick: () => media.go(-1)
                    }, glyph(skip, 'icon--left'))}
                    ${control({
                        disabled: () => !media.has(1),
                        label: labels.next,
                        onclick: () => media.go(1)
                    }, glyph(skip))}
                `)}
                ${() => !media.item().silent && pill({ class: 'player-pill--volume' }, html`
                    ${control({
                        label: () => silent() ? labels.unmute : labels.mute,
                        onclick: media.mute
                    }, () => glyph(silent() ? off : volume))}
                    <div class='player-volume'>
                        ${range({
                            'aria-label': labels.volume,
                            'aria-valuetext': () => `${Math.round(loudness.value * 100)}%`,
                            class: 'range--slider player-volume-range',
                            max: 1,
                            min: 0,
                            state: loudness,
                            step: 0.05
                        })}
                    </div>
                `)}
                <span class='player-time'>${() => `${at()} / ${length()}`}</span>
                ${pill({ class: 'player-pill--end' }, html`
                    ${() => media.item().timestamps?.length && control({
                        'aria-pressed': () => String(state.captions),
                        label: labels.captions,
                        onclick: () => { state.captions = !state.captions; }
                    }, glyph(captions))}
                    ${tooltip.menu(
                        {
                            align: 'end',
                            items: SPEEDS.map((speed) => ({
                                checked: () => state.speed === speed,
                                label: speed === 1 ? labels.normal : `${speed}×`,
                                onselect: () => { state.speed = speed; }
                            })),
                            state: menu,
                            [tooltip.menu.panel]: { class: 'player-speeds' },
                            [tooltip.menu.trigger]: {
                                'aria-label': labels.speed,
                                class: 'button --surface player-button',
                                title: labels.speed
                            }
                        },
                        glyph(gear)
                    )}
                    ${control({
                        label: () => state.full ? labels.leave : labels.full,
                        onclick: media.fullscreen
                    }, () => glyph(state.full ? collapse : expand))}
                `)}
            </div>
        </div>
    `;
});
