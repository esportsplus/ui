import assert from 'node:assert/strict';
import test from 'node:test';
import './resolve.mjs';


const { EditorDocument } = await import('../src/components/editor/code/document.ts');
const { mapFolds } = await import('../src/components/editor/code/folding.ts');
const { EditorLayout } = await import('../src/components/editor/code/layout.ts');
const { linksIn } = await import('../src/components/editor/code/links.ts');
const { NativeText } = await import('../src/components/editor/code/projection.ts');
const { replaceMatches, search, searchDocument } = await import('../src/components/editor/code/search.ts');
const { highlightLine, languageFor } = await import('../src/components/editor/code/syntax.ts');
const { default: Elements } = await import('../src/components/editor/tree/model.ts');
const { default: History } = await import('../src/components/editor/tree/history.ts');
const { default: comparator, arranger } = await import('../src/components/editor/tree/sort.ts');


const folder = (element) => element.type ? element.type === 'folder' : Array.isArray(element.children);

const files = (n) => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, name: `file-${(i * 7919) % n}.ts` }));


test('matches carried through a replace of every one of them are those of a fresh search', () => {
    let doc = new EditorDocument('foo bar '.repeat(500));

    searchDocument(doc, 'foo', {}, 'foo-foo');
    replaceMatches(doc, searchDocument(doc, 'foo', {}, 'foo-foo'));

    assert.deepEqual(searchDocument(doc, 'foo', {}, 'x'), search(doc.value, 'foo', {}, 'x'));
    assert.equal(searchDocument(doc, 'foo').matches.length, 1000);
});

test('folds follow the edits around them, whatever order those are given in, and open for an edit inside', () => {
    let folds = [0, 1, 2].map((i) => ({ close: i * 20 + 10, endLine: 1, from: i * 20 + 1, line: 1, open: i * 20, to: i * 20 + 10 })),
        edits = [{ from: 45, insert: 'x', to: 45 }, { from: 11, insert: 'abc', to: 12 }, { from: 0, insert: '\n', to: 0 }];

    assert.deepEqual(
        mapFolds(folds, [edits], 'a\n'.repeat(40)).map(({ close, from, open, to }) => [open, from, to, close]),
        [[1, 2, 11, 11], [23, 24, 33, 33]]
    );
});

test('a measured line moves the lines under it as laying every line out again would', () => {
    let text = Array.from({ length: 300 }, (_, i) => `日本語 ${i}`).join('\n'),
        layout = new EditorLayout(new NativeText(text, []), text, 400, 20, 8, 4, true),
        rows = Array.from({ length: 300 }, (_, i) => layout.rows(i));

    for (let [index, breaks] of [[7, [2, 4]], [250, [3]], [7, []], [299, [1, 2, 3]], [0, [5]]]) {
        rows[index] = breaks.length + 1;
        layout.measure(index, breaks);
    }

    let top = 0;

    for (let i = 0; i < 300; i++) {
        assert.equal(layout.top(i), top, `line ${i}`);
        assert.equal(layout.indexAt(top), i);
        top += rows[i] * 20;
    }

    assert.equal(layout.height, top);
});

test('earlier markdown patterns win where spans overlap', () => {
    assert.deepEqual(
        highlightLine('`**a**` **b** [c](d_e_) _f_', languageFor('a.md'), '').tokens.map(({ from, kind, to }) => [from, to, kind]),
        [[0, 7, 'string'], [8, 13, 'type'], [14, 23, 'property'], [24, 27, 'type']]
    );
});

test('a path inside a URL is part of it', () => {
    assert.deepEqual(
        linksIn('./a http://b.c/./d ../e http://f.g', true).map((link) => link.url),
        ['./a', 'http://b.c/./d', '../e', 'http://f.g']
    );
});

test('an arranged list stays as a full sort would leave it, equal names in source order', () => {
    for (let sort of ['folders', 'files', 'mixed', 'modified', 'type', { case: 'upper' }, { unicode: true }]) {
        let compare = comparator(sort, folder),
            arrange = arranger(sort, compare, folder),
            list = files(200);

        const check = (what) => assert.deepEqual(arrange(list), [...list].sort(compare), `${JSON.stringify(sort)}: ${what}`);

        check('first');
        list.push({ id: 'new', name: 'file-50a.ts' });
        check('added');
        list.splice(20, 1);
        check('removed');
        list[5] = { ...list[5], name: 'a.ts' };
        check('renamed');
        list[6].children = [];
        check('turned into a folder in place');
        list[7].modified = 5;
        check('modified in place');
        list.push({ id: 'tie', name: 'A.ts' });
        check('tied');
        list.unshift(list.pop());
        check('tied, moved');
    }
});

test('an arranged list places one new name without comparing the rest', () => {
    let calls = 0,
        compare = comparator('folders', folder),
        list = files(4000),
        arrange = arranger('folders', (a, b) => {
            calls++;
            return compare(a, b);
        }, folder);

    arrange(list);
    list.push({ id: 'a', name: 'a.ts' });
    // Once more, checking no two are equal.
    arrange(list);
    calls = 0;
    list.push({ id: 'b', name: 'b.ts' });
    arrange(list);

    assert.ok(calls < 20, `${calls} comparisons`);
});

test('a batch settles once at its end, after every change, nested or thrown out of', () => {
    let log = [],
        model = new Elements(files(3)),
        stop = model.subscribe((change) => log.push(`${change.type}:${model.batching}`), () => log.push('settled'));

    model.remove('f0');
    model.batch(() => {
        model.remove('f1');
        model.batch(() => model.add({ id: 'x', name: 'x' }));
    });
    assert.deepEqual(log, ['remove:false', 'remove:true', 'add:true', 'settled']);

    log.length = 0;
    assert.throws(() => model.batch(() => {
        model.remove('f2');
        throw new Error('stop');
    }), /stop/);
    assert.deepEqual(log, ['remove:true', 'settled']);
    assert.equal(model.batching, false);

    log.length = 0;
    stop();
    model.batch(() => model.remove('x'));
    assert.deepEqual(log, []);
});

test('a transaction, its undo and its redo each reach a tree as one batch', async () => {
    let model = new Elements(files(50)),
        history = new History(model),
        settled = 0,
        before = model.elements.map((element) => element.id);

    model.subscribe(() => {}, () => settled++);

    history.transact(() => {
        for (let i = 0; i < 50; i += 5) {
            model.remove(`f${i}`);
        }
    });
    assert.equal(settled, 1);

    await history.undo();
    assert.equal(settled, 2);
    assert.deepEqual(model.elements.map((element) => element.id), before);

    await history.redo();
    assert.equal(settled, 3);
    assert.equal(model.elements.length, 40);
});
