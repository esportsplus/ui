import assert from 'node:assert/strict';
import test from 'node:test';
import { finished } from '../src/shared/animation.ts';


// Closing waits only for motion on a document timeline, which this stands in for.
class FakeTimeline {}

globalThis.DocumentTimeline = FakeTimeline;

let timeline = new FakeTimeline();


test('closing waits for finite motion but not a looping or scroll-driven animation', async () => {
    let resolve,
        motion = new Promise((done) => { resolve = done; }),
        options = { subtree: true },
        settled = false,
        result = finished({
            getAnimations(received) {
                assert.equal(received, options);

                return [
                    { effect: { getComputedTiming: () => ({ endTime: Infinity }) }, finished: new Promise(() => {}), timeline },
                    { effect: { getComputedTiming: () => ({ endTime: 100 }) }, finished: new Promise(() => {}), timeline: {} },
                    { effect: { getComputedTiming: () => ({ endTime: 100 }) }, finished: motion, timeline }
                ];
            }
        }, options).then(() => { settled = true; });

    await new Promise((done) => setTimeout(done));
    assert.equal(settled, false);
    resolve('finished');

    await Promise.race([
        result,
        new Promise((_, reject) => setTimeout(() => reject(new Error('Looping animation blocked closing')), 100))
    ]);
    assert.equal(settled, true);
});

test('cancelled motion still lets closing finish', async () => {
    let cancel,
        motion = new Promise((_, reject) => { cancel = reject; }),
        settled = false,
        result = finished({ getAnimations: () => [{ finished: motion, timeline }] }).then(() => { settled = true; });

    await new Promise((done) => setTimeout(done));
    assert.equal(settled, false);
    cancel(new Error('Animation cancelled'));
    await assert.doesNotReject(result);
    assert.equal(settled, true);
});

test('closing without animations settles immediately', async () => {
    let settled = false;

    void finished({ getAnimations: () => [] }).then(() => { settled = true; });
    await Promise.resolve();
    assert.equal(settled, true);
});
