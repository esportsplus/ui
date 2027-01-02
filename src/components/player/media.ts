import { effect, onCleanup, reactive } from '@esportsplus/reactivity';
import type { Renderable } from '@esportsplus/template';
import type { State } from './state';


type Item = {
    // Drawn under its timestamps, for whatever goes with it.
    content?: () => Renderable<unknown>;
    // The picture shown until it plays.
    poster?: string;
    // How long it is, until the video itself says.
    seconds?: number;
    // Has no sound, so there's nothing to turn down.
    silent?: boolean;
    src: string;
    // What happens in it, in order, also shown over it as its captions.
    timestamps?: { seconds: number; text: string }[];
    title: string;
};

type Labels = typeof LABELS;

type Media = ReturnType<typeof media>;

type Options = {
    items: Item[];
    labels?: Partial<Labels>;
    // Told of each video played to its end.
    onend?: (item: Item) => void;
    state: State;
};


const LABELS = {
    captions: 'Captions',
    close: 'Close player',
    full: 'Full screen',
    leave: 'Exit full screen',
    mute: 'Mute',
    next: 'Next video',
    normal: 'Normal speed',
    pause: 'Pause',
    play: 'Play',
    previous: 'Previous video',
    replay: 'Replay',
    seek: 'Seek',
    speed: 'Playback speed',
    timestamps: 'Timestamps',
    unmute: 'Unmute',
    volume: 'Volume'
};

// How long the controls stay over a playing video once it's left alone (ms).
const LINGER = 2_500;


const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));


// What's playing and how it stands, shared by the player's parts.
const media = ({ items, labels, onend, state }: Options) => {
    let frame = 0,
        menu = reactive({ active: false }),
        // The time last read off the video: any other in the state was written there, to go to.
        read = 0,
        screen: HTMLElement | undefined,
        timer: ReturnType<typeof setTimeout> | undefined,
        video: HTMLVideoElement | undefined,
        view = reactive({ awake: false, started: false, timestamp: -1 });

    // A video the player has put on, until it's taken off.
    function connect(element: HTMLVideoElement, item: Item) {
        // Only the first starts partway in.
        let start = video ? 0 : state.time;

        video = element;
        state.buffered = 0;
        state.ended = view.started = false;
        state.length = item.seconds ?? 0;

        if (start) {
            element.currentTime = start;
        }

        sync();

        element.onended = () => {
            state.ended = true;
            onend?.(item);
        };
        element.onloadedmetadata = () => {
            if (Number.isFinite(element.duration)) {
                state.length = element.duration;
            }
        };
        // Read off the video, as these come late enough for it to have been paused or played again since.
        element.onpause = () => {
            state.paused = element.paused;
        };
        element.onplay = () => {
            state.ended = false;
            state.paused = element.paused;
            view.started = true;
            wake();
        };
        element.onprogress = () => {
            let { buffered } = element;

            state.buffered = buffered.length ? buffered.end(buffered.length - 1) : 0;
        };
        element.ontimeupdate = sync;
        element.onvolumechange = () => {
            state.muted = element.muted;
            state.volume = element.volume;
        };

        effect(() => {
            element.muted = state.muted;
            element.volume = clamp(state.volume, 1);
        });
        effect(() => {
            element.defaultPlaybackRate = element.playbackRate = state.speed;
        });
        effect(() => state.time, (time) => {
            if (time !== read) {
                seek(time);
            }
        });
        effect(() => state.paused, (paused) => {
            if (paused) {
                element.pause();
            }
            else if (element.paused) {
                element.play().catch(() => {
                    if (video === element) {
                        state.paused = true;
                    }
                });
            }
        });

        onCleanup(() => {
            element.onended = element.onloadedmetadata = element.onpause = element.onplay = element.onprogress
                = element.ontimeupdate = element.onvolumechange = null;
            element.pause();
            sleep();
        });
    }

    function fullscreen() {
        if (document.fullscreenElement) {
            void document.exitFullscreen();
        }
        else if (screen?.requestFullscreen) {
            void screen.requestFullscreen();
        }
        // An iPhone shows nothing but a video that way, in its own player.
        else {
            (video as HTMLVideoElement & { webkitEnterFullscreen?: () => void } | undefined)?.webkitEnterFullscreen?.();
        }
    }

    function item() {
        return items[clamp(state.index, items.length - 1)];
    }

    function seek(seconds: number) {
        if (video) {
            video.currentTime = state.length ? clamp(seconds, state.length) : Math.max(0, seconds);
            state.ended = false;
            sync();
        }
    }

    function shown() {
        return view.awake || !view.started || state.paused || menu.active;
    }

    function sleep() {
        clearTimeout(timer);
        view.awake = false;
    }

    function sync() {
        if (video) {
            state.time = read = video.currentTime;
            view.timestamp = item().timestamps?.findLastIndex(({ seconds }) => seconds <= read) ?? -1;
        }
    }

    // Moves the line along smoothly, which the video's own 'timeupdate' is too seldom for, while there's one to see.
    function tick() {
        cancelAnimationFrame(frame);
        sync();

        if (video && !video.paused && shown()) {
            frame = requestAnimationFrame(tick);
        }
    }

    function wake() {
        clearTimeout(timer);
        view.awake = true;
        timer = setTimeout(sleep, LINGER);
        tick();
    }

    return {
        connect,
        fullscreen,
        // Plays the item that many places along.
        go: (by: number) => {
            state.index += by;
            state.paused = false;
        },
        has: (by: number) => state.index + by in items,
        item,
        items,
        labels: { ...LABELS, ...labels },
        // The speeds', which hold the controls up while they're open.
        menu,
        // What holds the video and its controls, which goes full screen whole.
        mount: (element: HTMLElement) => {
            screen = element;

            return () => {
                cancelAnimationFrame(frame);
                clearTimeout(timer);
            };
        },
        // Back on, it's loud enough to hear.
        mute: () => {
            state.muted = !state.muted;

            if (!state.muted && !state.volume) {
                state.volume = 1;
            }
        },
        // Plays on from there.
        play: (seconds: number) => {
            seek(seconds);
            state.paused = false;
        },
        seek,
        shown,
        sleep,
        state,
        toggle: () => {
            state.paused = !state.paused;
        },
        view,
        wake
    };
};


export default media;
export type { Item, Labels, Media, Options };
