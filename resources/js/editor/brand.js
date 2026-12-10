// The brand kit: colours, font, logo and company details, saved once and applied to every email. With a `brand-url`
// the editor keeps it on the server (`/api/v1/brand`), where renders and audits use it too; without one it keeps it in
// this browser's localStorage and sends it with each preview.

/** Fonts that every email client either has or falls back from gracefully. */
export const EMAIL_FONTS = [
    ['', 'Default'],
    ['Arial, Helvetica, sans-serif', 'Arial'],
    ['Helvetica, Arial, sans-serif', 'Helvetica'],
    ['Verdana, Geneva, sans-serif', 'Verdana'],
    ['Tahoma, Verdana, sans-serif', 'Tahoma'],
    ["'Trebuchet MS', Helvetica, sans-serif", 'Trebuchet MS'],
    ['Georgia, Times, serif', 'Georgia'],
    ["'Times New Roman', Times, serif", 'Times New Roman'],
    ["'Courier New', Courier, monospace", 'Courier New'],
    ['Inter, Arial, sans-serif', 'Inter (web font)'],
];

/** The brand's theme colours, in the order the panel shows them. */
export const BRAND_COLORS = [
    ['primary_color', 'Buttons and links', '#2563eb'],
    ['heading_color', 'Headings', '#0f172a'],
    ['text_color', 'Text', '#334155'],
    ['background_color', 'Page background', '#f8fafc'],
    ['content_background_color', 'Email background', '#ffffff'],
];

export const COMPANY_FIELDS = [
    ['name', 'Company name', 'Fieldwork Coffee'],
    ['address', 'Postal address', '12 Main Street, Springfield'],
    ['website', 'Website', 'https://example.com'],
];

const BRAND_HEX = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;
const MAX = 300;

/**
 * A clean brand kit: `{name?, theme: {…}, company: {…}, logo_url?}`, keeping only known keys with non-empty strings,
 * hex colours and an http(s) logo. The server checks it again.
 */
export function normalizeBrand(raw) {
    const pick = (source, keys, check = () => true) => {
        const out = {};

        for (const key of keys) {
            const value = source?.[key];

            if ((typeof value === 'string' || typeof value === 'number') && String(value).trim() !== '' && check(key, String(value).trim())) {
                out[key] = String(value).trim().slice(0, MAX);
            }
        }

        return out;
    };
    const colour = (key, value) => !key.endsWith('_color') || BRAND_HEX.test(value);
    const theme = pick(raw?.theme, ['primary_color', 'heading_color', 'text_color', 'background_color', 'content_background_color', 'border_color', 'font_family', 'border_radius'], colour);
    const company = pick(raw?.company, COMPANY_FIELDS.map(([key]) => key));
    const logo = typeof raw?.logo_url === 'string' && /^https?:\/\/\S+$/i.test(raw.logo_url.trim()) ? raw.logo_url.trim().slice(0, 2000) : null;
    const name = typeof raw?.name === 'string' && raw.name.trim() !== '' ? raw.name.trim().slice(0, 120) : null;

    return { ...(name ? { name } : {}), theme, company, ...(logo ? { logo_url: logo } : {}) };
}

export function isEmptyBrand(brand) {
    return !brand || (Object.keys(brand.theme ?? {}).length === 0 && Object.keys(brand.company ?? {}).length === 0 && !brand.logo_url);
}

export function restBrand(url, headers) {
    const call = async (method, body) => {
        const response = await fetch(url, { method, headers: headers(), credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });

        if (!response.ok) {
            const message = (await response.json().catch(() => null))?.message;

            throw new Error(message ?? `The brand request failed (${response.status}).`);
        }

        return normalizeBrand((await response.json()).brand);
    };

    return { remote: true, load: () => call('GET'), save: (brand) => call('PUT', normalizeBrand(brand)) };
}

export function localBrand(key = 'ommicom-mail:brand', storage = globalThis.localStorage) {
    return {
        remote: false,
        async load() {
            try {
                return normalizeBrand(JSON.parse(storage?.getItem(key) ?? 'null'));
            } catch {
                return normalizeBrand(null);
            }
        },
        async save(brand) {
            const clean = normalizeBrand(brand);

            storage?.setItem(key, JSON.stringify(clean));

            return clean;
        },
    };
}

/**
 * Slots with every colour value equal to `from` (any case) set to `to`, at any depth of their data. Used to put a
 * template's accent colour, or the brand's previous colour, onto the brand's colour.
 */
export function recolor(slots, from, to) {
    if (!BRAND_HEX.test(from ?? '') || !BRAND_HEX.test(to ?? '') || from.toLowerCase() === to.toLowerCase()) {
        return slots;
    }

    const target = from.toLowerCase();
    const walk = (value) => {
        if (typeof value === 'string') {
            return value.toLowerCase() === target ? to : value;
        }
        if (Array.isArray(value)) {
            return value.map(walk);
        }
        if (value && typeof value === 'object') {
            return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, walk(inner)]));
        }

        return value;
    };

    // Locked blocks keep their colours.
    return slots.map((slot) => (slot.locked ? slot : { ...slot, data: walk(slot.data) }));
}
