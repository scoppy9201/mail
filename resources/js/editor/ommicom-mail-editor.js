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
import { AI_PROVIDERS, cleanDocument, copyPrompt, extractJson, generate, systemPrompt, userPrompt } from './ai.js';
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
const MERGE_TAGS = [
    ['{{contact.first_name}}', 'First name'],
    ['{{contact.first_name | default: "there"}}', 'First name, with fallback'],
    ['{{contact.email}}', 'Email address'],
    ['{{company.name}}', 'Your company'],
    ['{{unsubscribe_url}}', 'Unsubscribe link'],
    ['{{web_view_url}}', 'View in browser link'],
];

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

function fetchAdapter(element) {

    return {
        async loadSchema() {
            const response = await fetch(element.getAttribute('schema-url'), { headers: headers(), credentials: 'same-origin' });

            if (!response.ok) {
                throw new Error(`The schema could not be loaded (${response.status}).`);
            }

            return response.json();
        },
        async preview(documentData, { signal } = {}) {
            const response = await fetch(element.getAttribute('preview-url'), { method: 'POST', headers: headers(), credentials: 'same-origin', body: JSON.stringify(documentData), signal });

            if (!response.ok) {
                throw new Error(`The preview could not be rendered (${response.status}).`);
            }

            return (await response.json()).html;
        },
    };
}

