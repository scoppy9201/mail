import { readFile } from 'node:fs/promises';
import { build, context } from 'esbuild';
import { compileScript, parse } from 'vue/compiler-sfc';

// Bundles resources/js into dist/ (served at /workbench/*). `--watch` rebuilds on change.
const vue = {
    name: 'vue',
    setup(builder) {
        builder.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
            const { descriptor, errors } = parse(await readFile(path, 'utf8'), { filename: path });
            if (errors.length) {
                return { errors: errors.map((error) => ({ text: typeof error === 'string' ? error : error.message })) };
            }

            const script = compileScript(descriptor, {
                id: path,
                inlineTemplate: true,
                templateOptions: { compilerOptions: { isCustomElement: (tag) => tag === 'ommicom-mail-editor' } },
            });
            const css = descriptor.styles.map((style) => style.content).join('\n');
            const inject = css ? `\ndocument.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>${css}</style>`)});` : '';

            return { contents: script.content + inject, loader: 'ts' };
        });
    },
};

const options = {
    entryPoints: { app: 'resources/js/main.ts' },
    outdir: 'dist',
    bundle: true,
    format: 'esm',
    define: { 'process.env.NODE_ENV': '"development"', __VUE_OPTIONS_API__: 'false', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' },
    plugins: [vue],
};

if (process.argv.includes('--watch')) {
    await (await context(options)).watch();
    console.log('Watching workbench/resources/js…');
} else {
    await build(options);
    console.log('Wrote workbench/dist/app.js');
}
