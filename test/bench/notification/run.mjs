// Drives the notification bench page in headless Chrome over the DevTools Protocol.
//
//   node run.mjs <label> [--url http://localhost:5199/notification/] [--ballast 4000] [--seconds 8]
//   node run.mjs --compare <label-a> <label-b>
//
// A run writes '.out/<label>/': one screenshot per frozen moment of each transition, to hold a refactor to the same
// pixels, and 'report.json', what eight seconds of one unread notification a second cost the main thread.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';


const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const OUT = join(import.meta.dirname, '.out');

const PORT = 9391;

// Blink's 'CompositorAnimations::FailureReason' bits, for the ones a trace has shown here.
const REASONS = {
    5: 'target has invalid compositing state',
    13: 'unsupported CSS property',
    17: 'animation has no visible change',
    19: 'SVG target has independent transform property'
};

// Each step sets the count, then freezes every running animation and transition at each time listed and shoots it.
const STEPS = [
    { at: [100, 250, 500, 2000], count: 4, name: 'increment' },
    { at: [100, 250, 2000], count: 10, name: 'second-digit' },
    { at: [150, 2000], count: 150, name: 'overflow' },
    { at: [150, 2000], count: 7, name: 'decrease' },
    { at: [100, 2000], count: 0, name: 'clear' },
    { at: [140, 2000], count: 1, name: 'appear' }
];


let args = process.argv.slice(2),
    flag = (name, fallback) => {
        let i = args.indexOf(`--${name}`);

        return i === -1 ? fallback : args[i + 1];
    },
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));


