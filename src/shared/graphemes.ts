const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });


// The text's characters as a reader counts them: an emoji of several code points, or a letter and its accent, is one.
export default (text: string) => Array.from(segmenter.segment(text), ({ segment }) => segment);
