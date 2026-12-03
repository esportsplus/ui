import face from '../face';
import italic from './Geist-Italic-Variable.woff2?url';
import mono from './GeistMono-Variable.woff2?url';
import monoItalic from './GeistMono-Italic-Variable.woff2?url';
import normal from './Geist-Variable.woff2?url';


face([
    { family: 'Geist', style: 'italic', url: italic },
    { family: 'Geist', style: 'normal', url: normal },
    { family: 'Geist Mono', style: 'italic', url: monoItalic },
    { family: 'Geist Mono', style: 'normal', url: mono }
]);
