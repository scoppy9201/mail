/**
 * Client for the Ommicom Mail HTTP API (`/api/v1`). Works in Node.js 18+, Deno, Bun and browsers.
 *
 *   const mail = new OmmicomMail({ baseUrl: 'http://127.0.0.1:8000', apiKey: process.env.OMMICOM_API_KEY });
 *   const { html, text } = await mail.render(doc, { text: true });
 *   const forAlex = await mail.render(doc, { context: { contact: { first_name: 'Alex' } } });
 */

export type SlotType = 'header' | 'hero' | 'body_text' | 'button' | 'features' | 'divider' | 'footer' | (string & {});

export interface Slot {
    type: SlotType;
    data?: Record<string, unknown>;
    /** Show the block only to recipients that match. */
    visibility?: { field: string; operator?: 'equals' | 'not_equals' | 'contains' | 'in' | 'greater_than' | 'less_than' | 'is_empty' | 'is_not_empty'; value?: string };
    /** Render the block once per item of the list at `each` in the context, as `as` (default `item`). */
    repeat?: { each: string; as?: string };
}

/** One recipient's merge-tag values, e.g. `{ contact: { first_name: 'Alex' }, cart: { items: [...] } }`. */
export type Context = Record<string, unknown>;

export interface Theme {
    container_width?: number;
    font_family?: string;
    background_color?: string;
    content_background_color?: string;
    text_color?: string;
    heading_color?: string;
    primary_color?: string;
    border_color?: string;
    border_radius?: string;
    direction?: 'ltr' | 'rtl';
    lang?: string;
}

export interface EmailDocument {
    subject?: string;
    preview_text?: string;
    theme?: Theme;
    slots: Slot[];
}

export interface RenderResult {
    html: string;
    text: string | null;
}

export interface AuditCheck {
    id: string;
    title: string;
    status: 'pass' | 'warning' | 'fail';
    message: string;
    recommendation: string | null;
}

export interface AuditReport {
    score: number;
    status: 'pass' | 'warning' | 'fail';
    html_size_bytes: number;
    checks: AuditCheck[];
}

export interface Template {
    id: string;
    name: string;
    category: string;
    description: string;
    document?: EmailDocument;
    created_at: string;
    updated_at: string;
}

export interface Brand {
    name?: string;
    logo_url?: string;
    company?: { name?: string; address?: string; website?: string };
    theme?: Theme;
}

export interface SendResult {
    transport: 'outbox' | 'smtp' | 'ses' | 'mailgun' | 'postmark';
    message_id: string | null;
    /** The .eml file name, for the offline outbox. */
    file?: string;
    to: string[];
}

export interface InboxPreview {
    id: 'apple_mail' | 'gmail_web' | 'gmail_app' | 'outlook_windows' | 'outlook_dark' | 'iphone' | (string & {});
    name: string;
    engine: string;
    width: number;
    html: string;
    notes: string[];
}

export type Scope = 'render' | 'templates:read' | 'templates:write' | 'send' | 'admin' | '*';

export interface ApiKey {
    id: string;
    name: string;
    prefix: string;
    scopes: Scope[];
    created_at: string;
    last_used_at: string | null;
}

export type WebhookEvent = 'template.created' | 'template.updated' | 'template.deleted' | 'brand.updated' | 'ping';

export interface Webhook {
    id: string;
    url: string;
    events: (WebhookEvent | '*')[];
    created_at: string | null;
    /** Only in the answer to `webhooks.create()`. */
    secret?: string;
}

export interface WebhookPayload<T = Record<string, unknown>> {
    id: string;
    event: WebhookEvent;
    created_at: string;
    data: T;
}

export interface ClientOptions {
    /** Where the Ommicom server runs. Default `http://127.0.0.1:8000`. */
    baseUrl?: string;
    /** Sent as `Authorization: Bearer <key>` when the server sets OMMICOM_API_KEY. */
    apiKey?: string;
    /** Custom fetch, e.g. for tests or older runtimes. */
    fetch?: typeof fetch;
    /** Request timeout in milliseconds. Default 15000. */
    timeoutMs?: number;
}

/** Thrown for any non-2xx response. `errors` holds field errors such as `slots.0.type`. */
export class OmmicomError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly errors: Record<string, string[]> = {},
    ) {
        super(message);
        this.name = 'OmmicomError';
    }
}

