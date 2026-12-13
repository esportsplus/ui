import copy from './copy';
import faces from './faces';
import kbd from './kbd';
import morph from './morph';
import sidebar from './sidebar';
import split from './split';
import star from './star';
import '~/modifiers/disabled/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


const button: {
    copy: typeof copy,
    faces: typeof faces,
    kbd: typeof kbd,
    morph: typeof morph,
    sidebar: typeof sidebar,
    split: typeof split,
    star: typeof star
} = { copy, faces, kbd, morph, sidebar, split, star };


export default button;
