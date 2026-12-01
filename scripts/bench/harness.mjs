import { performance } from 'node:perf_hooks';


// Runs 'fn' for 'warmup' untimed rounds, then 'runs' timed ones; reports the median, the fastest and slowest in ms.
const bench = (name, fn, { runs = 15, warmup = 5 } = {}) => {
    let times = [];

    for (let i = 0; i < warmup; i++) {
        fn();
    }

    for (let i = 0; i < runs; i++) {
        let start = performance.now();

        fn();
        times.push(performance.now() - start);
    }

    times.sort((a, b) => a - b);

    let result = { max: times[times.length - 1], median: times[times.length >> 1], min: times[0], name };

    console.log(
        `${name.padEnd(46)} median ${result.median.toFixed(3).padStart(9)} ms   min ${result.min.toFixed(3).padStart(9)}   max ${result.max.toFixed(3).padStart(9)}`
    );

    return result;
};


export { bench };