export class OmmicomMail {
    private readonly baseUrl: string;
    private readonly apiKey?: string;
    private readonly fetchImpl: typeof fetch;
    private readonly timeoutMs: number;

    constructor(options: ClientOptions = {}) {
        this.baseUrl = (options.baseUrl ?? 'http://127.0.0.1:8000').replace(/\/+$/, '');
        this.apiKey = options.apiKey;
        this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
        this.timeoutMs = options.timeoutMs ?? 15_000;
    }

    /** Compile a document to inlined, Outlook-safe HTML. Pass `{ text: true }` for a plain-text fallback too. */
    render(document: EmailDocument, options: { text?: boolean; context?: Context } = {}): Promise<RenderResult> {
        const { context, ...rest } = options;

        return this.request<RenderResult>('POST', '/renders', { ...document, ...(context ? { context } : {}), options: rest });
    }

    /** Run the pre-send checks and get a 0–100 score. With a `context`, it also lists merge tags that have no value. */
    audit(document: EmailDocument, options: { context?: Context } = {}): Promise<AuditReport> {
        return this.request<AuditReport>('POST', '/audits', { ...document, ...(options.context ? { context: options.context } : {}) });
    }

    /** Saved templates: list, read, create, update, duplicate, delete. Changes fire the `template.*` webhooks. */
    readonly templates = {
        list: (filter: { q?: string; category?: string } = {}): Promise<Template[]> => {
            const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v) as [string, string][]).toString();
            return this.request<{ data: Template[] }>('GET', `/templates${query ? `?${query}` : ''}`).then((r) => r.data);
        },
        get: (id: string): Promise<Template> => this.request<{ data: Template }>('GET', `/templates/${encodeURIComponent(id)}`).then((r) => r.data),
        create: (template: { name: string; document: EmailDocument; category?: string; description?: string }): Promise<Template> =>
            this.request<{ data: Template }>('POST', '/templates', template).then((r) => r.data),
        update: (id: string, changes: Partial<{ name: string; document: EmailDocument; category: string; description: string }>): Promise<Template> =>
            this.request<{ data: Template }>('PATCH', `/templates/${encodeURIComponent(id)}`, changes).then((r) => r.data),
        duplicate: (id: string, name?: string): Promise<Template> =>
            this.request<{ data: Template }>('POST', `/templates/${encodeURIComponent(id)}/duplicates`, name ? { name } : {}).then((r) => r.data),
        delete: (id: string): Promise<void> => this.request<void>('DELETE', `/templates/${encodeURIComponent(id)}`),
    };

    /** The brand kit used by every render. */
    readonly brand = {
        get: (): Promise<Brand> => this.request<{ brand: Brand }>('GET', '/brand').then((r) => r.brand),
        save: (brand: Brand): Promise<Brand> => this.request<{ brand: Brand }>('PUT', '/brand', brand).then((r) => r.brand),
    };

    /** Webhooks (needs the `admin` scope). Keep the `secret` from `create()` to check signatures. */
    readonly webhooks = {
        list: (): Promise<Webhook[]> => this.request<{ data: Webhook[] }>('GET', '/webhooks').then((r) => r.data),
        create: (url: string, events: (WebhookEvent | '*')[] = ['*']): Promise<Webhook & { secret: string }> =>
            this.request<{ data: Webhook & { secret: string } }>('POST', '/webhooks', { url, events }).then((r) => r.data),
        delete: (id: string): Promise<void> => this.request<void>('DELETE', `/webhooks/${encodeURIComponent(id)}`),
        test: (id: string): Promise<{ ok: boolean; status: number; error: string | null }> =>
            this.request<{ data: { ok: boolean; status: number; error: string | null } }>('POST', `/webhooks/${encodeURIComponent(id)}/tests`).then((r) => r.data),
    };

    /** API keys (needs the `admin` scope). The key itself is only in the answer to `create()`. */
    readonly keys = {
        list: (): Promise<ApiKey[]> => this.request<{ data: ApiKey[] }>('GET', '/keys').then((r) => r.data),
        create: (name: string, scopes: Scope[]): Promise<ApiKey & { key: string }> =>
            this.request<{ data: ApiKey; key: string }>('POST', '/keys', { name, scopes }).then((r) => ({ ...r.data, key: r.key })),
        delete: (id: string): Promise<void> => this.request<void>('DELETE', `/keys/${encodeURIComponent(id)}`),
    };

    /**
     * Send a test email (up to 5 addresses) of a document or a saved template, for an optional recipient context.
     * The subject gets "[Test]" in front. Without a mail transport set up, the server saves an .eml file instead.
     */
    send(options: { to: string | string[]; document?: EmailDocument; templateId?: string; context?: Context; subject?: string }): Promise<SendResult> {
        const { to, document, templateId, ...rest } = options;

        return this.request<{ data: SendResult }>('POST', '/sends', {
            to: Array.isArray(to) ? to : [to],
            ...(document ? { document } : {}),
            ...(templateId ? { template_id: templateId } : {}),
            ...rest,
        }).then((r) => r.data);
    }

    /** The email as Apple Mail, Gmail, Outlook and phones show it, worked out by the server. */
    inboxPreviews(document: EmailDocument, options: { context?: Context; clients?: string[] } = {}): Promise<InboxPreview[]> {
        return this.request<{ data: InboxPreview[] }>('POST', '/inbox-previews', { ...document, ...options }).then((r) => r.data);
    }

    /** The block types and fields the server supports. */
    schema(): Promise<Record<string, unknown>> {
        return this.request('GET', '/slots');
    }

    /** `true` when the server answers. */
    async health(): Promise<boolean> {
        try {
            const result = await this.request<{ status: string }>('GET', '/health');
            return result.status === 'ok';
        } catch {
            return false;
        }
    }

    private async request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (body !== undefined) headers['Content-Type'] = 'application/json';
        if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;

        try {
            const response = await this.fetchImpl(`${this.baseUrl}/api/v1${path}`, {
                method,
                headers,
                body: body === undefined ? undefined : JSON.stringify(body),
                signal: controller.signal,
            });
            if (response.status === 204) return undefined as T;
            const payload = (await response.json().catch(() => ({}))) as { message?: string; errors?: Record<string, string[]> };
            if (!response.ok) {
                throw new OmmicomError(payload.message ?? `Request failed with status ${response.status}`, response.status, payload.errors);
            }
            return payload as T;
        } catch (error) {
            if (error instanceof OmmicomError) throw error;
            if ((error as Error).name === 'AbortError') throw new OmmicomError(`Request timed out after ${this.timeoutMs} ms`, 0);
            throw new OmmicomError(`Cannot reach Ommicom at ${this.baseUrl}: ${(error as Error).message}`, 0);
        } finally {
            clearTimeout(timer);
        }
    }
}

