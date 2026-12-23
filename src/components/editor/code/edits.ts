import type { Edit } from './document';


// Edits in order, none overlapping, with how far everything before each has moved the text: looked up by position
// instead of walked, so carrying thousands of ranges through thousands of edits stays quick.
type Edits = Readonly<{ edits: readonly Edit[]; moved: readonly number[] }>;


// The first edit ending past 'offset', or how many there are when none does.
const editAfter = ({ edits }: Edits, offset: number) => {
    let high = edits.length,
        low = 0;

    while (low < high) {
        let middle = (low + high) >>> 1;

        if (edits[middle].to > offset) {
            high = middle;
        }
        else {
            low = middle + 1;
        }
    }

    return low;
};

const orderEdits = (list: readonly Edit[]): Edits => {
    let edits = list,
        moved = [0];

    for (let i = 1, n = list.length; i < n; i++) {
        if (list[i].from < list[i - 1].from) {
            edits = [...list].sort((a, b) => a.from - b.from || a.to - b.to);
            break;
        }
    }

    for (let i = 0, n = edits.length; i < n; i++) {
        let edit = edits[i];

        moved.push(moved[i] + edit.insert.length - (edit.to - edit.from));
    }

    return { edits, moved };
};


export { editAfter, orderEdits };
export type { Edits };
