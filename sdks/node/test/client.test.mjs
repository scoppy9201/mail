import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { OmmicomMail, OmmicomError, slot, verifyWebhook } from '../dist/index.js';
import { createHmac } from 'node:crypto';

// A stand-in for the Rust server that records what the client sends.
function fakeServer(handler) {
    return new Promise((resolve) => {
        const server = createServer((req, res) => {
            let body = '';
            req.on('data', (c) => (body += c));
            req.on('end', () => handler(req, body ? JSON.parse(body) : undefined, res));
        }).listen(0, '127.0.0.1', () => resolve(server));
    });
}
const json = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };

test('render posts the document with the API key and returns html and text', async () => {
    let seen;
    const server = await fakeServer((req, body, res) => {
        seen = { url: req.url, auth: req.headers.authorization, body };
        json(res, 200, { html: '<html>ok</html>', text: 'ok' });
    });
    const mail = new OmmicomMail({ baseUrl: `http://127.0.0.1:${server.address().port}/`, apiKey: 'secret' });

    const result = await mail.render({ subject: 'Hi', slots: [slot.hero({ title: 'Hello' }), slot.button('Go', 'https://x.y')] }, { text: true });

    assert.deepEqual(result, { html: '<html>ok</html>', text: 'ok' });
    assert.equal(seen.url, '/api/v1/renders');
    assert.equal(seen.auth, 'Bearer secret');
    assert.deepEqual(seen.body.options, { text: true });
    assert.deepEqual(seen.body.slots[1], { type: 'button', data: { text: 'Go', url: 'https://x.y' } });
    server.close();
});

test('render and audit send a recipient context and block rules', async () => {
    const seen = [];
    const server = await fakeServer((req, body, res) => {
        seen.push({ url: req.url, body });
        json(res, 200, req.url.endsWith('audits') ? { score: 90, status: 'healthy', html_size_bytes: 1, checks: [] } : { html: 'x', text: null });
    });
    const mail = new OmmicomMail({ baseUrl: `http://127.0.0.1:${server.address().port}` });
    const doc = { slots: [{ type: 'body_text', data: { content: '{{ item.name }}' }, repeat: { each: 'cart.items' }, visibility: { field: 'contact.plan', operator: 'equals', value: 'pro' } }] };
    const context = { contact: { plan: 'pro' }, cart: { items: [{ name: 'Mug' }] } };

    await mail.render(doc, { context, text: true });
    await mail.audit(doc, { context });
    await mail.render(doc);

    assert.deepEqual(seen[0].body.context, context);
    assert.deepEqual(seen[0].body.options, { text: true });
    assert.deepEqual(seen[0].body.slots[0].repeat, { each: 'cart.items' });
    assert.deepEqual(seen[1].body.context, context);
    assert.equal('context' in seen[2].body, false);
    server.close();
});

test('validation errors become OmmicomError with field errors', async () => {
    const server = await fakeServer((_req, _body, res) => json(res, 422, { message: 'Bad block', errors: { 'slots.0.type': ['Bad block'] } }));
    const mail = new OmmicomMail({ baseUrl: `http://127.0.0.1:${server.address().port}` });

    await assert.rejects(mail.render({ slots: [{ type: 'nope' }] }), (error) => {
        assert.ok(error instanceof OmmicomError);
        assert.equal(error.status, 422);
        assert.deepEqual(error.errors, { 'slots.0.type': ['Bad block'] });
        return true;
    });
    server.close();
});

test('health is false when the server is down', async () => {
    const mail = new OmmicomMail({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 2000 });
    assert.equal(await mail.health(), false);
});

test('templates, brand, send, keys and webhooks call the right endpoints', async () => {
    const seen = [];
    const server = await fakeServer((req, body, res) => {
        seen.push(`${req.method} ${req.url} ${body ? JSON.stringify(body) : ''}`.trim());
        if (req.method === 'DELETE') { res.writeHead(204); res.end(); return; }
        if (req.url === '/api/v1/brand') return json(res, 200, { brand: body ?? { theme: {} } });
        if (req.url === '/api/v1/keys') return json(res, 201, { data: { id: 'key_1' }, key: 'omk_x' });
        json(res, 200, { data: req.url.includes('templates') && req.method === 'GET' && !req.url.includes('/templates/') ? [] : { id: 't1', transport: 'outbox' } });
    });
    const mail = new OmmicomMail({ baseUrl: `http://127.0.0.1:${server.address().port}` });

    assert.deepEqual(await mail.templates.list({ q: 'promo' }), []);
    await mail.templates.create({ name: 'A', document: { slots: [] } });
    await mail.templates.update('t1', { name: 'B' });
    await mail.templates.duplicate('t1');
    assert.equal(await mail.templates.delete('t1'), undefined);
    assert.deepEqual(await mail.brand.save({ theme: { primary_color: '#e11d48' } }), { theme: { primary_color: '#e11d48' } });
    assert.equal((await mail.send({ to: 'a@b.co', templateId: 't1', context: { contact: { first_name: 'A' } } })).transport, 'outbox');
    assert.equal((await mail.keys.create('CRM', ['templates:write', 'send'])).key, 'omk_x');
    await mail.webhooks.create('https://crm.test/hook', ['template.updated']);

    assert.deepEqual(seen, [
        'GET /api/v1/templates?q=promo',
        'POST /api/v1/templates {"name":"A","document":{"slots":[]}}',
        'PATCH /api/v1/templates/t1 {"name":"B"}',
        'POST /api/v1/templates/t1/duplicates {}',
        'DELETE /api/v1/templates/t1',
        'PUT /api/v1/brand {"theme":{"primary_color":"#e11d48"}}',
        'POST /api/v1/sends {"to":["a@b.co"],"template_id":"t1","context":{"contact":{"first_name":"A"}}}',
        'POST /api/v1/keys {"name":"CRM","scopes":["templates:write","send"]}',
        'POST /api/v1/webhooks {"url":"https://crm.test/hook","events":["template.updated"]}',
    ]);
    server.close();
});

test('verifyWebhook accepts a good signature and refuses a wrong, old or missing one', async () => {
    const body = JSON.stringify({ id: 'evt_1', event: 'template.updated', created_at: 'now', data: { template: { id: 't1' } } });
    const t = Math.floor(Date.now() / 1000);
    const sign = (secret, time) => `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${body}`).digest('hex')}`;

    assert.equal((await verifyWebhook('whsec_a', sign('whsec_a', t), body)).data.template.id, 't1');
    await assert.rejects(verifyWebhook('whsec_b', sign('whsec_a', t), body), OmmicomError);
    await assert.rejects(verifyWebhook('whsec_a', sign('whsec_a', t - 3600), body), /too old/);
    await assert.rejects(verifyWebhook('whsec_a', undefined, body), /Missing/);
    await assert.rejects(verifyWebhook('whsec_a', sign('whsec_a', t), body + ' '), /does not match/);
});
