import { reactive } from '@esportsplus/reactivity';
import { html } from '@esportsplus/template';
import { icon, inlineEdit } from '@esportsplus/ui/components';
import type { Status } from '@esportsplus/ui/components/inline-edit';
import check from '@esportsplus/ui/svg/check.svg';
import 'docs/examples/inline-edit/scss/index.scss';


const SAVED_FOR = 1600;


// Stands in for the request, which never takes the same time twice.
function request() {
    return new Promise<void>((resolve) => {
        setTimeout(resolve, 650 + Math.random() * 350);
    });
}


export default {
    name: 'inline-edit',
    variants: [
        {
            render: () => {
                let status = reactive({ saved: false }),
                    timer: ReturnType<typeof setTimeout> | undefined;

                function saved() {
                    status.saved = true;
                    clearTimeout(timer);
                    timer = setTimeout(() => {
                        status.saved = false;
                    }, SAVED_FOR);
                }

                return html`
                    <section aria-label='Profile' class='inline-edit-demo --surface'>
                        <div class='inline-edit-demo-header'>
                            <span aria-hidden='true' class='inline-edit-demo-avatar --surface'>AM</span>
                            <span aria-hidden='true' class='inline-edit-demo-saved ${() => status.saved && '--active'}'>
                                ${icon({ class: 'inline-edit-demo-saved-icon' }, check)}
                                Saved
                            </span>
                            <span aria-live='polite' class='inline-edit-demo-live'>${() => status.saved && 'Saved'}</span>
                        </div>
                        ${inlineEdit({
                            class: 'inline-edit-demo-name',
                            label: 'Name',
                            onsave: saved,
                            placeholder: 'Add your name',
                            value: 'Ava Moreno'
                        })}
                        <p class='inline-edit-demo-handle'>@ava · Lisbon</p>
                        ${inlineEdit({
                            class: 'inline-edit-demo-bio',
                            label: 'Bio',
                            multiline: true,
                            onsave: saved,
                            placeholder: 'Add a short bio',
                            value: 'Design engineer. Builds the small interactions nobody notices until they are missing.'
                        })}
                    </section>
                `;
            },
            title: 'profile'
        },
        {
            render: () => {
                let state = reactive({ editing: false, saved: false, value: '' });

                return html`
                    <div class='inline-edit-demo --surface inline-edit-demo--plain'>
                        ${inlineEdit({ label: 'Project name', placeholder: 'Untitled project', state })}
                        <span class='inline-edit-demo-handle'>
                            ${() => state.editing ? 'Editing… Enter saves, Escape cancels' : `Value: ${state.value || '(empty)'}`}
                        </span>
                    </div>
                `;
            },
            title: 'empty + observed state'
        },
        {
            render: () => html`
                <article aria-label='Trip notes' class='inline-edit-demo --surface inline-edit-demo--page'>
                    ${inlineEdit({
                        class: 'inline-edit--seamless inline-edit-demo-title',
                        label: 'Title',
                        onsave: request,
                        placeholder: 'Untitled',
                        value: 'Trip notes'
                    })}
                    ${inlineEdit({
                        class: 'inline-edit--seamless inline-edit-demo-bio',
                        label: 'Note',
                        multiline: true,
                        onsave: request,
                        placeholder: 'Start writing',
                        status: true,
                        value: 'Pack light this time. Two shirts, the grey jacket, and the charger that actually works.'
                    })}
                </article>
            `,
            title: 'save status'
        },
        {
            render: () => html`
                <div class='inline-edit-demo --surface inline-edit-demo--plain'>
                    ${inlineEdit({ label: 'Unsaved', status: reactive<Status>({ phase: 'unsaved', savedAt: null }), value: 'Edited, not saved yet' })}
                    ${inlineEdit({ label: 'Saving', status: reactive<Status>({ phase: 'saving', savedAt: null }), value: 'On its way' })}
                    ${inlineEdit({ label: 'Saved', status: reactive<Status>({ phase: 'saved', savedAt: Date.now() - 12 * 60_000 }), value: 'Saved a while ago' })}
                </div>
            `,
            title: 'save status states'
        }
    ]
};
