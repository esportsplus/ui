import { config } from '@esportsplus/vite';
import { globSync } from 'node:fs';
import { resolve } from 'path';
import template from '@esportsplus/template/compiler/vite';
import { CSS_TARGET, CSS_TARGETS, CSS_UTILITIES, layers } from '../../vite.config.ts';


const LIBRARY_SCSS_PARTIAL = /^\/(shared|tokens)$/;


// Each bench is a page of its own, '/<component>/', holding the component from source and nothing else.
export default config({
    appType: 'mpa',
    build: {
        cssTarget: CSS_TARGET,
        rolldownOptions: {
            input: globSync('*/index.html', { cwd: import.meta.dirname }).map((page) => resolve(import.meta.dirname, page))
        }
    },
    css: {
        lightningcss: {
            targets: CSS_TARGETS
        }
    },
    plugins: [
        template(),
        layers
    ],
    resolve: {
        alias: [
            { find: LIBRARY_SCSS_PARTIAL, replacement: resolve(import.meta.dirname, '../../$1.scss') },
            CSS_UTILITIES
        ]
    },
    root: import.meta.dirname,
    server: {
        open: false
    }
});
