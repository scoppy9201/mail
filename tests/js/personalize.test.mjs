import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_CONTACTS, describeRule, isVisible, findTrigger, get, insertTag, itemKeys, knownPaths, missingTags, pathsOf, suggestions } from '../../resources/js/editor/personalize.js';
import { fromDocument, setRule, toDocument } from '../../resources/js/editor/model.js';

test('typing {{ opens the picker with what was typed after it', () => {
    assert.deepEqual(findTrigger('Hi {{', 5), { start: 3, query: '' });
    assert.deepEqual(findTrigger('Hi {{ con', 9), { start: 3, query: 'con' });
    assert.deepEqual(findTrigger('Hi {{contact.fi', 15), { start: 3, query: 'contact.fi' });
    assert.equal(findTrigger('Hi {{ name }} ', 14), null);
    assert.equal(findTrigger('Hi { name', 9), null);
    assert.equal(findTrigger('Hi {{ na me', 11), null);
    // Only the text before the caret counts.
    assert.deepEqual(findTrigger('{{ con and more', 6), { start: 0, query: 'con' });
});

test('picking a tag replaces what was typed, and a half-closed tag, and puts the caret after it', () => {
    assert.deepEqual(insertTag('Hi {{ fi', { start: 3 }, 8, '{{ contact.first_name }}'), { text: 'Hi {{ contact.first_name }}', caret: 27 });
    assert.deepEqual(insertTag('Hi {{ fi}}!', { start: 3 }, 8, '{{ x }}'), { text: 'Hi {{ x }}!', caret: 10 });
    assert.deepEqual(insertTag('{{ a, then', { start: 0 }, 4, '{{ b }}'), { text: '{{ b }}, then', caret: 7 });
});

test('paths come from every contact; lists are marked and their items found', () => {
    const paths = knownPaths(DEFAULT_CONTACTS);
    const byPath = Object.fromEntries(paths.map((p) => [p.path, p]));

    assert.equal(byPath['contact.first_name'].sample, 'Alex');
    assert.equal(byPath['cart.items'].list, true);
    assert.equal(byPath['order.number'].sample, 'A-1042');
    // A value missing in the first contact is still offered.
    assert.ok(pathsOf({ a: { b: 1, c: [1, 2] } }).some((p) => p.path === 'a.c' && p.list && p.sample === '2 items'));
    assert.deepEqual(itemKeys(DEFAULT_CONTACTS, 'cart.items'), ['name', 'qty', 'price', 'url']);
    assert.deepEqual(itemKeys(DEFAULT_CONTACTS, 'nope'), []);
});

test('suggestions match any part of a path, starts first, and include the item of a repeating block', () => {
    const context = { contacts: DEFAULT_CONTACTS, mergeTags: [['{{ unsubscribe_url }}', 'Unsubscribe link']], items: [{ as: 'product', keys: ['name', 'qty'] }] };

    const all = suggestions(context, '', 50).map((e) => e.path);
    assert.ok(!all.includes('product'), 'a whole item is not a printable value');
    assert.ok(all.indexOf('product.name') < all.indexOf('contact.first_name'));
    assert.ok(all.includes('loop.number'));
    assert.ok(all.includes('unsubscribe_url'));
    assert.ok(!all.includes('cart.items'), 'lists are repeated, not printed');

    const name = suggestions(context, 'name').map((e) => e.path);
    assert.equal(name[0], 'product.name');
    assert.ok(name.includes('contact.first_name'));

    assert.deepEqual(suggestions(context, 'zzz'), []);
    assert.equal(suggestions(context, '', 3).length, 3);
    assert.equal(suggestions(context, 'contact.first')[0].tag, '{{ contact.first_name }}');
});

test('missing tags: no value and no fallback, for this contact', () => {
    const document = {
        subject: 'Hi {{ contact.first_name }}',
        preview_text: '{{ contact.nickname | "friend" }}',
        slots: [
            { type: 'body_text', data: { content: '<p>{{ contact.company }} {{ contact.city | default: "your city" }} {{unsubscribe_url}} {{ contact.x | &quot;y&quot; }}</p>' } },
            { type: 'body_text', data: { content: '{{ item.name }} {{ item.colour }} {{ loop.number }}' }, repeat: { each: 'cart.items' } },
        ],
    };

    const alex = DEFAULT_CONTACTS[0].data;
    assert.deepEqual(missingTags(document, alex), ['item.colour']);

    const sam = DEFAULT_CONTACTS[1].data;
    assert.deepEqual(missingTags(document, sam), ['contact.company', 'item.colour']);

    // No items: the repeating block is not in the email, so its tags do not count.
    const fresh = DEFAULT_CONTACTS[2].data;
    assert.deepEqual(missingTags(document, fresh), ['contact.first_name', 'contact.company']);
});

