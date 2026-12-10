// AI writing for the editor. Pure functions plus plain fetch calls: no SDK, no dependency, no server in between.
//
// Three ways to use it, cheapest first:
//   1. Copy the prompt into any chat (ChatGPT, Claude, Gemini, …), paste the JSON back. Free, no key.
//   2. A model on this machine (Ollama, LM Studio). Free and offline.
//   3. Your own key for OpenAI, Anthropic, Google Gemini, Groq or OpenRouter. The key stays in this browser.
//
// The same block description is used to build the skill in skills/ommicom-email (scripts/build-skill.mjs).

export const AI_PROVIDERS = [
    { id: 'ollama', label: 'Ollama (this computer)', kind: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', key: false, note: 'Free and offline. Start Ollama with OLLAMA_ORIGINS=* so the browser may call it.' },
    { id: 'lmstudio', label: 'LM Studio (this computer)', kind: 'openai', baseUrl: 'http://localhost:1234/v1', model: 'local-model', key: false, note: 'Free and offline. Turn on the local server and CORS in LM Studio.' },
    { id: 'gemini', label: 'Google Gemini', kind: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', key: true, note: 'Has a free tier. Key from aistudio.google.com.' },
    { id: 'groq', label: 'Groq', kind: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', key: true, note: 'Has a free tier. Key from console.groq.com.' },
    { id: 'openrouter', label: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free', key: true, note: 'Many free models (names ending in :free).' },
    { id: 'openai', label: 'OpenAI (ChatGPT)', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', key: true, note: 'Paid. Key from platform.openai.com.' },
    { id: 'anthropic', label: 'Anthropic (Claude)', kind: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-opus-5-5', key: true, note: 'Paid. Key from console.anthropic.com.' },
    { id: 'custom', label: 'Other (OpenAI-compatible)', kind: 'openai', baseUrl: '', model: '', key: true, note: 'Any server that speaks the OpenAI chat completions format.' },
];

const SIMPLE = ['text', 'textarea', 'rich_text', 'url', 'color', 'number', 'toggle', 'select', 'tags', 'image', 'date'];

/** One line per field: `key (type: a|b|c)`, with item fields nested. */
function describeField(field) {
    let type = field.type;

    if (field.type === 'select' && Array.isArray(field.options)) {
        type = 'one of ' + field.options.map((o) => (typeof o === 'object' ? o.value : o)).join('|');
    } else if (field.type === 'items') {
        const inner = (field.items ?? field.fields ?? []).map((f) => `${f.key}: ${SIMPLE.includes(f.type) ? f.type : 'text'}`).join(', ');

        type = `list of { ${inner} }`;
    } else if (field.type === 'tags') {
        type = 'list of strings';
    } else if (field.type === 'rich_text') {
        type = 'HTML (p, h2, h3, strong, em, a, ul, li)';
    } else if (field.type === 'toggle') {
        type = 'true|false';
    }

    return `${field.key}${field.required ? '*' : ''}: ${type}`;
}

/** The block catalogue in a compact form a model can follow: `type — label: field: type; …`. */
export function describeBlocks(schemas) {
    return [...schemas]
        .map((schema) => `- ${schema.type} — ${schema.label ?? schema.type}: ${(schema.fields ?? []).filter((f) => !f.advanced).map(describeField).join('; ')}`)
        .join('\n');
}

export const MERGE_TAG_HELP = [
    'Merge tags are written {{contact.first_name | "there"}} (the quoted text is the fallback), {{company.name}}, {{unsubscribe_url}}. Use them for personal details; never invent real names or addresses.',
    'A slot may also have "visibility": {"field": "contact.plan", "operator": "equals", "value": "pro"} (operators: equals, not_equals, contains, in, greater_than, less_than, is_empty, is_not_empty) to show it only to some recipients,',
    'and "repeat": {"each": "cart.items", "as": "item"} to render it once per item of a list, using {{item.name}} and {{loop.number}} in its fields. Use these only when the request needs them.',
].join(' ');

/** Instructions that make any model answer with one Ommicom email document. */
export function systemPrompt(schemas) {
    return [
        'You write marketing and transactional emails for the Ommicom Mail editor.',
        'Answer with ONE JSON object and nothing else: no prose, no Markdown fences.',
        'Shape: {"subject": string (max 60 chars), "preview_text": string (max 90 chars), "slots": [{"type": block type, "data": {field: value}}]}.',
        'Use only the block types and field names listed below. Fields marked * are required. Leave out fields you do not need.',
        'Start with a "header" block and end with a "footer" block. 4 to 8 blocks is usually right.',
        'Do not use remote images unless the user gives image URLs; leave image fields out instead.',
        'Write short, clear copy in the language the user writes in.',
        MERGE_TAG_HELP,
        '',
        'Blocks:',
        describeBlocks(schemas),
    ].join('\n');
}

/** The user turn: the request, plus the current email when the model should edit it rather than start over. */
export function userPrompt(request, current = null) {
    return current && current.slots?.length
        ? `Change this email as asked. Keep what is not mentioned.\n\nRequest: ${request}\n\nCurrent email:\n${JSON.stringify(current)}`
        : `Write this email: ${request}`;
}

/** Everything in one block, for pasting into a chat app. */
export function copyPrompt(schemas, request, current = null) {
    return `${systemPrompt(schemas)}\n\n---\n\n${userPrompt(request, current)}`;
}

/** Finds the JSON object in a model's answer, with or without Markdown fences or chatter around it. */
export function extractJson(text) {
    const source = String(text ?? '').trim();
    const fenced = source.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fenced ? fenced[1] : source;
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');

    if (start === -1 || end <= start) {
        throw new Error('The answer has no JSON object in it.');
    }

    try {
        return JSON.parse(body.slice(start, end + 1));
    } catch {
        throw new Error('The answer is not valid JSON. Try again, or ask for "only the JSON".');
    }
}

/**
 * Keeps what the editor can use: known block types, data objects, string subject and preview text.
 * Returns the cleaned document and what was dropped, so the user can see it.
 */
export function cleanDocument(raw, knownTypes) {
    const doc = raw?.document && Array.isArray(raw.document.slots) ? raw.document : raw;

    if (!doc || !Array.isArray(doc.slots)) {
        throw new Error('The answer has no "slots" list.');
    }

    const known = knownTypes instanceof Set ? knownTypes : new Set(knownTypes);
    const dropped = [];
    const slots = [];

    for (const slot of doc.slots) {
        if (!slot || typeof slot.type !== 'string' || !known.has(slot.type)) {
            dropped.push(slot?.type ?? '(no type)');
            continue;
        }

        const clean = { type: slot.type, data: slot.data && typeof slot.data === 'object' && !Array.isArray(slot.data) ? slot.data : {} };
        const path = (value) => typeof value === 'string' && /^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)*$/.test(value);

        // Rules are kept only when well formed; anything else the model added to a slot is dropped.
        if (path(slot.visibility?.field)) {
            clean.visibility = { field: slot.visibility.field, operator: String(slot.visibility.operator ?? 'equals'), ...(slot.visibility.value !== undefined ? { value: String(slot.visibility.value) } : {}) };
        }
        if (path(slot.repeat?.each)) {
            clean.repeat = { each: slot.repeat.each, ...(path(slot.repeat.as) && !slot.repeat.as.includes('.') ? { as: slot.repeat.as } : {}) };
        }

        slots.push(clean);
    }

    if (slots.length === 0) {
        throw new Error('None of the blocks in the answer exist in this editor.');
    }

    const clean = { slots };

    if (typeof doc.subject === 'string') clean.subject = doc.subject.slice(0, 200);
    if (typeof doc.preview_text === 'string') clean.preview_text = doc.preview_text.slice(0, 300);

    return { document: clean, dropped };
}

/** Calls the chosen provider and returns the model's text. */
export async function generate({ provider, baseUrl, model, apiKey, signal }, system, user) {
    const preset = AI_PROVIDERS.find((p) => p.id === provider) ?? AI_PROVIDERS.at(-1);
    const base = (baseUrl || preset.baseUrl).replace(/\/$/, '');
    const name = model || preset.model;

    if (!base || !name) {
        throw new Error('Set the server address and the model name.');
    }
    if (preset.key && !apiKey) {
        throw new Error(`${preset.label} needs an API key.`);
    }

    if (preset.kind === 'anthropic') {
        const response = await fetch(`${base}/messages`, {
            method: 'POST',
            signal,
            headers: {
                'content-type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                // Lets a page call the API with the user's own key. The key never leaves this browser except to Anthropic.
                'anthropic-dangerous-direct-browser-access': 'true',
                // If the model declines, the API retries on a fallback model in the same call.
                'anthropic-beta': 'server-side-fallback-2026-07-01',
            },
            body: JSON.stringify({ model: name, max_tokens: 16000, fallbacks: 'default', system, messages: [{ role: 'user', content: user }] }),
        });
        const data = await response.json().catch(() => null);

        if (!response.ok) {
            throw new Error(data?.error?.message ?? `Anthropic returned ${response.status}.`);
        }
        if (data.stop_reason === 'refusal') {
            throw new Error('The model declined this request. Try rewording it.');
        }

        return (data.content ?? []).filter((block) => block.type === 'text').map((block) => block.text).join('');
    }

    const response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
        body: JSON.stringify({
            model: name,
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
            temperature: 0.7,
            // Most OpenAI-compatible servers honour this; the parser copes when one does not.
            response_format: { type: 'json_object' },
        }),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error(data?.error?.message ?? `${preset.label} returned ${response.status}.`);
    }

    return data?.choices?.[0]?.message?.content ?? '';
}
