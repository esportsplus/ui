import { component } from '@esportsplus/template';
import bookmark from '@esportsplus/ui/svg/bookmark.svg';
import star, { type A } from './star';


// 'button.star' drawn as a bookmark.
export default component(
    (attributes: A & { icon?: never }) => star({ ...attributes, icon: bookmark })
);
