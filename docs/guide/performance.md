Ommicom Mail is built to run on small machines: an old laptop, a 512 MB VPS, or next to a CRM on the same server.

## What it costs

Measured with `node scripts/bench.mjs` (4 concurrent clients, newsletter template), on one PHP process:

| | Before 1.2 | 1.2 |
| --- | --- | --- |
| Block schema (`GET /slots`) | 8 req/s, 46 KB | 80–90 req/s, 8.5 KB |
| Preview, same email again | 6.6 req/s | 75–99 req/s (cached) |
| Render, new email | 6.6 req/s | 44–52 req/s |
| Response size (render) | 20 KB | 3 KB (gzip) |
| PHP memory | 31 MB | 16 MB |
| Site JavaScript on first load | 407 KB | 172 KB, 63 KB gzipped |

## What does the work

**On the server**

- **OPcache** is turned on by `bin/ommicom`. It keeps compiled PHP in memory instead of reading every file on every request. This is the biggest win: about 6× faster and half the memory.
- **Config, route and event caches** are rebuilt on each start, so a request skips that work.
- **Response cache**: the schema, previews, renders and audits are pure functions of the request. Answers are kept on disk (at most `OMMICOM_CACHE_ENTRIES`, default 400, oldest removed first) and sent again with no rendering. `GET` answers carry an `ETag`, so a browser that already has one gets `304` and no body.
- **Gzip** for JSON over 1 KB. Site files are compressed once at build time and sent as-is.
- **Site files skip Laravel**: the built-in server's router sends `/assets/*` straight from disk.

**In the editor**

- Typing is debounced: one preview per pause, not per key.
- A newer edit **cancels** the preview request in flight.
- The last 24 previews are kept in memory: undo, redo and switching back cost no request.
- An unchanged document is never sent twice.

**Protection against overload**

| Setting (`apps/api/.env`) | Default | Effect |
| --- | --- | --- |
| `OMMICOM_RATE_LIMIT` | 300 | Requests per minute per IP; then `429` |
| `OMMICOM_MAX_BODY_KB` | 512 | Larger bodies get `413` before any parsing |
| `OMMICOM_CACHE_ENTRIES` | 400 | Cached answers kept on disk |

Set any of them to `0` to turn it off.

## Offline and with nothing installed

- The **portable downloads** (`ommicom-mail-windows-x64.zip`, `-macos-arm64`, `-linux-x86_64`…) include PHP in `runtime/`. Unpack and run: no installer, no admin rights, no internet.
- Fonts are served by Ommicom itself. No CDN, no tracking.
- A **service worker** keeps the site, docs and block list, so pages still open if the connection drops. It can be installed as an app from the browser.
- Previews and renders always run on your own machine.

## Scaling up

One `php -S` process handles a team comfortably. For many users, run `apps/api` under PHP-FPM behind Nginx (see [Self-hosting](self-hosting.md)): OPcache stays on, the response cache is shared on disk, and you add workers as needed.
