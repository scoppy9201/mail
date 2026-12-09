// embed.js: put the Ommicom Mail editor on any page with one script tag.
//
//   <div id="mail" style="height: 720px"></div>
//   <script src="https://mail.example.com/embed.js"></script>
//   <script>
//     const editor = Ommicom.mount('#mail', { value: myDocument, onChange: (doc) => save(doc) });
//     const { html, text } = await editor.exportHtml();
//   </script>
//
// The editor runs in an iframe from the Ommicom server, so its CSS and the host page's CSS never clash.

type Doc = { subject?: string; slots: unknown[]; [key: string]: unknown };

interface MountOptions {
    /** The document to open. */
    value?: Doc;
    /** Height of the iframe; the container's height is used when omitted. */
    height?: string | number;
    /** "browser" (default): saved templates stay in this browser. "server": saved on the Ommicom server. */
    templates?: 'browser' | 'server';
    /** Separate saved-template lists per user or project, when templates are kept in the browser. */
    templatesKey?: string;
    device?: 'desktop' | 'mobile';
    tab?: 'blocks' | 'templates' | 'structure';
    /** Sent as the Bearer token for exportHtml() when the server sets OMMICOM_API_KEY. Prefer a server-side render. */
    apiKey?: string;
    onReady?: () => void;
    onChange?: (value: Doc) => void;
    /** Ctrl/Cmd+S inside the editor. */
    onSave?: (value: Doc) => void;
}

interface EmbeddedEditor {
    iframe: HTMLIFrameElement;
    ready: Promise<void>;
    getValue(): Promise<Doc>;
    setValue(value: Doc): Promise<void>;
    exportHtml(): Promise<{ html: string; text: string | null }>;
    destroy(): void;
}

const script = document.currentScript as HTMLScriptElement | null;
const base = new URL(script?.src ?? location.href).origin;

function mount(target: string | HTMLElement, options: MountOptions = {}): EmbeddedEditor {
    const host = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;

    if (!host) {
        throw new Error(`Ommicom.mount: no element matches ${String(target)}.`);
    }

    const params = new URLSearchParams({ origin: location.origin });
    if (options.templates) params.set('templates', options.templates);
    if (options.templatesKey) params.set('templates-key', options.templatesKey);
    if (options.device) params.set('device', options.device);
    if (options.tab) params.set('tab', options.tab);
    if (options.apiKey) params.set('key', options.apiKey);

    const iframe = document.createElement('iframe');
    iframe.src = `${base}/embed?${params}`;
    iframe.title = 'Email editor';
    iframe.allow = 'clipboard-write';
    iframe.style.cssText = `display:block;width:100%;border:0;height:${typeof options.height === 'number' ? `${options.height}px` : options.height ?? (host.clientHeight ? '100%' : '720px')}`;
    host.append(iframe);

    let sequence = 0;
    const waiting = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
    let markReady: () => void;
    const ready = new Promise<void>((resolve) => { markReady = resolve; });

    const onMessage = (event: MessageEvent) => {
        const data = event.data;

        if (event.origin !== base || event.source !== iframe.contentWindow || data?.source !== 'ommicom-mail') {
            return;
        }

        if (data.type === 'ready') {
            markReady();
            if (options.value) {
                request('set-value', { value: options.value });
            }
            options.onReady?.();
        } else if (data.type === 'change') {
            options.onChange?.(data.value);
        } else if (data.type === 'save') {
            options.onSave?.(data.value);
        } else if (data.type === 'response') {
            const pending = waiting.get(data.id);
            waiting.delete(data.id);
            data.error ? pending?.reject(new Error(data.error)) : pending?.resolve(data.result);
        }
    };
    window.addEventListener('message', onMessage);

    function request<T>(type: string, extra: Record<string, unknown> = {}): Promise<T> {
        return ready.then(() => new Promise<T>((resolve, reject) => {
            const id = ++sequence;
            waiting.set(id, { resolve, reject });
            iframe.contentWindow?.postMessage({ source: 'ommicom-host', type, id, ...extra }, base);
        }));
    }

    return {
        iframe,
        ready,
        getValue: () => request<Doc>('get-value'),
        setValue: (value) => request<void>('set-value', { value }),
        exportHtml: () => request<{ html: string; text: string | null }>('export'),
        destroy() {
            window.removeEventListener('message', onMessage);
            waiting.forEach(({ reject }) => reject(new Error('The editor was removed.')));
            iframe.remove();
        },
    };
}

// Declarative use for people who do not write JavaScript: <div data-ommicom-editor style="height:700px"></div>
function autoMount() {
    document.querySelectorAll<HTMLElement>('[data-ommicom-editor]:not([data-ommicom-mounted])').forEach((element) => {
        element.dataset.ommicomMounted = '';
        const input = element.dataset.input ? document.querySelector<HTMLInputElement | HTMLTextAreaElement>(element.dataset.input) : null;
        let value: Doc | undefined;
        try {
            value = input?.value ? JSON.parse(input.value) : undefined;
        } catch {
            value = undefined;
        }
        mount(element, {
            value,
            templates: element.dataset.templates as MountOptions['templates'],
            // With data-input="#field", the document is kept in that form field, ready to submit.
            onChange: input ? (doc) => { input.value = JSON.stringify(doc); } : undefined,
        });
    });
}

(window as any).Ommicom = { mount, version: 1 };

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoMount);
} else {
    autoMount();
}
