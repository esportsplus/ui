import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import { toaster as createToaster } from '@esportsplus/ui/components';
import toast, { toaster, placement } from 'docs/components/toaster';


const PLACEMENTS = ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'];


function dismiss(): void {
    inbox.toast.dismiss();
}


// A second stack that dims the page while it holds toasts, stays fanned out under a header, and scrolls once it
// outgrows the screen; a click on the backdrop, or the header's button, dismisses them all.
let inbox = createToaster({
    [createToaster.backdrop]: { onclick: dismiss },
    backdrop: true,
    class: 'toaster--n',
    expanded: true,
    header: () => html`
        <button class='button --surface button--surface' type='button' onclick=${dismiss}>Dismiss all</button>
    `,
    scrollable: true
});

let burst = 0,
    timer: { active: boolean, duration: number } | undefined;


// The action is part of the content, so it closes its own toast through the state it is given.
let action = () => toast((state) => html`
    <div class='toast-text'>
        <span class='toast-title'>Message archived.</span>
        <span class='toast-description'>Undo closes this toast through its own state.</span>
    </div>
    <button
        class='button --surface toast-action'
        type='button'
        onclick='${() => {
            state.active = false;
            toast(() => 'Message restored.');
        }}'
    >
        Undo
    </button>
`);

let detail = () => toast(() => html`
    <div class='toast-text'>
        <span class='toast-title'>Saved successfully.</span>
        <span class='toast-description'>Your changes are live.</span>
    </div>
`);


export default {
    name: 'toast',
    variants: [
        {
            render: () => html`
                <div style='display: flex; flex-wrap: wrap; gap: var(--size-400);'>
                    <button class='button --surface' type='button' onclick='${() => toast(() => 'A plain message.')}'>message</button>
                    <button class='button --surface' type='button' onclick='${detail}'>title + description</button>
                    <button class='button --surface' type='button' onclick='${action}'>with action</button>
                    <button class='button --surface' type='button' onclick='${() => toast({ duration: 0 }, () => 'Stays until dismissed.')}'>persistent</button>
                    <button class='button --surface' type='button' onclick='${() => toast({ dismissible: false }, () => 'No close button.')}'>not dismissible</button>
                    <button class='button --surface' type='button' onclick='${() => toast({ class: 'toast--glass' }, () => 'Frosted over the page.')}'>glass</button>
                    <button
                        class='button --surface'
                        type='button'
                        onclick='${() => {
                            for (let i = 0; i < 6; i++) {
                                toast(() => `Notification ${++burst}`);
                            }
                        }}'
                    >
                        burst of 6
                    </button>
                    <button class='button --surface' type='button' onclick='${() => toaster.toast.dismiss()}'>dismiss all</button>
                </div>
            `,
            title: 'content'
        },
        {
            render: () => html`
                <div style='display: flex; flex-direction: column; gap: var(--size-400);'>
                    <div style='display: flex; flex-wrap: wrap; gap: var(--size-400);'>
                        <button
                            class='button --surface'
                            type='button'
                            onclick='${() => {
                                timer = reactive({ active: true, duration: 8000 });
                                toast({ state: timer }, () => html`
                                    <svg aria-hidden='true' class='toast-ring' viewBox='0 0 20 20'>
                                        <circle cx='10' cy='10' r='8' />
                                        <circle cx='10' cy='10' r='8' />
                                    </svg>
                                    <span>Closing in <span class='toast-seconds'></span>s.</span>
                                `);
                            }}'
                        >
                            show
                        </button>
                        <button
                            class='button --surface'
                            type='button'
                            onclick='${() => {
                                if (timer?.active) {
                                    timer.duration += 4000;
                                }
                            }}'
                        >
                            +4 seconds
                        </button>
                    </div>
                    <span style='color: var(--color-text-300); font-size: 14px;'>
                        The toast exposes its clock as '--progress' (0 to 1) and '--seconds'; this ring and
                        count are the content's own CSS. Only the front toast counts down, and it stops while the stack
                        is hovered. Adding to 'state.duration' keeps the time already spent.
                    </span>
                </div>
            `,
            title: 'countdown'
        },
        {
            render: () => html`
                <div style='display: flex; flex-wrap: wrap; gap: var(--size-400);'>
                    ${PLACEMENTS.map((value) => html`
                        <button
                            class='button --surface ${() => placement.value === value && '--active'}'
                            type='button'
                            onclick='${() => {
                                placement.value = value;
                                toast(() => `toaster--${value}`);
                            }}'
                        >
                            ${value}
                        </button>
                    `)}
                </div>
            `,
            title: 'placement'
        },
        {
            render: () => html`
                <div style='display: flex; gap: var(--size-400);'>
                    <button
                        class='button --surface'
                        type='button'
                        onclick='${() => toaster.promise({ pending: 'Saving…', success: 'Saved' }, new Promise((resolve) => setTimeout(resolve, 1500)))}'
                    >
                        Save
                    </button>
                    <button
                        class='button --surface'
                        type='button'
                        onclick='${() => toaster.promise({ pending: 'Saving…', success: 'Saved' }, new Promise((_, reject) => setTimeout(reject, 1500)))}'
                    >
                        Save, then fail
                    </button>
                </div>
            `,
            title: 'promise'
        },
        {
            render: () => html`
                ${inbox.content}
                <button
                    class='button --surface'
                    type='button'
                    onclick='${() => {
                        for (let i = 1; i <= 12; i++) {
                            inbox.toast({ duration: 0 }, () => `Notice ${i} of 12, kept until dismissed.`);
                        }
                    }}'
                >
                    Show 12
                </button>
            `,
            title: 'backdrop + expanded + header + scrollable'
        }
    ]
};
