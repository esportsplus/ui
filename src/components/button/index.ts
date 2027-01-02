import bookmark from './bookmark';
import copy from './copy';
import faces from './faces';
import kbd from './kbd';
import morph from './morph';
import sidebar from './sidebar';
import sort from './sort';
import split from './split';
import star from './star';
import '~/modifiers/disabled/scss/index.scss';
import '~/modifiers/surface/scss/index.scss';
import './scss/index.scss';


const button: {
    bookmark: typeof bookmark,
    copy: typeof copy,
    faces: typeof faces,
    kbd: typeof kbd,
    morph: typeof morph,
    sidebar: typeof sidebar,
    sort: typeof sort,
    split: typeof split,
    star: typeof star
} = { bookmark, copy, faces, kbd, morph, sidebar, sort, split, star };


export default button;
