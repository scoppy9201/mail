// The page inside the embed iframe (/embed). It talks to the host page over postMessage, only with the origin the
// host named in ?origin=, so another site cannot read or change the document.
import '../../resources/js/editor/ommicom-mail-editor.js';

type Doc = { subject?: string; slots: unknown[]; [key: string]: unknown };
type Editor = HTMLElement & { value: Doc };

const params = new URLSearchParams(location.search);
const origin = params.get('origin') ?? '';
const editor = document.querySelector('ommicom-mail-editor') as Editor;

// Where saved templates live: "server" uses /api/v1/templates, "browser" (default) uses localStorage, "off" hides nothing
// but keeps saved templates out of reach of the host's users.
if (params.get('templates') === 'server') {
    editor.setAttribute('templates-url', '/api/v1/templates');
    editor.setAttribute('brand-url', '/api/v1/brand');
}
// ?send=1 and ?inbox=1 add the "Send test" and "Inboxes" buttons (they need the send and render scopes).
if (params.get('send') === '1') {
    editor.setAttribute('send-url', '/api/v1/sends');
}
if (params.get('inbox') === '1') {
    editor.setAttribute('inbox-url', '/api/v1/inbox-previews');
}
for (const [param, attribute] of [['device', 'initial-device'], ['tab', 'initial-tab'], ['templates-key', 'templates-key'], ['theme', 'theme']]) {
    const value = params.get(param);
    if (value) {
        editor.setAttribute(attribute, value);
    }
}

function send(message: Record<string, unknown>) {
    if (origin && window.parent !== window) {
        window.parent.postMessage({ source: 'ommicom-mail', ...message }, origin);
    }
}

async function render(doc: Doc) {
    const response = await fetch('/api/v1/renders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(params.get('key') ? { Authorization: `Bearer ${params.get('key')}` } : {}) },
        body: JSON.stringify({ ...doc, options: { text: true } }),
    });

    if (!response.ok) {
        throw new Error(`Render failed (${response.status}).`);
    }

    return response.json() as Promise<{ html: string; text: string | null }>;
}

let changeTimer = 0;
editor.addEventListener('change', (event) => {
    // Coalesce bursts of typing into one message.
    window.clearTimeout(changeTimer);
    changeTimer = window.setTimeout(() => send({ type: 'change', value: (event as CustomEvent).detail ?? editor.value }), 150);
});

window.addEventListener('message', async (event) => {
    const data = event.data;

    if (event.origin !== origin || data?.source !== 'ommicom-host') {
        return;
    }

    const reply = (result: unknown, error?: string) => send({ type: 'response', id: data.id, result, error });

    try {
        switch (data.type) {
            case 'set-value':
                editor.value = data.value;
                reply(true);
                break;
            case 'get-value':
                reply(editor.value);
                break;
            case 'export':
                reply(await render(editor.value));
                break;
            default:
                reply(null, `Unknown request: ${data.type}`);
        }
    } catch (error) {
        reply(null, (error as Error).message);
    }
});

// Ctrl/Cmd+S inside the editor asks the host to save.
window.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        send({ type: 'save', value: editor.value });
    }
});

send({ type: 'ready' });
