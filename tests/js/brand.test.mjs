import test from 'node:test';
import assert from 'node:assert/strict';

import { isEmptyBrand, localBrand, normalizeBrand } from '../../resources/js/editor/brand.js';
import { duplicateSlot, fromDocument, setLocked, toDocument } from '../../resources/js/editor/model.js';

test('normalizeBrand keeps known keys, hex colours and http(s) logos only', () => {
    const brand = normalizeBrand({
        name: '  Fieldwork ',
        theme: { primary_color: '#ff6600', text_color: 'red', font_family: 'Georgia, serif', evil: 'x' },
        company: { name: 'Fieldwork Coffee', address: '', phone: '1' },
        logo_url: 'javascript:alert(1)',
    });

    assert.deepEqual(brand, { name: 'Fieldwork', theme: { primary_color: '#ff6600', font_family: 'Georgia, serif' }, company: { name: 'Fieldwork Coffee' } });
    assert.equal(normalizeBrand({ logo_url: 'https://cdn.example.com/logo.png' }).logo_url, 'https://cdn.example.com/logo.png');
});

test('isEmptyBrand', () => {
    assert.equal(isEmptyBrand(normalizeBrand(null)), true);
    assert.equal(isEmptyBrand(normalizeBrand({ theme: { primary_color: '#000' } })), false);
});

test('localBrand saves a clean brand and loads it back, surviving broken storage', async () => {
    const map = new Map();
    const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
    const store = localBrand('k', storage);

    assert.equal(store.remote, false);
    await store.save({ theme: { primary_color: '#123456', bogus: 1 } });
    assert.deepEqual(await store.load(), { theme: { primary_color: '#123456' }, company: {} });

    map.set('k', '{not json');
    assert.deepEqual(await store.load(), { theme: {}, company: {} });
});

test('setLocked locks and unlocks; a duplicate starts unlocked; locks survive the document round trip', () => {
    let slots = fromDocument({ slots: [{ type: 'footer', data: {} }] });
    const id = slots[0].id;

    slots = setLocked(slots, id, true);
    assert.equal(slots[0].locked, true);
    assert.equal(toDocument(slots).slots[0].locked, true);
    assert.equal(fromDocument(toDocument(slots)).slots?.[0]?.locked ?? fromDocument(toDocument(slots))[0].locked, true);

    const { slots: two, copy } = duplicateSlot(slots, id);
    assert.equal(two.length, 2);
    assert.equal('locked' in copy, false);

    assert.equal('locked' in setLocked(slots, id, false)[0], false);
});

test('recolor swaps one colour for another at any depth, case-insensitively, and leaves the rest', async () => {
    const { recolor } = await import('../../resources/js/editor/brand.js');
    const slots = [{ id: 'a', type: 'button', data: { bg_color: '#EA580C', text: '#ea580c is orange', items: [{ color: '#ea580c' }], other: '#ffffff' } }];
    const out = recolor(slots, '#ea580c', '#e11d48');

    assert.deepEqual(out[0].data, { bg_color: '#e11d48', text: '#ea580c is orange', items: [{ color: '#e11d48' }], other: '#ffffff' });
    assert.equal(recolor(slots, '#ea580c', 'red'), slots);
    assert.equal(slots[0].data.bg_color, '#EA580C');
});

test('moves that would shift a locked block are refused; locked blocks keep their colours', async () => {
    const { moveBy, moveTo } = await import('../../resources/js/editor/model.js');
    const { recolor } = await import('../../resources/js/editor/brand.js');
    const slots = [{ id: 'h', type: 'header', data: {}, locked: true }, { id: 'a', type: 'hero', data: {} }, { id: 'b', type: 'button', data: {} }];

    assert.equal(moveBy(slots, 'a', -1), slots);
    assert.equal(moveTo(slots, 'b', 0), slots);
    assert.deepEqual(moveBy(slots, 'a', 1).map((s) => s.id), ['h', 'b', 'a']);

    const coloured = [{ id: 'f', type: 'footer', locked: true, data: { c: '#2563eb' } }, { id: 'x', type: 'button', data: { c: '#2563eb' } }];
    const out = recolor(coloured, '#2563eb', '#e11d48');
    assert.equal(out[0].data.c, '#2563eb');
    assert.equal(out[1].data.c, '#e11d48');
});
