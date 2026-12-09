import test from 'node:test';
import assert from 'node:assert/strict';

import { TEMPLATE_CATEGORIES, TEMPLATES } from '../../resources/js/editor/templates.js';
import { LIBRARY } from '../../resources/js/editor/templates-library.js';

test('every template has a unique id, a listed category, a subject and blocks', () => {
    const ids = new Set();

    for (const template of TEMPLATES) {
        assert.ok(!ids.has(template.id), `duplicate id ${template.id}`);
        ids.add(template.id);
        assert.ok(TEMPLATE_CATEGORIES.includes(template.category), `${template.id}: unknown category ${template.category}`);
        assert.ok(template.document.subject, `${template.id}: no subject`);
        assert.ok(template.document.slots.length > 0, `${template.id}: no blocks`);
        assert.equal(template.colors.length, 3, `${template.id}: needs three preview colours`);
    }

    assert.ok(TEMPLATES.length >= 35);
});

test('library templates load no remote images, so they render offline', () => {
    const json = JSON.stringify(LIBRARY);

    assert.doesNotMatch(json, /"(image_url|hero_image|logo_url|thumbnail_url|avatar_url)":"https?:/);
});

test('every category has at least one template', () => {
    for (const category of TEMPLATE_CATEGORIES) {
        assert.ok(TEMPLATES.some((t) => t.category === category), `${category} is empty`);
    }
});
