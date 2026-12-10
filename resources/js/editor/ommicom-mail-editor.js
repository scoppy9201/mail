// <ommicom-mail-editor>: a drag-and-drop editor for the email slots of ommicom/mail.
//
// It edits the slot document as data and never edits HTML: the server renders the preview with the same compiler that
// builds the email, so what you see is what is sent. See the README for the attributes, properties and events.

import { clear, h, icon } from './dom.js';
import { renderField } from './fields.js';
import { FALLBACK_ICON, ICONS } from './icons.js';
import { History } from './history.js';
import { TEMPLATE_CATEGORIES, TEMPLATES } from './templates.js';
import { fromImport, localStore, restStore, toExport } from './template-store.js';
import { AI_PROVIDERS, BLOCK_ACTIONS, blockSystemPrompt, blockUserPrompt, cleanBlockData, cleanDocument, cleanSuggestions, extractJson, generate, subjectSystemPrompt, subjectUserPrompt, systemPrompt, userPrompt } from './ai.js';
import { BRAND_COLORS, COMPANY_FIELDS, EMAIL_FONTS, isEmptyBrand, localBrand, normalizeBrand, recolor, restBrand } from './brand.js';
import { DEFAULT_CONTACTS, DEFAULT_MERGE_TAGS, OPERATORS, describeRule, findTrigger, insertTag, isPath, itemKeys, knownPaths, missingTags, suggestions } from './personalize.js';
import {
    addItem,
    createSlot,
    defaultsFor,
    dropLineY,
    duplicateSlot,
    fromDocument,
    groupBlocks,
    indexOfSlot,
    insertAt,
    insertionIndex,
    moveBy,
    moveItem,
    moveTo,
    removeItem,
    removeSlot,
    setField,
    setLocked,
    setRule,
    toDocument,
} from './model.js';

const STYLESHEET = new URL('./editor.css', import.meta.url).href;
const RENDER_DELAY_MS = 250;
const PREVIEW_CACHE_SIZE = 24;
const DRAG_THRESHOLD_PX = 5;
const SCROLL_EDGE_PX = 70;
const TABS = ['blocks', 'templates', 'ai', 'structure'];
const AI_SETTINGS_KEY = 'ommicom-mail:ai';
const SUBJECT_IDEAL = 60;
const PREVIEW_IDEAL = 90;

/** The default adapter: the two routes of the package (`mail-builder.editor.routes`). */
function headers() {
    const token = document.querySelector('meta[name="csrf-token"]')?.content;

    return {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(token ? { 'X-CSRF-TOKEN': token } : {}),
    };
}

/**
 * The headers plus `Authorization: Bearer` from the `api-key` attribute, for a server with API keys. Only give the editor
 * a key with the scopes its users may have: anyone with the page can read it.
 */
function authHeaders(element) {
    const key = element.getAttribute('api-key');

    return { ...headers(), ...(key ? { Authorization: `Bearer ${key}` } : {}) };
}

function fetchAdapter(element) {

    return {
        async loadSchema() {
            const response = await fetch(element.getAttribute('schema-url'), { headers: authHeaders(element), credentials: 'same-origin' });

            if (!response.ok) {
                throw new Error(`The schema could not be loaded (${response.status}).`);
            }

            return response.json();
        },
        async preview(documentData, { signal } = {}) {
            const response = await fetch(element.getAttribute('preview-url'), { method: 'POST', headers: authHeaders(element), credentials: 'same-origin', body: JSON.stringify(documentData), signal });

            if (!response.ok) {
                throw new Error(`The preview could not be rendered (${response.status}).`);
            }

            return (await response.json()).html;
        },
    };
}

