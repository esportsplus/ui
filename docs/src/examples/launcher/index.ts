import { reactive, ReactiveArray } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import { icon, launcher, sortable } from '@esportsplus/ui/components';
import type { Entry } from 'docs/types';
import bellSvg from '@esportsplus/ui/svg/bell.svg';
import bookSvg from '@esportsplus/ui/svg/book.svg';
import calendarSvg from '@esportsplus/ui/svg/calendar.svg';
import chatSvg from '@esportsplus/ui/svg/chat.svg';
import creditCardSvg from '@esportsplus/ui/svg/credit-card.svg';
import folderSvg from '@esportsplus/ui/svg/folder.svg';
import gearSvg from '@esportsplus/ui/svg/gear.svg';
import gridSvg from '@esportsplus/ui/svg/grid.svg';
import homeSvg from '@esportsplus/ui/svg/home.svg';
import inboxSvg from '@esportsplus/ui/svg/inbox.svg';
import mailSvg from '@esportsplus/ui/svg/mail.svg';
import mapSvg from '@esportsplus/ui/svg/map.svg';
import musicSvg from '@esportsplus/ui/svg/music.svg';
import paletteSvg from '@esportsplus/ui/svg/palette.svg';
import phoneSvg from '@esportsplus/ui/svg/phone.svg';
import starSvg from '@esportsplus/ui/svg/star.svg';
import userSvg from '@esportsplus/ui/svg/user.svg';
import 'docs/examples/launcher/scss/index.scss';


type App = { href: string; label: string };


// The quick row and the launcher in the 'quick links' example trade tiles under this.
const SHORTCUTS = 'launcher-demo-shortcuts';


let state = reactive({ last: 'press a tile to open it' });


function apps(): App[] {
    return [
        { href: homeSvg, label: 'Home' },
        { href: mailSvg, label: 'Mail' },
        { href: calendarSvg, label: 'Calendar' },
        { href: musicSvg, label: 'Music' },
        { href: mapSvg, label: 'Maps' },
        { href: chatSvg, label: 'Messages' },
        { href: phoneSvg, label: 'Phone' },
        { href: folderSvg, label: 'Files' },
        { href: gearSvg, label: 'Settings' }
    ];
}

// Out of order on purpose, since an alphabetical launcher files them by letter.
function catalog(): App[] {
    return [
        ...apps(),
        { href: bellSvg, label: 'Alerts' },
        { href: bookSvg, label: 'Books' },
        { href: creditCardSvg, label: 'Wallet' },
        { href: inboxSvg, label: 'Inbox' },
        { href: paletteSvg, label: 'Palette' },
        { href: starSvg, label: 'Starred' },
        { href: userSvg, label: 'Contacts' }
    ];
}

// The button a tile holds, and the quick row shows. The launcher closes itself once it is pressed.
function control(app: App) {
    return html`
        <button
            aria-label='${app.label}'
            class='button --surface launcher-demo-control'
            type='button'
            ${{
                onclick: () => {
                    state.last = `opened ${app.label}`;
                }
            }}
        >
            ${icon({ 'aria-hidden': 'true' }, app.href)}
        </button>
    `;
}

// A card of quick links trading tiles with a launcher under one sortable group. Lifted, the launcher grows out of its
// button over the card; inline, it unfolds under the card, in the page.
function links(inline: boolean) {
    let all = apps(),
        drawer = new ReactiveArray(all.slice(3)),
        quick = new ReactiveArray(all.slice(0, 3)),
        sorted = reactive({ last: 'drag a tile out of the launcher into the row; drop one on the grid button, or off the row, to put it back' });

    function name(items: ReactiveArray<App>) {
        return items === quick ? 'Quick links' : 'Launcher';
    }

    // Fires on the list the drag started from, with both ends: the place to persist the arrangement.
    function onsort(app: App, from: number, to: number, source: ReactiveArray<App>, target: ReactiveArray<App>) {
        sorted.last = `${app.label}: ${name(source)} #${from + 1} → ${name(target)} #${to + 1}`;
    }

    let options = {
            [launcher.trigger]: { class: 'button --surface launcher-demo-trigger' },
            control,
            group: SHORTCUTS,
            items: drawer,
            onsort,
            search: false
        },
        parts = inline
            ? launcher.inline(options, trigger())
            : { panel: undefined, trigger: launcher({ ...options, axis: 'y' }, trigger()) },
        row = sortable(quick, (app, attributes) => html`
            <div class='launcher-demo-shortcut' ${attributes}>
                ${control(app)}
                <span aria-hidden='true' class='launcher-demo-shortcut-label'>${app.label}</span>
            </div>
        `, { group: SHORTCUTS, onsort, ...launcher.returns<App>(SHORTCUTS) });

    return html`
        <div class='launcher-demo'>
            <div class='launcher-demo-stack'>
                <div class='launcher-demo-card --surface'>
                    <div class='launcher-demo-head'>
                        <span>Quick links</span>
                        ${parts.trigger}
                    </div>
                    <div class='launcher-demo-row' ${row.attributes}>
                        ${row.render()}
                    </div>
                </div>
                ${parts.panel}
            </div>
            <span class='launcher-demo-status'>${() => sorted.last}</span>
        </div>
    `;
}

function trigger() {
    return icon({ 'aria-hidden': 'true' }, gridSvg);
}


export default {
    name: 'launcher',
    variants: [
        {
            render: () => html`
                <div class='launcher-demo'>
                    ${launcher({ [launcher.trigger]: { class: 'button --surface launcher-demo-trigger' }, axis: 'y', control, items: apps() }, trigger())}
                    <span class='launcher-demo-status'>${() => state.last}</span>
                </div>
            `,
            title: 'default'
        },
        {
            render: () => html`
                <div class='launcher-demo'>
                    ${launcher({ [launcher.trigger]: { class: 'button --surface launcher-demo-trigger' }, axis: 'y', control, items: apps(), search: false }, trigger())}
                    <span class='launcher-demo-status'>${() => state.last}</span>
                </div>
            `,
            title: 'no search'
        },
        {
            render: () => html`
                <div class='launcher-demo launcher-demo--alphabetical'>
                    ${launcher({ [launcher.trigger]: { class: 'button --surface launcher-demo-trigger' }, alphabetical: true, axis: 'y', control, items: catalog() }, trigger())}
                    <span class='launcher-demo-status'>${() => state.last}</span>
                </div>
            `,
            title: 'alphabetical'
        },
        {
            render: () => links(false),
            title: 'quick links (sortable group)'
        },
        {
            render: () => links(true),
            title: 'quick links · inline'
        }
    ]
} satisfies Entry;
