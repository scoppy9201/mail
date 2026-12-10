// Personalization: sample contacts to preview with, the merge-tag picker, and which tags lack a value for a contact.
// Pure functions only, so they can be tested without a browser.

/** Links the sending service fills in: never reported as missing. */
export const SYSTEM_TAGS = ['unsubscribe_url', 'web_view_url', 'preferences_url', 'current_year'];

/** Sample contacts. A host replaces them with its own through the editor's `contacts` property. */
export const DEFAULT_CONTACTS = [
    {
        id: 'alex',
        label: 'Alex · Pro',
        data: {
            company: { name: 'Fieldwork Coffee', address: '12 Trang Tien, Hanoi' },
            contact: { first_name: 'Alex', last_name: 'Nguyen', email: 'alex@example.com', company: 'Fieldwork Studio', city: 'Hanoi', plan: 'pro', points: 1250 },
            cart: {
                total: '$86.00',
                items: [
                    { name: 'House blend beans, 1 kg', qty: 2, price: '$48.00', url: 'https://example.com/p/house-blend' },
                    { name: 'Ceramic pour-over', qty: 1, price: '$28.00', url: 'https://example.com/p/pour-over' },
                    { name: 'Paper filters, 100', qty: 1, price: '$10.00', url: 'https://example.com/p/filters' },
                ],
            },
            order: { number: 'A-1042', date: '2026-12-01' },
        },
    },
    {
        id: 'sam',
        label: 'Sam · Free',
        data: {
            company: { name: 'Fieldwork Coffee', address: '12 Trang Tien, Hanoi' },
            contact: { first_name: 'Sam', last_name: 'Tran', email: 'sam@example.com', company: '', city: 'Da Nang', plan: 'free', points: 40 },
            cart: { total: '$12.00', items: [{ name: 'Cold brew sampler', qty: 1, price: '$12.00', url: 'https://example.com/p/cold-brew' }] },
            order: { number: 'A-1043', date: '2026-12-03' },
        },
    },
    {
        id: 'new',
        label: 'New subscriber',
        data: { company: { name: 'Fieldwork Coffee', address: '12 Trang Tien, Hanoi' }, contact: { email: 'hello@example.com', plan: 'free' }, cart: { items: [] } },
    },
];

/** Tags offered when a host gives none and the contacts have none: what most emails need. */
export const DEFAULT_MERGE_TAGS = [
    ['{{ contact.first_name | "there" }}', 'First name, with fallback'],
    ['{{ contact.email }}', 'Email address'],
    ['{{ company.name }}', 'Your company'],
    ['{{ unsubscribe_url }}', 'Unsubscribe link'],
    ['{{ web_view_url }}', 'View in browser link'],
];

/** Visibility operators the compiler understands, in the order the editor offers them. */
export const OPERATORS = [
    ['equals', 'is'],
    ['not_equals', 'is not'],
    ['contains', 'contains'],
    ['in', 'is one of'],
    ['greater_than', 'is more than'],
    ['less_than', 'is less than'],
    ['is_not_empty', 'has a value'],
    ['is_empty', 'has no value'],
];

const PATH = /^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)*$/;
const TAG = /\{\{\s*([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)*)\s*(\|[^}]*)?\}\}/g;

export function isPath(text) {
    return typeof text === 'string' && PATH.test(text);
}

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Every path in a contact's data: `contact.first_name`, and `cart.items` as a list. Items of a list are described by
 * their first item, as `item.name`, so the picker can offer them inside a repeating block.
 *
 * @returns {{path: string, list: boolean, sample: string}[]}
 */
export function pathsOf(data, prefix = '') {
    const out = [];

    for (const [key, value] of Object.entries(isPlainObject(data) ? data : {})) {
        const path = prefix ? `${prefix}.${key}` : key;

        if (Array.isArray(value)) {
            out.push({ path, list: true, sample: `${value.length} item${value.length === 1 ? '' : 's'}` });
        } else if (isPlainObject(value)) {
            out.push(...pathsOf(value, path));
        } else {
            out.push({ path, list: false, sample: value === null || value === undefined ? '' : String(value) });
        }
    }

    return out;
}

