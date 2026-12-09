import { copyFile, readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { compileScript, parse } from 'vue/compiler-sfc';

await build({
    entryPoints: { studio: 'main.ts' },
    outdir: 'dist/assets',
    bundle: true,
    loader: { '.md': 'text', '.png': 'dataurl' },
    format: 'esm',
    define: { 'process.env.NODE_ENV': '"production"' },
    minify: true,
    plugins: [{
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
                    templateOptions: {
                        compilerOptions: { isCustomElement: (tag) => tag === 'ommicom-mail-editor' },
                    },
                });

                return { contents: script.content, loader: 'ts' };
            });
        },
    }],
});

await Promise.all([
    copyFile('index.html', 'dist/index.html'),
    copyFile('ommicom-logo.png', 'dist/assets/ommicom-logo.png'),
    copyFile('../../docs/editor.png', 'dist/assets/editor.png'),
    copyFile('../../resources/js/editor/editor.css', 'dist/assets/editor.css'),
]);
