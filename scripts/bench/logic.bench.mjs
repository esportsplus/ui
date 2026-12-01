import { readFileSync } from 'node:fs';
import '../resolve.mjs';
import { bench } from './harness.mjs';


// Pure-logic hot paths, on the repository's own sources as fixtures. Run: node scripts/bench/logic.bench.mjs [filter]
const { lineChanges } = await import('../../src/components/editor/code/changes.ts');
const { EditorDocument } = await import('../../src/components/editor/code/document.ts');
const { highlightLine, syntaxCache } = await import('../../src/components/editor/code/syntax.ts');
const { diff3 } = await import('../../src/components/editor/diffs/diff3.ts');
const { diffTexts, hunks } = await import('../../src/components/editor/diffs/hunks.ts');
const { words } = await import('../../src/components/editor/diffs/words.ts');
const { parseInline } = await import('../../src/components/editor/markdown/inline.ts');
const { parseMarkdown } = await import('../../src/components/editor/markdown/model.ts');
const { default: fuzzy } = await import('../../src/shared/fuzzy.ts');

const ROOT = new URL('../../', import.meta.url);

let filter = process.argv[2] ?? '',
    read = (path) => readFileSync(new URL(path, ROOT), 'utf8'),
    markdown = [read('RULES.md'), read('README.md'), read('scripts/sort-scss.md')].join('\n\n').repeat(8),
    scss = read('src/components/toolbar/scss/index.scss'),
    ts = read('src/components/editor/tree/template.ts'),
    big = ts.repeat(6),
    bigLines = big.split('\n'),
    // One edit near the middle, and a scattering of edits through the file.
    edited = bigLines.map((line, i) => i === 10000 ? line + ' // edit' : line).join('\n'),
    scattered = bigLines.flatMap((line, i) => i % 400 === 7 ? [line + ' // edit', 'let inserted = 1;'] : i % 900 === 13 ? [] : [line]).join('\n'),
    tsLines = ts.split('\n'),
    scssLines = scss.split('\n'),
    names = [];

for (let i = 0; i < 40; i++) {
    for (let line of tsLines) {
        let match = /[A-Za-z][\w./-]{6,40}/.exec(line);

        if (match) {
            names.push(`src/components/${i}/${match[0]}.ts`);
        }
    }
}

function run(name, fn, options) {
    if (name.includes(filter)) {
        bench(name, fn, options);
    }
}

console.log(`node ${process.version}; ts fixture ${tsLines.length} lines, big ${bigLines.length} lines, ${names.length} names`);

run('lineChanges: identical-but-one, 20k lines', () => lineChanges(big, edited));
run('lineChanges: scattered edits, 20k lines', () => lineChanges(big, scattered));
run('diffTexts+hunks: one edit, 20k lines', () => hunks(diffTexts(big, edited)));
run('diffTexts+hunks: scattered, 20k lines', () => hunks(diffTexts(big, scattered)));
run('diff3: scattered both sides, 20k lines', () => diff3(big, edited, scattered));
run('words: changed line pairs x2000', () => {
    let n = 0;

    for (let i = 0; i < 2000; i++) {
        let line = tsLines[(i * 7) % tsLines.length];

        n += words(line, line.replace(/\w+/, 'renamed') + ' ?? fallback')?.modified.length ?? 0;
    }

    return n;
});
run('highlightLine: typescript, 3.4k lines', () => {
    let state = '';

    for (let i = 0, n = tsLines.length; i < n; i++) {
        state = highlightLine(tsLines[i], 'typescript', state).state;
    }

    return state;
});
run('highlightLine: scss, toolbar', () => {
    let state = '';

    for (let i = 0, n = scssLines.length; i < n; i++) {
        state = highlightLine(scssLines[i], 'scss', state).state;
    }

    return state;
});
run('syntaxCache: lex + nesting, 20k lines ts', () => {
    let cache = syntaxCache(new EditorDocument(big), 'typescript');

    return cache.nesting(cache.lineCount - 1);
});
run('parseMarkdown: 8x docs', () => parseMarkdown(new EditorDocument(markdown)));
run('parseInline: every markdown line', () => {
    let lines = markdown.split('\n'),
        n = 0;

    for (let i = 0; i < lines.length; i++) {
        n += parseInline(lines[i]).length;
    }

    return n;
});

for (let query of ['tmpl', 'editorview', 'x']) {
    run(`fuzzy: '${query}' over names`, () => {
        let hits = 0;

        for (let i = 0, n = names.length; i < n; i++) {
            if (fuzzy(query, names[i])) {
                hits++;
            }
        }

        return hits;
    });
}
