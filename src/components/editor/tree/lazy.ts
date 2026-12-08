import { html, type Attributes } from '@esportsplus/template';
import loading from '~/components/loading';
import type { FileTreeElement as Element } from '.';


type Load = (element: Element) => Promise<Element[]>;

// 'empty' stands under an open root holding nothing.
type Notice = { reason: string; type: 'error' } | { type: 'empty' | 'loading' };

type Settled = (id: string, children: Element[] | null) => void;


function reason(error: unknown) {
    return (error instanceof Error ? error.message : typeof error === 'string' ? error : '') || `Couldn't load this folder`;
}


// Children of folders that aren't known until they open, fetched once per folder at a time. A failure holds until
// it's forgotten, which closing the folder does, so reopening it tries again.
class Loader {
    private load: Load;
    private notices = new Map<string, Notice>();
    private settled: Settled;
    // Each load under way by its notice, so a jump can wait on it.
    private waits = new WeakMap<Notice, Promise<void>>();


    constructor(load: Load, settled: Settled) {
        this.load = load;
        this.settled = settled;
    }


    // Drops a failure so the next request loads again; true when there was one.
    forget(id: string) {
        if (this.notices.get(id)?.type !== 'error') {
            return false;
        }

        this.notices.delete(id);

        return true;
    }

    // What the folder shows in place of its children, starting the load when none is under way.
    request(element: Element) {
        let id = element.id,
            notice = this.notices.get(id);

        if (notice) {
            return notice;
        }

        let pending: Notice = { type: 'loading' };

        this.notices.set(id, pending);
        this.waits.set(pending, this.load(element).then(
            (children) => {
                if (this.notices.get(id) === pending) {
                    this.notices.delete(id);
                    this.settled(id, children);
                }
            },
            (error: unknown) => {
                if (this.notices.get(id) === pending) {
                    this.notices.set(id, { reason: reason(error), type: 'error' });
                    this.settled(id, null);
                }
            }
        ));

        return pending;
    }

    // Settles once the folder's children have arrived or failed to, starting the load when none is under way; at
    // once when a failure holds.
    wait(element: Element) {
        return this.waits.get(this.request(element)) ?? Promise.resolve();
    }
}


// Stands in the row under a folder while its children load, or says why they couldn't, or that a root holds
// nothing; the error row retries.
const placeholder = (notice: Notice, ...attributes: Attributes[]) => html`
    <div
        class='file-tree-row file-tree-row--notice'
        role='treeitem'
        ${notice.type === 'error' ? { class: 'file-tree-row--error' } : notice.type === 'loading' && { 'aria-busy': 'true' }}
        ${attributes}
    >
        <span aria-hidden='true' class='file-tree-twistie'></span>
        ${notice.type === 'error'
            ? html`
                <span class='file-tree-name' title='${notice.reason}'>${notice.reason}</span>
                <span class='file-tree-badge'>Retry</span>
            `
            : notice.type === 'loading'
                ? html`
                    ${loading({ 'aria-hidden': 'true', class: 'file-tree-spinner' })}
                    <span class='file-tree-name'>Loading…</span>
                `
                : html`<span class='file-tree-name'>No files</span>`}
    </div>
`;


export default Loader;
export { placeholder };
export type { Load, Notice };