/** The fields of the items of a list, across all contacts: `['name', 'qty', …]`. */
export function itemKeys(contacts, listPath) {
    const keys = new Set();

    for (const contact of contacts) {
        const list = get(contact?.data, listPath);

        for (const item of Array.isArray(list) ? list : []) {
            for (const key of Object.keys(isPlainObject(item) ? item : {})) {
                keys.add(key);
            }
        }
    }

    return [...keys];
}

/** The paths of all contacts together, first contact's sample first: what the picker and the rule editor offer. */
export function knownPaths(contacts) {
    const seen = new Map();

    for (const contact of contacts) {
        for (const entry of pathsOf(contact?.data)) {
            if (!seen.has(entry.path) || (seen.get(entry.path).sample === '' && entry.sample !== '')) {
                seen.set(entry.path, entry);
            }
        }
    }

    return [...seen.values()];
}

/** The value at a dotted path, or undefined. */
export function get(data, path) {
    let value = data;

    for (const key of String(path).split('.')) {
        if (value === null || typeof value !== 'object' || !(key in value)) {
            return undefined;
        }

        value = value[key];
    }

    return value;
}

/**
 * Whether the text before the caret opens a tag: `Hi {{ con|` gives `{start, query: 'con'}`, where `start` is the
 * index of the `{{`. A closed tag, a line break or a character a path cannot hold ends it.
 */
