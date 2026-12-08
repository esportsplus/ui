import '@esportsplus/ui/layer.scss';
import '@esportsplus/ui/css-utilities/font/geist';
import '@esportsplus/ui/normalize/scss/index.scss';
import '@esportsplus/ui/components/root/scss/index.scss';
import '@esportsplus/ui/components/theme/scss/index.scss';
import { reactive } from '@esportsplus/reactivity';
import { html, render } from '@esportsplus/template';
import notification from '@esportsplus/ui/components/notification';


declare global {
    interface Window {
        bench: { state: { count: number } };
    }
}


let parameters = new URLSearchParams(location.search),
    // Static elements beside the component, standing in for the page it usually sits in: what a frame costs depends
    // on how much document there is to walk, so an empty page hides the price of every frame the component forces.
    ballast = +(parameters.get('ballast') ?? 0),
    state = reactive({ count: +(parameters.get('count') ?? 3) });

window.bench = { state };

render(
    document.body,
    () => html`
        <div class='stage' style='align-items: center; display: inline-flex; gap: 24px; padding: 24px;'>
            ${notification({ bell: true, state })}
            ${notification({ state })}
            ${notification({ counter: false, state })}
            ${notification({ max: 9, state })}
        </div>
        <div class='ballast' style='display: flex; flex-wrap: wrap; gap: 2px;'>
            ${Array.from({ length: ballast }, (_, i) => html`<span style='width: 24px;'>${i % 10}</span>`)}
        </div>
    `
);
