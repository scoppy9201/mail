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

/**
 * What the model should know about the sender: the brand kit (company, colours, font) and the emails already saved,
 * so new copy matches them. Both are optional; empty parts are left out.
 */
export function brandContext({ brand = null, saved = [] } = {}) {
    const lines = [];
    const company = brand?.company ?? {};
    const theme = brand?.theme ?? {};
    const facts = [
        company.name && `company name "${company.name}"`,
        company.website && `website ${company.website}`,
        theme.primary_color && `primary colour ${theme.primary_color}`,
        theme.heading_color && `heading colour ${theme.heading_color}`,
        theme.text_color && `text colour ${theme.text_color}`,
        theme.background_color && `background ${theme.background_color}`,
        theme.font_family && `font ${theme.font_family}`,
    ].filter(Boolean);

    if (facts.length) {
        lines.push(`Brand: ${facts.join(', ')}. Use exactly these colours for any colour field (buttons, accents); do not invent others.`);
    }

    const past = saved
        .filter((t) => t && (t.name || t.subject))
        .slice(0, 8)
        .map((t) => `- ${t.name ?? 'Untitled'}${t.subject ? `: "${t.subject}"` : ''}`);

    if (past.length) {
        lines.push('Emails this sender already uses (match their tone and naming):', ...past);
    }

    return lines.join('\n');
}

/** Instructions that make any model answer with one Ommicom email document. */
export function systemPrompt(schemas, context = {}) {
    const brand = brandContext(context);

    return [
        'You write marketing and transactional emails for the Ommicom Mail editor.',
        'Answer with ONE JSON object and nothing else: no prose, no Markdown fences.',
        'Shape: {"subject": string (max 60 chars), "preview_text": string (max 90 chars), "slots": [{"type": block type, "data": {field: value}}]}.',
        'Use only the block types and field names listed below. Fields marked * are required. Leave out fields you do not need.',
        'Start with a "header" block and end with a "footer" block. 4 to 8 blocks is usually right.',
        'Do not use remote images unless the user gives image URLs; leave image fields out instead.',
        'Write short, clear copy in the language the user writes in.',
        MERGE_TAG_HELP,
        ...(brand ? ['', brand] : []),
        '',
        'Blocks:',
        describeBlocks(schemas),
    ].join('\n');
}

/** One-click rewrites of a single block. */
export const BLOCK_ACTIONS = [
    { id: 'shorter', label: 'Shorter', request: 'Make the copy shorter and tighter. Keep the meaning.' },
    { id: 'friendlier', label: 'Friendlier', request: 'Make the copy warmer and friendlier.' },
    { id: 'formal', label: 'More formal', request: 'Make the copy more formal and professional.' },
    { id: 'translate', label: 'Translate', request: 'Translate the copy into {language}. Keep merge tags like {{contact.first_name}} unchanged.' },
];

const COLOR_KEY = /(^|_)(colou?r|bg|background)(_|$)/i;
const LINK_KEY = /(^|_)(url|href|link|src)(_|$)/i;

/** Fields whose value is a colour: they keep the brand's value whatever the model answers. */
function isColorField(field) {
    return field.type === 'color' || COLOR_KEY.test(field.key);
}

/** Colours, links and images belong to the brand and the sender: a rewrite never touches them. */
function isProtected(field) {
    return isColorField(field) || LINK_KEY.test(field.key) || ['url', 'image'].includes(field.type);
}

/** The model's value as the field's type, or null when it does not fit. */
function typedValue(field, value) {
    switch (field.type) {
        case 'toggle': return typeof value === 'boolean' ? value : null;
        case 'number': {
            const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
            return Number.isFinite(n) ? n : null;
        }
        case 'tags': return Array.isArray(value) && value.every((v) => typeof v === 'string') ? value : null;
        default: return typeof value === 'string' ? value : null;
    }
}

/** Instructions for rewriting ONE block: the answer is `{"data": {...}}` with the same fields. */
export function blockSystemPrompt(schema, context = {}) {
    const brand = brandContext(context);

    return [
        'You rewrite one block of an email built in the Ommicom Mail editor.',
        'Answer with ONE JSON object and nothing else: {"data": {field: value}}.',
        'Keep the same field names. Change only the text; keep URLs, images, colours and merge tags such as {{contact.first_name}} as they are.',
        'Write in the language of the current copy unless asked to translate.',
        ...(brand ? [brand] : []),
        '',
        'Block:',
        describeBlocks([schema]),
    ].join('\n');
}

export function blockUserPrompt(request, slot) {
    return `Request: ${request}\n\nCurrent block data:\n${JSON.stringify(slot.data ?? {})}`;
}

/**
 * Merges the model's answer into the block. Only fields the block declares are taken, colour fields and URLs keep
 * their current value, and a field the model left out stays as it was. Returns the new data and the changed keys.
 */
