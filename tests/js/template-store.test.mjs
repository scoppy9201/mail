import test from 'node:test';
import assert from 'node:assert/strict';

import { fromImport, localStore, toExport } from '../../resources/js/editor/template-store.js';

function memory() {
    const data = new Map();

    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
}

const document = { subject: 'Hi', slots: [{ type: 'hero', data: { title: 'x' } }] };

test('the browser store creates, lists, renames, duplicates and deletes templates', async () => {
    const store = localStore('t', memory());
    const created = await store.create({ name: 'Welcome', document });

    assert.equal(created.category, 'Saved');
    assert.deepEqual((await store.list()).map((t) => [t.name, t.blocks, t.subject]), [['Welcome', 1, 'Hi']]);

    await store.update(created.id, { name: 'Hello' });
    assert.equal((await store.get(created.id)).name, 'Hello');
    assert.deepEqual((await store.get(created.id)).document, document);

    const copy = await store.duplicate(created.id);
    assert.equal(copy.name, 'Hello (copy)');
    assert.equal((await store.list()).length, 2);

    await store.remove(created.id);
    assert.deepEqual((await store.list()).map((t) => t.id), [copy.id]);
    await assert.rejects(store.get(created.id), /not found/);
});

test('the browser store survives corrupt storage', async () => {
    const storage = memory();

    storage.setItem('t', '{not json');
    assert.deepEqual(await localStore('t', storage).list(), []);
});

test('export and import round-trip a template', () => {
    const exported = toExport({ name: 'Sale', category: 'Promotion', description: 'd', document });
    const imported = fromImport(JSON.stringify(exported));

    assert.equal(exported.format, 'ommicom-template');
    assert.deepEqual(imported, { name: 'Sale', category: 'Promotion', description: 'd', document });
});

test('import accepts a bare document and names it from the file', () => {
    assert.equal(fromImport(document, 'my-file').name, 'my-file');
});

test('import rejects files without blocks', () => {
    assert.throws(() => fromImport('{"hello":1}'), /not an Ommicom template/);
    assert.throws(() => fromImport({ slots: [{ data: {} }] }), /not an Ommicom template/);
});