export class OmmicomMailEditor extends HTMLElement {
    #adapter = null;
    #templateStore = null;
    #saved = [];
    #templateQuery = '';
    #templateCategory = '';
    #aiAbort = null;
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
        if (this.contains(event.target)) {
            this.#active = true;
        }
    };
    #onResize = () => this.#syncOverlay();
    #docObserver = null;

    static get observedAttributes() {
        return ['value'];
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
                h('div', { class: 'ome-segmented', role: 'group', 'aria-label': 'Preview size' }, refs.desktop, refs.mobile),
                h('div', { class: 'ome-bar-end' }, refs.status, refs.count),
            ),
            h(
                'div',
                { class: 'ome-body' },
                h('aside', { class: 'ome-left', 'aria-label': 'Blocks, templates and layers' }, refs.tabs, refs.blocksPane, refs.templatesPane, refs.aiPane, refs.structurePane),
                h('main', { class: 'ome-canvas' }, refs.error, refs.empty, refs.stage),
                h('aside', { class: 'ome-right', 'aria-label': 'Block settings' }, refs.panel),
            ),
            refs.live,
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
        this.#built = true;

        if (this.hasAttribute('name')) {
            refs.input = h('input', { type: 'hidden', name: this.getAttribute('name') });
            this.append(refs.input);
        }

        refs.iframe.addEventListener('load', () => {
            // The preview's own size changes when the width changes (mobile), the fonts load, or text wraps: follow it.
            this.#docObserver?.disconnect();

            const root = refs.iframe.contentDocument?.documentElement;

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
        this.#loadSaved();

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

        const documentData = toDocument(this.#slots, this.#base);
        const key = JSON.stringify(documentData);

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

        clear(toolbar);
        toolbar.append(
            h('button', { type: 'button', class: 'ome-handle', 'aria-label': `Drag ${label} to move it. Or use the move buttons.`, title: 'Drag to move', onpointerdown: (event) => this.#startDrag(event, { kind: 'move', id, label }) }, '⠿'),
            h('span', { class: 'ome-slot-name' }, label),
            h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Move ${label} up`, title: 'Move up', disabled: index === 0, onclick: () => this.#moveSlot(id, -1) }, '↑'),
            h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Move ${label} down`, title: 'Move down', disabled: index === this.#slots.length - 1, onclick: () => this.#moveSlot(id, 1) }, '↓'),
            h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Duplicate ${label}`, title: 'Duplicate', onclick: () => this.#duplicate(id) }, '⧉'),
            h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Delete ${label}`, title: 'Delete', onclick: () => this.#remove(id) }, '✕'),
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

    #moveSlot(id, step) {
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
        this.#commit(setField(this.#slots, id, path, value), { key: `${id}:${path.join('.')}` });
    }

    #itemAction(id, action, path, index) {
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

        this.#templateStore ??= this.#adapter?.templates ?? (url ? restStore(url, headers) : localStore(this.getAttribute('templates-key') ?? undefined));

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

    #renderAi() {
        const pane = this.#refs.aiPane;
        const settings = this.#aiSettings();
        const schemas = () => [...this.#schema.values()];
        const status = h('p', { class: 'ome-help ome-ai-status', role: 'status' });
        const say = (text, tone = '') => { status.textContent = text; status.dataset.tone = tone; };

        const request = h('textarea', { class: 'ome-input ome-ai-request', rows: '4', 'aria-label': 'What should the email say?', placeholder: 'e.g. Black Friday sale for a coffee shop: 30% off beans, ends Sunday, friendly tone' });
        const editCurrent = h('input', { type: 'checkbox', checked: this.#slots.length > 0 });
        const current = () => (editCurrent.checked ? this.value : null);
        const applyText = (text) => {
            const { document, dropped } = cleanDocument(extractJson(text), new Set(this.#schema.keys()));

            this.#applyTemplate({ name: 'AI', document });
            say(`Applied ${document.slots.length} blocks${dropped.length ? `; skipped unknown: ${dropped.join(', ')}` : ''}. Undo brings the previous email back.`, 'ok');
        };

        // 1. Free: copy the prompt into any chat app and paste the answer back.
        const answer = h('textarea', { class: 'ome-input', rows: '3', 'aria-label': 'Paste the AI answer', placeholder: 'Paste the JSON the AI answered here' });
        const copyButton = h('button', {
            type: 'button',
            class: 'ome-template-btn',
            onclick: async () => {
                if (!request.value.trim()) { say('Describe the email first.', 'error'); request.focus(); return; }
                const text = copyPrompt(schemas(), request.value.trim(), current());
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
                if (!request.value.trim()) { say('Describe the email first.', 'error'); request.focus(); return; }
                const choice = { provider: provider.value, model: model.value.trim(), baseUrl: baseUrl.value.trim(), apiKey: apiKey.value.trim(), remember: remember.checked };
                this.#saveAiSettings(choice);
                this.#aiAbort?.abort();
                this.#aiAbort = new AbortController();
                generateButton.disabled = true;
                say('Writing…');
                try {
                    applyText(await generate({ ...choice, signal: this.#aiAbort.signal }, systemPrompt(schemas()), userPrompt(request.value.trim(), current())));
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

        pane.append(
            h('p', { class: 'ome-help ome-pane-intro' }, 'Describe the email. The AI builds it from the same blocks as the editor; Undo always brings yours back.'),
            request,
            h('label', { class: 'ome-ai-check' }, editCurrent, ' Change the current email instead of starting over'),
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
    }

    #applyTemplate(template) {
        const { slots, ...base } = template.document;
        const filled = slots.map((slot) => {
            const slotSchema = this.#schema.get(slot.type);

            return { ...slot, data: { ...(slotSchema ? defaultsFor(slotSchema) : {}), ...slot.data } };
        });

        this.#base = { ...this.#base, ...base };
        this.#commit(fromDocument({ slots: filled }), { select: null, announce: `${template.name} template applied with ${slots.length} blocks. Undo to go back.` });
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
                        h('span', { class: 'ome-structure-label' }, label),
                        summary ? h('span', { class: 'ome-structure-summary' }, summary) : null,
                    ),
                    h(
                        'span',
                        { class: 'ome-structure-actions' },
                        h('button', { type: 'button', 'data-action': 'up', class: 'ome-icon-button', 'aria-label': `Move ${label} up`, disabled: index === 0, onclick: () => this.#moveSlot(slot.id, -1) }, '↑'),
                        h('button', { type: 'button', 'data-action': 'down', class: 'ome-icon-button', 'aria-label': `Move ${label} down`, disabled: index === this.#slots.length - 1, onclick: () => this.#moveSlot(slot.id, 1) }, '↓'),
                        h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Duplicate ${label}`, onclick: () => this.#duplicate(slot.id) }, '⧉'),
                        h('button', { type: 'button', class: 'ome-icon-button', 'aria-label': `Delete ${label}`, onclick: () => this.#remove(slot.id) }, '✕'),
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
                h('p', { class: 'ome-help' }, 'Click to copy, then paste into any text field.'),
                h('div', { class: 'ome-tag-list' }, ...MERGE_TAGS.map(tag))),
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
        const { panel } = this.#refs;

        clear(panel);

        const slot = this.#slots.find((s) => s.id === this.#selectedId);

        if (!slot) {
            this.#renderEmailSettings(panel);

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

        panel.append(h('h2', { class: 'ome-heading' }, this.#labelOf(slot)));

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

        panel.append(...slotSchema.fields.filter((f) => !f.advanced).map((f) => renderField(options(f))));

        const advanced = slotSchema.fields.filter((f) => f.advanced);

        if (advanced.length > 0) {
            panel.append(h('details', { class: 'ome-advanced' }, h('summary', {}, 'Style options'), ...advanced.map((f) => renderField(options(f)))));
        }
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

        this.#startDrag(event, { kind: 'move', id, label: this.#labelOf(slot), selectOnClick: true });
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
            if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD_PX) {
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

        if (typing || this.#selectedId === null) {
            return;
        }

        if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            event.preventDefault();
            this.#moveSlot(this.#selectedId, event.key === 'ArrowUp' ? -1 : 1);
        } else if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault();
            this.#remove(this.#selectedId);
        }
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
