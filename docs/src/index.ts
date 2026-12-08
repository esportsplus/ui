// Declares the library's layer order before any layered stylesheet can claim a place in it.
import '@esportsplus/ui/layer.scss';
import './ui';
import { effect, untrack } from '@esportsplus/reactivity';
import { fallback, html, middleware, render } from 'docs/app';
import { toaster } from 'docs/components/toaster';
import { themeSwitcher } from 'docs/components/theme-switcher';
import shell from '@esportsplus/ui/components/shell';
import scrollbar from '@esportsplus/ui/modifiers/scrollbar';
import sidebar from 'docs/components/sidebar';
import missing from 'docs/middleware/missing/index';
import redirect from 'docs/middleware/redirect/index';
import 'docs/data/theme';


// At or below this width (px) the navigation shifts the page aside and the mobile tree shows; above it, the navigation
// narrows the page.
const NARROW = 1024;


// The navigation as a static left sidebar beside the routed page, each a single surface that stays where it is. The
// navigation starts open on desktop and closed on small screens.
let layout = shell.state({
    open: { left: !matchMedia(`(max-width: ${NARROW}px)`).matches },
    root: {
        children: [
            {
                active: 'navigation',
                id: 'group-1',
                kind: 'group',
                placement: 'left',
                surfaces: [{ id: 'navigation', kind: 'navigation', sortable: false }]
            },
            {
                active: 'page',
                id: 'group-2',
                kind: 'group',
                surfaces: [{ id: 'page', kind: 'page', sortable: false }]
            }
        ],
        direction: 'row',
        id: 'split-1',
        kind: 'split',
        sizes: [0.25, 0.75]
    },
    style: { left: matchMedia(`(max-width: ${NARROW}px)`).matches ? 'shift' : 'shrink' }
});

effect(() => {
    let width = layout.width;

    if (width === 0) {
        return;
    }

    let narrow = width <= NARROW;

    untrack(() => {
        layout.mode(narrow ? 'mobile' : 'desktop');
        layout.style('left', narrow ? 'shift' : 'shrink');
    });
});


render(
    document.body,
    () => middleware(
        (request, next) => html`
            ${themeSwitcher()}
            ${toaster.content}

            ${shell({
                catalog: {
                    navigation: {
                        render: () => sidebar(request, layout),
                        title: 'Documentation navigation'
                    },
                    page: {
                        render: () => html`
                            <div class='viewer-scroll' ${scrollbar()}>
                                <div class='viewer-content --surface'>
                                    ${() => {
                                        document.querySelector('.viewer-scroll')?.scrollTo(0, 0);

                                        return next(request);
                                    }}
                                </div>
                            </div>
                        `,
                        title: 'Page'
                    }
                },
                class: 'viewer-layout',
                sidebars: { left: { label: 'Documentation navigation', resizable: true } },
                state: layout,
                [shell.toggle]: { class: 'sidebar-toggle' }
            })}
        `,
        middleware.match(fallback),
        redirect,
        missing,
        middleware.dispatch
    )
);