test('tags of a block hidden for the contact do not count; visibility follows the compiler', () => {
    const document = { slots: [
        { type: 'body_text', data: { content: '{{ contact.points }}' }, visibility: { field: 'contact.points', operator: 'greater_than', value: '500' } },
        { type: 'body_text', data: { content: '{{ contact.vip_code }}' }, visibility: { field: 'contact.plan', operator: 'in', value: 'gold, pro' } },
    ] };

    assert.deepEqual(missingTags(document, { contact: { points: 10, plan: 'free' } }), []);
    assert.deepEqual(missingTags(document, { contact: { points: 900, plan: 'PRO' } }), ['contact.vip_code']);

    const cases = [
        [{ field: 'a', operator: 'equals', value: 'x' }, { a: 'x' }, true],
        [{ field: 'a', operator: 'equals', value: 'x' }, { a: ['x'] }, false],
        [{ field: 'a', operator: 'not_equals', value: 'x' }, {}, true],
        [{ field: 'a', operator: 'contains', value: 'News' }, { a: ['news', 'sale'] }, true],
        [{ field: 'a', operator: 'contains', value: 'ell' }, { a: 'Hello' }, true],
        [{ field: 'a', operator: 'is_empty' }, { a: [] }, true],
        [{ field: 'a', operator: 'is_not_empty' }, { a: 'x' }, true],
        [{ field: 'a', operator: 'less_than', value: '5' }, { a: 'abc' }, false],
        [{ field: '', operator: 'equals', value: 'x' }, {}, true],
        // Same answers as PHP's is_numeric and empty().
        [{ field: 'a', operator: 'greater_than', value: '1' }, { a: ' ' }, false],
        [{ field: 'a', operator: 'greater_than', value: '1' }, { a: '0x10' }, false],
        [{ field: 'a', operator: 'greater_than', value: '1' }, { a: ' 2 ' }, true],
        [{ field: 'a', operator: 'greater_than', value: '1' }, { a: '1e1' }, true],
        [{ field: 'a', operator: 'is_empty' }, { a: {} }, true],
        [{ field: 'a', operator: 'contains', value: '[object Object]' }, { a: [{}] }, false],
    ];

    for (const [visibility, data, expected] of cases) {
        assert.equal(isVisible({ visibility }, data), expected, JSON.stringify([visibility, data]));
    }
});

test('a repeat over an object counts its values, like the compiler, and loop is reserved', () => {
    const document = { slots: [{ type: 'body_text', data: { content: '{{ item.name }} {{ loop.name }}' }, repeat: { each: 'byId', as: 'loop' } }] };

    assert.deepEqual(missingTags(document, { byId: { k1: { name: 'A' } } }), ['loop.name']);
    assert.deepEqual(missingTags({ slots: [{ type: 'x', data: { c: '{{ item.colour }}' }, repeat: { each: 'byId' } }] }, { byId: { k1: { name: 'A' } } }), ['item.colour']);
});

test('get reads dotted paths and never throws', () => {
    assert.equal(get({ a: { b: { c: 1 } } }, 'a.b.c'), 1);
    assert.equal(get({ a: 1 }, 'a.b'), undefined);
    assert.equal(get(null, 'a'), undefined);
    assert.equal(get({ a: [{ b: 2 }] }, 'a.0.b'), 2);
});

test('rules are set, cleared when their path is empty, and survive the document round trip', () => {
    let slots = fromDocument({ slots: [{ type: 'divider', data: {} }] });
    const id = slots[0].id;

    slots = setRule(slots, id, 'visibility', { field: 'contact.plan', operator: 'equals', value: 'pro' });
    slots = setRule(slots, id, 'repeat', { each: 'cart.items', as: 'product' });

    const document = toDocument(slots);
    assert.deepEqual(document.slots[0].visibility, { field: 'contact.plan', operator: 'equals', value: 'pro' });
    assert.deepEqual(document.slots[0].repeat, { each: 'cart.items', as: 'product' });

    const again = fromDocument(document);
    assert.deepEqual(again[0].repeat, { each: 'cart.items', as: 'product' });

    slots = setRule(slots, id, 'visibility', { field: ' ', operator: 'equals' });
    slots = setRule(slots, id, 'repeat', null);
    assert.equal('visibility' in slots[0], false);
    assert.equal('repeat' in slots[0], false);
});

test('a rule reads as a sentence', () => {
    assert.equal(describeRule({ visibility: { field: 'contact.plan', operator: 'equals', value: 'pro' } }), 'Shows when contact.plan is pro');
    assert.equal(describeRule({ visibility: { field: 'contact.company', operator: 'is_not_empty' } }), 'Shows when contact.company has a value');
    assert.equal(describeRule({ repeat: { each: 'cart.items' } }), 'Repeats for each cart.items');
    assert.equal(describeRule({}), '');
});
