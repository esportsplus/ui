import { reactive } from '@esportsplus/reactivity';
import { html, type Renderable } from '@esportsplus/template';
import { story } from '@esportsplus/ui/components';
import 'docs/examples/story/scss/index.scss';


const BUTTON = 'button story-demo-button';

const STATS = [
    { caption: 'People tried the lab this week.', value: '12k' },
    { caption: 'Average rating across every component.', value: '4.8' },
    { caption: 'Fewer layout shifts since the last release.', value: '38%' },
    { caption: 'Commits that were only about easing curves.', value: '212' },
    { caption: 'Components that animate from scale zero.', value: '0' }
];


function card(...content: Renderable<unknown>[]) {
    return html`<div class='card --surface story-demo-card'>${content}</div>`;
}

function stat({ caption, value }: typeof STATS[number]) {
    return html`
        <div class='story-demo'>
            <span class='story-demo-value'>${value}</span>
            <span class='story-demo-caption'>${caption}</span>
        </div>
    `;
}


export default {
    name: 'story',
    variants: [
        {
            render: () => card(story({ stories: STATS.map(stat) })),
            title: 'stories'
        },
        {
            render: () => story({ class: 'story--float story-demo-float', label: 'Floating stories', stories: STATS.map(stat) }),
            title: 'float'
        },
        {
            render: () => story({ class: 'story--dots story--float story-demo-float', label: 'Floating dot stories', stories: STATS.map(stat) }),
            title: 'float: dots'
        },
        {
            render: () => {
                let clicks = reactive({ count: 0 });

                return card(story({
                    label: 'Mixed stories',
                    stories: [
                        stat(STATS[0]),
                        html`
                            <div class='story-demo story-demo--gradient'>
                                <span class='story-demo-caption'>Any content renders inside a story.</span>
                            </div>
                        `,
                        html`
                            <div class='story-demo'>
                                <span class='story-demo-caption'>Controls inside a story keep their own clicks.</span>
                                <button class='${BUTTON}' onclick='${() => clicks.count++}' type='button'>
                                    ${() => `clicked ${clicks.count}×`}
                                </button>
                            </div>
                        `
                    ]
                }));
            },
            title: 'any content'
        },
        {
            render: () => {
                let state = reactive({ done: false, index: 2, paused: true });

                return card(
                    story({ duration: 2000, label: 'Quick stories', repeat: true, state, stories: STATS.map(stat) }),
                    html`
                        <span>${() => state.done ? 'seen them all' : 'not done yet'}</span>
                        <div class='story-demo-controls'>
                            <button class='${BUTTON}' onclick='${() => state.paused = !state.paused}' type='button'>
                                ${() => state.paused ? 'play' : 'pause'}
                            </button>
                            <button class='${BUTTON}' onclick='${() => state.index = 0}' type='button'>
                                first story
                            </button>
                        </div>
                    `
                );
            },
            title: 'controlled, repeating, 2s per story'
        }
    ]
};
