import { defineConfig, type Plugin } from '@esportsplus/vite';
import { copyFileSync, globSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'path';
import type { Targets } from 'lightningcss';


const BACKSLASHES = /\\/g;

// The first release of 2026 for each browser, as [major, minor]. Everything here ships 'light-dark()'; below it
// Lightning CSS swaps that for variables resolved where the theme declares them, on the root, so a nested
// 'data-theme' could no longer flip its subtree. Anchor positioning is the newest feature relied on without a
// fallback (Firefox 147, Safari 26).
const BROWSERS: Record<'chrome' | 'edge' | 'firefox' | 'ios_saf' | 'safari', [number, number]> = {
    chrome: [144, 0],
    edge: [144, 0],
    firefox: [147, 0],
    ios_saf: [26, 3],
    safari: [26, 3]
};

// The same floor in esbuild's form, which Vite minifies CSS to.
const CSS_TARGET = Object.entries(BROWSERS).map(([name, [major, minor]]) => `${name === 'ios_saf' ? 'ios' : name}${major}.${minor}`);

// Lightning CSS packs each version as major << 16 | minor << 8.
const CSS_TARGETS: Targets = Object.fromEntries(
    Object.entries(BROWSERS).map(([name, [major, minor]]) => [name, (major << 16) | (minor << 8)])
);


// Every stylesheet compiled from the library's source sits in the cascade layer its top-level folder names, in the
// order 'layer.scss' declares. Wrapped as it compiles rather than once bundled, so the docs, which build from source,
// layer exactly as the published files do; their own styles, outside it, stay unlayered and override the library.
const LAYERS = ['components', 'modifiers', 'normalize'];

// Minification only keeps '/*! ... */' license comments at the top level, so they stay outside the layer.
const LICENSE = /^(?:\s*\/\*![\s\S]*?\*\/)+/;

// These imports get the file's source or address as a module (the docs show source with '?raw'), not compiled CSS.
const NOT_CSS = /[?&](?:raw|sharedworker|url|worker)\b/;

const SOURCE = resolve(import.meta.dirname, 'src').replace(BACKSLASHES, '/') + '/';

// Stylesheets reach the placeholders as 'css-utilities/<name>'.
const CSS_UTILITIES = { find: /^css-utilities\//, replacement: SOURCE + 'css-utilities/' };


const layers: Plugin = {
    name: '@esportsplus/ui-layers',
    transform(code, id) {
        let path = id.split('?')[0].replace(BACKSLASHES, '/');

        if (!path.endsWith('.scss') || !path.startsWith(SOURCE) || NOT_CSS.test(id)) {
            return;
        }

        let layer = path.slice(SOURCE.length).split('/')[0];

        if (!LAYERS.includes(layer)) {
            return;
        }

        let license = code.match(LICENSE)?.[0] ?? '';

        return { code: `${license}@layer ${layer} {${code.slice(license.length)}}`, map: null };
    }
};


export default defineConfig(() => {
    return {
        base: './',
        build: {
            cssMinify: 'lightningcss',
            cssTarget: CSS_TARGET,
            outDir: 'build',
            rollupOptions: {
                input: [
                    ...globSync('./src/normalize/scss/index.scss'),
                    ...globSync('./src/{components,modifiers}/**/scss/index.scss')
                ],
                output: {
                    assetFileNames: ({ originalFileNames: [filename] }) => {
                        if (filename) {
                            return filename.split('src/').pop()!;
                        }

                        return '[name].[ext]';
                    },
                },
                plugins: [
                    {
                        name: '@esportsplus/ui-assets-copy',
                        writeBundle() {
                            // The fonts are registered from script, which tsc compiles beside them without copying them.
                            for (let file of globSync('./src/css-utilities/font/*/{OFL.txt,*.woff2}')) {
                                let target = file.replace('src', 'build');

                                mkdirSync(dirname(target), { recursive: true });
                                copyFileSync(file, target);
                            }
                        }
                    }
                ]
            }
        },
        css: {
            lightningcss: {
                targets: CSS_TARGETS
            },
            transformer: 'lightningcss'
        },
        plugins: [ layers ],
        resolve: {
            alias: [ CSS_UTILITIES ]
        }
    };
});


export { CSS_TARGET, CSS_TARGETS, CSS_UTILITIES, layers };