export function findTrigger(text, caret) {
    const before = String(text ?? '').slice(0, caret);
    const match = /\{\{\s*([a-zA-Z0-9_.]*)$/.exec(before);

    return match ? { start: match.index, query: match[1] } : null;
}

/**
 * The picker's entries for a query: `[{tag, label, detail}]`, best matches first. Paths match on any part, so
 * `name` finds `contact.first_name`; entries starting with the query come first.
 */
export function suggestions({ contacts = [], mergeTags = [], items = [] }, query = '', limit = 8) {
    const entries = [];
    const add = (path, detail, label = path) => {
        if (!entries.some((entry) => entry.path === path)) {
            entries.push({ path, tag: `{{ ${path} }}`, label, detail });
        }
    };

    for (const { as, keys } of items) {
        for (const key of keys) {
            add(`${as}.${key}`, 'each item');
        }
        add('loop.number', 'position: 1, 2, 3…');
    }

    for (const entry of knownPaths(contacts)) {
        if (!entry.list) {
            add(entry.path, entry.sample);
        }
    }

    for (const [tag, label] of mergeTags) {
        const path = /\{\{\s*([a-zA-Z0-9_.]+)/.exec(tag)?.[1];

        if (path && !entries.some((entry) => entry.path === path)) {
            entries.push({ path, tag, label: path, detail: label });
        }
    }

    const q = query.toLowerCase();
    const score = (entry) => {
        const path = entry.path.toLowerCase();

        if (q === '') {
            return 0;
        }
        if (path.startsWith(q)) {
            return 0;
        }
        if (path.split('.').some((part) => part.startsWith(q))) {
            return 1;
        }

        return path.includes(q) ? 2 : -1;
    };

    return entries
        .map((entry, order) => ({ entry, order, rank: score(entry) }))
        .filter(({ rank }) => rank >= 0)
        .sort((a, b) => a.rank - b.rank || a.order - b.order)
        .slice(0, limit)
        .map(({ entry }) => entry);
}

/** Replace the typed `{{ query` with a whole tag: `{text, caret}` with the caret after the tag. */
export function insertTag(text, trigger, caret, tag) {
    const source = String(text ?? '');
    let end = caret;

    // A tag the user had started to close (`{{ con}}`) is replaced whole.
    const rest = /^[a-zA-Z0-9_.]*\s*\}?\}?/.exec(source.slice(caret))?.[0] ?? '';
    end += rest.length;

    const next = source.slice(0, trigger.start) + tag + source.slice(end);

    return { text: next, caret: trigger.start + tag.length };
}

/** Every string in a value, deeply. */
function strings(value, out = []) {
    if (typeof value === 'string') {
        out.push(value);
    } else if (Array.isArray(value)) {
        value.forEach((item) => strings(item, out));
    } else if (isPlainObject(value)) {
        Object.values(value).forEach((item) => strings(item, out));
    }

    return out;
}

/**
 * Tags in a document that would show as they are for a contact: no value at their path and no fallback. Tags of a
 * repeating block's item (and `loop`) are checked against the list's first item.
 *
 * @returns {string[]} The paths, each once.
 */
export function missingTags(document, data) {
    const missing = new Set();
    const texts = [document?.subject, document?.preview_text];

    const check = (text, scope) => {
        for (const match of String(text ?? '').matchAll(TAG)) {
            const [, path, filters = ''] = match;
            const hasFallback = /\|\s*(default\b|["'])/.test(filters.replaceAll('&quot;', '"'));

            if (hasFallback || SYSTEM_TAGS.includes(path)) {
                continue;
            }

            const value = get(scope, path);

            if (value === undefined || value === null || value === '') {
                missing.add(path);
            }
        }
    };

    for (const text of texts) {
        check(text, data);
    }

    for (const slot of document?.slots ?? []) {
        if (!isVisible(slot, data)) {
            // Hidden for this contact: its tags are never sent.
            continue;
        }

        const each = slot.repeat?.each;
        const as = isPath(slot.repeat?.as) && !slot.repeat.as.includes('.') && slot.repeat.as !== 'loop' ? slot.repeat.as : 'item';
        const found = isPath(each) ? get(data, each) : undefined;
        // Like the compiler: a list, or the values of an object.
        const list = Array.isArray(found) ? found : found && typeof found === 'object' ? Object.values(found) : undefined;

        if (isPath(each) && (!Array.isArray(list) || list.length === 0)) {
            // Nothing to repeat for this contact: the block is not in the email, so its tags do not matter.
            continue;
        }

        const scope = isPath(each) ? { ...data, [as]: list[0], loop: { index: 0, number: 1, first: true, last: list.length === 1, count: list.length } } : data;

        for (const text of strings(slot.data)) {
            check(text, scope);
        }
    }

    return [...missing];
}

/** Whether a slot's visibility rule lets a contact see it: the same operators and comparisons as the compiler. */
export function isVisible(slot, data) {
    const rule = slot?.visibility;

    if (!rule?.field) {
        return true;
    }

    const actual = get(data, rule.field);
    const scalar = ['string', 'number', 'boolean'].includes(typeof actual);
    const text = scalar ? String(actual === true ? '1' : actual === false ? '' : actual) : '';
    const wanted = rule.value === undefined || rule.value === null ? '' : String(rule.value);
    // PHP's is_numeric: decimal digits with an optional sign, point and exponent; surrounding whitespace allowed.
    const numeric = (value) => typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(value);
    const empty = actual === undefined || actual === null || actual === '' || actual === false || actual === 0 || actual === '0'
        || (typeof actual === 'object' && Object.keys(actual).length === 0);

    switch (rule.operator ?? 'equals') {
        case 'equals': return scalar && text === wanted;
        case 'not_equals': return !scalar || text !== wanted;
        case 'contains': return Array.isArray(actual)
            ? actual.some((item) => ['string', 'number', 'boolean'].includes(typeof item) && String(item).toLowerCase() === wanted.toLowerCase())
            : text.toLowerCase().includes(wanted.toLowerCase());
        case 'is_empty': return empty;
        case 'is_not_empty': return !empty;
        case 'greater_than': return numeric(actual) && numeric(rule.value) && Number(actual) > Number(rule.value);
        case 'less_than': return numeric(actual) && numeric(rule.value) && Number(actual) < Number(rule.value);
        case 'in': return scalar && wanted.split(',').map((o) => o.trim().toLowerCase()).includes(text.trim().toLowerCase());
        default: return true;
    }
}

/** A short, readable rule: `Shows when contact.plan is pro`. */
export function describeRule(slot) {
    const parts = [];
    const rule = slot?.visibility;

    if (rule?.field) {
        const operator = OPERATORS.find(([value]) => value === (rule.operator ?? 'equals'))?.[1] ?? rule.operator;
        const valueless = rule.operator === 'is_empty' || rule.operator === 'is_not_empty';

        parts.push(`Shows when ${rule.field} ${operator}${valueless ? '' : ` ${rule.value ?? ''}`}`.trim());
    }

    if (slot?.repeat?.each) {
        parts.push(`Repeats for each ${slot.repeat.each}`);
    }

    return parts.join(' · ');
}
