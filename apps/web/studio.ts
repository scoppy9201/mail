import { onMounted, ref } from 'vue';

interface EmailDocument {
    subject: string;
    theme?: Record<string, unknown>;
    slots: { type: string; data: Record<string, unknown> }[];
}

interface Audit {
    score: number;
    checks: { id: string; title: string; status: string; message: string; recommendation: string | null }[];
}

export const repo = 'scoppy9201/mail';
export const source = `https://github.com/${repo}`;

// Sample document from the upstream MIT-licensed Workbench demo.
// Ommicom brand theme, shared by the demo and the workspace starter.
const brandTheme = {
    container_width: 600,
    background_color: '#f3f5f1',
    content_background_color: '#ffffff',
    text_color: '#3a4236',
    heading_color: '#13210d',
    primary_color: '#4f8a2a',
    border_color: '#e6e9e3',
    border_radius: '10px',
};

export const demoDocument: EmailDocument = {
    subject: 'Demo',
    theme: brandTheme,
    slots: [
        { type: 'header', data: { brand_name: 'Ommicom', tagline: 'Product updates' } },
        { type: 'hero', data: { title: 'Meet the new editor', subtitle: 'Drag blocks, edit them, send.', subtext_color: '#c8d6bf', button_text: 'Read more', button_url: 'https://example.com' } },
        { type: 'body_text', data: { content: '<p>Hi {{contact.first_name}}, here is what is new this month.</p>' } },
        { type: 'features', data: { heading: 'Why you will like it', items: [{ icon: '\u26a1', title: 'Fast', text: 'Edits show up as you type.' }, { icon: '\u{1f512}', title: 'Safe', text: 'The preview is the real email.' }] } },
        { type: 'footer', data: { company_name: 'Ommicom', address: '123 Main Street, Springfield', unsubscribe_url: '{{unsubscribe_url}}' } },
    ],
};

export const starter: EmailDocument = {
    subject: 'The field notes',
    theme: brandTheme,
    slots: [
        { type: 'header', data: { brand_name: 'Fieldwork Studio', tagline: 'The monthly field notes' } },
        {
            type: 'hero',
            data: {
                title: 'Make room for good ideas.',
                subtitle: 'A short dispatch on the work, people, and ideas worth a closer look.',
                button_text: 'Explore the issue',
                button_url: 'https://example.com/',
            },
        },
        {
            type: 'body_text',
            data: { content: '<p>Welcome to Field Notes. This month we are sharing a few small ways to make space for more thoughtful work.</p>' },
        },
        {
            type: 'features',
            data: {
                heading: 'In this issue',
                items: [
                    { icon: '✦', title: 'A fresh perspective', text: 'Try looking at a familiar problem from a new angle.' },
                    { icon: '↗', title: 'One idea to take with you', text: 'Make a little time for the work you want more of.' },
                ],
            },
        },
        {
            type: 'footer',
            data: { company_name: 'Fieldwork Studio', address: '123 Main Street, Springfield', unsubscribe_url: 'https://example.com/unsubscribe' },
        },
    ],
};

export function useStudio() {
    const editor = ref<(HTMLElement & { value: EmailDocument; previewContext?: Record<string, unknown> | null }) | null>(null);
    const pending = ref<'audit' | 'export'>();
    const report = ref<Audit>();
    const feedback = ref('');
    const sessionReady = ref(false);
    const sessionStatus = ref('Loading the email editor…');

    async function runAction(action: 'audit' | 'export') {
        if (!editor.value || pending.value) {
            return;
        }

        pending.value = action;
        // The check runs for the contact being previewed, so it can list the merge tags that contact has no value for.
        const context = action === 'audit' ? editor.value.previewContext : null;
        const payload = JSON.stringify(context ? { ...editor.value.value, context } : editor.value.value);
        feedback.value = '';
        if (action === 'audit') {
            report.value = undefined;
        }

        try {
            const response = await fetch(action === 'audit' ? '/api/v1/audits' : '/api/v1/renders', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: payload,
            });
            if (!response.ok) {
                feedback.value = response.status === 422
                    ? 'Review your email content in the editor and try again.'
                    : 'The request failed. Check that the API is running and try again.';
                return;
            }

            if (action === 'audit') {
                const result = await response.json() as Audit;
                const current = editor.value ? (context ? { ...editor.value.value, context } : editor.value.value) : null;
                if (JSON.stringify(current) === payload) {
                    report.value = result;
                }
                return;
            }

            const { html } = await response.json() as { html: string };
            const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'ommicom-email.html';
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            feedback.value = 'HTML download started.';
        } catch {
            feedback.value = 'Could not reach the server. Try again.';
        } finally {
            pending.value = undefined;
        }
    }

    onMounted(async () => {
        try {
            const response = await fetch('/api/v1/health', { headers: { Accept: 'application/json' } });
            const health = response.ok ? await response.json() : undefined;
            if (health?.status !== 'ok') {
                throw new Error('API is unavailable');
            }

            sessionReady.value = true;
        } catch {
            sessionStatus.value = 'Could not connect to the Ommicom backend. Start Laravel and reload this page.';
        }
    });

    return { editor, pending, report, feedback, sessionReady, sessionStatus, runAction };
}
