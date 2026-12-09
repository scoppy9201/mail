// Small load test for the API: node scripts/bench.mjs [baseUrl] [requests] [concurrency]
// Reports latency percentiles, throughput and response sizes for the hot endpoints.
import { TEMPLATES } from '../resources/js/editor/templates.js';

const base = (process.argv[2] ?? 'http://127.0.0.1:8000').replace(/\/$/, '');
const total = Number(process.argv[3] ?? 200);
const concurrency = Number(process.argv[4] ?? 8);
const doc = TEMPLATES.find((t) => t.id === 'newsletter').document;
const json = { 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Encoding': 'gzip' };

const cases = [
    ['GET  /slots', () => fetch(`${base}/api/v1/slots`, { headers: json })],
    ['POST /previews (same doc)', () => fetch(`${base}/api/v1/previews`, { method: 'POST', headers: json, body: JSON.stringify(doc) })],
    ['POST /renders (same doc)', () => fetch(`${base}/api/v1/renders`, { method: 'POST', headers: json, body: JSON.stringify(doc) })],
    ['POST /renders (new doc each)', (i) => fetch(`${base}/api/v1/renders`, { method: 'POST', headers: json, body: JSON.stringify({ ...doc, subject: `Run ${Date.now()}-${i}` , slots: [...doc.slots, { type: 'body_text', data: { content: `<p>${i}-${Math.random()}</p>` } }] }) })],
];

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

for (const [name, run] of cases) {
    const times = [];
    let bytes = 0;
    let errors = 0;
    let next = 0;
    const started = performance.now();

    await Promise.all(Array.from({ length: concurrency }, async () => {
        while (next < total) {
            const i = next++;
            const t = performance.now();

            try {
                const response = await run(i);
                const body = await response.arrayBuffer();

                if (!response.ok) errors++;
                bytes = Number(response.headers.get('content-length') ?? body.byteLength);
            } catch {
                errors++;
            }

            times.push(performance.now() - t);
        }
    }));

    const seconds = (performance.now() - started) / 1000;
    times.sort((a, b) => a - b);
    console.log(`${name.padEnd(30)} ${(total / seconds).toFixed(1).padStart(7)} req/s  p50 ${pct(times, 50).toFixed(0).padStart(4)} ms  p95 ${pct(times, 95).toFixed(0).padStart(4)} ms  ${(bytes / 1024).toFixed(1).padStart(6)} KB  errors ${errors}`);
}
