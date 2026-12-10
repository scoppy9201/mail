import { copyFile, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { compileScript, parse } from 'vue/compiler-sfc';

await rm('dist', { recursive: true, force: true });

await build({
    entryPoints: { studio: 'main.ts', 'embed-page': 'embed-page.ts' },
    outdir: 'dist/assets',
    bundle: true,
    // Images are separate files, not base64 inside the script; pages load as separate chunks.
    loader: { '.md': 'text', '.png': 'file' },
    assetNames: '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    publicPath: '/assets',
    splitting: true,
    external: ['/assets/*'],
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
    copyFile('ommicom-mark.png', 'dist/assets/ommicom-mark.png'),
    copyFile('../../docs/editor.png', 'dist/assets/editor.png'),
    copyFile('../../resources/js/editor/editor.css', 'dist/assets/editor.css'),
]);

// embed.js is a classic script (it reads document.currentScript), so it is built on its own.
await build({ entryPoints: ['embed.ts'], outfile: 'dist/embed.js', bundle: true, minify: true, format: 'iife', target: 'es2019' });

// The bare web component, for apps with their own page: <script type="module" src="/assets/ommicom-mail-editor.js">.
await build({ entryPoints: ['../../resources/js/editor/ommicom-mail-editor.js'], outfile: 'dist/assets/ommicom-mail-editor.js', bundle: true, minify: true, format: 'esm' });

await Promise.all([
    copyFile('embed.html', 'dist/embed.html'),
    copyFile('node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', 'dist/assets/jetbrains-mono-latin.woff2'),
    copyFile('node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2', 'dist/assets/jetbrains-mono-latin-ext.woff2'),
    copyFile('manifest.webmanifest', 'dist/manifest.webmanifest'),
]);

// The service worker lists every built file, so the whole site is cached on the first visit and opens offline.
const assets = (await readdir('dist/assets')).filter((file) => !file.endsWith('.gz'));
const version = (await Promise.all(assets.map(async (file) => `${file}:${(await stat(`dist/assets/${file}`)).size}`))).join('|');
const hash = [...version].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36);
await writeFile('dist/embed.js.gz', gzipSync(await readFile('dist/embed.js'), { level: 9 }));
const worker = (await readFile('sw.js', 'utf8'))
    .replace('__VERSION__', hash)
    .replace("'__ASSETS__'", JSON.stringify(['/', '/embed', ...assets.map((file) => `/assets/${file}`)]));
await writeFile('dist/sw.js', worker);

// Precompressed copies: the PHP router sends these as-is, so nothing is gzipped per request.
let before = 0;
let after = 0;
for (const file of assets.filter((name) => /\.(js|css|svg)$/.test(name))) {
    const raw = await readFile(`dist/assets/${file}`);
    const gz = gzipSync(raw, { level: 9 });
    await writeFile(`dist/assets/${file}.gz`, gz);
    before += raw.length;
    after += gz.length;
}
console.log(`Built ${assets.length} files; scripts and styles ${(before / 1024).toFixed(0)} KB, ${(after / 1024).toFixed(0)} KB gzipped.`);
