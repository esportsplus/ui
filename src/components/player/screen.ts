import { component, html, type Attributes } from '@esportsplus/template';
import { control, glyph, pill } from './control';
import controls from './controls';
import type { Media } from './media';
import cross from '@esportsplus/ui/svg/close.svg';


// How far an arrow key goes (s).
const JUMP = 2;


// A video with its controls over it, which show while it's paused, and while it's pointed at or its keys are used. A
// press on it focuses it, for its keys.
export default component(({ close, media, ...attributes }: Attributes & { close?: Attributes; media: Media }) => {
    let root: HTMLElement | undefined,
        { state, view } = media;

    function keydown(e: KeyboardEvent) {
        let focused = document.activeElement,
            player = root?.closest('.player');

        if (
            e.altKey || e.ctrlKey || e.defaultPrevented || e.metaKey || media.menu.active || !player
            || !(player.contains(focused) || (state.active && (!focused || focused.contains(player))))
        ) {
            return;
        }

        // Its keys on a button of theirs count as using them.
        if (root?.contains(focused)) {
            media.wake();
        }

        switch (e.key) {
            case ' ':
                // It presses a button that has the focus.
                if (focused?.closest('button')) {
                    return;
                }

                media.toggle();
                break;
            case 'ArrowLeft':
                media.seek(state.time - JUMP);
                break;
            case 'ArrowRight':
                media.seek(state.time + JUMP);
                break;
            case 'c':
                state.captions = !state.captions;
                break;
            case 'f':
                media.fullscreen();
                break;
            case 'k':
                media.toggle();
                break;
            case 'm':
                if (media.item().silent) {
                    return;
                }

                media.mute();
                break;
            default:
                return;
        }

        e.preventDefault();
        media.wake();
    }

    function paused() {
        return state.paused && view.started && '--paused';
    }

    function video() {
        let item = media.item();

        return html`
            <video
                aria-label='${item.title}'
                class='player-video'
                playsinline
                src='${item.src}'
                ${item.poster !== undefined && { poster: item.poster }}
                ${{ onconnect: (element: HTMLVideoElement) => media.connect(element, item) }}
            ></video>
        `;
    }

    return html`
        <div
            class='player-screen ${() => media.shown() && '--awake'} ${paused}'
            tabindex='-1'
            ${attributes}
            ${{
                onconnect: (element: HTMLElement, on) => {
                    let over = (e: Event) => (e.target as Element).classList.contains('player-video'),
                        touched = false;

                    root = element;

                    on(element, 'click', (e: MouseEvent) => {
                        if ((e.target as Element).closest('.player-close button')) {
                            if (state.full) {
                                void document.exitFullscreen();
                            }
                        }
                        // A tap on a phone brings the controls up first.
                        else if (over(e) && !touched) {
                            media.toggle();
                        }
                    }, { direct: true });
                    on(element, 'dblclick', (e: MouseEvent) => {
                        if (over(e)) {
                            media.fullscreen();
                        }
                    }, { direct: true });
                    // Reached by the keyboard, they have to be seen.
                    on(element, 'focusin', media.wake, { direct: true });
                    on(element, 'fullscreenchange', () => {
                        state.full = document.fullscreenElement === element;
                    }, { direct: true });
                    on(element, 'pointerdown', (e: PointerEvent) => {
                        touched = e.pointerType !== 'mouse' && !media.shown();
                        media.wake();
                    }, { direct: true });
                    on(element, 'pointerleave', (e: PointerEvent) => {
                        if (e.pointerType === 'mouse') {
                            media.sleep();
                        }
                    }, { direct: true });
                    on(element, 'pointermove', media.wake, { direct: true });

                    return media.mount(element);
                },
                onwindowkeydown: keydown
            }}
        >
            ${video}
            ${() => state.captions && media.item().timestamps?.length && html`
                <p class='player-captions'><span>${() => media.item().timestamps?.[view.timestamp]?.text}</span></p>
            `}
            ${controls({ media })}
            ${close && html`
                <div class='player-close'>
                    ${pill(control({ label: media.labels.close, ...close }, glyph(cross)))}
                </div>
            `}
        </div>
    `;
});
