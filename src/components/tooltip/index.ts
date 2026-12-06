import hint from './hint';
import menu, { context } from './menu';
import onclick from './onclick';
import onhover from './onhover';
import shared from './shared';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


const tooltip: {
    context: typeof context,
    hint: typeof hint,
    menu: typeof menu,
    onclick: typeof onclick,
    onhover: typeof onhover,
    shared: typeof shared
} = { context, hint, menu, onclick, onhover, shared };


export default tooltip;