export class OmmicomMailEditor extends HTMLElement {
    #adapter = null;
    #brand = null;
    #brandStore = null;
    #brandSaved = '';
    #darkPreview = false;
    #clipboard = null;
    #contacts = DEFAULT_CONTACTS;
    #mergeTags = DEFAULT_MERGE_TAGS;
    #previewAs = '';
    #picker = null;
    #templateStore = null;
    #saved = [];
    #templateQuery = '';
    #templateCategory = '';
    #aiAbort = null;
    #aiSavedLoaded = null;
    #aiSync = null;
    #templateForm = null;
    #schema = new Map();
    #groups = [];
    #query = '';
    #tab = 'blocks';
    #labels = {};
    #slots = [];
    #base = {};
    #selectedId = null;
    #history = new History([]);
    #device = 'desktop';
    #renderTimer = null;
    #renderSeq = 0;
    #renderAbort = null;
    #renderedKey = '';
    // Recent previews by document, so undo, redo and switching back cost no request. Small: about 20 KB each.
    #previewCache = new Map();
    #renderedIds = [];
    #rects = [];
    #drag = null;
    #pendingValue = null;
    #built = false;
    #ready = false;
    #waitingForAdapter = false;
    #refs = {};
    #active = false;
    #onKeydown = (event) => {
        // Shortcuts work while this editor was the last thing used, even if a redraw dropped keyboard focus to the page.
        if (this.#active) {
            this.#handleKey(event);
        }
    };
    #onPointerdown = (event) => {
        this.#active = this.contains(event.target);
    };
    #onFocusin = (event) => {
        // Focus moving to the host page turns the shortcuts off.
        this.#active = this.contains(event.target);
    };
    #onResize = () => this.#syncOverlay();
    #docObserver = null;

    static get observedAttributes() {
        return ['value', 'theme'];
    }

    /** `{subject?, preview_text?, theme?, slots: [{type, data, visibility?}]}`: the same shape the compiler takes. */
    get value() {
        return toDocument(this.#slots, this.#base);
    }

    set value(document) {
        // Until the schema has loaded the editor cannot show slots: keep the value and apply it then.
        if (!this.#ready) {
            this.#pendingValue = document;

            return;
        }

        this.#load(document);
    }

    /** The brand kit being used: `{name?, theme, company, logo_url?}`. Setting it previews with it; it is not saved. */
    get brand() {
        return this.#brand;
    }

    set brand(brand) {
        this.#brand = normalizeBrand(brand);

        if (this.#ready) {
            this.#refresh({ panel: !this.#selectedId });
        }
    }

    /** Sample contacts to preview with: `[{id, label, data}]`, where `data` is the merge-tag context of one recipient. */
    get contacts() {
        return this.#contacts;
    }

    set contacts(list) {
        this.#contacts = Array.isArray(list) ? list.filter((c) => c && typeof c.id === 'string' && c.data && typeof c.data === 'object') : DEFAULT_CONTACTS;

        if (!this.#contacts.some((c) => c.id === this.#previewAs)) {
            this.#previewAs = '';
        }

        if (this.#ready) {
            this.#renderPreviewAs();
            this.#refresh({ panel: true });
            this.#scheduleRender(true);
        }
    }

    /** Extra tags for the picker: `[['{{ order.number }}', 'Order number'], …]`. */
    set mergeTags(list) {
        this.#mergeTags = Array.isArray(list) ? list.filter((t) => Array.isArray(t) && typeof t[0] === 'string') : DEFAULT_MERGE_TAGS;

        if (this.#ready && !this.#selectedId) {
            this.#refresh({ panel: true });
        }
    }

    /** The context of the contact the preview shows (null for the template itself): pass it to the audit. */
    get previewContext() {
        return this.#contacts.find((c) => c.id === this.#previewAs)?.data ?? null;
    }

    /**
     * Replace how the editor talks to the server (`{loadSchema(), preview(document)}`): for tests, for a host that has
     * no routes (the Filament field), or for other routes. An editor with no `schema-url` waits until this is set.
     */
    set adapter(adapter) {
        this.#adapter = adapter;

        if (this.#waitingForAdapter) {
            this.#waitingForAdapter = false;
            this.#start();
        }
    }

    attributeChangedCallback(name, _old, next) {
        if (name === 'theme') {
            this.#applyTheme();

            return;
        }

        if (name === 'value' && next) {
            try {
                this.value = JSON.parse(next);
            } catch {
                // An invalid attribute is ignored: the property is the supported way to set the value.
            }
        }
    }

    connectedCallback() {
        this.#injectStyles();
        this.#build();
        document.addEventListener('keydown', this.#onKeydown);
        document.addEventListener('pointerdown', this.#onPointerdown, true);
        document.addEventListener('focusin', this.#onFocusin);
        window.addEventListener('resize', this.#onResize);

        if (!this.#adapter && !this.hasAttribute('schema-url')) {
            // The host sets `adapter` right after the element is created: wait for it instead of guessing URLs.
            this.#waitingForAdapter = true;
            this.#setStatus('Loading…');

            return;
        }

        this.#start();
    }

    disconnectedCallback() {
        document.removeEventListener('keydown', this.#onKeydown);
        document.removeEventListener('pointerdown', this.#onPointerdown, true);
        document.removeEventListener('focusin', this.#onFocusin);
        window.removeEventListener('resize', this.#onResize);
        clearTimeout(this.#renderTimer);
        this.#docObserver?.disconnect();
        this.#endDrag(true);
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Setup

    #injectStyles() {
        // A bundled build has no stylesheet next to it (STYLESHEET is null): the host page loads the CSS itself.
        if (STYLESHEET && !document.querySelector(`link[data-ommicom-mail-editor]`)) {
            document.head.append(h('link', { rel: 'stylesheet', href: STYLESHEET, 'data-ommicom-mail-editor': '' }));
        }
    }

    #build() {
        if (this.#built) {
            return;
        }

        const refs = this.#refs;

        refs.undo = h('button', { type: 'button', class: 'ome-button ome-button-icon', title: 'Undo (Ctrl+Z)', onclick: () => this.#undo() }, h('span', { 'aria-hidden': 'true' }, '↶'), h('span', { class: 'ome-button-text' }, 'Undo'));
        refs.redo = h('button', { type: 'button', class: 'ome-button ome-button-icon', title: 'Redo (Ctrl+Shift+Z)', onclick: () => this.#redo() }, h('span', { 'aria-hidden': 'true' }, '↷'), h('span', { class: 'ome-button-text' }, 'Redo'));
        refs.desktop = h('button', { type: 'button', class: 'ome-button ome-seg', 'aria-pressed': 'true', onclick: () => this.#setDevice('desktop') }, 'Desktop');
        refs.mobile = h('button', { type: 'button', class: 'ome-button ome-seg', 'aria-pressed': 'false', onclick: () => this.#setDevice('mobile') }, 'Mobile');
        refs.count = h('span', { class: 'ome-count' });
        refs.light = h('button', { type: 'button', class: 'ome-button ome-seg', 'aria-pressed': 'true', title: 'Preview in light mode', onclick: () => this.#setDarkPreview(false) }, '☀', h('span', { class: 'ome-button-text' }, ' Light'));
        refs.dark = h('button', { type: 'button', class: 'ome-button ome-seg', 'aria-pressed': 'false', title: 'Preview as dark-mode mail apps show it', onclick: () => this.#setDarkPreview(true) }, '☾', h('span', { class: 'ome-button-text' }, ' Dark'));
        refs.keys = h('button', { type: 'button', class: 'ome-button ome-button-icon', title: 'Keyboard shortcuts (?)', 'aria-label': 'Keyboard shortcuts', onclick: () => this.#openShortcuts() }, '⌨');
        refs.shortcuts = h('dialog', { class: 'ome-shortcuts', 'aria-labelledby': 'ome-shortcuts-title' });
        refs.inbox = h('button', { type: 'button', class: 'ome-button', title: 'See the email in Apple Mail, Gmail, Outlook and on a phone', hidden: true, onclick: () => this.#openInbox() }, '▦', h('span', { class: 'ome-button-text' }, ' Inboxes'));
        refs.send = h('button', { type: 'button', class: 'ome-button', title: 'Send a test email', hidden: true, onclick: () => this.#openSend() }, '✉', h('span', { class: 'ome-button-text' }, ' Send test'));
        refs.dialog = h('dialog', { class: 'ome-shortcuts ome-dialog', 'aria-labelledby': 'ome-dialog-title' });
        refs.previewAs = h('select', { class: 'ome-input ome-preview-as', 'aria-label': 'Preview as', title: 'Preview the email as one of your contacts', onchange: (event) => this.#setPreviewAs(event.target.value) });
        refs.missing = h('p', { class: 'ome-missing', role: 'status', hidden: true });
        refs.picker = h('ul', { class: 'ome-picker', role: 'listbox', 'aria-label': 'Merge tags', hidden: true });
        refs.status = h('span', { class: 'ome-status', role: 'status' });
        refs.live = h('div', { class: 'ome-sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });
        refs.palette = h('div', { class: 'ome-palette' });
        refs.search = h('input', { type: 'search', class: 'ome-input ome-search', placeholder: 'Search blocks', 'aria-label': 'Search blocks', autocomplete: 'off', oninput: (event) => this.#search(event.target.value) });
        refs.noMatch = h('p', { class: 'ome-help', hidden: true }, 'No block matches your search.');
        refs.structure = h('ol', { class: 'ome-structure' });
        refs.tabBlocks = h('button', { type: 'button', role: 'tab', id: 'ome-tab-blocks', class: 'ome-tab', 'aria-selected': 'true', 'aria-controls': 'ome-pane-blocks', onclick: () => this.#setTab('blocks') }, 'Blocks');
        refs.tabStructure = h('button', { type: 'button', role: 'tab', id: 'ome-tab-structure', class: 'ome-tab', 'aria-selected': 'false', 'aria-controls': 'ome-pane-structure', tabindex: '-1', onclick: () => this.#setTab('structure') }, 'Layers');
        refs.tabTemplates = h('button', { type: 'button', role: 'tab', id: 'ome-tab-templates', class: 'ome-tab', 'aria-selected': 'false', 'aria-controls': 'ome-pane-templates', tabindex: '-1', onclick: () => this.#setTab('templates') }, 'Templates');
        refs.tabAi = h('button', { type: 'button', role: 'tab', id: 'ome-tab-ai', class: 'ome-tab', 'aria-selected': 'false', 'aria-controls': 'ome-pane-ai', tabindex: '-1', onclick: () => this.#setTab('ai') }, 'AI');
        refs.tabs = h('div', { class: 'ome-tabs', role: 'tablist', 'aria-label': 'Left panel', onkeydown: (event) => this.#tabKey(event) }, refs.tabBlocks, refs.tabTemplates, refs.tabAi, refs.tabStructure);
        refs.aiPane = h('div', { class: 'ome-pane ome-ai', id: 'ome-pane-ai', role: 'tabpanel', 'aria-labelledby': 'ome-tab-ai', hidden: true });
        refs.templates = h('div', { class: 'ome-templates' });
        refs.templateSearch = h('input', { type: 'search', class: 'ome-input ome-search', placeholder: 'Search templates', 'aria-label': 'Search templates', autocomplete: 'off', oninput: (event) => { this.#templateQuery = event.target.value; this.#renderTemplates(); } });
        refs.templateImport = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: (event) => this.#importTemplate(event.target) });
        refs.templateActions = h('div', { class: 'ome-template-actions' },
            h('button', { type: 'button', class: 'ome-template-btn ome-template-save', onclick: () => this.#openTemplateForm({ mode: 'save' }) }, '+ Save as template'),
            h('button', { type: 'button', class: 'ome-template-btn', onclick: () => refs.templateImport.click() }, 'Import'),
            refs.templateImport);
        refs.templatesPane = h('div', { class: 'ome-pane', id: 'ome-pane-templates', role: 'tabpanel', 'aria-labelledby': 'ome-tab-templates', hidden: true }, refs.templateSearch, refs.templateActions, refs.templates);
        refs.blocksPane = h('div', { class: 'ome-pane', id: 'ome-pane-blocks', role: 'tabpanel', 'aria-labelledby': 'ome-tab-blocks' }, refs.search, refs.palette, refs.noMatch);
        refs.structurePane = h('div', { class: 'ome-pane', id: 'ome-pane-structure', role: 'tabpanel', 'aria-labelledby': 'ome-tab-structure', hidden: true }, refs.structure);
        refs.panel = h('div', { class: 'ome-panel' });
        refs.iframe = h('iframe', { class: 'ome-iframe', title: 'Email preview', sandbox: 'allow-same-origin', scrolling: 'no' });
        refs.boxes = h('div', { class: 'ome-boxes', 'aria-hidden': 'true' });
        refs.drop = h('div', { class: 'ome-drop', hidden: true });
        refs.toolbar = h('div', { class: 'ome-slot-toolbar', role: 'toolbar', 'aria-label': 'Selected block', hidden: true });
        refs.overlay = h('div', { class: 'ome-overlay' }, refs.boxes, refs.drop, refs.toolbar);
        refs.stage = h('div', { class: 'ome-stage' }, refs.iframe, refs.overlay);
        refs.empty = h('p', { class: 'ome-empty', hidden: true }, 'Drag a block here, or choose one from the list on the left.');
        refs.error = h('p', { class: 'ome-error', role: 'alert', hidden: true });

        const root = h(
            'div',
            { class: 'ome' },
            h('div', { class: 'ome-bar' },
                h('div', { class: 'ome-bar-group' }, refs.undo, refs.redo),
                h('div', { class: 'ome-bar-center' },
                    h('div', { class: 'ome-segmented', role: 'group', 'aria-label': 'Preview size' }, refs.desktop, refs.mobile),
                    h('div', { class: 'ome-segmented', role: 'group', 'aria-label': 'Colour scheme' }, refs.light, refs.dark)),
                h('div', { class: 'ome-bar-end' }, refs.status, refs.previewAs, refs.count, refs.inbox, refs.send, refs.keys),
            ),
            h(
                'div',
                { class: 'ome-body' },
                h('aside', { class: 'ome-left', 'aria-label': 'Blocks, templates and layers' }, refs.tabs, refs.blocksPane, refs.templatesPane, refs.aiPane, refs.structurePane),
                h('main', { class: 'ome-canvas' }, refs.error, refs.missing, refs.empty, refs.stage),
                h('aside', { class: 'ome-right', 'aria-label': 'Block settings' }, refs.panel),
            ),
            refs.live,
            refs.picker,
            refs.shortcuts,
            refs.dialog,
        );

        // The browser's own change and input events from the editor's fields stay inside it. A host's form must not take
        // them for the editor's `change` event (a CustomEvent that carries the document), nor react to every keystroke.
        for (const type of ['change', 'input']) {
            root.addEventListener(type, (event) => {
                if (!(event instanceof CustomEvent)) {
                    event.stopPropagation();
                }
            });
        }

        this.append(root);
        refs.root = root;
        this.#built = true;
        this.#applyTheme();
        refs.send.hidden = !this.getAttribute('send-url');
        refs.inbox.hidden = !this.getAttribute('inbox-url');
        this.#wirePicker(refs.panel);

        if (this.hasAttribute('name')) {
            refs.input = h('input', { type: 'hidden', name: this.getAttribute('name') });
            this.append(refs.input);
        }

        refs.iframe.addEventListener('load', () => {
            // The preview's own size changes when the width changes (mobile), the fonts load, or text wraps: follow it.
            this.#docObserver?.disconnect();

            const root = refs.iframe.contentDocument?.documentElement;

            this.#paintDarkPreview();

            if (root) {
                this.#docObserver = new ResizeObserver(() => this.#syncOverlay());
                this.#docObserver.observe(root);
            }

            this.#syncOverlay();
        });
    }

    async #start() {
        this.#adapter ??= fetchAdapter(this);
        this.#setStatus('Loading…');

        try {
            const schema = await this.#adapter.loadSchema();

            this.#schema = new Map(schema.slots.map((slotSchema) => [slotSchema.type, slotSchema]));
            // A label for every slot type, so a block the editor cannot edit yet still has a readable name.
            this.#labels = schema.labels ?? {};
            this.#groups = schema.groups ?? [];
        } catch (error) {
            this.#showError(error.message);

            return;
        }

        let initial = this.#pendingValue;

        if (initial === null && this.hasAttribute('value')) {
            try {
                initial = JSON.parse(this.getAttribute('value'));
            } catch {
                initial = null;
            }
        }

        this.#ready = true;
        this.#pendingValue = null;
        this.#load(initial ?? { slots: [] });
        this.#renderPalette();
        this.#renderTemplates();
        this.#renderPreviewAs();
        this.#loadSaved();
        this.#loadBrand();

        if (this.getAttribute('initial-device') === 'mobile') {
            this.#setDevice('mobile');
        }
        if (TABS.includes(this.getAttribute('initial-tab'))) {
            this.#setTab(this.getAttribute('initial-tab'));
        }
        const initialBlock = this.getAttribute('initial-block');
        const selected = this.#slots.find((slot) => slot.type === initialBlock);
        if (selected) {
            this.#select(selected.id);
        }
    }

    #load(document) {
        const { slots, ...base } = document ?? {};

        this.#base = base;
        this.#slots = fromDocument({ slots });
        this.#selectedId = null;
        this.#history.reset(this.#slots);
        this.#refresh({ immediate: true });
        this.#sync(false);
    }

    // ---------------------------------------------------------------------------------------------------------------
    // State changes

    /** Apply a new slot list: record it for undo, redraw, and tell the host. */
    #commit(next, { key = null, announce = null, select } = {}) {
        if (next === this.#slots) {
            return;
        }

        this.#history.push(next, key);
        this.#slots = next;

        if (select !== undefined) {
            this.#selectedId = select;
        } else if (this.#selectedId !== null && indexOfSlot(next, this.#selectedId) === -1) {
            this.#selectedId = null;
        }

        this.#refresh({ panel: key === null });
        this.#sync(true);

        if (announce) {
            this.#announce(announce);
        }
    }

    #undo() {
        if (!this.#history.canUndo) {
            return;
        }

        this.#slots = this.#history.undo();
        this.#afterHistory('Undone.');
    }

    #redo() {
        if (!this.#history.canRedo) {
            return;
        }

        this.#slots = this.#history.redo();
        this.#afterHistory('Redone.');
    }

    #afterHistory(message) {
        if (this.#selectedId !== null && indexOfSlot(this.#slots, this.#selectedId) === -1) {
            this.#selectedId = null;
        }

        this.#refresh({});
        this.#sync(true);
        this.#announce(message);
    }

    #select(id, { focus = false } = {}) {
        this.#selectedId = id;
        this.#renderStructure();
        this.#renderPanel();
        this.#drawOverlay();

        if (focus) {
            this.#refs.panel.querySelector('input, textarea, select')?.focus();
        }
    }

    #setDevice(device) {
        this.#device = device;
        this.#refs.desktop.setAttribute('aria-pressed', String(device === 'desktop'));
        this.#refs.mobile.setAttribute('aria-pressed', String(device === 'mobile'));
        this.#refs.stage.dataset.device = device;
    }

    /** Redraw what depends on the slot list. `panel: false` keeps the open field focused while typing. */
    #refresh({ panel = true, immediate = false } = {}) {
        if (this.#refs.count) {
            this.#refs.count.textContent = this.#slots.length ? `${this.#slots.length} block${this.#slots.length === 1 ? '' : 's'}` : '';
        }

        this.#renderStructure();

        if (panel) {
            this.#renderPanel();
        }

        this.#refs.undo.disabled = !this.#history.canUndo;
        this.#refs.redo.disabled = !this.#history.canRedo;
        this.#refs.empty.hidden = this.#slots.length > 0;
        this.#scheduleRender(immediate);
    }

    /** Tell the host the document changed. */
    #sync(notify) {
        const value = this.value;

        if (this.#refs.input) {
            this.#refs.input.value = JSON.stringify(value);
        }

        if (notify) {
            this.dispatchEvent(new CustomEvent('change', { detail: value, bubbles: true }));
        }
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Preview

    #scheduleRender(immediate) {
        clearTimeout(this.#renderTimer);
        this.#setStatus('Updating preview…');

        if (immediate) {
            this.#renderPreview();
        } else {
            this.#renderTimer = setTimeout(() => this.#renderPreview(), RENDER_DELAY_MS);
        }
    }

    async #renderPreview() {
        const seq = ++this.#renderSeq;
        const ids = this.#slots.map((slot) => slot.id);

        if (this.#slots.length === 0) {
            this.#renderedIds = [];
            this.#renderedKey = '';
            this.#refs.iframe.srcdoc = '';
            this.#refs.iframe.style.height = '0px';
            this.#rects = [];
            this.#drawOverlay();
            this.#setStatus('');

            return;
        }

        const template = toDocument(this.#slots, this.#base);
        const context = this.previewContext;
        const brand = this.#brand && (this.#brandStore?.remote || !isEmptyBrand(this.#brand)) ? { brand: this.#brand } : {};
        const documentData = { ...template, ...(context ? { context } : {}), ...brand };
        const key = JSON.stringify(documentData);

        this.#showMissing(template, context);

        // Nothing changed since the preview on screen (a focus change, a no-op edit): no request, no repaint.
        if (key === this.#renderedKey) {
            this.#renderedIds = ids;
            this.#setStatus('');

            return;
        }

        // A newer edit makes the request in flight useless: cancel it so the server can drop the work.
        this.#renderAbort?.abort();
        this.#renderAbort = new AbortController();

        try {
            let html = this.#previewCache.get(key);

            if (html === undefined) {
                html = await this.#adapter.preview(documentData, { signal: this.#renderAbort.signal });
                this.#previewCache.set(key, html);

                if (this.#previewCache.size > PREVIEW_CACHE_SIZE) {
                    this.#previewCache.delete(this.#previewCache.keys().next().value);
                }
            } else {
                // Most recently used goes last, so the oldest is evicted first.
                this.#previewCache.delete(key);
                this.#previewCache.set(key, html);
            }

            // A newer edit started while this preview was rendering: let that one win.
            if (seq !== this.#renderSeq) {
                return;
            }

            this.#renderedIds = ids;
            this.#renderedKey = key;
            this.#showError(null);
            this.#refs.iframe.srcdoc = html;
        } catch (error) {
            if (error?.name === 'AbortError') {
                return;
            }

            if (seq === this.#renderSeq) {
                this.#showError(error.message);
                this.#setStatus('');
            }
        }
    }

    /** Measure the slots inside the preview and place the editor's outlines and handles over them. */
    #syncOverlay() {
        const doc = this.#refs.iframe.contentDocument;

        if (!doc || !doc.body || this.#slots.length === 0) {
            return;
        }

        const height = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight);

        this.#refs.iframe.style.height = `${height}px`;
        this.#rects = [...doc.querySelectorAll('[data-ommicom-slot]')].map((node) => {
            const rect = node.getBoundingClientRect();

            return { index: Number(node.dataset.ommicomSlot), top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
        });

        this.#drawOverlay();
        this.#setStatus('');
    }

    #drawOverlay() {
        const { boxes, toolbar } = this.#refs;

        clear(boxes);
        toolbar.hidden = true;

        for (const rect of this.#rects) {
            const id = this.#renderedIds[rect.index];

            if (!id) {
                continue;
            }

            const selected = id === this.#selectedId;
            const box = h('div', {
                class: `ome-box${selected ? ' is-selected' : ''}`,
                'data-id': id,
                'data-label': this.#labelOf(this.#slots[indexOfSlot(this.#slots, id)] ?? { type: '' }),
                style: `top:${rect.top}px;left:${rect.left}px;width:${rect.right - rect.left}px;height:${rect.bottom - rect.top}px`,
                onpointerdown: (event) => this.#boxPointerDown(event, id),
            });

            boxes.append(box);

            if (selected) {
                this.#placeToolbar(rect, id);
            }
        }
    }

    #placeToolbar(rect, id) {
        const { toolbar } = this.#refs;
        const index = indexOfSlot(this.#slots, id);
        const label = this.#labelOf(this.#slots[index]);
        const locked = this.#slots[index]?.locked === true;

        clear(toolbar);
        toolbar.append(
            locked
                ? h('span', { class: 'ome-handle ome-lock-badge', title: 'Locked: it cannot be edited, moved or deleted' }, '🔒')
                : h('button', { type: 'button', class: 'ome-handle', 'aria-label': `Drag ${label} to move it. Or use the move buttons.`, title: 'Drag to move', onpointerdown: (event) => this.#startDrag(event, { kind: 'move', id, label }) }, '⠿'),
            h('span', { class: 'ome-slot-name' }, label),
            h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Move ${label} up`, title: 'Move up', disabled: locked || index === 0, onclick: () => this.#moveSlot(id, -1) }, '↑'),
            h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Move ${label} down`, title: 'Move down', disabled: locked || index === this.#slots.length - 1, onclick: () => this.#moveSlot(id, 1) }, '↓'),
            h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Duplicate ${label}`, title: 'Duplicate', onclick: () => this.#duplicate(id) }, '⧉'),
            h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Delete ${label}`, title: 'Delete', disabled: locked, onclick: () => this.#remove(id) }, '✕'),
        );
        toolbar.style.top = `${Math.max(rect.top - 34, 2)}px`;
        toolbar.style.left = `${Math.max(rect.left + 4, 2)}px`;
        toolbar.hidden = false;
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Actions

    #insertNew(typeKey, index) {
        const slotSchema = this.#schema.get(typeKey);

        if (!slotSchema) {
            return;
        }

        const slot = createSlot(slotSchema);
        const at = index ?? this.#insertionPoint();

        this.#commit(insertAt(this.#slots, at, slot), { select: slot.id, announce: `${slotSchema.label} added at position ${at + 1} of ${this.#slots.length + 1}.` });
    }

    /** Where a block chosen from the list goes: after the selected block, or at the end. */
    #insertionPoint() {
        const index = this.#selectedId === null ? -1 : indexOfSlot(this.#slots, this.#selectedId);

        return index === -1 ? this.#slots.length : index + 1;
    }

    /** A locked block refuses the change and says why. */
    #guard(id) {
        if (this.#slots.find((s) => s.id === id)?.locked) {
            this.#announce('This block is locked.');
            this.#setStatus('Locked block');
            setTimeout(() => this.#setStatus(''), 1500);

            return false;
        }

        return true;
    }

    #moveSlot(id, step) {
        if (!this.#guard(id)) {
            return;
        }

        const next = moveBy(this.#slots, id, step);

        if (next === this.#slots) {
            return;
        }

        this.#commit(next, { announce: `${this.#labelOf(this.#slots[indexOfSlot(this.#slots, id)])} moved to position ${indexOfSlot(next, id) + 1} of ${next.length}.` });
        this.#focusStructure(id, step < 0 ? 'up' : 'down');
    }

    #duplicate(id) {
        const { slots, copy } = duplicateSlot(this.#slots, id);

        if (copy) {
            this.#commit(slots, { select: copy.id, announce: `Duplicated. The copy is at position ${indexOfSlot(slots, copy.id) + 1} of ${slots.length}.` });
        }
    }

    #remove(id) {
        if (!this.#guard(id)) {
            return;
        }

        const index = indexOfSlot(this.#slots, id);

        if (index === -1) {
            return;
        }

        const label = this.#labelOf(this.#slots[index]);
        const next = removeSlot(this.#slots, id);
        const neighbour = next[Math.min(index, next.length - 1)]?.id ?? null;

        this.#commit(next, { select: neighbour, announce: `${label} deleted. Press undo to bring it back.` });
        this.#refs.structure.querySelector('.ome-structure-select')?.focus({ preventScroll: true });
    }

    #changeField(id, path, value) {
        if (!this.#guard(id)) {
            return;
        }

        this.#commit(setField(this.#slots, id, path, value), { key: `${id}:${path.join('.')}` });
    }

    #itemAction(id, action, path, index) {
        if (!this.#guard(id)) {
            return;
        }

        const key = path[0];
        const field = this.#schema.get(this.#slots[indexOfSlot(this.#slots, id)].type)?.fields.find((f) => f.key === key);

        if (!field) {
            return;
        }

        let next = this.#slots;

        if (action === 'add') {
            const item = {};

            for (const sub of field.items) {
                if (sub.default !== null && sub.default !== undefined) {
                    item[sub.key] = sub.default;
                }
            }

            next = addItem(next, id, key, item);
        } else if (action === 'remove') {
            next = removeItem(next, id, key, index);
        } else {
            next = moveItem(next, id, key, index, action === 'up' ? -1 : 1);
        }

        this.#commit(next, { announce: `List item ${action === 'add' ? 'added' : action === 'remove' ? 'removed' : 'moved'}.` });
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Palette, structure and property panel

    #renderPalette() {
        const { palette, noMatch } = this.#refs;
        const groups = groupBlocks([...this.#schema.values()], this.#groups, this.#query);

        clear(palette);
        noMatch.hidden = groups.length > 0;

        for (const group of groups) {
            palette.append(
                h(
                    'section',
                    { class: 'ome-palette-group' },
                    group.label ? h('h3', { class: 'ome-group-heading' }, group.label) : null,
                    h('div', { class: 'ome-tiles' }, group.blocks.map((slotSchema) => this.#renderTile(slotSchema))),
                ),
            );
        }
    }

    #renderTile(slotSchema) {
        const label = slotSchema.short_label ?? slotSchema.label;
        const paths = ICONS[slotSchema.icon] ?? ICONS[FALLBACK_ICON];

        return h(
            'button',
            {
                type: 'button',
                class: 'ome-tile',
                'data-type': slotSchema.type,
                'aria-label': `${slotSchema.label}. Add to the email.`,
                title: `${slotSchema.label}${slotSchema.description ? `: ${slotSchema.description}` : ''}\nClick to add, or drag onto the email.`,
                onclick: (event) => {
                    // A drag ends with a click on the same element: that click must not add a second block.
                    if (this.#suppressClick) {
                        this.#suppressClick = false;
                        event.preventDefault();

                        return;
                    }

                    this.#insertNew(slotSchema.type, null);
                },
                onpointerdown: (event) => this.#startDrag(event, { kind: 'new', type: slotSchema.type, label: slotSchema.label }),
            },
            h('span', { class: 'ome-tile-icon' }, icon(paths)),
            h('span', { class: 'ome-tile-label' }, label),
        );
    }

    #search(text) {
        this.#query = text;
        this.#renderPalette();
    }

    #setTab(tab, { focus = false } = {}) {
        const { tabBlocks, tabTemplates, tabAi, tabStructure, blocksPane, templatesPane, aiPane, structurePane } = this.#refs;
        const tabs = { blocks: [tabBlocks, blocksPane], templates: [tabTemplates, templatesPane], ai: [tabAi, aiPane], structure: [tabStructure, structurePane] };

        if (tab === 'ai' && !aiPane.firstChild) {
            this.#renderAi();
        }

        this.#tab = tab;

        for (const [name, [button, pane]] of Object.entries(tabs)) {
            pane.hidden = name !== tab;
            button.setAttribute('aria-selected', String(name === tab));
            button.tabIndex = name === tab ? 0 : -1;
        }

        if (focus) {
            tabs[tab][0].focus();
        }
    }

    /** Arrow keys, Home and End move between the tabs, as the tabs pattern expects. */
    #tabKey(event) {
        const at = TABS.indexOf(this.#tab);
        const next = { ArrowRight: (at + 1) % TABS.length, ArrowLeft: (at + TABS.length - 1) % TABS.length, Home: 0, End: TABS.length - 1 }[event.key];

        if (next !== undefined) {
            event.preventDefault();
            this.#setTab(TABS[next], { focus: true });
        }
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Templates

    #store() {
        const url = this.getAttribute('templates-url');

        this.#templateStore ??= this.#adapter?.templates ?? (url ? restStore(url, () => authHeaders(this)) : localStore(this.getAttribute('templates-key') ?? undefined));

        return this.#templateStore;
    }

    async #loadSaved() {
        try {
            this.#saved = await this.#store().list();
        } catch (error) {
            this.#saved = [];
            this.#announce(error.message);
        }

        this.#renderTemplates();
    }

    #matchesTemplate(template) {
        const query = this.#templateQuery.trim().toLowerCase();

        return query === '' || `${template.name} ${template.description ?? ''} ${template.category ?? ''}`.toLowerCase().includes(query);
    }

    #renderTemplates() {
        const { templates } = this.#refs;

        clear(templates);

        if (this.#templateForm) {
            templates.append(this.#renderTemplateForm());
        }

        const saved = this.#saved.filter((template) => this.#matchesTemplate(template));
        const where = this.#store().kind === 'server' ? 'on the server' : 'in this browser';

        templates.append(h('section', { class: 'ome-palette-group ome-saved' },
            h('h3', { class: 'ome-group-heading' }, `My templates · ${this.#saved.length}`),
            saved.length === 0
                ? h('p', { class: 'ome-help' }, this.#saved.length === 0 ? `Nothing saved yet. Build an email, then "Save as template". Templates are kept ${where}.` : 'No saved template matches your search.')
                : saved.map((template) => this.#savedCard(template)),
        ));

        let shown = 0;

        const usable = TEMPLATES.filter((t) => t.document.slots.every((slot) => this.#schema.has(slot.type)));
        const chip = (value, label) => h('button', {
            type: 'button',
            class: 'ome-chip',
            'aria-pressed': String(this.#templateCategory === value),
            onclick: () => { this.#templateCategory = value; this.#renderTemplates(); },
        }, label);

        templates.append(h('div', { class: 'ome-chips', role: 'group', 'aria-label': 'Filter ready-made templates by category' },
            chip('', `All ${usable.length}`),
            TEMPLATE_CATEGORIES.filter((c) => usable.some((t) => t.category === c)).map((c) => chip(c, c))));

        for (const category of TEMPLATE_CATEGORIES) {
            if (this.#templateCategory !== '' && category !== this.#templateCategory) {
                continue;
            }

            const items = TEMPLATES.filter((t) => t.category === category && this.#matchesTemplate(t) && t.document.slots.every((slot) => this.#schema.has(slot.type)));

            if (items.length === 0) {
                continue;
            }

            shown += items.length;
            templates.append(h('section', { class: 'ome-palette-group' },
                h('h3', { class: 'ome-group-heading' }, category),
                ...items.map((template) => h('button', {
                    type: 'button',
                    class: 'ome-template',
                    'data-template': template.id,
                    'aria-label': `${template.name}: ${template.description} Apply this template.`,
                    onclick: () => this.#applyTemplate(template),
                },
                this.#templateArt(template.colors),
                h('span', { class: 'ome-template-text' },
                    h('strong', {}, template.name),
                    h('span', {}, template.description),
                    h('small', {}, `${template.document.slots.length} blocks`)),
                )),
            ));
        }

        if (shown === 0 && this.#templateQuery.trim() !== '') {
            templates.append(h('p', { class: 'ome-help' }, 'No ready-made template matches your search.'));
        }
    }

    #templateArt(colors) {
        return h('span', { class: 'ome-template-art', 'aria-hidden': 'true', style: `--t1:${colors[0]};--t2:${colors[1]};--t3:${colors[2]}` }, h('i'), h('i'), h('i'), h('i'));
    }

    #savedColors(template) {
        const theme = template.document?.theme ?? {};

        return [theme.primary_color ?? '#13210d', theme.accent_color ?? '#4f8a2a', '#f4f8f0'];
    }

    #savedCard(template) {
        const action = (label, onclick, extra = {}) => h('button', { type: 'button', class: 'ome-template-act', onclick, ...extra }, label);
        const when = template.updated_at ? new Date(template.updated_at).toLocaleDateString() : '';

        return h('div', { class: 'ome-template ome-template-saved', 'data-saved': template.id },
            h('button', { type: 'button', class: 'ome-template-main', 'aria-label': `${template.name}. Apply this template.`, onclick: () => this.#applySaved(template) },
                this.#templateArt(this.#savedColors(template)),
                h('span', { class: 'ome-template-text' },
                    h('strong', {}, template.name),
                    template.description ? h('span', {}, template.description) : null,
                    h('small', {}, `${template.category ?? 'Saved'} · ${template.blocks ?? 0} ${template.blocks === 1 ? 'block' : 'blocks'}${when ? ` · ${when}` : ''}`))),
            h('div', { class: 'ome-template-acts' },
                action('Update', () => this.#overwriteSaved(template), { title: 'Replace with the current email' }),
                action('Rename', () => this.#openTemplateForm({ mode: 'rename', template })),
                action('Duplicate', () => this.#duplicateSaved(template)),
                action('Export', () => this.#exportSaved(template)),
                action('Delete', () => this.#deleteSaved(template), { class: 'ome-template-act is-danger' })),
        );
    }

    #openTemplateForm(form) {
        this.#templateForm = form;
        this.#renderTemplates();
        this.#refs.templates.querySelector('.ome-template-form input')?.focus();
    }

    #renderTemplateForm() {
        const { mode, template } = this.#templateForm;
        const name = h('input', { class: 'ome-input', required: true, maxlength: '120', 'aria-label': 'Template name', placeholder: 'Template name', value: template?.name ?? this.#base.subject ?? '' });
        const category = h('input', { class: 'ome-input', maxlength: '60', 'aria-label': 'Category', placeholder: 'Category', value: template?.category ?? 'Saved', list: 'ome-template-categories' });
        const description = h('input', { class: 'ome-input', maxlength: '500', 'aria-label': 'Description', placeholder: 'Description (optional)', value: template?.description ?? '' });
        const categories = [...new Set([...this.#saved.map((t) => t.category), ...TEMPLATE_CATEGORIES, 'Saved'])];

        return h('form', {
            class: 'ome-template-form',
            onsubmit: (event) => {
                event.preventDefault();
                this.#submitTemplateForm({ name: name.value.trim(), category: category.value.trim() || 'Saved', description: description.value.trim() });
            },
            onkeydown: (event) => {
                if (event.key === 'Escape') {
                    event.stopPropagation();
                    this.#openTemplateForm(null);
                }
            },
        },
        h('strong', {}, mode === 'save' ? `Save ${this.#slots.length} blocks as a template` : 'Rename template'),
        name, category, description,
        h('datalist', { id: 'ome-template-categories' }, categories.map((c) => h('option', { value: c }))),
        h('div', { class: 'ome-template-form-row' },
            h('button', { type: 'submit', class: 'ome-template-act is-primary' }, mode === 'save' ? 'Save' : 'Rename'),
            h('button', { type: 'button', class: 'ome-template-act', onclick: () => this.#openTemplateForm(null) }, 'Cancel')));
    }

    async #submitTemplateForm(fields) {
        if (fields.name === '') {
            return;
        }

        const { mode, template } = this.#templateForm;

        await this.#withStore(async (store) => {
            if (mode === 'save') {
                await store.create({ ...fields, document: this.value });

                return `Saved "${fields.name}".`;
            }

            await store.update(template.id, fields);

            return `Renamed to "${fields.name}".`;
        });
    }

    async #withStore(work) {
        try {
            const message = await work(this.#store());

            this.#templateForm = null;
            await this.#loadSaved();
            this.#announce(message);
            this.dispatchEvent(new CustomEvent('templates-change', { bubbles: true, detail: { templates: this.#saved } }));
        } catch (error) {
            this.#announce(error.message);
            this.#showError(error.message);
        }
    }

    async #applySaved(summary) {
        try {
            const template = await this.#store().get(summary.id);

            this.#applyTemplate({ name: template.name, document: template.document });
        } catch (error) {
            this.#showError(error.message);
        }
    }

    #overwriteSaved(template) {
        if (!confirm(`Replace "${template.name}" with the email you are editing now?`)) {
            return;
        }

        this.#withStore(async (store) => {
            await store.update(template.id, { document: this.value });

            return `Updated "${template.name}".`;
        });
    }

    #duplicateSaved(template) {
        this.#withStore(async (store) => {
            const copy = await store.duplicate(template.id);

            return `Duplicated as "${copy.name}".`;
        });
    }

    #deleteSaved(template) {
        if (!confirm(`Delete the template "${template.name}"? This cannot be undone.`)) {
            return;
        }

        this.#withStore(async (store) => {
            await store.remove(template.id);

            return `Deleted "${template.name}".`;
        });
    }

    async #exportSaved(summary) {
        try {
            const template = await this.#store().get(summary.id);
            const blob = new Blob([JSON.stringify(toExport(template), null, 2)], { type: 'application/json' });
            const link = h('a', { href: URL.createObjectURL(blob), download: `${template.name.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'template'}.json` });

            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        } catch (error) {
            this.#showError(error.message);
        }
    }

    async #importTemplate(input) {
        const file = input.files?.[0];

        input.value = '';

        if (!file) {
            return;
        }

        this.#withStore(async (store) => {
            const attributes = fromImport(await file.text(), file.name.replace(/\.json$/i, ''));
            const unknown = [...new Set(attributes.document.slots.map((slot) => slot.type).filter((type) => !this.#schema.has(type)))];

            if (unknown.length > 0) {
                throw new Error(`This template uses blocks this editor does not have: ${unknown.join(', ')}.`);
            }

            await store.create(attributes);

            return `Imported "${attributes.name}".`;
        });
    }

    // ---------------------------------------------------------------------------------------------------------------
    // AI: write or change the email from a request, with any chat app (free) or a connected model.

    #aiSettings() {
        try {
            return { provider: 'ollama', ...JSON.parse(localStorage.getItem(AI_SETTINGS_KEY) ?? '{}') };
        } catch {
            return { provider: 'ollama' };
        }
    }

    #saveAiSettings(settings) {
        const { apiKey, remember, ...rest } = settings;

        try {
            localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(remember ? { ...rest, apiKey, remember } : rest));
        } catch {
            // Private mode: settings last for this page only.
        }
    }

    /** Brand kit and saved emails for the AI's context. The saved list is loaded once if the Templates tab has not. */
    async #aiContext() {
        this.#aiSavedLoaded ??= this.#saved.length ? Promise.resolve() : this.#store().list()
            .then((list) => { if (!this.#saved.length) this.#saved = list; })
            .catch(() => { /* no store: no past emails */ });
        await this.#aiSavedLoaded;

        return { brand: this.#brand && !isEmptyBrand(this.#brand) ? this.#brand : null, saved: this.#saved };
    }

    #renderAi() {
        const pane = this.#refs.aiPane;
        const settings = this.#aiSettings();
        const schemas = () => [...this.#schema.values()];
        const status = h('p', { class: 'ome-help ome-ai-status', role: 'status' });
        const say = (text, tone = '') => { status.textContent = text; status.dataset.tone = tone; };

        // What the AI works on: the whole email, the selected block, or the subject line.
        const target = h('select', { class: 'ome-input', 'aria-label': 'What should the AI change?' },
            h('option', { value: 'email' }, 'The whole email'),
            h('option', { value: 'block' }, 'The selected block'),
            h('option', { value: 'subject' }, 'Subject line ideas'));
        const request = h('textarea', { class: 'ome-input ome-ai-request', rows: '4', 'aria-label': 'What should the email say?', placeholder: 'e.g. Black Friday sale for a coffee shop: 30% off beans, ends Sunday, friendly tone' });
        const editCurrent = h('input', { type: 'checkbox', checked: this.#slots.length > 0 });
        const editLabel = h('label', { class: 'ome-ai-check' }, editCurrent, ' Change the current email instead of starting over');
        const current = () => (editCurrent.checked ? this.value : null);
        const language = h('input', { class: 'ome-input ome-ai-language', 'aria-label': 'Translate into', placeholder: 'Language', value: settings.language ?? 'English' });
        const blockInfo = h('p', { class: 'ome-help ome-ai-block-info' });
        const suggestions = h('div', { class: 'ome-ai-suggestions', role: 'list' });
        let pending = null;

        const selectedSlot = () => this.#slots.find((s) => s.id === this.#selectedId) ?? null;
        const ask = (text) => { request.value = text; request.focus(); };
        const blockActions = h('div', { class: 'ome-ai-actions' }, BLOCK_ACTIONS.map((action) => h('button', {
            type: 'button',
            class: 'ome-template-btn',
            onclick: () => { ask(action.request.replace('{language}', language.value.trim() || 'English')); say('Now press Copy prompt (any chat app) or Write with AI.'); },
        }, action.label)));
        const blockBox = h('div', { class: 'ome-ai-block' }, blockInfo, blockActions, h('label', { class: 'ome-ai-field' }, 'Translate into', language));

        const syncTarget = () => {
            const mode = target.value;
            const slot = selectedSlot();
            blockBox.hidden = mode !== 'block';
            editLabel.hidden = mode !== 'email';
            request.placeholder = mode === 'block' ? 'e.g. Mention free shipping over $50' : mode === 'subject' ? 'Optional: e.g. playful, mention the date' : 'e.g. Black Friday sale for a coffee shop: 30% off beans, ends Sunday, friendly tone';
            blockInfo.textContent = slot ? `Block: ${this.#labelOf(slot)}${slot.locked ? ' (locked)' : ''}` : 'Select a block in the email first.';
            if (mode !== 'subject') suggestions.replaceChildren();
        };
        // A copied prompt is answered for the target it was copied for; changing the target forgets it.
        target.addEventListener('change', () => { pending = null; });
        this.#aiSync = syncTarget;

        /** Builds the two prompts and remembers what the answer will be applied to. */
        const prompts = async () => {
            const mode = target.value;
            const text = request.value.trim();
            const context = await this.#aiContext();

            if (mode === 'block') {
                const slot = selectedSlot();
                if (!slot) throw new Error('Select a block in the email first.');
                if (slot.locked) throw new Error('This block is locked.');
                if (!this.#schema.has(slot.type)) throw new Error('This block type is not available to the AI.');
                if (!text) throw new Error('Say how to change the block, or pick Shorter, Friendlier…');
                pending = { mode, id: slot.id };

                return [blockSystemPrompt(this.#schema.get(slot.type), context), blockUserPrompt(text, slot)];
            }
            if (mode === 'subject') {
                if (!this.#slots.length) throw new Error('Add some blocks first: ideas come from the email copy.');
                pending = { mode };

                return [subjectSystemPrompt(context), subjectUserPrompt(this.value, text)];
            }
            if (!text) throw new Error('Describe the email first.');
            pending = { mode };

            return [systemPrompt(schemas(), context), userPrompt(text, current())];
        };

        const applyText = (text) => {
            const { mode, id } = pending?.mode === target.value ? pending : { mode: target.value, id: this.#selectedId };
            const json = extractJson(text);

            if (mode === 'block') {
                const slot = this.#slots.find((s) => s.id === id);
                if (!slot) throw new Error('That block is no longer in the email.');
                if (!this.#guard(slot.id)) throw new Error('This block is locked.');
                if (!this.#schema.has(slot.type)) throw new Error('This block type is not available to the AI.');
                const { data, changed } = cleanBlockData(json, this.#schema.get(slot.type), slot.data);
                if (!changed.length) { say('The answer did not change any text in this block.', 'error'); return; }
                this.#commit(this.#slots.map((s) => (s.id === slot.id ? { ...s, data } : s)), { select: slot.id, announce: `${this.#labelOf(slot)} rewritten.` });
                say(`Rewrote ${this.#labelOf(slot)} (${changed.join(', ')}). Undo brings it back.`, 'ok');
                return;
            }
            if (mode === 'subject') {
                const list = cleanSuggestions(json);
                suggestions.replaceChildren(...list.map((idea) => h('button', {
                    type: 'button',
                    role: 'listitem',
                    class: 'ome-ai-suggestion',
                    'data-ok': idea.issues.length ? 'false' : 'true',
                    title: 'Use this subject line',
                    onclick: () => {
                        // The subject is not part of block history, so the previous one is kept for a one-click restore.
                        const previous = { subject: this.#base.subject ?? '', preview_text: this.#base.preview_text ?? '' };
                        const setBase = (patch) => {
                            this.#base = { ...this.#base, ...patch };
                            this.#sync(true);
                            this.#scheduleRender(false);
                            if (!this.#selectedId) this.#renderPanel();
                        };
                        setBase({ subject: idea.subject, ...(idea.preview_text ? { preview_text: idea.preview_text } : {}) });
                        say(`Subject set to “${idea.subject}”. `, 'ok');
                        status.append(h('button', { type: 'button', class: 'ome-link-btn', onclick: () => { setBase(previous); say('Previous subject restored.', 'ok'); } }, 'Restore the previous subject'));
                    },
                },
                h('strong', {}, idea.subject),
                idea.preview_text ? h('span', {}, idea.preview_text) : null,
                h('small', {}, idea.issues.length ? `⚠ ${idea.issues.join(' · ')}` : '✓ Passes the subject check'))));
                say(`${list.length} ideas. Click one to use it.`, 'ok');
                return;
            }

            const { document, dropped } = cleanDocument(json, new Set(this.#schema.keys()));
            this.#applyTemplate({ name: 'AI', document });
            say(`Applied ${document.slots.length} blocks${dropped.length ? `; skipped unknown: ${dropped.join(', ')}` : ''}. Undo brings the previous email back.`, 'ok');
        };

        // 1. Free: copy the prompt into any chat app and paste the answer back.
        const answer = h('textarea', { class: 'ome-input', rows: '3', 'aria-label': 'Paste the AI answer', placeholder: 'Paste the JSON the AI answered here' });
        const copyButton = h('button', {
            type: 'button',
            class: 'ome-template-btn',
            onclick: async () => {
                let text;
                try { const [system, user] = await prompts(); text = `${system}\n\n---\n\n${user}`; } catch (error) { say(error.message, 'error'); request.focus(); return; }
                try { await navigator.clipboard.writeText(text); say('Prompt copied. Paste it into ChatGPT, Claude, Gemini or any chat, then paste the answer below.', 'ok'); } catch { answer.value = text; say('Copy was blocked: the prompt is in the box below. Copy it from there.', 'error'); }
            },
        }, 'Copy prompt');
        const applyButton = h('button', { type: 'button', class: 'ome-template-btn', onclick: () => { try { applyText(answer.value); answer.value = ''; } catch (error) { say(error.message, 'error'); } } }, 'Apply answer');

        // 2. Connected: a local model or the user's own key.
        const provider = h('select', { class: 'ome-input', 'aria-label': 'AI provider' }, AI_PROVIDERS.map((p) => h('option', { value: p.id, selected: p.id === settings.provider }, p.label)));
        const model = h('input', { class: 'ome-input', 'aria-label': 'Model', placeholder: 'Model' });
        const baseUrl = h('input', { class: 'ome-input', 'aria-label': 'Server address', placeholder: 'Server address' });
        const apiKey = h('input', { class: 'ome-input', type: 'password', autocomplete: 'off', 'aria-label': 'API key', placeholder: 'API key', value: settings.apiKey ?? '' });
        const remember = h('input', { type: 'checkbox', checked: Boolean(settings.remember) });
        const note = h('p', { class: 'ome-help' });
        const syncPreset = (keepValues) => {
            const preset = AI_PROVIDERS.find((p) => p.id === provider.value) ?? AI_PROVIDERS[0];
            model.value = keepValues && settings.provider === preset.id && settings.model ? settings.model : preset.model;
            baseUrl.value = keepValues && settings.provider === preset.id && settings.baseUrl ? settings.baseUrl : preset.baseUrl;
            apiKey.closest('label').hidden = !preset.key;
            note.textContent = preset.note;
        };
        const generateButton = h('button', {
            type: 'button',
            class: 'ome-template-act is-primary ome-ai-go',
            onclick: async () => {
                const choice = { provider: provider.value, model: model.value.trim(), baseUrl: baseUrl.value.trim(), apiKey: apiKey.value.trim(), remember: remember.checked, language: language.value.trim() };
                let system, user;
                try { [system, user] = await prompts(); } catch (error) { say(error.message, 'error'); request.focus(); return; }
                this.#saveAiSettings(choice);
                this.#aiAbort?.abort();
                this.#aiAbort = new AbortController();
                generateButton.disabled = true;
                say('Writing…');
                try {
                    applyText(await generate({ ...choice, signal: this.#aiAbort.signal }, system, user));
                } catch (error) {
                    if (error?.name !== 'AbortError') {
                        say(error instanceof TypeError ? `Could not reach ${baseUrl.value || 'the AI server'}. Is it running, and does it allow this page (CORS)?` : error.message, 'error');
                    }
                } finally {
                    generateButton.disabled = false;
                }
            },
        }, 'Write with AI');

        provider.addEventListener('change', () => syncPreset(false));
        target.addEventListener('change', syncTarget);

        pane.append(
            h('p', { class: 'ome-help ome-pane-intro' }, 'Describe the change. The AI knows your brand kit and saved emails, and uses the same blocks as the editor; Undo always brings yours back.'),
            h('label', { class: 'ome-ai-field' }, 'Change', target),
            blockBox,
            request,
            editLabel,
            suggestions,
            h('section', { class: 'ome-ai-box' },
                h('h3', { class: 'ome-group-heading' }, 'Free · any chat app'),
                h('div', { class: 'ome-template-actions' }, copyButton),
                answer,
                h('div', { class: 'ome-template-actions' }, applyButton)),
            h('section', { class: 'ome-ai-box' },
                h('h3', { class: 'ome-group-heading' }, 'Connect an AI'),
                h('label', { class: 'ome-ai-field' }, 'Provider', provider),
                note,
                h('label', { class: 'ome-ai-field' }, 'Model', model),
                h('label', { class: 'ome-ai-field' }, 'Server', baseUrl),
                h('label', { class: 'ome-ai-field' }, 'API key', apiKey, h('span', { class: 'ome-ai-check' }, remember, ' Remember on this device')),
                generateButton),
            status,
        );
        syncPreset(true);
        syncTarget();
    }

    #applyTemplate(template) {
        // In strict lock mode the locked blocks are part of the template's frame: they cannot be replaced.
        if (this.getAttribute('lock-mode') === 'strict' && this.#slots.some((slot) => slot.locked)) {
            this.#announce('This email has locked blocks, so another template cannot replace it.');
            this.#showError('This email has locked blocks, so another template cannot replace it.');

            return;
        }

        const { slots, ...base } = template.document;
        const filled = slots.map((slot) => {
            const slotSchema = this.#schema.get(slot.type);

            return { ...slot, data: { ...(slotSchema ? defaultsFor(slotSchema) : {}), ...slot.data } };
        });
        // A library template's accent colour becomes the brand's, so every template comes out on brand.
        const primary = this.#brand?.theme?.primary_color;
        const branded = primary && template.colors?.[1] ? recolor(filled, template.colors[1], primary) : filled;

        this.#base = { ...this.#base, ...base };
        this.#commit(fromDocument({ slots: branded }), { select: null, announce: `${template.name} template applied with ${slots.length} blocks. Undo to go back.` });
        this.#renderPanel();
        this.#refs.stage.closest('.ome-canvas')?.scrollTo({ top: 0, behavior: 'smooth' });
    }

    #labelOf(slot) {
        return this.#schema.get(slot.type)?.label ?? this.#labels[slot.type] ?? slot.type.replaceAll('_', ' ');
    }

    #summaryOf(slot) {
        const fields = this.#schema.get(slot.type)?.fields ?? [];
        const text = fields.filter((f) => ['text', 'textarea', 'rich_text'].includes(f.type)).map((f) => slot.data[f.key]).find((v) => typeof v === 'string' && v.trim() !== '');

        return text ? text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48) : '';
    }

    #renderStructure() {
        const { structure } = this.#refs;

        clear(structure);

        this.#slots.forEach((slot, index) => {
            const label = this.#labelOf(slot);
            const summary = this.#summaryOf(slot);
            const selected = slot.id === this.#selectedId;

            structure.append(
                h(
                    'li',
                    { class: `ome-structure-item${selected ? ' is-selected' : ''}`, 'data-id': slot.id },
                    h(
                        'button',
                        { type: 'button', class: 'ome-structure-select', 'aria-current': selected ? 'true' : false, 'aria-label': `${label}${summary ? `: ${summary}` : ''}. Block ${index + 1} of ${this.#slots.length}.`, onclick: () => this.#select(slot.id) },
                        h('span', { class: 'ome-structure-label' }, slot.locked ? h('span', { class: 'ome-lock-mark', title: 'Locked' }, '🔒 ') : null, label),
                        summary ? h('span', { class: 'ome-structure-summary' }, summary) : null,
                        slot.visibility?.field || slot.repeat?.each ? h('span', { class: 'ome-structure-rule' }, describeRule(slot)) : null,
                    ),
                    h(
                        'span',
                        { class: 'ome-structure-actions' },
                        h('button', { type: 'button', 'data-action': 'up', class: 'ome-icon-button', 'aria-label': `Move ${label} up`, disabled: slot.locked || index === 0, onclick: () => this.#moveSlot(slot.id, -1) }, '↑'),
                        h('button', { type: 'button', 'data-action': 'down', class: 'ome-icon-button', 'aria-label': `Move ${label} down`, disabled: slot.locked || index === this.#slots.length - 1, onclick: () => this.#moveSlot(slot.id, 1) }, '↓'),
                        h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Duplicate ${label}`, onclick: () => this.#duplicate(slot.id) }, '⧉'),
                        h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Delete ${label}`, disabled: slot.locked, onclick: () => this.#remove(slot.id) }, '✕'),
                    ),
                ),
            );
        });
    }

    /** After a move from the list, keep keyboard focus on the same kind of button of the moved block. */
    #focusStructure(id, action) {
        const button = this.#refs.structure.querySelector(`[data-id="${id}"] [data-action="${action}"]:not(:disabled)`) ?? this.#refs.structure.querySelector(`[data-id="${id}"] .ome-structure-select`);

        if (this.#refs.structure.contains(document.activeElement) || document.activeElement === document.body) {
            button?.focus({ preventScroll: true });
        }
    }

    /** Subject, preview text, an inbox preview and merge tags: what decides whether the email gets opened. */
    // ---------------------------------------------------------------------------------------------------------------
    // Personalization

    #renderPreviewAs() {
        const select = this.#refs.previewAs;

        clear(select);
        select.append(
            h('option', { value: '', selected: this.#previewAs === '' }, 'Preview: template'),
            ...this.#contacts.map((contact) => h('option', { value: contact.id, selected: contact.id === this.#previewAs }, `As ${contact.label ?? contact.id}`)),
        );
        select.hidden = this.#contacts.length === 0;
    }

    #setPreviewAs(id) {
        this.#previewAs = this.#contacts.some((c) => c.id === id) ? id : '';
        this.#refs.previewAs.value = this.#previewAs;
        this.#announce(this.#previewAs ? `Previewing as ${this.#contacts.find((c) => c.id === id)?.label ?? id}.` : 'Previewing the template.');
        this.#scheduleRender(true);
        this.dispatchEvent(new CustomEvent('preview-as', { detail: { id: this.#previewAs || null, context: this.previewContext } }));
    }

    /** Under the toolbar: which tags would show as they are for the contact being previewed. */
    #showMissing(template, context) {
        const note = this.#refs.missing;

        if (!context) {
            note.hidden = true;

            return;
        }

        const missing = missingTags(template, context);
        const contact = this.#contacts.find((c) => c.id === this.#previewAs);
        const name = contact?.data?.contact?.first_name || contact?.label || 'this contact';

        note.hidden = missing.length === 0;
        clear(note);

        if (missing.length > 0) {
            note.append(
                h('strong', {}, `${missing.length} merge tag${missing.length === 1 ? ' has' : 's have'} no value for ${name}: `),
                ...missing.slice(0, 4).flatMap((path, i) => [i > 0 ? ', ' : '', h('code', {}, path)]),
                missing.length > 4 ? ` and ${missing.length - 4} more` : '',
                h('span', {}, '. Add a fallback: ', h('code', {}, `{{ ${missing[0]} | "…" }}`)),
            );
        }
    }

    /** Typing `{{` in any text field of the panel opens a list of merge tags; Enter or a click puts one in. */
    #wirePicker(container) {
        const isText = (el) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'search' || el.type === 'url'));

        container.addEventListener('input', (event) => {
            if (isText(event.target)) {
                this.#updatePicker(event.target);
            }
        });
        container.addEventListener('keydown', (event) => {
            if (this.#picker && event.target === this.#picker.field) {
                this.#pickerKey(event);
            }
        }, true);
        container.addEventListener('focusout', (event) => {
            if (this.#picker?.field === event.target) {
                // A click on the list blurs the field first: give it time to land.
                setTimeout(() => {
                    if (document.activeElement !== this.#picker?.field) {
                        this.#closePicker();
                    }
                }, 150);
            }
        });
        container.addEventListener('scroll', () => this.#closePicker(), true);
    }

    #pickerContext() {
        const slot = this.#slots.find((s) => s.id === this.#selectedId);
        const repeat = slot?.repeat;
        const items = repeat?.each ? [{ as: isPath(repeat.as) && !repeat.as.includes('.') && repeat.as !== 'loop' ? repeat.as : 'item', keys: itemKeys(this.#contacts, repeat.each) }] : [];

        return { contacts: this.#contacts, mergeTags: this.#mergeTags, items };
    }

    #updatePicker(field) {
        const trigger = findTrigger(field.value, field.selectionStart ?? field.value.length);

        if (!trigger) {
            this.#closePicker();

            return;
        }

        const entries = suggestions(this.#pickerContext(), trigger.query);

        if (entries.length === 0) {
            this.#closePicker();

            return;
        }

        const active = this.#picker?.field === field ? Math.min(this.#picker.active, entries.length - 1) : 0;

        this.#picker = { field, trigger, entries, active };
        this.#paintPicker();
    }

    #paintPicker() {
        const { picker } = this.#refs;
        const { field, entries, active } = this.#picker;

        clear(picker);
        entries.forEach((entry, index) => {
            picker.append(h('li', {
                role: 'option',
                id: `ome-pick-${index}`,
                class: 'ome-pick',
                'aria-selected': index === active ? 'true' : 'false',
                onpointerdown: (event) => {
                    event.preventDefault();
                    this.#pick(index);
                },
            }, h('code', {}, entry.label), entry.detail ? h('span', {}, entry.detail) : null));
        });

        const rect = field.getBoundingClientRect();
        const below = window.innerHeight - rect.bottom > 220;

        picker.hidden = false;
        picker.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 300))}px`;
        picker.style.width = `${Math.max(220, Math.min(rect.width, 320))}px`;
        picker.style.top = below ? `${rect.bottom + 4}px` : '';
        picker.style.bottom = below ? '' : `${window.innerHeight - rect.top + 4}px`;
        field.setAttribute('aria-controls', 'ome-picker');
        field.setAttribute('aria-activedescendant', `ome-pick-${active}`);
        picker.id = 'ome-picker';
    }

    #pickerKey(event) {
        const picker = this.#picker;
        const count = picker.entries.length;

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            picker.active = (picker.active + (event.key === 'ArrowDown' ? 1 : count - 1)) % count;
            this.#paintPicker();
        } else if (event.key === 'Enter' || event.key === 'Tab') {
            event.preventDefault();
            event.stopPropagation();
            this.#pick(picker.active);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.#closePicker();
        }
    }

    #pick(index) {
        const { field, trigger, entries } = this.#picker;
        const entry = entries[index];
        const { text, caret } = insertTag(field.value, trigger, field.selectionStart ?? field.value.length, entry.tag);

        this.#closePicker();
        field.value = text;
        field.focus();
        field.setSelectionRange(caret, caret);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        this.#announce(`${entry.path} inserted.`);
    }

    #closePicker() {
        if (!this.#picker) {
            return;
        }

        this.#picker.field.removeAttribute('aria-activedescendant');
        this.#picker = null;
        this.#refs.picker.hidden = true;
    }

    /** "Personalize" in a block's panel: show it only to some contacts, or repeat it for each item of a list. */
    #renderRules(panel, slot) {
        const paths = knownPaths(this.#contacts);
        const fieldList = `ome-paths-${slot.id}`;
        const listList = `ome-lists-${slot.id}`;
        const rule = slot.visibility ?? {};
        const repeat = slot.repeat ?? {};
        const commitRule = (name, next) => this.#guard(slot.id) && this.#commit(setRule(this.#slots, slot.id, name, next), { key: `${slot.id}:${name}` });
        const summary = h('span', { class: 'ome-rules-summary' }, describeRule(slot));
        const refreshSummary = () => {
            const current = this.#slots.find((s) => s.id === slot.id);

            summary.textContent = describeRule(current);
            this.#renderStructure();
        };

        const when = h('select', { class: 'ome-input', 'aria-label': 'Show this block' },
            h('option', { value: 'always', selected: !rule.field }, 'Everyone'),
            h('option', { value: 'when', selected: Boolean(rule.field) }, 'Only contacts where…'));
        const field = h('input', { class: 'ome-input', type: 'text', list: fieldList, placeholder: 'contact.plan', value: rule.field ?? '', 'aria-label': 'Contact field', autocomplete: 'off', spellcheck: 'false' });
        const operator = h('select', { class: 'ome-input', 'aria-label': 'Condition' }, OPERATORS.map(([value, label]) => h('option', { value, selected: (rule.operator ?? 'equals') === value }, label)));
        const value = h('input', { class: 'ome-input', type: 'text', placeholder: 'pro', value: rule.value ?? '', 'aria-label': 'Value', autocomplete: 'off' });
        const condition = h('div', { class: 'ome-rule-row', hidden: !rule.field }, field, operator, value);
        const syncCondition = () => {
            value.hidden = operator.value === 'is_empty' || operator.value === 'is_not_empty';
            value.placeholder = operator.value === 'in' ? 'gold, silver' : operator.value.endsWith('_than') ? '100' : 'pro';
        };
        const saveRule = () => {
            commitRule('visibility', when.value === 'when' && field.value.trim() ? { field: field.value.trim(), operator: operator.value, ...(value.hidden ? {} : { value: value.value }) } : null);
            refreshSummary();
        };

        when.addEventListener('change', () => {
            condition.hidden = when.value !== 'when';
            if (when.value === 'when') {
                field.focus();
            }
            saveRule();
        });
        for (const control of [field, value]) {
            control.addEventListener('input', saveRule);
        }
        operator.addEventListener('change', () => {
            syncCondition();
            saveRule();
        });
        syncCondition();

        const each = h('input', { class: 'ome-input', type: 'text', list: listList, placeholder: 'cart.items', value: repeat.each ?? '', 'aria-label': 'Repeat for each item of', autocomplete: 'off', spellcheck: 'false' });
        const as = h('input', { class: 'ome-input ome-rule-as', type: 'text', placeholder: 'item', value: repeat.as ?? '', 'aria-label': 'Call each item', autocomplete: 'off', spellcheck: 'false' });
        const itemHint = h('p', { class: 'ome-help' });
        const paintHint = () => {
            const name = as.value.trim() || 'item';
            const keys = each.value.trim() ? itemKeys(this.#contacts, each.value.trim()) : [];

            itemHint.textContent = each.value.trim()
                ? `In this block's fields, ${keys.length ? keys.slice(0, 3).map((k) => `{{ ${name}.${k} }}`).join(', ') : `{{ ${name}.… }}`} and {{ loop.number }} change for each item.`
                : 'Leave empty to show the block once.';
        };
        const saveRepeat = () => {
            commitRule('repeat', each.value.trim() ? { each: each.value.trim(), ...(as.value.trim() ? { as: as.value.trim() } : {}) } : null);
            paintHint();
            refreshSummary();
        };

        each.addEventListener('input', saveRepeat);
        as.addEventListener('input', saveRepeat);
        paintHint();

        panel.append(h('details', { class: 'ome-advanced ome-rules', open: Boolean(rule.field || repeat.each) },
            h('summary', {}, 'Personalize', summary),
            h('datalist', { id: fieldList }, paths.filter((p) => !p.list).map((p) => h('option', { value: p.path }, p.sample))),
            h('datalist', { id: listList }, paths.filter((p) => p.list).map((p) => h('option', { value: p.path }, p.sample))),
            h('div', { class: 'ome-field' }, h('span', { class: 'ome-label' }, 'Show this block to'), when, condition),
            h('div', { class: 'ome-field' }, h('span', { class: 'ome-label' }, 'Repeat for each item of'), h('div', { class: 'ome-rule-row' }, each, h('span', { class: 'ome-rule-word' }, 'as'), as), itemHint),
        ));
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Brand kit, colour scheme and shortcuts

    async #loadBrand() {
        const url = this.getAttribute('brand-url');

        this.#brandStore = url ? restBrand(url, () => authHeaders(this)) : localBrand(this.getAttribute('brand-key') ?? 'ommicom-mail:brand');

        try {
            const brand = await this.#brandStore.load();

            // A brand set by the host before loading finished wins.
            this.#brand ??= brand;
            // What the server holds, so edits made while loading still show as unsaved.
            this.#brandSaved = JSON.stringify(brand);
        } catch (error) {
            this.#brand ??= normalizeBrand(null);
            this.#announce(`The brand kit could not be loaded: ${error.message}`);
        }

        if (!this.#selectedId) {
            this.#renderPanel();
        }

        this.#scheduleRender(true);
    }

    /** "Brand kit" under the email settings: edited live, saved for every email with Save. */
    #renderBrand(panel) {
        if (!this.#brandStore || this.hasAttribute('no-brand')) {
            return;
        }

        const brand = this.#brand ?? normalizeBrand(null);
        const status = h('span', { class: 'ome-brand-status', role: 'status' });
        const dirty = () => JSON.stringify(this.#brand) !== this.#brandSaved;
        const save = h('button', { type: 'button', class: 'ome-button ome-brand-save', disabled: !dirty() }, this.#brandStore.remote ? 'Save brand for all emails' : 'Save brand in this browser');
        const paint = () => {
            save.disabled = !dirty();
            status.textContent = dirty() ? 'Not saved' : '';
        };
        const update = (patch) => {
            const current = this.#brand ?? normalizeBrand(null);

            this.#brand = normalizeBrand({ ...current, ...patch, theme: { ...current.theme, ...(patch.theme ?? {}) }, company: { ...current.company, ...(patch.company ?? {}) } });
            paint();
            this.#scheduleRender(false);
            this.dispatchEvent(new CustomEvent('brand-change', { detail: { brand: this.#brand, saved: false } }));
        };
        const text = (label, value, placeholder, onInput, type = 'text') => h('label', { class: 'ome-document-field' }, label, h('input', { class: 'ome-input', type, value: value ?? '', placeholder, autocomplete: 'off', oninput: (event) => onInput(event.currentTarget.value) }));
        const colour = ([key, label, fallback]) => {
            const value = brand.theme?.[key];
            const picker = h('input', { type: 'color', class: 'ome-color', value: /^#[0-9a-f]{6}$/i.test(value ?? '') ? value : fallback, 'aria-label': `${label}: pick a colour` });
            const clearButton = h('button', { type: 'button', class: 'ome-icon-button', title: 'Use the email’s own colour', 'aria-label': `Clear ${label}`, hidden: !value }, '×');

            // Changing the brand colour also moves the open email's blocks that use the old one, in one undo step.
            let recolorBase = null;
            let from = value;
            picker.addEventListener('input', () => {
                clearButton.hidden = false;
                if (key === 'primary_color' && from) {
                    recolorBase ??= this.#slots;
                    this.#commit(recolor(recolorBase, from, picker.value), { key: 'brand-primary' });
                }
                update({ theme: { [key]: picker.value } });
            });
            picker.addEventListener('change', () => {
                recolorBase = null;
                from = picker.value;
            });
            clearButton.addEventListener('click', () => {
                clearButton.hidden = true;
                const theme = { ...(this.#brand?.theme ?? {}) };
                delete theme[key];
                this.#brand = normalizeBrand({ ...this.#brand, theme });
                paint();
                this.#scheduleRender(false);
            });

            return h('div', { class: 'ome-brand-colour' }, picker, h('span', {}, label), clearButton);
        };
        const font = h('select', { class: 'ome-input', 'aria-label': 'Font', onchange: (event) => {
            const theme = { ...(this.#brand?.theme ?? {}) };
            if (event.currentTarget.value) {
                theme.font_family = event.currentTarget.value;
            } else {
                delete theme.font_family;
            }
            this.#brand = normalizeBrand({ ...this.#brand, theme });
            paint();
            this.#scheduleRender(false);
        } }, EMAIL_FONTS.map(([value, label]) => h('option', { value, selected: (brand.theme?.font_family ?? '') === value }, label)));

        save.addEventListener('click', async () => {
            save.disabled = true;
            status.textContent = 'Saving…';

            try {
                this.#brand = await this.#brandStore.save(this.#brand);
                this.#brandSaved = JSON.stringify(this.#brand);
                status.textContent = 'Saved';
                this.#announce('Brand kit saved.');
                this.dispatchEvent(new CustomEvent('brand-change', { detail: { brand: this.#brand, saved: true } }));
            } catch (error) {
                status.textContent = error.message;
                save.disabled = false;
            }
        });

        panel.append(h('details', { class: 'ome-document-settings ome-brand', open: isEmptyBrand(brand) ? false : undefined },
            h('summary', { class: 'ome-heading' }, 'Brand kit', isEmptyBrand(brand) ? null : h('span', { class: 'ome-brand-dot', style: `background:${brand.theme?.primary_color ?? '#999'}` })),
            h('p', { class: 'ome-help' }, 'Set once, used by every email: colours and font fill in where an email sets none, the logo and company details fill empty header and footer fields, and {{company.name}} and friends read from here.'),
            text('Logo URL', brand.logo_url, 'https://example.com/logo.png', (value) => update({ logo_url: value }), 'url'),
            ...COMPANY_FIELDS.map(([key, label, placeholder]) => text(label, brand.company?.[key], placeholder, (value) => update({ company: { [key]: value } }))),
            h('div', { class: 'ome-brand-colours' }, ...BRAND_COLORS.map(colour)),
            h('label', { class: 'ome-document-field' }, 'Font', font),
            h('div', { class: 'ome-brand-actions' }, save, status),
        ));
    }

    #applyTheme() {
        const root = this.#refs.root;

        if (!root) {
            return;
        }

        const theme = this.getAttribute('theme');

        if (theme === 'dark' || theme === 'light' || theme === 'auto') {
            root.dataset.theme = theme;
        } else {
            delete root.dataset.theme;
        }
    }

    #setDarkPreview(dark) {
        this.#darkPreview = dark;
        this.#refs.light.setAttribute('aria-pressed', String(!dark));
        this.#refs.dark.setAttribute('aria-pressed', String(dark));
        this.#paintDarkPreview();
        this.#announce(dark ? 'Previewing in dark mode, as mail apps that invert colours show it.' : 'Previewing in light mode.');
    }

    /**
     * Dark mode as Outlook, Gmail's apps and Apple Mail apply it to emails without their own dark styles: colours
     * inverted, images kept. A preview aid only; the email itself is unchanged.
     */
    #paintDarkPreview() {
        const doc = this.#refs.iframe.contentDocument;

        if (!doc?.head) {
            return;
        }

        doc.getElementById('ome-dark-preview')?.remove();

        if (this.#darkPreview) {
            const style = doc.createElement('style');

            style.id = 'ome-dark-preview';
            style.textContent = 'html{filter:invert(1) hue-rotate(180deg);background:#fff}img,picture,video,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)}';
            doc.head.append(style);
        }
    }

    /** The document as the server should render it: with the previewed contact and the brand, like the preview. */
    #outboundDocument() {
        const context = this.previewContext;
        const brand = this.#brand && (this.#brandStore?.remote || !isEmptyBrand(this.#brand)) ? { brand: this.#brand } : {};

        return { document: toDocument(this.#slots, this.#base), context, brand };
    }

    async #post(url, body) {
        const response = await fetch(url, { method: 'POST', headers: authHeaders(this), credentials: 'same-origin', body: JSON.stringify(body) });
        const payload = await response.json().catch(() => ({}));

        if (!response.ok) {
            throw new Error(payload.message ?? `The request failed (${response.status}).`);
        }

        return payload;
    }

    #showDialog(title, ...content) {
        const dialog = this.#refs.dialog;

        clear(dialog);
        dialog.append(
            h('div', { class: 'ome-dialog-head' },
                h('h2', { id: 'ome-dialog-title' }, title),
                h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': 'Close', onclick: () => dialog.close() }, '×')),
            ...content,
        );
        if (!dialog.open) {
            dialog.showModal?.();
        }

        return dialog;
    }

    #openSend() {
        const url = this.getAttribute('send-url');
        const { document, context, brand } = this.#outboundDocument();
        const saved = localStorage.getItem('ommicom-mail:test-to') ?? '';
        const input = h('input', { class: 'ome-input', type: 'text', value: saved, placeholder: 'you@example.com, colleague@example.com', autocomplete: 'email', 'aria-label': 'Send to' });
        const status = h('p', { class: 'ome-help', role: 'status' });
        const button = h('button', { type: 'submit', class: 'ome-button ome-brand-save' }, 'Send');
        const form = h('form', { class: 'ome-send-form', onsubmit: async (event) => {
            event.preventDefault();
            const to = input.value.split(/[\s,;]+/).map((a) => a.trim()).filter(Boolean);

            if (to.length === 0 || to.length > 5 || to.some((a) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a))) {
                status.textContent = 'Enter one to five email addresses.';

                return;
            }

            button.disabled = true;
            status.textContent = 'Sending…';

            try {
                const { data } = await this.#post(url, { to, document, ...(context ? { context } : {}), ...brand });

                localStorage.setItem('ommicom-mail:test-to', to.join(', '));
                status.textContent = data.transport === 'outbox'
                    ? `Saved to the outbox as ${data.file}: open it with any mail app. Set OMMICOM_MAIL_TRANSPORT to send for real.`
                    : `Sent to ${to.join(', ')} through ${data.transport}.`;
                this.#announce('Test email sent.');
                this.dispatchEvent(new CustomEvent('test-sent', { detail: { to, result: data } }));
            } catch (error) {
                status.textContent = error.message;
            } finally {
                button.disabled = false;
            }
        } }, h('label', { class: 'ome-document-field' }, 'Send to (up to 5)', input), h('div', { class: 'ome-brand-actions' }, button));

        this.#showDialog('Send a test email',
            h('p', { class: 'ome-help' }, context ? 'The email is sent as the contact you are previewing, with “[Test]” before the subject.' : 'The email is sent as it is, with “[Test]” before the subject. Choose a contact in Preview as to fill in merge tags.'),
            form, status);
        input.focus();
    }

    async #openInbox() {
        const url = this.getAttribute('inbox-url');
        const { document, context, brand } = this.#outboundDocument();
        const grid = h('div', { class: 'ome-inbox-grid' }, h('p', { class: 'ome-help' }, 'Rendering…'));

        this.#showDialog('Inbox previews', h('p', { class: 'ome-help' }, 'How each mail app shows this email, worked out on your server from what each app supports. Close to the real thing, not a screenshot.'), grid);

        try {
            const { data } = await this.#post(url, { ...document, ...(context ? { context } : {}), ...brand });

            clear(grid);
            for (const client of data) {
                const frame = h('iframe', { class: 'ome-inbox-frame', title: client.name, sandbox: '', scrolling: 'no', style: `width:${client.width}px`, srcdoc: client.html });

                grid.append(h('figure', { class: 'ome-inbox-card' },
                    h('figcaption', {}, h('strong', {}, client.name), h('span', { class: 'ome-count' }, client.engine)),
                    h('div', { class: 'ome-inbox-viewport' }, frame),
                    h('ul', { class: 'ome-inbox-notes' }, ...client.notes.map((note) => h('li', {}, note)))));
            }
        } catch (error) {
            clear(grid);
            grid.append(h('p', { class: 'ome-error' }, error.message));
        }
    }

    #openShortcuts() {
        const dialog = this.#refs.shortcuts;
        const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
        const rows = [
            [`${mod} Z`, 'Undo'], [`${mod} Shift Z`, 'Redo'],
            [`${mod} C`, 'Copy the selected block'], [`${mod} V`, 'Paste after the selected block'],
            [`${mod} D`, 'Duplicate the selected block'], ['Delete', 'Delete the selected block'],
            ['↑ ↓', 'Select the block above or below'], ['Alt ↑ ↓', 'Move the selected block'],
            ['Esc', 'Back to the email settings'], ['{{', 'In a text field: insert a merge tag'], ['?', 'This list'],
        ];

        clear(dialog);
        dialog.append(
            h('h2', { id: 'ome-shortcuts-title' }, 'Keyboard shortcuts'),
            h('dl', {}, ...rows.flatMap(([keys, what]) => [h('dt', {}, ...keys.split(' ').map((k) => h('kbd', {}, k))), h('dd', {}, what)])),
            h('button', { type: 'button', class: 'ome-button', onclick: () => dialog.close() }, 'Close'),
        );
        dialog.showModal?.();
    }

    #copySlot(id) {
        const slot = this.#slots.find((s) => s.id === id);

        if (!slot) {
            return;
        }

        const [copy] = toDocument([slot]).slots;

        delete copy.locked;
        this.#clipboard = copy;
        navigator.clipboard?.writeText(JSON.stringify({ format: 'ommicom-slot', slot: copy })).catch(() => {});
        this.#announce(`${this.#labelOf(slot)} copied.`);
    }

    async #pasteSlot() {
        let slot = this.#clipboard;

        if (!slot) {
            try {
                const parsed = JSON.parse(await navigator.clipboard.readText());

                slot = parsed?.format === 'ommicom-slot' ? parsed.slot : null;
            } catch {
                slot = null;
            }
        }

        if (!slot || !this.#schema.has(slot.type) && !this.#labels[slot.type]) {
            this.#announce('Nothing to paste: copy a block first.');

            return;
        }

        const [fresh] = fromDocument({ slots: [slot] });
        const at = this.#selectedId ? indexOfSlot(this.#slots, this.#selectedId) + 1 : this.#slots.length;
        const next = insertAt(this.#slots, at, fresh);

        this.#commit(next, { select: fresh.id, announce: `Pasted at position ${at + 1} of ${next.length}.` });
    }

    #selectStep(step) {
        const index = indexOfSlot(this.#slots, this.#selectedId);
        const next = this.#slots[Math.max(0, Math.min(this.#slots.length - 1, (index === -1 ? (step > 0 ? -1 : this.#slots.length) : index) + step))];

        if (next) {
            this.#select(next.id);
            this.#announce(`${this.#labelOf(next)}, block ${indexOfSlot(this.#slots, next.id) + 1} of ${this.#slots.length}.`);
        }
    }

    #renderEmailSettings(panel) {
        const counter = (value, ideal) => {
            const length = [...(value ?? '')].length;

            return { text: `${length} / ${ideal}`, state: length === 0 ? 'empty' : length > ideal ? 'long' : 'ok' };
        };
        const inbox = {
            subject: h('strong', { class: 'ome-inbox-subject' }),
            preview: h('span', { class: 'ome-inbox-preview' }),
        };
        const paint = () => {
            inbox.subject.textContent = this.#base.subject || 'Your subject line';
            inbox.preview.textContent = this.#base.preview_text || 'Preview text shows here, after the subject.';
        };
        const textField = (key, label, ideal, help, rows) => {
            const count = h('span', { class: 'ome-counter' });
            const setCount = (value) => {
                const { text, state } = counter(value, ideal);
                count.textContent = text;
                count.dataset.state = state;
            };
            const input = h(rows ? 'textarea' : 'input', {
                class: 'ome-input',
                ...(rows ? { rows } : { type: 'text' }),
                maxlength: 255,
                value: this.#base[key] ?? '',
                placeholder: help,
                oninput: (event) => {
                    this.#base = { ...this.#base, [key]: event.currentTarget.value };
                    setCount(event.currentTarget.value);
                    paint();
                    this.#sync(true);
                },
            });

            setCount(this.#base[key]);

            return h('label', { class: 'ome-document-field' }, h('span', { class: 'ome-field-row' }, label, count), input);
        };
        const tag = ([value, label]) => h('button', {
            type: 'button',
            class: 'ome-tag',
            title: `Copy ${value}`,
            onclick: async (event) => {
                const button = event.currentTarget;
                try {
                    await navigator.clipboard.writeText(value);
                    button.dataset.copied = 'true';
                    this.#announce(`${label} merge tag copied.`);
                    setTimeout(() => delete button.dataset.copied, 1200);
                } catch {
                    this.#announce(`Copy ${value} by hand.`);
                }
            },
        }, h('code', {}, value), h('span', {}, label));

        paint();
        panel.append(h('div', { class: 'ome-document-settings ome-email-settings' },
            h('h2', { class: 'ome-heading' }, 'Email'),
            textField('subject', 'Subject line', SUBJECT_IDEAL, 'What is this email about?'),
            textField('preview_text', 'Preview text', PREVIEW_IDEAL, 'The line inboxes show after the subject', 2),
            h('div', { class: 'ome-inbox', 'aria-label': 'Inbox preview' },
                h('span', { class: 'ome-inbox-avatar', 'aria-hidden': 'true' }, ((this.#base.from_name || 'O')[0] ?? 'O').toUpperCase()),
                h('span', { class: 'ome-inbox-body' },
                    h('span', { class: 'ome-inbox-from' }, this.#base.from_name || 'Your company', h('time', {}, 'now')),
                    inbox.subject,
                    inbox.preview)),
            h('details', { class: 'ome-tags' },
                h('summary', {}, 'Personalize with merge tags'),
                h('p', { class: 'ome-help' }, 'Type {{ in any text field to pick one, or click to copy. Add a fallback for contacts without a value: {{ contact.first_name | "there" }}.'),
                h('div', { class: 'ome-tag-list' }, ...suggestions({ contacts: this.#contacts, mergeTags: this.#mergeTags }, '', 14).map((entry) => tag([entry.tag, entry.detail || entry.label])))),
        ));
    }

    #renderDocumentSettings(panel) {
        const theme = this.#base.theme ?? {};
        const update = (patch) => {
            this.#base = { ...this.#base, ...patch };
            this.#sync(true);
            this.#scheduleRender(false);
        };
        const colorField = (key, label, fallback) => {
            const color = theme[key];
            const value = typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color) ? color : fallback;

            return h('label', { class: 'ome-document-field' }, label, h('input', {
                type: 'color',
                value,
                onchange: (event) => update({ theme: { ...this.#base.theme, [key]: event.currentTarget.value } }),
            }));
        };

        panel.append(h('div', { class: 'ome-document-settings' },
            h('h2', { class: 'ome-heading' }, 'General styles'),
            h('label', { class: 'ome-document-field' }, 'Template width (px)', h('input', {
                class: 'ome-input',
                type: 'number',
                min: 320,
                max: 800,
                value: theme.container_width ?? 600,
                onchange: (event) => {
                    const field = event.currentTarget;
                    const value = Number.isFinite(field.valueAsNumber) ? Math.min(800, Math.max(320, field.valueAsNumber)) : 600;
                    field.value = String(value);
                    update({ theme: { ...this.#base.theme, container_width: value } });
                },
            })),
            colorField('background_color', 'Template background', '#f8fafc'),
            colorField('content_background_color', 'Content background', '#ffffff'),
        ));
    }

    #renderPanel() {
        this.#aiSync?.();
        const { panel } = this.#refs;

        this.#closePicker();
        clear(panel);

        const slot = this.#slots.find((s) => s.id === this.#selectedId);

        if (!slot) {
            this.#renderEmailSettings(panel);
            this.#renderBrand(panel);

            if (this.hasAttribute('document-settings')) {
                this.#renderDocumentSettings(panel);
            }

            panel.append(h('p', { class: 'ome-help ome-panel-hint' }, 'Select a block in the email or in the Layers list to change it.'));

            return;
        }

        if (this.hasAttribute('document-settings')) {
            panel.append(h('button', {
                class: 'ome-button ome-general-button',
                type: 'button',
                onclick: () => this.#select(null, { focus: true }),
            }, '← Email settings'));
        }

        const slotSchema = this.#schema.get(slot.type);

        const strict = this.getAttribute('lock-mode') === 'strict';
        const lockButton = strict ? null : h('button', {
            type: 'button',
            class: `ome-lock-toggle${slot.locked ? ' is-locked' : ''}`,
            'aria-pressed': slot.locked ? 'true' : 'false',
            title: slot.locked ? 'Unlock so it can be edited, moved and deleted' : 'Lock so it cannot be edited, moved or deleted by accident',
            onclick: () => this.#commit(setLocked(this.#slots, slot.id, !slot.locked), { announce: slot.locked ? 'Block unlocked.' : 'Block locked.' }),
        }, slot.locked ? '🔒 Locked' : '🔓 Lock');

        panel.append(h('div', { class: 'ome-panel-head' }, h('h2', { class: 'ome-heading' }, this.#labelOf(slot)), lockButton));

        if (slot.locked) {
            panel.append(h('p', { class: 'ome-locked-note' }, strict
                ? 'This block is locked by the template. You can duplicate it, but not change, move or delete it.'
                : 'Locked: its content, position and rules are protected. Unlock it to make changes.'));
        }

        if (!slotSchema) {
            panel.append(h('p', { class: 'ome-help' }, 'This kind of block cannot be edited here yet. You can still move, duplicate and delete it, and its content is kept as it is.'));

            return;
        }

        const options = (field) => ({
            field,
            value: slot.data[field.key],
            path: [field.key],
            idPrefix: `ome-${slot.id}`,
            onChange: (path, value) => this.#changeField(slot.id, path, value),
            onItem: (action, path, index) => this.#itemAction(slot.id, action, path, index),
        });

        // A disabled fieldset turns off every control inside it: a locked block shows its content, read-only.
        const body = h('fieldset', { class: 'ome-fields', disabled: slot.locked === true });

        body.append(...slotSchema.fields.filter((f) => !f.advanced).map((f) => renderField(options(f))));

        const advanced = slotSchema.fields.filter((f) => f.advanced);

        if (advanced.length > 0) {
            body.append(h('details', { class: 'ome-advanced' }, h('summary', {}, 'Style options'), ...advanced.map((f) => renderField(options(f)))));
        }

        this.#renderRules(body, slot);
        panel.append(body);
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Dragging

    #suppressClick = false;

    /** Pressing a block in the preview selects it, and dragging it moves it. */
    #boxPointerDown(event, id) {
        if (event.button !== 0 && event.pointerType === 'mouse') {
            return;
        }

        const slot = this.#slots.find((s) => s.id === id);

        this.#startDrag(event, { kind: 'move', id, label: this.#labelOf(slot), selectOnClick: true, locked: slot?.locked === true });
    }

    #startDrag(event, payload) {
        if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') {
            return;
        }

        this.#endDrag(true);
        this.#drag = { ...payload, startX: event.clientX, startY: event.clientY, active: false, index: null, pointerId: event.pointerId, source: event.currentTarget };

        const move = (e) => this.#dragMove(e);
        const up = (e) => this.#dragUp(e);
        const cancel = () => this.#endDrag(true);
        const key = (e) => {
            if (e.key === 'Escape') {
                this.#endDrag(true);
            }
        };

        this.#drag.cleanup = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', cancel);
            window.removeEventListener('keydown', key);
        };

        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', cancel);
        window.addEventListener('keydown', key);
    }

    #dragMove(event) {
        const drag = this.#drag;

        if (!drag) {
            return;
        }

        if (!drag.active) {
            // A locked block can be clicked to select it, never dragged.
            if (drag.locked || Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD_PX) {
                return;
            }

            drag.active = true;
            drag.ghost = h('div', { class: 'ome-ghost', 'aria-hidden': 'true' }, drag.label);
            document.body.append(drag.ghost);
            this.classList.add('is-dragging');
        }

        event.preventDefault();
        drag.ghost.style.transform = `translate(${event.clientX + 14}px, ${event.clientY + 14}px)`;

        const overlay = this.#refs.overlay.getBoundingClientRect();
        const near = event.clientX > overlay.left - 40 && event.clientX < overlay.right + 40 && event.clientY > overlay.top - 40 && event.clientY < overlay.bottom + 40;

        if (!near) {
            drag.index = null;
            this.#refs.drop.hidden = true;

            return;
        }

        const rects = this.#rects.map((r) => ({ top: r.top, bottom: r.bottom }));

        drag.index = insertionIndex(rects, event.clientY - overlay.top);
        this.#refs.drop.hidden = false;
        this.#refs.drop.style.top = `${dropLineY(rects, drag.index)}px`;
        this.#autoScroll(event);
    }

    #autoScroll(event) {
        if (event.clientY < SCROLL_EDGE_PX) {
            window.scrollBy(0, -14);
        } else if (event.clientY > window.innerHeight - SCROLL_EDGE_PX) {
            window.scrollBy(0, 14);
        }
    }

    #dragUp() {
        const drag = this.#drag;

        if (!drag) {
            return;
        }

        const { active, index, kind } = drag;

        this.#endDrag(false);

        if (!active) {
            // A press without movement: a click on a block selects it. (A click on the palette adds, in its own handler.)
            if (drag.selectOnClick) {
                this.#select(drag.id);
            }

            return;
        }

        // The click that follows a drag must not trigger the source button's own action.
        this.#suppressClick = kind === 'new';
        setTimeout(() => {
            this.#suppressClick = false;
        }, 0);

        if (index === null) {
            return;
        }

        if (kind === 'new') {
            this.#insertNew(drag.type, index);
        } else {
            const next = moveTo(this.#slots, drag.id, index);

            if (next !== this.#slots) {
                this.#commit(next, { select: drag.id, announce: `${drag.label} moved to position ${indexOfSlot(next, drag.id) + 1} of ${next.length}.` });
            }
        }
    }

    #endDrag(cancelled) {
        const drag = this.#drag;

        if (!drag) {
            return;
        }

        drag.cleanup?.();
        drag.ghost?.remove();
        this.classList.remove('is-dragging');
        this.#refs.drop.hidden = true;
        this.#drag = null;

        if (cancelled && drag.active) {
            this.#announce('Move cancelled.');
        }
    }

    // ---------------------------------------------------------------------------------------------------------------
    // Keyboard, messages

    #handleKey(event) {
        const typing = event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable);
        const mod = event.metaKey || event.ctrlKey;

        if (mod && event.key.toLowerCase() === 'z') {
            event.preventDefault();
            event.shiftKey ? this.#redo() : this.#undo();

            return;
        }

        if (mod && event.key.toLowerCase() === 'y') {
            event.preventDefault();
            this.#redo();

            return;
        }

        if (typing) {
            return;
        }

        if (event.key === '?' && !mod) {
            event.preventDefault();
            this.#openShortcuts();

            return;
        }

        if (mod && event.key.toLowerCase() === 'v') {
            event.preventDefault();
            this.#pasteSlot();

            return;
        }

        if (this.#selectedId === null) {
            if (!event.altKey && !mod && (event.key === 'ArrowDown' || event.key === 'ArrowUp') && this.#slots.length > 0) {
                event.preventDefault();
                this.#selectStep(event.key === 'ArrowDown' ? 1 : -1);
            }

            return;
        }

        if (mod && event.key.toLowerCase() === 'c' && !this.#hasTextSelection()) {
            event.preventDefault();
            this.#copySlot(this.#selectedId);
        } else if (mod && event.key.toLowerCase() === 'd') {
            event.preventDefault();
            this.#duplicate(this.#selectedId);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            this.#select(null, { focus: true });
        } else if (!event.altKey && !mod && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            event.preventDefault();
            this.#selectStep(event.key === 'ArrowDown' ? 1 : -1);
        } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            event.preventDefault();
            this.#moveSlot(this.#selectedId, event.key === 'ArrowUp' ? -1 : 1);
        } else if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault();
            this.#remove(this.#selectedId);
        }
    }

    /** Text selected inside the editor: Ctrl/⌘+C then copies that text, not the block. */
    #hasTextSelection() {
        const selection = window.getSelection();

        return Boolean(selection && !selection.isCollapsed && selection.toString() !== '' && this.contains(selection.anchorNode));
    }

    #announce(message) {
        // Clearing first makes a repeated message be read again.
        this.#refs.live.textContent = '';
        setTimeout(() => {
            this.#refs.live.textContent = message;
        }, 30);
    }

    #setStatus(text) {
        this.#refs.status.textContent = text;
    }

    #showError(message) {
        this.#refs.error.hidden = !message;
        this.#refs.error.textContent = message ?? '';
    }
}

if (!customElements.get('ommicom-mail-editor')) {
    customElements.define('ommicom-mail-editor', OmmicomMailEditor);
}
