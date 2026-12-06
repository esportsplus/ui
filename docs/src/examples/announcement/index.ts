import { flush, reactive } from '@esportsplus/reactivity';
import { html, type Renderable } from '@esportsplus/template';
import { announcement, icon } from '@esportsplus/ui/components';
import bolt from '@esportsplus/ui/svg/bolt.svg';
import close from '@esportsplus/ui/svg/close.svg';
import 'docs/examples/announcement/scss/index.scss';


const STATS = [
    ['Requests', '1.2M'],
    ['Latency', '84 ms'],
    ['Errors', '0.02%']
];

const STORAGE_KEY = 'esportsplus-ui:announcement-dismissed';


function again(state: { active: boolean }, onclick: () => void) {
    return html`
        <button
            class='announcement-demo-again --surface ${() => !state.active && '--active'}'
            type='button'
            ${{ inert: () => state.active, onclick }}
        >
            Show again
        </button>
    `;
}

// The banner is only the animated container; the bar, its contents and the close button are the site's own.
function bar(modifier: string, content: Renderable<unknown>, ondismiss: () => void) {
    return html`
        <div class='announcement-demo-bar ${modifier}'>
            ${content}
            <button
                aria-label='Dismiss announcement'
                class='announcement-demo-close'
                type='button'
                onclick=${ondismiss}
            >
                <svg aria-hidden='true' class='announcement-demo-close-icon'><use href='${close}' /></svg>
            </button>
        </div>
    `;
}

function dismissed() {
    try {
        return sessionStorage.getItem(STORAGE_KEY) === '1';
    }
    catch {
        return false;
    }
}

// The state written just before lands first, so the target is no longer inert.
function focus(frame: HTMLElement | undefined, selector: string) {
    flush();
    frame?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
}

function remember(value: boolean) {
    try {
        if (value) {
            sessionStorage.setItem(STORAGE_KEY, '1');
        }
        else {
            sessionStorage.removeItem(STORAGE_KEY);
        }
    }
    catch {
        // Private windows can refuse storage; the banner just won't remember.
    }
}


export default {
    name: 'announcement',
    variants: [
        {
            render: () => {
                let frame: HTMLElement | undefined,
                    state = reactive({ active: false });

                return html`
                    <div
                        class='announcement-demo --surface'
                        ${{
                            onconnect: (element: HTMLElement) => {
                                frame = element;
                            },
                            // Opens once it has painted closed, so the entrance is a real transition.
                            onfirstpaint: () => {
                                state.active = !dismissed();
                            }
                        }}
                    >
                        ${announcement({ 'aria-label': 'Announcement', role: 'region', state }, () => bar(
                            '',
                            html`
                                ${icon({ 'aria-hidden': 'true' }, bolt)}
                                <p class='announcement-demo-text'>Deploys now build twice as fast.</p>
                                <a class='announcement-demo-link' href='#changelog'>See what changed</a>
                            `,
                            () => {
                                let focused = frame?.querySelector('.announcement')?.contains(document.activeElement);

                                state.active = false;
                                remember(true);

                                // The close button is going away; hand focus to the one way back.
                                if (focused) {
                                    focus(frame, '.announcement-demo-again');
                                }
                            }
                        ))}

                        <div class='announcement-demo-nav'>
                            <span class='announcement-demo-brand'>Northwind</span>
                            <span>Overview</span>
                            <span class='announcement-demo-muted'>Deployments</span>
                            <span class='announcement-demo-muted'>Settings</span>
                            <span aria-hidden='true' class='announcement-demo-avatar --surface'></span>
                        </div>
                        <div class='announcement-demo-body'>
                            <h3 class='announcement-demo-heading'>Overview</h3>
                            <p class='announcement-demo-muted'>Three deploys today, all healthy.</p>
                            <div class='announcement-demo-stats'>
                                ${STATS.map(([name, value]) => html`
                                    <div class='announcement-demo-stat --surface'>
                                        <p class='announcement-demo-muted'>${name}</p>
                                        <p class='announcement-demo-value'>${value}</p>
                                    </div>
                                `)}
                            </div>
                        </div>

                        ${again(state, () => {
                            state.active = true;
                            remember(false);
                            focus(frame, '.announcement-demo-close');
                        })}
                    </div>
                `;
            },
            title: 'dashboard'
        },
        {
            render: () => {
                let state = reactive({ active: true });

                return html`
                    <div class='announcement-demo --surface announcement-demo--short'>
                        ${announcement({ 'aria-label': 'Maintenance', role: 'region', state }, () => bar(
                            'announcement-demo-bar--blue',
                            html`<p class='announcement-demo-text'>Scheduled maintenance on Sunday from 02:00 to 03:00 UTC.</p>`,
                            () => state.active = false
                        ))}
                        ${again(state, () => state.active = true)}
                    </div>
                `;
            },
            title: 'blue, no link'
        }
    ]
};
