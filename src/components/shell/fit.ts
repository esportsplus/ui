import { effect, root, untrack } from '@esportsplus/reactivity';
import { observer } from '~/shared/resize';
import { findGroup, FIT, MIN_FRACTION, parent, type Layout, type Node } from './model';
import type state from './model';


// The most of its split a fitted group takes, so the panes it shares the split with keep some room on a short screen.
const MOST = 0.8;


// The panel's content, as a height from the top of the group's body: down to the end of the panel's last child in flow,
// plus the panel's own bottom padding and border. A scrolled panel measures as if it weren't. A last child that
// stretches to fill its panel measures as the panel, so such a panel is never shrunk.
function content(body: HTMLElement, panel: Element) {
    for (let child = panel.lastElementChild; child; child = child.previousElementSibling) {
        let position = getComputedStyle(child).position;

        if (position === 'absolute' || position === 'fixed' || child.getClientRects().length === 0) {
            continue;
        }

        let style = getComputedStyle(panel);

        return child.getBoundingClientRect().bottom - body.getBoundingClientRect().top + panel.scrollTop
            + (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    }

    return 0;
}

function fitted(node: Node) {
    return node.kind === 'group' && node.fit === true && node.surfaces.length === 1;
}

// The split the group's fit sizes, while it has one to size: the whole layout showing, the group holding the one
// surface it is fitted to, and its split a column nobody has resized.
function fits(layout: Layout, group: string) {
    if (layout.maximized !== null || layout.zoom.length > 0) {
        return null;
    }

    let found = findGroup(layout.root, group);

    if (!found || !fitted(found)) {
        return null;
    }

    let split = parent(layout.root, group);

    return split && split.direction === 'column' && !split.sized ? split : null;
}


// Sizes a group marked 'fit' to its panel's content, as the default a resize replaces for good: measured once the panel
// is in, and again whenever its content, its split or the layout changes, as a panel can connect before it has its
// final height. Other fitted groups in the split keep their shares, the rest of its panes trade theirs.
export default (body: HTMLElement, group: string, layout: ReturnType<typeof state>) => {
    let frame = 0,
        mutations = new MutationObserver(schedule),
        sizes = observer(schedule),
        watched: (Element | null | undefined)[] = [];

    function apply() {
        frame = 0;

        let split = fits(layout.layout, group),
            pane = body.parentElement,
            host = pane?.parentElement;

        if (!split || !pane || !host || !body.isConnected || !host.classList.contains('shell-split--column')) {
            return;
        }

        let index = split.children.findIndex((child) => child.id === group),
            mount = body.querySelector(':scope > .shell-host'),
            panel = mount?.firstElementChild,
            panes = host.querySelectorAll(':scope > .shell-pane'),
            total = host.clientHeight;

        watch(host, mount, panel);

        // A view showing only some of the split's panes shares its space another way.
        if (!panel || panes.length !== split.children.length || panes[index] !== pane || total <= 0) {
            return;
        }

        let free = split.children.map((_, i) => i).filter((i) => i !== index && !fitted(split.children[i])),
            held = split.sizes.reduce((sum, size, i) => i === index || free.includes(i) ? sum : sum + size, 0),
            most = Math.min(MOST, 1 - held - MIN_FRACTION * free.length);

        if (free.length === 0 || most < MIN_FRACTION) {
            return;
        }

        let share = Math.min(most, Math.max(MIN_FRACTION, (pane.offsetHeight - body.clientHeight + content(body, panel)) / total));

        // The split resizes on every frame of a sidebar's slide, mostly across, which leaves the share where it was.
        if (Math.abs(share - (split.sizes[index] ?? 0)) * total < 0.5) {
            return;
        }

        let next = [...split.sizes],
            rest = 1 - held - share,
            spread = free.reduce((sum, i) => sum + (split.sizes[i] ?? 0), 0);

        next[index] = share;

        for (let i = 0, n = free.length; i < n; i++) {
            next[free[i]] = spread > 0 ? rest * (split.sizes[free[i]] ?? 0) / spread : rest / n;
        }

        layout[FIT](split.id, next);
    }

    function schedule() {
        frame ||= requestAnimationFrame(apply);
    }

    function unwatch() {
        mutations.disconnect();
        sizes.disconnect();
        watched = [];
    }

    // The split's height and each of the panel's children give the content's size; the body, the surface's host and
    // the panel say when one of those is swapped for another.
    function watch(host: Element, mount: Element | null | undefined, panel: Element | null | undefined) {
        let next = [host, mount, panel, ...(panel?.children ?? [])];

        if (next.length === watched.length && next.every((element, i) => element === watched[i])) {
            return;
        }

        unwatch();
        watched = next;
        mutations.observe(body, { childList: true });
        sizes.observe(host);

        if (mount) {
            mutations.observe(mount, { childList: true });
        }

        if (panel) {
            mutations.observe(panel, { childList: true });

            for (let i = 0, n = panel.children.length; i < n; i++) {
                sizes.observe(panel.children[i]);
            }
        }
    }

    // Owned by no effect, so it outlives whichever layout pass connected the body, until the body goes.
    let dispose = untrack(() => root((stop) => {
        effect(() => {
            if (fits(layout.layout, group)) {
                schedule();
            }
            else {
                unwatch();
            }
        });

        return stop;
    }));

    return () => {
        cancelAnimationFrame(frame);
        dispose();
        unwatch();
    };
};
