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
    onconfirm: VoidFunction;
    text: string;
    title: string;
};


let uid = 0;


// One dialog for every question its host asks before something is lost: 'ask()' opens it on what it says, and
// 'onconfirm' runs only once its action is pressed. Cancel, Escape and a press outside all leave things as they were.
// 'render()' places it, carrying the remaining attributes.
const confirm = ({ cancel = 'Cancel', ...attributes }: A = {}) => {
    let id = `confirm-${++uid}`,
        proceed: VoidFunction | null = null,
        state = reactive({ action: '', active: false, text: '', title: '' });

    function ask({ action, onconfirm, text, title }: Question) {
        state.action = action;
        state.text = text;
        state.title = title;
        proceed = onconfirm;
        state.active = true;
    }

    function settle(go: boolean) {
        let next = proceed;

        proceed = null;
        state.active = false;

        if (go) {
            next?.();
        }
    }

    let render = () => overlay(
        {
            'aria-describedby': `${id}-text`,
            'aria-labelledby': `${id}-title`,
            class: '--surface confirm',
            role: 'alertdialog',
            ...attributes,
            drag: false,
            ondismiss: () => {
                proceed = null;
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

    return { ask, render };
};


export default confirm;
export type { Question };
