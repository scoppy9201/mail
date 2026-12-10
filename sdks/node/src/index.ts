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

    private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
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
