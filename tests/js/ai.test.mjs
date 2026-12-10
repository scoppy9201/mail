import test from 'node:test';
import assert from 'node:assert/strict';

import { AI_PROVIDERS, cleanDocument, copyPrompt, describeBlocks, extractJson, generate, userPrompt } from '../../resources/js/editor/ai.js';

const schemas = [
    { type: 'hero', label: 'Hero', fields: [{ key: 'title', type: 'text', required: true }, { key: 'button_style', type: 'select', options: [{ value: 'primary' }, { value: 'dark' }] }, { key: 'secret', type: 'text', advanced: true }] },
    { type: 'features', label: 'Features', fields: [{ key: 'items', type: 'items', items: [{ key: 'title', type: 'text' }, { key: 'text', type: 'textarea' }] }] },
];

test('the block description lists types, required fields, options and item fields, but not advanced ones', () => {
    const text = describeBlocks(schemas);

    assert.match(text, /- hero — Hero: title\*: text; button_style: one of primary\|dark/);
    assert.match(text, /items: list of \{ title: text, text: textarea \}/);
    assert.doesNotMatch(text, /secret/);
});

test('the copy prompt holds the instructions, the blocks and the request', () => {
    const text = copyPrompt(schemas, 'A welcome email');

    assert.match(text, /ONE JSON object/);
    assert.match(text, /- features/);
    assert.match(text, /Write this email: A welcome email/);
});

test('editing sends the current email along', () => {
    assert.match(userPrompt('Shorter', { slots: [{ type: 'hero', data: {} }] }), /Current email:\n\{"slots"/);
    assert.equal(userPrompt('New', { slots: [] }), 'Write this email: New');
});

test('JSON is found inside fences and chatter', () => {
    assert.deepEqual(extractJson('Sure!\n```json\n{"slots":[]}\n```\nEnjoy'), { slots: [] });
    assert.deepEqual(extractJson('Here: {"a":{"b":1}} done'), { a: { b: 1 } });
    assert.throws(() => extractJson('no json here'), /no JSON/);
    assert.throws(() => extractJson('{"a": nope}'), /not valid JSON/);
});

test('unknown blocks are dropped and reported, the rest is kept', () => {
    const { document, dropped } = cleanDocument({ subject: 'Hi', slots: [{ type: 'hero', data: { title: 'x' } }, { type: 'carousel', data: {} }, { type: 'features' }] }, ['hero', 'features']);

    assert.deepEqual(document, { subject: 'Hi', slots: [{ type: 'hero', data: { title: 'x' } }, { type: 'features', data: {} }] });
    assert.deepEqual(dropped, ['carousel']);
    assert.throws(() => cleanDocument({ slots: [{ type: 'nope' }] }, ['hero']), /None of the blocks/);
    assert.throws(() => cleanDocument({ text: 'hi' }, ['hero']), /no "slots"/);
});

test('an exported template file is accepted too', () => {
    assert.equal(cleanDocument({ format: 'ommicom-template', document: { slots: [{ type: 'hero', data: {} }] } }, ['hero']).document.slots.length, 1);
});

test('OpenAI-compatible calls send the system and user turns and read the answer', async () => {
    const calls = [];
    globalThis.fetch = async (url, init) => {
        calls.push([url, JSON.parse(init.body), init.headers]);
        return new Response(JSON.stringify({ choices: [{ message: { content: '{"slots":[]}' } }] }), { status: 200 });
    };

    const text = await generate({ provider: 'groq', apiKey: 'k' }, 'SYS', 'USER');

    assert.equal(text, '{"slots":[]}');
    assert.equal(calls[0][0], 'https://api.groq.com/openai/v1/chat/completions');
    assert.deepEqual(calls[0][1].messages, [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'USER' }]);
    assert.equal(calls[0][2].Authorization, 'Bearer k');
});

test('Anthropic calls use the Messages API with browser access and read text blocks', async () => {
    let seen;
    globalThis.fetch = async (url, init) => {
        seen = [url, JSON.parse(init.body), init.headers];
        return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"slots":[]}' }] }), { status: 200 });
    };

    assert.equal(await generate({ provider: 'anthropic', apiKey: 'k' }, 'SYS', 'USER'), '{"slots":[]}');
    assert.equal(seen[0], 'https://api.anthropic.com/v1/messages');
    assert.equal(seen[1].model, 'claude-opus-5-5');
    assert.equal(seen[1].system, 'SYS');
    assert.equal(seen[2]['anthropic-dangerous-direct-browser-access'], 'true');
});

test('a refusal and a missing key are reported clearly', async () => {
    globalThis.fetch = async () => new Response(JSON.stringify({ stop_reason: 'refusal', content: [] }), { status: 200 });
    await assert.rejects(generate({ provider: 'anthropic', apiKey: 'k' }, 's', 'u'), /declined/);
    await assert.rejects(generate({ provider: 'openai' }, 's', 'u'), /needs an API key/);
});

test('local providers need no key', () => {
    assert.deepEqual(AI_PROVIDERS.filter((p) => !p.key).map((p) => p.id), ['ollama', 'lmstudio']);
});

test('rules on a slot are kept when well formed and dropped otherwise', () => {
    const { document } = cleanDocument({ slots: [
        { type: 'hero', data: {}, visibility: { field: 'contact.plan', operator: 'equals', value: 'pro' }, repeat: { each: 'cart.items', as: 'product' }, extra: 1 },
        { type: 'hero', data: {}, visibility: { field: 'bad path!' }, repeat: { each: 'x', as: 'a.b' } },
    ] }, ['hero']);

    assert.deepEqual(document.slots[0], { type: 'hero', data: {}, visibility: { field: 'contact.plan', operator: 'equals', value: 'pro' }, repeat: { each: 'cart.items', as: 'product' } });
    assert.deepEqual(document.slots[1], { type: 'hero', data: {}, repeat: { each: 'x' } });
});