async function browser() {
    let chrome = spawn(CHROME, [
            '--headless=new',
            `--remote-debugging-port=${PORT}`,
            `--user-data-dir=${mkdtempSync(join(tmpdir(), 'ui-bench-'))}`,
            '--window-size=1280,800',
            '--no-first-run',
            'about:blank'
        ], { stdio: 'ignore' }),
        target;

    for (let i = 0; i < 50 && !target; i++) {
        try {
            target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page');
        }
        catch {}

        await sleep(200);
    }

    let events = [],
        id = 0,
        listeners = [],
        pending = new Map(),
        ws = new WebSocket(target.webSocketDebuggerUrl);

    await new Promise((resolve) => ws.addEventListener('open', resolve));

    ws.addEventListener('message', (e) => {
        let message = JSON.parse(e.data);

        if (message.id) {
            let p = pending.get(message.id);

            pending.delete(message.id);
            message.error ? p.reject(new Error(JSON.stringify(message.error))) : p.resolve(message.result);
            return;
        }

        if (message.method === 'Runtime.exceptionThrown') {
            console.error('page error:', message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
        }

        if (message.method === 'Tracing.dataCollected') {
            events.push(...message.params.value);
        }

        for (let listener of [...listeners]) {
            listener(message);
        }
    });

    let send = (method, params = {}) => new Promise((resolve, reject) => {
            pending.set(++id, { reject, resolve });
            ws.send(JSON.stringify({ id, method, params }));
        });

    return {
        close: () => {
            ws.close();
            chrome.kill();
        },
        evaluate: async (expression) => {
            let { exceptionDetails, result } = await send('Runtime.evaluate', { awaitPromise: true, expression, returnByValue: true });

            if (exceptionDetails) {
                throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
            }

            return result.value;
        },
        events,
        once: (method) => new Promise((resolve) => {
            let listener = (message) => {
                if (message.method === method) {
                    listeners.splice(listeners.indexOf(listener), 1);
                    resolve(message.params);
                }
            };

            listeners.push(listener);
        }),
        send
    };
}

async function compare(a, b) {
    let page = await browser(),
        worst = 0;

    for (let file of readdirSync(join(OUT, a)).filter((f) => f.endsWith('.png'))) {
        let images = [a, b].map((label) => readFileSync(join(OUT, label, file)).toString('base64')),
            // Counted by the browser, which already decodes PNG. A pixel differs when any channel is off by more than
            // 'tolerance'; the largest channel difference is reported beside the count.
            result = await page.evaluate(`(async () => {
                let [a, b] = await Promise.all(${JSON.stringify(images)}.map(async (data) => {
                    let image = new Image();

                    image.src = 'data:image/png;base64,' + data;
                    await image.decode();

                    let canvas = new OffscreenCanvas(image.width, image.height),
                        context = canvas.getContext('2d');

                    context.drawImage(image, 0, 0);

                    return context.getImageData(0, 0, image.width, image.height);
                }));

                if (a.width !== b.width || a.height !== b.height) {
                    return { size: [a.width, a.height, b.width, b.height] };
                }

                let differing = 0, max = 0;

                for (let i = 0, n = a.data.length; i < n; i += 4) {
                    let d = Math.max(
                        Math.abs(a.data[i] - b.data[i]),
                        Math.abs(a.data[i + 1] - b.data[i + 1]),
                        Math.abs(a.data[i + 2] - b.data[i + 2])
                    );

                    if (d > 8) {
                        differing++;
                    }

                    max = Math.max(max, d);
                }

                return { differing, max, pixels: a.data.length / 4 };
            })()`);

        worst = Math.max(worst, result.differing ?? Infinity);
        console.log(file.padEnd(28), JSON.stringify(result));
    }

    console.log(worst === 0 ? 'identical within tolerance' : `differs: up to ${worst} pixels`);
    page.close();
}

async function run(label) {
    let ballast = +flag('ballast', 4000),
        out = join(OUT, label),
        page = await browser(),
        seconds = +flag('seconds', 8),
        url = flag('url', 'http://localhost:5199/notification/');

    mkdirSync(out, { recursive: true });

    let load = async (query) => {
            let loaded = page.once('Page.loadEventFired');

            await page.send('Page.navigate', { url: `${url}?${query}` });
            await loaded;
            await page.evaluate(`document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 1000)))`);
        };

    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Performance.enable');
    await load('count=3');

    let rect = await page.evaluate(`(() => { let r = document.querySelector('.stage').getBoundingClientRect(); return { height: r.height, width: r.width, x: r.x, y: r.y }; })()`),
        shoot = async (name) => {
            let { data } = await page.send('Page.captureScreenshot', { clip: { ...rect, scale: 2 }, format: 'png' });

            writeFileSync(join(out, `${name}.png`), Buffer.from(data, 'base64'));
        };

    await shoot('00-rest');

    for (let i = 0, n = STEPS.length; i < n; i++) {
        let { at, count, name } = STEPS[i];

        await page.evaluate(`new Promise((resolve) => {
            window.bench.state.count = ${count};
            requestAnimationFrame(() => requestAnimationFrame(() => {
                for (let animation of document.getAnimations()) {
                    animation.pause();
                }

                resolve();
            }));
        })`);

        for (let time of at) {
            await page.evaluate(`new Promise((resolve) => {
                for (let animation of document.getAnimations()) {
                    animation.currentTime = Math.min(${time}, animation.effect.getComputedTiming().endTime);
                }

                requestAnimationFrame(() => requestAnimationFrame(resolve));
            })`);
            await shoot(`${String(i + 1).padStart(2, '0')}-${name}-${time}`);
        }

        await page.evaluate(`new Promise((resolve) => {
            for (let animation of document.getAnimations()) {
                animation.finish();
            }

            requestAnimationFrame(() => requestAnimationFrame(resolve));
        })`);
    }

    await load(`count=3&ballast=${ballast}`);

    let metrics = async () => Object.fromEntries((await page.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])),
        before = await metrics();

    await page.send('Tracing.start', {
        traceConfig: { includedCategories: ['blink.animations', 'devtools.timeline', 'disabled-by-default-devtools.timeline'] },
        transferMode: 'ReportEvents'
    });
    await page.evaluate(`void (window.bench.timer = setInterval(() => window.bench.state.count++, 1000))`);
    await sleep(seconds * 1000);
    await page.evaluate(`clearInterval(window.bench.timer)`);

    let done = page.once('Tracing.tracingComplete');

    await page.send('Tracing.end');
    await done;

    let after = await metrics(),
        animations = {},
        counts = {},
        threads = {};

    for (let e of page.events) {
        if (e.name === 'UpdateLayoutTree') {
            threads[`${e.pid}:${e.tid}`] = (threads[`${e.pid}:${e.tid}`] ?? 0) + 1;
        }
    }

    let main = Object.entries(threads).sort((a, b) => b[1] - a[1])[0]?.[0];

    for (let e of page.events) {
        if (e.ph === 'X' && `${e.pid}:${e.tid}` === main) {
            let c = counts[e.name] ??= { count: 0, ms: 0 };

            c.count++;
            c.ms += e.dur / 1000;
        }

        let failed = e.args?.data?.compositeFailed;

        if (e.cat?.includes('blink.animations') && failed !== undefined) {
            let key = failed === 0
                    ? 'composited'
                    : Object.keys(REASONS).filter((bit) => failed & (1 << bit)).map((bit) => REASONS[bit]).join(' + ') || `failed ${failed}`;

            if (e.args.data.unsupportedProperties?.length) {
                key += ` (${e.args.data.unsupportedProperties.join(', ')})`;
            }

            animations[key] = (animations[key] ?? 0) + 1;
        }
    }

    let pick = (name) => ({ count: counts[name]?.count ?? 0, ms: +(counts[name]?.ms ?? 0).toFixed(1) }),
        report = {
            animations,
            ballast,
            layout: pick('Layout'),
            paint: pick('Paint'),
            seconds,
            styleRecalc: pick('UpdateLayoutTree'),
            taskMsPerSecond: +((after.TaskDuration - before.TaskDuration) * 1000 / seconds).toFixed(1)
        };

    writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 4));
    console.log(JSON.stringify(report, null, 4));
    page.close();
}


if (args[0] === '--compare') {
    await compare(args[1], args[2]);
}
else {
    await run(args[0] ?? 'run');
}

process.exit(0);
