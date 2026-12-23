import assert from 'node:assert/strict';
import test from 'node:test';
import './resolve.mjs';
const { EditorWorkspaceModel, surfaceOf } = await import('../src/components/editor/workspace/model.ts');
const { default: hosted } = await import('../src/components/editor/workspace/session.ts');
const { createMemoryWorkspaceHost } = await import('../docs/src/examples/editor/fixtures/workspace.ts');
const later = () => Promise.withResolvers();

async function slow(files = { 'a.ts': 'a', 'b.ts': 'b', 'c.ts': 'c', 'd.ts': 'd' }) {
    const host = createMemoryWorkspaceHost(files), model = new EditorWorkspaceModel(host, '/project'), reads = {};
    await model.start();
    host.read = (_c, p) => (reads[p] = later()).promise;
    return { host, model, reads };
}
const paths = (m) => m.state.tabs.map((t) => t.path);

test('late preview is dropped, newer preview stays', async () => {
    const { model, reads } = await slow();
    const a = model.open('a.ts', undefined, 1, true), b = model.open('b.ts', undefined, 1, true);
    reads['b.ts'].resolve('b');
    await b;
    reads['a.ts'].resolve('a');
    assert.equal(await a, undefined);
    assert.deepEqual(paths(model), ['b.ts']);
    assert.equal(model.state.active.path, 'b.ts');
    model.dispose();
});

test('a late preview also asked to be kept opens behind', async () => {
    const { model, reads } = await slow();
    const a = model.open('a.ts', undefined, 1, true), k = model.open('a.ts'), b = model.open('b.ts', undefined, 1, true);
    reads['b.ts'].resolve('b');
    await b;
    reads['a.ts'].resolve('a');
    await a;
    const tab = await k;
    assert.equal(tab.preview, false);
    assert.deepEqual(paths(model).sort(), ['a.ts', 'b.ts']);
    assert.equal(model.state.active.path, 'b.ts');
    model.dispose();
});

test('a, b, a: the last request wins', async () => {
    const { model, reads } = await slow();
    const a = model.open('a.ts'), b = model.open('b.ts'), again = model.open('a.ts');
    reads['a.ts'].resolve('a');
    await a;
    await again;
    reads['b.ts'].resolve('b');
    await b;
    assert.equal(model.state.active.path, 'a.ts');
    assert.equal(paths(model).length, 2);
    model.dispose();
});

test('a slow first file still shows when nothing else is open yet', async () => {
    const { model, reads } = await slow();
    const a = model.open('a.ts'), b = model.open('b.ts');
    reads['a.ts'].resolve('a');
    await a;
    assert.equal(model.state.active.path, 'a.ts');
    reads['b.ts'].resolve('b');
    await b;
    assert.equal(model.state.active.path, 'b.ts');
    model.dispose();
});

test('a tab picked in the layout while a file loads stays in front', async () => {
    const { model, reads } = await slow();
    const b = model.open('b.ts'), c = model.open('c.ts');
    reads['b.ts'].resolve('b');
    reads['c.ts'].resolve('c');
    const tab = await b;
    await c;
    const a = model.open('a.ts'), preview = model.open('d.ts', undefined, 1, true);
    model.layout.pick(surfaceOf(tab).id);
    reads['a.ts'].resolve('a');
    reads['d.ts'].resolve('d');
    await a;
    assert.equal(await preview, undefined);
    assert.equal(model.state.active.path, 'b.ts');
    assert.deepEqual(paths(model).sort(), ['a.ts', 'b.ts', 'c.ts']);
    model.dispose();
});

const item = (path) => ({ folds: [], path, pinned: false, preview: false, scroll: { left: 0, top: 0 }, selection: { anchor: 0, head: 0 } });
const session = { active: 'a.ts', explorer: { expanded: [], scroll: 0 }, tabs: [item('a.ts'), item('b.ts')] };

async function restoring() {
    const host = createMemoryWorkspaceHost({ 'a.ts': 'a', 'b.ts': 'b', 'c.ts': 'c' }), model = new EditorWorkspaceModel(host, '/project');
    await host.session.set(session);
    return { host, model, hosting: hosted(model, () => undefined, 1) };
}

test('plain restore shows the stored tab', async () => {
    const { hosting, model } = await restoring();
    await hosting.restore();
    assert.equal(model.state.active.path, 'a.ts');
    assert.deepEqual(paths(model), ['a.ts', 'b.ts']);
    model.dispose();
});

test('a file opened and loaded mid-restore stays in front', async () => {
    const { host, hosting, model } = await restoring();
    const read = host.read, gate = later();
    host.read = async (c, p) => { if (p === 'b.ts') await gate.promise; return read(c, p); };
    const done = hosting.restore();
    while (!paths(model).includes('a.ts')) await new Promise((r) => setTimeout(r, 1));
    await model.open('c.ts');
    gate.resolve();
    await done;
    assert.equal(model.state.active.path, 'c.ts');
    assert.equal(paths(model).length, 3);
    model.dispose();
});

test('a file still loading when the restore ends comes to the front', async () => {
    const { host, hosting, model } = await restoring();
    const read = host.read, gate = later();
    host.read = async (c, p) => { if (p === 'c.ts') await gate.promise; return read(c, p); };
    const done = hosting.restore(), c = model.open('c.ts');
    await done;
    gate.resolve();
    await c;
    assert.equal(model.state.active.path, 'c.ts');
    model.dispose();
});

test('a file closed again mid-restore gives way to the stored tab', async () => {
    const { host, hosting, model } = await restoring();
    const read = host.read, gate = later();
    host.read = async (c, p) => { if (p === 'b.ts') await gate.promise; return read(c, p); };
    const done = hosting.restore();
    while (!paths(model).includes('a.ts')) await new Promise((r) => setTimeout(r, 1));
    await model.open('c.ts');
    await model.close('c.ts');
    gate.resolve();
    await done;
    assert.equal(model.state.active.path, 'a.ts');
    model.dispose();
});
