import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import './resolve.mjs';
import './template.mjs';


// Elements only as far as the highlight reads them: a box, a parent and the classes they start with.
class FakeElement {
    constructor(box = {}, classes = []) {
        this.box = { height: 20, left: 0, top: 0, width: 50, ...box };
        this.children = [];
        this.classList = { contains: (name) => classes.includes(name) };
        this.clientLeft = this.clientTop = this.scrollLeft = this.scrollTop = 0;
        this.offsetWidth = this.box.width;
        this.parentElement = null;
        this.style = {};
    }
    append(...children) {
        for (let child of children) {
            child.parentElement = this;
            this.children.push(child);
        }
    }
    contains(node) { return node === this || this.children.some((child) => child.contains(node)); }
    getBoundingClientRect() { return this.box; }
    matches() { return false; }
}

class FakeObserver {
    disconnect() {}
    observe() {}
    unobserve() {}
}

let frames = new Map(),
    frameId = 0;

Object.assign(globalThis, {
    cancelAnimationFrame: (id) => frames.delete(id),
    Element: FakeElement,
    getComputedStyle: (element) => ({ borderRadius: '4px', getPropertyValue: (name) => element.style[name] ?? '' }),
    MutationObserver: FakeObserver,
    requestAnimationFrame: (callback) => {
        frames.set(++frameId, callback);
        return frameId;
    },
    ResizeObserver: FakeObserver
});

let { default: highlight } = await import('../src/components/highlight/index.ts');


// The curve the pointer layer glides on as the pointer crosses 'distance' pixels from one item to the next, each with
// others on its far side, or to the last item with 'edge'. Undefined when the layer has nowhere to glide.
async function easing(curve, distance, edge = false) {
    let container = new FakeElement({ width: 10000 }, ['--highlight-container']),
        curves = new Set(),
        from = new FakeElement({ left: 100 }),
        layer = new FakeElement(),
        self = new FakeElement(),
        to = new FakeElement({ left: 100 + distance }),
        values = highlight().filter((value) => value && typeof value === 'object'),
        [root, pointer] = values.filter((value) => value.onconnect);

    layer.animate = (_keyframes, options) => {
        curves.add(options.easing);
        return { cancel() {}, playState: 'finished' };
    };
    layer.style = {
        '--glide': '0.2s',
        '--glide-tail': '0.3s',
        '--glide-timing-function': edge ? 'ease-in' : curve,
        '--glide-timing-function-edge': edge ? curve : 'ease-in'
    };
    container.append(self, new FakeElement(), from, to);

    if (!edge) {
        container.append(new FakeElement({ left: 9000 }));
    }

    pointer.onconnect(layer);
    root.onconnect(self);

    for (let target of [from, to]) {
        root.ondocumentpointerover({ target });
        await frame();
    }

    root.ondisconnect();
    assert.ok(curves.size <= 1);

    return [...curves][0];
}

// Input is measured once its frame has painted, in a timer the frame sets.
function frame() {
    let callbacks = [...frames.values()];

    frames.clear();
    callbacks.forEach((callback) => callback());

    return new Promise((resolve) => setTimeout(resolve));
}


const spring = readFileSync(new URL('../src/components/highlight/scss/variables.scss', import.meta.url), 'utf8')
    .match(/--glide-timing-function: (linear\([^;]+\));/)[1];
const samples = (curve) => curve.slice(7, -1).split(',').map(parseFloat);


test('short highlight moves retain the exact existing spring', async () => {
    assert.equal(await easing(spring, 0), undefined);

    for (let distance of [24, 100, 200]) {
        assert.equal(await easing(spring, distance), spring);
    }
});

test('long moves cap the bounce at eight pixels without changing the approach or settling shape', async () => {
    let original = samples(spring);

    for (let distance of [250, 1000, 5000]) {
        let limited = samples(await easing(spring, distance)),
            peak = Math.max(...limited);

        assert.ok(Math.abs((peak - 1) * distance - 8) < 1e-9);
        assert.equal(limited.at(-1), 1);

        original.forEach((value, index) => {
            if (value <= 1) {
                assert.equal(limited[index], value);
            }
            else {
                assert.ok(Math.abs((limited[index] - 1) / (peak - 1) - (value - 1) / (Math.max(...original) - 1)) < 1e-9);
            }
        });
    }
});

test('boundary easing and non-spring timing functions remain unchanged', async () => {
    for (let curve of ['ease', 'cubic-bezier(0.22, 1, 0.36, 1)', 'linear(0, 0.5, 1)']) {
        assert.equal(await easing(curve, 5000), curve);
        assert.equal(await easing(curve, 5000, true), curve);
    }
});

test('sample positions survive clamping, including anticipation before the move', async () => {
    let curve = await easing('linear(0, -0.1 10%, 0.5 30% 40%, 1.1 80%, 1)', 800),
        values = samples(curve);

    assert.ok(Math.abs(values[1] * 800 + 8) < 1e-9);
    assert.ok(Math.abs((values[3] - 1) * 800 - 8) < 1e-9);
    assert.match(curve, / 10%,\s*0.5 30% 40%,[^,]+ 80%,/);
});
