import { reactive } from '@esportsplus/reactivity';


type State = {
    // Whether its keys work from anywhere around the player, as in a dialog holding nothing else, rather than only
    // while the focus is in it.
    active: boolean;
    // Seconds loaded, reported by the video.
    buffered: number;
    captions: boolean;
    // Reported by the video, once it has played to its end.
    ended: boolean;
    // Whether it fills the screen, reported by the browser.
    full: boolean;
    // Which of the items is on.
    index: number;
    // Seconds long, reported by the video.
    length: number;
    muted: boolean;
    // Starts out 'false' to play on its own. Turns back to 'true' where the browser won't play it unasked.
    paused: boolean;
    speed: number;
    // Seconds in.
    time: number;
    // 0 to 1.
    volume: number;
};


// Everything about a player. Writing 'captions', 'index', 'muted', 'paused', 'speed', 'time' or 'volume' changes what
// it does, and each follows what's done with its controls.
export default ({
    active = false,
    captions = false,
    index = 0,
    muted = false,
    paused = true,
    speed = 1,
    time = 0,
    volume = 1
}: Partial<Omit<State, 'buffered' | 'ended' | 'full' | 'length'>> = {}): State => reactive({
    active,
    buffered: 0,
    captions,
    ended: false,
    full: false,
    index,
    length: 0,
    muted,
    paused,
    speed,
    time,
    volume
});


export type { State };