/** Small helpers so documents read well in code: `slot.hero({ title: 'Hi' })`. */
export const slot = {
    header: (data: Record<string, unknown>): Slot => ({ type: 'header', data }),
    hero: (data: Record<string, unknown>): Slot => ({ type: 'hero', data }),
    text: (content: string, data: Record<string, unknown> = {}): Slot => ({ type: 'body_text', data: { ...data, content } }),
    button: (text: string, url: string, data: Record<string, unknown> = {}): Slot => ({ type: 'button', data: { ...data, text, url } }),
    features: (data: Record<string, unknown>): Slot => ({ type: 'features', data }),
    divider: (data: Record<string, unknown> = {}): Slot => ({ type: 'divider', data }),
    footer: (data: Record<string, unknown>): Slot => ({ type: 'footer', data }),
};

/**
 * Check a webhook from Ommicom: `header` is the `X-Ommicom-Signature` value, `body` the raw request body as received.
 * Returns the parsed payload, or throws when the signature is wrong or older than `toleranceSeconds`.
 *
 *   const event = await verifyWebhook(process.env.OMMICOM_WEBHOOK_SECRET, req.headers['x-ommicom-signature'], rawBody);
 */
export async function verifyWebhook<T = Record<string, unknown>>(secret: string, header: string | null | undefined, body: string, toleranceSeconds = 300): Promise<WebhookPayload<T>> {
    const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? '');
    if (!match) throw new OmmicomError('Missing or malformed X-Ommicom-Signature header.', 400);
    if (Math.abs(Date.now() / 1000 - Number(match[1])) > toleranceSeconds) throw new OmmicomError('The webhook signature is too old.', 400);

    const encoder = new TextEncoder();
    const key = await globalThis.crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(`${match[1]}.${body}`)));
    const expected = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');

    // Constant-time comparison.
    let diff = expected.length ^ match[2].length;
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ match[2].charCodeAt(i % match[2].length);
    if (diff !== 0) throw new OmmicomError('The webhook signature does not match.', 400);

    return JSON.parse(body) as WebhookPayload<T>;
}
