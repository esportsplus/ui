import { delta, launch } from './cdp.mjs';


// Rendering cost of a docs page in headless Chrome, over a window that is either idle or driven by a script.
//
//   pnpm dev -- --port 5179                                     (the docs, in another terminal)
//   node scripts/bench/page.bench.mjs components/marquee        (an idle window)
//   node scripts/bench/page.bench.mjs components/x --during="<expression returning a promise>" --pre="<expression>"
//   node scripts/bench/page.bench.mjs components/heatmap --hover=".heatmap-cell:not(.heatmap-cell--empty)"
//
// Options: --base=http://localhost:5179  --ms=3000 (idle window)  --runs=7  --warmup=1
//          --hover=<selector> moves the real pointer over the first --count=24 visible matches, --frames=4 apart
// Reports the median, fastest and slowest run of Blink's own counters: style recalculations, the elements they
// restyled, layouts, and the time in each and in script.
let options = { base: 'http://localhost:5179', count: '24', during: '', frames: '4', hover: '', ms: '3000', pre: '', runs: '7', warmup: '1' },
    path = '';

for (let argument of process.argv.slice(2)) {
    let match = /^--(\w+)=([\s\S]*)$/.exec(argument);

    if (match) {
        options[match[1]] = match[2];
    }
    else {
        path = argument;
    }
}

let browser = await launch(),
    page = await browser.page(),
    points = [],
    samples = [];


async function measure() {
    let collecting = true,
        events = [];

    (async () => {
        while (collecting) {
            events.push(...(await page.once('Tracing.dataCollected')).value);
        }
    })();

    let before = await page.metrics();

    await page.call('Tracing.start', {
        traceConfig: { includedCategories: ['devtools.timeline'] },
        transferMode: 'ReportEvents'
    });

    if (options.hover) {
        for (let i = 0, n = points.length; i < n; i++) {
            await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: points[i][0], y: points[i][1] });
            await page.settle(+options.frames);
        }

        await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
        await page.settle(30);
    }
    else if (options.during) {
        await page.evaluate(options.during);
    }
    else {
        await new Promise((resolve) => setTimeout(resolve, +options.ms));
    }

    let after = await page.metrics(),
        done = page.once('Tracing.tracingComplete');

    await page.call('Tracing.end');
    await done;
    collecting = false;

    let elements = 0,
        frames = 0;

    for (let i = 0, n = events.length; i < n; i++) {
        let event = events[i];

        if (event.ph !== 'X') {
            continue;
        }

        if (event.name === 'UpdateLayoutTree') {
            elements += event.args?.elementCount ?? 0;
        }
        else if (event.name === 'FireAnimationFrame') {
            frames++;
        }
    }

    return { ...delta(before, after), elements, frames };
}

function report(key, digits = 2) {
    let values = samples.map((sample) => sample[key]).sort((a, b) => a - b);

    console.log(
        `${key.padEnd(10)} median ${values[values.length >> 1].toFixed(digits).padStart(10)}   min ${values[0].toFixed(digits).padStart(10)}   max ${values[values.length - 1].toFixed(digits).padStart(10)}`
    );
}


// The docs serve one stylesheet collected from the modules a page has requested, so the first load after an edit
// can still carry the previous styles; the second never does.
await page.navigate(`${options.base}/${path}`);
await page.settle(20);
await page.navigate(`${options.base}/${path}`);
await page.settle(60);

if (options.pre) {
    await page.evaluate(options.pre);
    await page.settle(20);
}

if (options.hover) {
    points = await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(options.hover)})]
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.top > 0 && rect.left > 0 && rect.bottom < innerHeight && rect.right < innerWidth)
        .slice(0, ${+options.count})
        .map((rect) => [rect.left + rect.width / 2, rect.top + rect.height / 2])`);
}

for (let i = 0, n = +options.runs + +options.warmup; i < n; i++) {
    let sample = await measure();

    if (i >= +options.warmup) {
        samples.push(sample);
    }
}

let window = options.hover ? `hovering ${points.length} x '${options.hover}'` : options.during ? 'scripted' : `${options.ms} ms idle`;

console.log(`${path}: ${options.runs} runs, ${window}; ${await page.evaluate('navigator.userAgent')}`);

for (let key of ['frames', 'recalcs', 'elements', 'layouts']) {
    report(key, 0);
}

for (let key of ['recalcMs', 'layoutMs', 'scriptMs', 'taskMs']) {
    report(key);
}

await browser.close();
