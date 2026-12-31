import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import overlay from '~/components/overlay';
import '~/components/button/scss/index.scss';
import './scss/index.scss';


type A = Parameters<typeof overlay>[0] & {
    // The way back.
    cancel?: string;
    drag?: never;
    ondismiss?: never;
    state?: never;
};

type Question = {
    // What the button that goes ahead says.
    action: string;
    // Called once however the question ends: true if its action was pressed, false for anything else.
    onclick: (go: boolean) => unknown;
    text: string;
    title: string;
};


let uid = 0;


// One dialog for every question its host asks before something is lost: 'ask()' opens it on what it says, and
// 'onclick' is told whether to go ahead. Cancel, Escape, a press outside, 'cancel()' and a newer question all say no.
// 'render()' places it, carrying the remaining attributes.
const confirm = ({ cancel = 'Cancel', ...attributes }: A = {}) => {
    let answer: Question['onclick'] | null = null,
        id = `confirm-${++uid}`,
        state = reactive({ action: '', active: false, text: '', title: '' });

    function ask({ action, onclick, text, title }: Question) {
        settle(false);
        answer = onclick;
        state.action = action;
        state.text = text;
        state.title = title;
        state.active = true;
    }

    function settle(go: boolean) {
        let next = answer;

        answer = null;
        state.active = false;
        next?.(go);
    }

    let render = () => overlay(
        {
            'aria-describedby': `${id}-text`,
            'aria-labelledby': `${id}-title`,
            class: '--surface confirm',
            role: 'alertdialog',
            ...attributes,
            drag: false,
            // Closed here rather than by the overlay, which would close a question 'onclick' asks next along with it.
            ondismiss: () => {
                settle(false);
                return false;
            },
            state
        },
        () => html`
            <div class='--surface confirm-body'>
                <h2 class='confirm-title' id='${id}-title'>${() => state.title}</h2>
                <p class='confirm-text' id='${id}-text'>${() => state.text}</p>
            </div>
            <div class='confirm-actions'>
                <button class='button --surface button--surface confirm-cancel' type='button' ${{ onclick: () => settle(false) }}>
                    ${cancel}
                </button>
                <button class='button confirm-continue' type='button' ${{ onclick: () => settle(true) }}>
                    ${() => state.action}
                </button>
            </div>
        `
    );

    return { ask, cancel: () => settle(false), render };
};


export default confirm;
export type { Question };
