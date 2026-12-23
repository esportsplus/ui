import hint from './hint';
import menu, { context } from './menu';
import onclick from './onclick';
import onhover from './onhover';
import shared from './shared';
import spotlight from './spotlight';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


const tooltip: {
    context: typeof context,
    hint: typeof hint,
    menu: typeof menu,
    onclick: typeof onclick,
    onhover: typeof onhover,
    shared: typeof shared,
    spotlight: typeof spotlight
} = { context, hint, menu, onclick, onhover, shared, spotlight };


export default tooltip;
export type { Spotlight } from './spotlight';
