<script setup lang="ts">
import { onMounted, ref } from 'vue';

type Slot = { type: string; data: Record<string, unknown> };
type EmailValue = { subject?: string; slots: Slot[] };
type EditorElement = HTMLElement & { value: EmailValue };

const editor = ref<EditorElement>();
const lastChange = ref<EmailValue>();
const showJson = ref(false);

const initial: EmailValue = {
    subject: 'Demo',
    slots: [
        { type: 'header', data: { brand_name: 'Acme Studio', tagline: 'Product updates' } },
        { type: 'hero', data: { title: 'Meet the new editor', subtitle: 'Drag blocks, edit them, send.', button_text: 'Read more', button_url: 'https://example.com' } },
        { type: 'body_text', data: { content: '<p>Hi {{contact.first_name}}, here is what is new this month.</p>' } },
        { type: 'features', data: { heading: 'Why you will like it', items: [{ icon: '⚡', title: 'Fast', text: 'Edits show up as you type.' }, { icon: '🔒', title: 'Safe', text: 'The preview is the real email.' }] } },
        { type: 'footer', data: { company_name: 'Acme Studio', address: '123 Main Street, Springfield', unsubscribe_url: '{{unsubscribe_url}}' } },
    ],
};

function onChange(event: Event) {
    lastChange.value = (event as CustomEvent<EmailValue>).detail;
    // Kept for browser tests that read the last change.
    (window as unknown as { lastChange?: EmailValue }).lastChange = lastChange.value;
}

function reset() {
    if (editor.value) {
        editor.value.value = structuredClone(initial);
    }
}

onMounted(reset);
</script>

<template>
    <header class="bar">
        <strong>Ommicom Mail · workbench</strong>
        <nav>
            <button type="button" @click="reset">Reset</button>
            <button type="button" @click="showJson = !showJson">{{ showJson ? 'Hide' : 'Show' }} JSON</button>
            <a href="/filament">Filament demo →</a>
        </nav>
    </header>

    <ommicom-mail-editor
        id="editor"
        ref="editor"
        schema-url="/mail-builder/editor/schema"
        preview-url="/mail-builder/editor/preview"
        @change="onChange"
    />

    <pre v-if="showJson" class="json">{{ JSON.stringify(lastChange ?? initial, null, 2) }}</pre>
</template>

<style>
body { margin: 0; padding: 16px; font-family: system-ui, sans-serif; background: #fff; }
.bar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; font-size: 14px; }
.bar nav { display: flex; gap: 8px; align-items: center; }
.bar button { padding: 4px 10px; border: 1px solid #d4d4d8; border-radius: 6px; background: #fff; cursor: pointer; }
.bar a { color: #4f8a2a; }
.json { margin-top: 12px; padding: 12px; max-height: 320px; overflow: auto; background: #f4f4f5; border-radius: 6px; font-size: 12px; }
</style>