export function cleanBlockData(raw, schema, current = {}) {
    const answer = raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw;

    if (!answer || typeof answer !== 'object' || Array.isArray(answer)) {
        throw new Error('The answer has no "data" object.');
    }

    const fields = new Map((schema?.fields ?? []).map((f) => [f.key, f]));
    const data = { ...current };
    const changed = [];

    for (const [key, value] of Object.entries(answer)) {
        const field = fields.get(key);

        if (!field || isProtected(field) || value === null || value === undefined) {
            continue;
        }
        if (field.type === 'items') {
            if (!Array.isArray(value)) continue;
            const before = Array.isArray(current[key]) ? current[key] : [];
            const inner = new Map((field.items ?? field.fields ?? []).map((f) => [f.key, f]));
            // Item lists keep their length and their non-text fields: only text inside existing items changes.
            const items = before.map((item, i) => {
                const next = { ...item };
                for (const [k, v] of Object.entries(value[i] && typeof value[i] === 'object' ? value[i] : {})) {
                    const f = inner.get(k);
                    const typed = f && !isProtected(f) ? typedValue(f, v) : null;
                    if (typed !== null) next[k] = typed;
                }
                return next;
            });
            if (JSON.stringify(items) !== JSON.stringify(before)) { data[key] = items; changed.push(key); }
            continue;
        }

        const typed = typedValue(field, value);

        if (typed === null) continue;
        if (field.type === 'select' && Array.isArray(field.options) && !field.options.some((o) => (typeof o === 'object' ? o.value : o) === typed)) continue;
        if (JSON.stringify(typed) !== JSON.stringify(current[key])) { data[key] = typed; changed.push(key); }
    }

    return { data, changed };
}

/** Instructions for subject line and preview text ideas. */
export function subjectSystemPrompt(context = {}) {
    const brand = brandContext(context);

    return [
        'You write subject lines and preview text for an email.',
        'Answer with ONE JSON object and nothing else: {"suggestions": [{"subject": string, "preview_text": string}]} with 5 suggestions.',
        'Subjects: 30 to 50 characters, no ALL-CAPS words, no "!!" or "??", no spam words (free, guaranteed, act now, click here, buy now).',
        'Preview text: up to 90 characters, adds to the subject instead of repeating it.',
        'Write in the language of the email. Merge tags such as {{contact.first_name | "there"}} are allowed.',
        ...(brand ? [brand] : []),
    ].join('\n');
}

export function subjectUserPrompt(document, request = '') {
    const text = (document?.slots ?? []).map((slot) => Object.values(slot.data ?? {}).filter((v) => typeof v === 'string').join(' ')).join('\n').replace(/<[^>]+>/g, ' ').slice(0, 4000);

    return `${request ? `Request: ${request}\n\n` : ''}Current subject: ${document?.subject ?? '(none)'}\n\nEmail copy:\n${text}`;
}

/** The same checks as the server's pre-flight audit (EmailPreFlightAuditor::checkSubjectLine), plus preview length. */
export const SPAM_WORDS = ['free', '100% free', 'guaranteed', 'risk-free', 'buy now', 'act now', 'make money', 'click here', 'exclusive deal'];

export function checkSubject(subject, preview = '') {
    const issues = [];
    const text = String(subject ?? '').trim();
    const lower = text.toLowerCase();

    if (!text) issues.push('Subject is empty');
    const spam = SPAM_WORDS.filter((w) => lower.includes(w));
    if (spam.length) issues.push(`Spam word: ${spam.join(', ')}`);
    if (/[!$?]{2,}/.test(text)) issues.push('Repeated punctuation');
    if (/\b[A-Z]{4,}\b/.test(text)) issues.push('ALL-CAPS word');
    if ([...text].length > 60) issues.push(`Subject is ${[...text].length} characters (over 60)`);
    if ([...String(preview ?? '')].length > 90) issues.push('Preview text is over 90 characters');

    return issues;
}

/** Keeps well-formed suggestions and checks each one. */
export function cleanSuggestions(raw) {
    const list = Array.isArray(raw) ? raw : raw?.suggestions;

    if (!Array.isArray(list)) {
        throw new Error('The answer has no "suggestions" list.');
    }

    const out = list
        .filter((s) => s && typeof s.subject === 'string' && s.subject.trim())
        .slice(0, 10)
        .map((s) => {
            const subject = s.subject.trim().slice(0, 200);
            const preview = typeof s.preview_text === 'string' ? s.preview_text.trim().slice(0, 300) : '';

            return { subject, preview_text: preview, issues: checkSubject(subject, preview) };
        });

    if (!out.length) {
        throw new Error('The answer has no usable subject lines.');
    }

    // Clean ones first.
    return out.sort((a, b) => a.issues.length - b.issues.length);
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
