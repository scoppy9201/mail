// Builds skills/ommicom-email: a skill any AI can use to write Ommicom emails as JSON.
//   node scripts/build-skill.mjs                       reads http://127.0.0.1:8000/api/v1/slots
//   node scripts/build-skill.mjs http://host:9000      another server
//   node scripts/build-skill.mjs slots.json            a saved schema
// Output: SKILL.md (Claude skills, ChatGPT custom GPT instructions, any system prompt), reference/blocks.md,
// email-document.schema.json (JSON Schema for structured outputs) and examples/*.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { MERGE_TAG_HELP, describeBlocks } from '../resources/js/editor/ai.js';
import { TEMPLATES } from '../resources/js/editor/templates.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] ?? 'http://127.0.0.1:8000';
const schema = /^https?:/.test(source)
    ? await fetch(`${source.replace(/\/$/, '')}/api/v1/slots`, { headers: { Accept: 'application/json' } }).then((r) => {
        if (!r.ok) throw new Error(`${source} answered ${r.status} for /api/v1/slots`);
        return r.json();
    })
    : JSON.parse(await readFile(source, 'utf8'));
const slots = schema.slots ?? schema;
const out = join(root, 'skills', 'ommicom-email');

const jsonType = (field) => {
    switch (field.type) {
        case 'number': return { type: 'number' };
        case 'toggle': return { type: 'boolean' };
        case 'tags': return { type: 'array', items: { type: 'string' } };
        case 'select': return field.options?.length ? { enum: field.options.map((o) => (typeof o === 'object' ? o.value : o)) } : { type: 'string' };
        case 'items': return { type: 'array', items: { type: 'object', properties: Object.fromEntries((field.items ?? []).map((f) => [f.key, jsonType(f)])) } };
        default: return { type: 'string', ...(field.label ? { description: field.label } : {}) };
    }
};

const documentSchema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://github.com/scoppy9201/mail/skills/ommicom-email/email-document.schema.json',
    title: 'Ommicom email document',
    $defs: {
        path: { type: 'string', pattern: '^[a-zA-Z0-9_]+(\\.[a-zA-Z0-9_]+)*$' },
        visibility: {
            type: 'object',
            description: 'Show the block only to recipients that match.',
            required: ['field'],
            properties: {
                field: { $ref: '#/$defs/path' },
                operator: { enum: ['equals', 'not_equals', 'contains', 'in', 'greater_than', 'less_than', 'is_empty', 'is_not_empty'] },
                value: { type: 'string' },
            },
        },
        repeat: {
            type: 'object',
            description: 'Render the block once per item of the list at "each"; use {{item.field}} and {{loop.number}} in its fields.',
            required: ['each'],
            properties: { each: { $ref: '#/$defs/path' }, as: { type: 'string', pattern: '^[a-zA-Z_][a-zA-Z0-9_]*$' } },
        },
    },
    type: 'object',
    required: ['slots'],
    properties: {
        subject: { type: 'string', maxLength: 200 },
        preview_text: { type: 'string', maxLength: 300 },
        slots: {
            type: 'array',
            minItems: 1,
            items: {
                oneOf: slots.map((slot) => ({
                    type: 'object',
                    title: slot.label,
                    required: ['type', 'data'],
                    properties: {
                        type: { const: slot.type },
                        visibility: { $ref: '#/$defs/visibility' },
                        repeat: { $ref: '#/$defs/repeat' },
                        data: {
                            type: 'object',
                            properties: Object.fromEntries((slot.fields ?? []).map((f) => [f.key, jsonType(f)])),
                            required: (slot.fields ?? []).filter((f) => f.required).map((f) => f.key),
                        },
                    },
                })),
            },
        },
    },
};

const examples = ['welcome', 'flash-sale', 'order-confirmation', 'cart-reminder'].map((id) => TEMPLATES.find((t) => t.id === id)).filter(Boolean);

const skill = `---
name: ommicom-email
description: Write marketing and transactional emails as Ommicom Mail JSON documents (responsive, Outlook-safe blocks). Use when asked to draft, redesign or translate an email, newsletter, promotion, receipt or notification for the Ommicom editor or REST API.
---

# Writing emails for Ommicom Mail

Ommicom Mail builds emails from blocks. You write a JSON document; Ommicom turns it into responsive HTML that renders in Outlook, Gmail and Apple Mail.

## Output

Answer with **one JSON object** and nothing else:

\`\`\`json
{
  "subject": "max 60 characters",
  "preview_text": "max 90 characters, shown after the subject in the inbox",
  "slots": [
    { "type": "header", "data": { "brand_name": "{{company.name}}" } },
    { "type": "hero", "data": { "title": "…", "subtitle": "…", "button_text": "…", "button_url": "https://…" } },
    { "type": "footer", "data": { "company_name": "{{company.name}}", "unsubscribe_url": "{{unsubscribe_url}}" } }
  ]
}
\`\`\`

The full contract is in [email-document.schema.json](email-document.schema.json). Every block and field is in [reference/blocks.md](reference/blocks.md).

## Rules

1. Use only the block types and field names in the reference. Leave out fields you do not need.
2. Start with \`header\`, end with \`footer\`. Most emails need 4 to 8 blocks.
3. One main call to action. Put it in the \`hero\` or a \`button\` block.
4. Subject under 60 characters, preview text under 90. No ALL CAPS, no "!!!".
5. No remote images unless the user gives URLs.
6. Write in the user's language. Short sentences, clear verbs.
7. ${MERGE_TAG_HELP}
8. Rich-text fields take simple HTML: \`<p>\`, \`<h2>\`, \`<h3>\`, \`<strong>\`, \`<em>\`, \`<a>\`, \`<ul>\`, \`<li>\`.

## When editing an existing email

Keep every block and field the user did not ask to change, and return the whole document.

## Using the result

- **Editor:** AI tab → paste into "Paste the AI answer" → Apply. Or Templates → Import a \`.json\` file.
- **REST API:** \`POST /api/v1/renders\` with the document returns \`{ html, text }\`; \`POST /api/v1/audits\` checks it before sending.
- **embed.js:** \`editor.setValue(document)\`.

## Examples

${examples.map((t) => `- [${t.name}](examples/${t.id}.json): ${t.description}`).join('\n')}
`;

const blocks = `# Blocks

Fields marked * are required. \`list of { … }\` is an array of objects with those fields.

${describeBlocks(slots)}
`;

await mkdir(join(out, 'reference'), { recursive: true });
await mkdir(join(out, 'examples'), { recursive: true });
await writeFile(join(out, 'SKILL.md'), skill);
await writeFile(join(out, 'reference', 'blocks.md'), blocks);
await writeFile(join(out, 'email-document.schema.json'), `${JSON.stringify(documentSchema, null, 2)}\n`);
for (const t of examples) {
    await writeFile(join(out, 'examples', `${t.id}.json`), `${JSON.stringify(t.document, null, 2)}\n`);
}

console.log(`Wrote skills/ommicom-email for ${slots.length} blocks.`);
