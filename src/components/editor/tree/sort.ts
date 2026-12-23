import type { FileTreeElement as Element } from '.';


type Case = 'insensitive' | 'lower' | 'upper';

type Comparator = (a: Element, b: Element) => number;

type Options = {
    // 'insensitive' interleaves cases; 'upper' and 'lower' list names starting in that case first, as a
    // case-sensitive listing does.
    case?: Case;
    order?: Order;
    // Code point order in place of the locale's: no natural numbers, and accented letters sort after 'z'.
    unicode?: boolean;
};

// 'type' groups files by extension and 'modified' lists the newest first; both keep folders first.
type Order = 'files' | 'folders' | 'mixed' | 'modified' | 'type';

// A list's order as last arranged, with what the comparators read of each element then.
type Kept = {
    arranged: Element[];
    folders: boolean[];
    modified: Element['modified'][];
    names: string[];
    source: Element[];
    // Whether any two elements compare equal, which leaves their order to the source; undefined until it's needed.
    ties?: boolean;
};

type Sort = Comparator | Options | Order | 'none';


// Lists shorter than this sort as fast as they're checked.
const FEW = 64;

const LOWERCASE = /^\p{Ll}/u;

const UPPERCASE = /^\p{Lu}/u;


function extension(name: string) {
    let dot = name.lastIndexOf('.');

    // A dotfile's leading dot starts its name, not an extension.
    return dot > 0 ? name.slice(dot + 1) : '';
}

function names(options: Options) {
    // Names starting in the other case go after the rest.
    let late = options.case === 'upper' ? LOWERCASE : options.case === 'lower' ? UPPERCASE : null,
        compare = options.unicode
            ? (late ? points : (a: string, b: string) => points(a.toLowerCase(), b.toLowerCase()) || points(a, b))
            : new Intl.Collator('en', {
                caseFirst: options.case === 'lower' || options.case === 'upper' ? options.case : 'false',
                numeric: true,
                sensitivity: late ? 'variant' : 'base'
            }).compare;

    if (!late) {
        return compare;
    }

    return (a: string, b: string) => (+late.test(a) - +late.test(b)) || compare(a, b);
}

function points(a: string, b: string) {
    return a < b ? -1 : a > b ? 1 : 0;
}

function time(element: Element) {
    return element.modified === undefined ? -Infinity : +element.modified;
}


// Sorts lists by one of the comparators below, remembering each list's order: comparing names by locale costs far more
// than everything else a rebuild does, so an element added, removed or renamed is placed among the rest rather than all
// of them compared again. A comparator of the caller's may read anything, so its lists always sort in full.
function arranger(sort: Sort, compare: Comparator, folder: (element: Element) => boolean) {
    let kept = new WeakMap<Element[], Kept>();

    const full = (elements: Element[], ties?: boolean) => {
        let arranged = [...elements].sort(compare);

        if (elements.length >= FEW && typeof sort !== 'function') {
            kept.set(elements, remember(arranged, elements, ties, folder));
        }

        return arranged;
    };

    return (elements: Element[]) => {
        let previous = kept.get(elements);

        if (!previous) {
            return full(elements);
        }

        // An element changed in place since.
        for (let i = 0, { arranged, folders, modified, names } = previous, n = arranged.length; i < n; i++) {
            let element = arranged[i];

            if (element.name !== names[i] || element.modified !== modified[i] || folder(element) !== folders[i]) {
                return full(elements);
            }
        }

        let { added, removed, same } = difference(previous.source, elements);

        if (same) {
            return previous.arranged;
        }

        if ((added.length + removed.size) * 8 > elements.length) {
            return full(elements);
        }

        if (previous.ties === undefined) {
            previous.ties = false;

            for (let i = 1, { arranged } = previous, n = arranged.length; i < n && !previous.ties; i++) {
                previous.ties = compare(arranged[i - 1], arranged[i]) === 0;
            }
        }

        if (previous.ties) {
            return full(elements, true);
        }

        let arranged: Element[] = removed.size ? previous.arranged.filter((element) => !removed.has(element)) : previous.arranged.slice();

        for (let i = 0, n = added.length; i < n; i++) {
            let high = arranged.length,
                low = 0;

            while (low < high) {
                let middle = (low + high) >> 1,
                    result = compare(arranged[middle], added[i]);

                if (!result) {
                    return full(elements, true);
                }

                if (result < 0) {
                    low = middle + 1;
                }
                else {
                    high = middle;
                }
            }

            arranged.splice(low, 0, added[i]);
        }

        kept.set(elements, remember(arranged, elements, false, folder));

        return arranged;
    };
}

// What 'next' has that 'previous' doesn't, and the other way round; 'same' when they list the same in the same order.
function difference(previous: Element[], next: Element[]) {
    let end = previous.length,
        start = 0,
        stop = next.length;

    while (start < end && start < stop && previous[start] === next[start]) {
        start++;
    }

    while (end > start && stop > start && previous[end - 1] === next[stop - 1]) {
        end--;
        stop--;
    }

    let added = next.slice(start, stop),
        removed = new Set(previous.slice(start, end)),
        same = start === end && start === stop;

    if (added.length && removed.size) {
        added = added.filter((element) => !removed.delete(element));
    }

    return { added, removed, same };
}

function remember(arranged: Element[], elements: Element[], ties: boolean | undefined, folder: (element: Element) => boolean): Kept {
    let n = arranged.length,
        kept: Kept = { arranged, folders: new Array<boolean>(n), modified: new Array<Element['modified']>(n), names: new Array<string>(n), source: elements.slice(), ties };

    for (let i = 0; i < n; i++) {
        let element = arranged[i];

        kept.folders[i] = folder(element);
        kept.modified[i] = element.modified;
        kept.names[i] = element.name;
    }

    return kept;
}


// The comparator a 'sort' option stands for; undefined keeps the source order.
export default (sort: Sort, folder: (element: Element) => boolean): Comparator | undefined => {
    if (sort === 'none') {
        return undefined;
    }

    if (typeof sort === 'function') {
        return sort;
    }

    let options = typeof sort === 'string' ? { order: sort } : sort,
        compare = names(options),
        order = options.order ?? 'folders';

    return (a, b) => {
        let x = folder(a),
            y = folder(b);

        if (x !== y && order !== 'mixed') {
            return x === (order !== 'files') ? -1 : 1;
        }

        if (order === 'modified') {
            let p = time(a),
                q = time(b);

            if (p !== q) {
                return q > p ? 1 : -1;
            }
        }
        else if (order === 'type' && !x) {
            let result = compare(extension(a.name), extension(b.name));

            if (result) {
                return result;
            }
        }

        return compare(a.name, b.name);
    };
};

export { arranger };
export type { Case, Options, Order, Sort };
