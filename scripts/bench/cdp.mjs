import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';


// A minimal Chrome DevTools Protocol client over the browser's own WebSocket, so the browser benches need no
// dependency: launch headless Chrome, attach to a page, send commands and await events.
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';


// What changed between two 'metrics()' readings, durations in ms.
const delta = (before, after) => {
    return {
        layoutMs: (after.LayoutDuration - before.LayoutDuration) * 1000,
        layouts: after.LayoutCount - before.LayoutCount,
        recalcMs: (after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000,
        recalcs: after.RecalcStyleCount - before.RecalcStyleCount,
        scriptMs: (after.ScriptDuration - before.ScriptDuration) * 1000,
        taskMs: (after.TaskDuration - before.TaskDuration) * 1000
    };
};

const launch = async ({ height = 900, width = 1400 } = {}) => {
    let profile = mkdtempSync(join(tmpdir(), 'ui-bench-')),
        child = spawn(CHROME, [
            '--headless=new',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-extensions',
            '--disable-renderer-backgrounding',
            '--force-device-scale-factor=1',
            '--hide-scrollbars',
            '--no-default-browser-check',
            '--no-first-run',
            '--remote-debugging-port=0',
            `--user-data-dir=${profile}`,
            `--window-size=${width},${height}`,
            'about:blank'
        ], { stdio: ['ignore', 'ignore', 'pipe'] }),
        endpoint = await new Promise((resolve, reject) => {
            let buffer = '';

            child.stderr.on('data', (chunk) => {
                buffer += chunk;

                let match = /DevTools listening on (ws:\/\/\S+)/.exec(buffer);

                if (match) {
                    resolve(match[1]);
                }
            });
            child.on('exit', () => reject(new Error(`chrome exited: ${buffer}`)));
        }),
        id = 0,
        listeners = new Map(),
        pending = new Map(),
        socket = new WebSocket(endpoint);

    await new Promise((resolve, reject) => {
        socket.onerror = reject;
        socket.onopen = resolve;
    });

    socket.onmessage = ({ data }) => {
        let message = JSON.parse(data);

        if (message.id) {
            let { reject, resolve } = pending.get(message.id);

            pending.delete(message.id);

            if (message.error) {
                reject(new Error(message.error.message));
            }
            else {
                resolve(message.result);
            }

            return;
        }

        for (let listener of listeners.get(`${message.sessionId}:${message.method}`) ?? []) {
            listener(message.params);
        }
    };

    function send(method, params = {}, sessionId) {
        return new Promise((resolve, reject) => {
            pending.set(++id, { reject, resolve });
            socket.send(JSON.stringify({ id, method, params, sessionId }));
        });
    }

    return {
        close: async () => {
            await send('Browser.close').catch(() => {});
            child.kill();
            await new Promise((resolve) => setTimeout(resolve, 300));

            try {
                rmSync(profile, { force: true, maxRetries: 5, recursive: true });
            }
            catch {
                // The profile is a temp directory; a file Chrome still holds is left for the OS to clear.
            }
        },
        page: async () => {
            let { targetId } = await send('Target.createTarget', { url: 'about:blank' }),
                { sessionId } = await send('Target.attachToTarget', { flatten: true, targetId }),
                call = (method, params) => send(method, params, sessionId);

            await call('Page.enable');
            await call('Performance.enable');
            await call('Runtime.enable');

            let page = {
                call,
                evaluate: async (expression) => {
                    let { exceptionDetails, result } = await call('Runtime.evaluate', { awaitPromise: true, expression, returnByValue: true });

                    if (exceptionDetails) {
                        throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
                    }

                    return result.value;
                },
                // Blink's running totals: counts and seconds for layout, style recalculation and script.
                metrics: async () => {
                    let { metrics } = await call('Performance.getMetrics'),
                        out = {};

                    for (let { name, value } of metrics) {
                        out[name] = value;
                    }

                    return out;
                },
                navigate: async (url) => {
                    let loaded = page.once('Page.loadEventFired');

                    await call('Page.navigate', { url });
                    await loaded;
                },
                on: (method, listener) => {
                    let key = `${sessionId}:${method}`;

                    listeners.set(key, [...(listeners.get(key) ?? []), listener]);
                },
                once: (method) => new Promise((resolve) => {
                    let key = `${sessionId}:${method}`,
                        listener = (params) => {
                            listeners.set(key, listeners.get(key).filter((entry) => entry !== listener));
                            resolve(params);
                        };

                    listeners.set(key, [...(listeners.get(key) ?? []), listener]);
                }),
                // Rewrites the text of every response whose URL matches 'pattern' before the page receives it, to
                // measure a stylesheet change without touching the sources.
                rewrite: async (pattern, change) => {
                    page.on('Fetch.requestPaused', async ({ requestId, responseHeaders, responseStatusCode }) => {
                        let { base64Encoded, body } = await call('Fetch.getResponseBody', { requestId }),
                            text = change(base64Encoded ? Buffer.from(body, 'base64').toString('utf8') : body);

                        await call('Fetch.fulfillRequest', {
                            body: Buffer.from(text).toString('base64'),
                            requestId,
                            responseCode: responseStatusCode,
                            responseHeaders
                        });
                    });
                    await call('Fetch.enable', { patterns: [{ requestStage: 'Response', urlPattern: pattern }] });
                },
                screenshot: async () => Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
                // Frames to let rendering settle.
                settle: (frames = 3) => page.evaluate(
                    `new Promise((resolve) => { let n = ${frames}; (function tick() { n-- ? requestAnimationFrame(tick) : resolve(true); })(); })`
                )
            };

            return page;
        }
    };
};


export { delta, launch };
