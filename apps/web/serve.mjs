import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { request as requestHttps } from 'node:https';
import { request as requestHttp } from 'node:http';

const backend = new URL(process.env.STUDIO_BACKEND_URL || 'http://127.0.0.1:8000');
const port = Number(process.env.STUDIO_FRONTEND_PORT || 5173);
const files = new Map([
    ['/', ['index.html', 'text/html; charset=utf-8']],
    ['/editor', ['index.html', 'text/html; charset=utf-8']],
    ['/docs', ['index.html', 'text/html; charset=utf-8']],
    ['/changelog', ['index.html', 'text/html; charset=utf-8']],
    ['/download', ['index.html', 'text/html; charset=utf-8']],
    ['/embed', ['embed.html', 'text/html; charset=utf-8']],
    ['/embed.js', ['embed.js', 'text/javascript; charset=utf-8']],
    ['/sw.js', ['sw.js', 'text/javascript; charset=utf-8']],
    ['/manifest.webmanifest', ['manifest.webmanifest', 'application/manifest+json']],
    ['/assets/studio.js', ['assets/studio.js', 'text/javascript; charset=utf-8']],
    ['/assets/studio.css', ['assets/studio.css', 'text/css; charset=utf-8']],
    ['/assets/ommicom-logo.png', ['assets/ommicom-logo.png', 'image/png']],
    ['/assets/editor.css', ['assets/editor.css', 'text/css; charset=utf-8']],
]);

createServer(async (incoming, outgoing) => {
    const url = new URL(incoming.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
        const request = backend.protocol === 'https:' ? requestHttps : requestHttp;
        const upstream = request(new URL(url.pathname + url.search, backend), {
            method: incoming.method,
            headers: { ...incoming.headers, host: backend.host },
        }, (response) => {
            outgoing.writeHead(response.statusCode, response.headers);
            response.pipe(outgoing);
        });
        upstream.on('error', () => {
            outgoing.writeHead(502).end('Ommicom backend is unavailable.');
        });
        incoming.pipe(upstream);
        return;
    }

    const types = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2' };
    const asset = url.pathname.match(/^\/assets\/([\w.-]+)\.(js|css|png|svg|woff2)$/);
    // Any path without a file extension is a page of the site: the Vue app picks it from the URL.
    const page = !/\.\w+$/.test(url.pathname) ? files.get('/') : undefined;
    const file = files.get(url.pathname) ?? page ?? (asset ? [`assets/${asset[1]}.${asset[2]}`, types[asset[2]]] : undefined);
    if (!file) {
        outgoing.writeHead(404).end('Not found.');
        return;
    }

    try {
        const [path, type] = file;
        const content = await readFile(new URL(`./dist/${path}`, import.meta.url));
        outgoing.writeHead(200, { 'Content-Type': type }).end(content);
    } catch {
        outgoing.writeHead(500).end('Build the frontend with npm run build.');
    }
}).listen(port, '127.0.0.1', () => {
    console.log(`Ommicom Mail Builder is running at http://127.0.0.1:${port}`);
});
