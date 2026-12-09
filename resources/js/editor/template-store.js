// Saved templates. With a `templates-url` the editor talks to the REST API (`/api/v1/templates`); without one it keeps
// them in this browser's localStorage, so "Save as template" works everywhere, including inside a Laravel app.

const FORMAT = 'ommicom-template';

/** The file written by Export and read by Import. */
export function toExport(template) {
    return {
        format: FORMAT,
        version: 1,
        name: template.name,
        category: template.category ?? 'Saved',
        description: template.description ?? '',
        document: template.document,
    };
}

/** Reads an exported file (or a bare document) and returns `{name, category, description, document}`, or throws. */
export function fromImport(json, fallbackName = 'Imported template') {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    const document = data?.format === FORMAT ? data.document : data?.document ?? data;

    if (!document || !Array.isArray(document.slots) || document.slots.some((slot) => typeof slot?.type !== 'string')) {
        throw new Error('This file is not an Ommicom template: it has no list of blocks.');
    }

    return {
        name: String(data?.name ?? fallbackName).slice(0, 120),
        category: String(data?.category ?? 'Saved').slice(0, 60),
        description: String(data?.description ?? '').slice(0, 500),
        document,
    };
}

export function restStore(url, headers) {
    const call = async (path, method = 'GET', body = undefined) => {
        const response = await fetch(url.replace(/\/$/, '') + path, {
            method,
            headers: headers(),
            credentials: 'same-origin',
            body: body === undefined ? undefined : JSON.stringify(body),
        });

        if (!response.ok) {
            const message = (await response.json().catch(() => null))?.message;

            throw new Error(message ?? `The template request failed (${response.status}).`);
        }

        return response.status === 204 ? null : (await response.json()).data;
    };

    return {
        kind: 'server',
        list: () => call(''),
        get: (id) => call(`/${encodeURIComponent(id)}`),
        create: (attributes) => call('', 'POST', attributes),
        update: (id, changes) => call(`/${encodeURIComponent(id)}`, 'PATCH', changes),
        duplicate: (id) => call(`/${encodeURIComponent(id)}/duplicates`, 'POST', {}),
        remove: (id) => call(`/${encodeURIComponent(id)}`, 'DELETE'),
    };
}

export function localStore(key = 'ommicom-mail:templates', storage = globalThis.localStorage) {
    const read = () => {
        try {
            const items = JSON.parse(storage?.getItem(key) ?? '[]');

            return Array.isArray(items) ? items : [];
        } catch {
            return [];
        }
    };
    const write = (items) => storage?.setItem(key, JSON.stringify(items));
    const find = (id) => {
        const template = read().find((item) => item.id === id);

        if (!template) {
            throw new Error('Template not found.');
        }

        return template;
    };
    const summary = ({ document, ...rest }) => ({ ...rest, subject: document?.subject ?? null, blocks: document?.slots?.length ?? 0 });
    const create = (attributes) => {
        const now = new Date().toISOString();
        const template = { id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, category: 'Saved', description: '', ...attributes, created_at: now, updated_at: now };

        write([template, ...read()]);

        return template;
    };

    return {
        kind: 'browser',
        list: async () => read().sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(summary),
        get: async (id) => find(id),
        create: async (attributes) => create(attributes),
        update: async (id, changes) => {
            const updated = { ...find(id), ...changes, updated_at: new Date().toISOString() };

            write(read().map((item) => (item.id === id ? updated : item)));

            return updated;
        },
        duplicate: async (id) => {
            const { name, category, description, document } = find(id);

            return create({ name: `${name} (copy)`, category, description, document });
        },
        remove: async (id) => {
            find(id);
            write(read().filter((item) => item.id !== id));

            return null;
        },
    };
}
