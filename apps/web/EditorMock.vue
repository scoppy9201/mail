<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';

// A self-playing miniature of the editor for the hero. Pure UI, no backend.
type Block = { id: number; type: 'header' | 'hero' | 'text' | 'button' | 'features'; fresh?: boolean };

const tiles = [
    { type: 'header', label: 'Header', icon: '◎' },
    { type: 'hero', label: 'Hero', icon: '✦' },
    { type: 'text', label: 'Text', icon: '¶' },
    { type: 'button', label: 'Button', icon: '◉' },
    { type: 'features', label: 'Features', icon: '✓' },
    { type: 'image', label: 'Image', icon: '▣' },
] as const;

const root = ref<HTMLElement>();
const state = reactive({
    blocks: [] as Block[],
    selected: 0,
    title: '',
    device: 'desktop' as 'desktop' | 'mobile',
    tab: 'blocks' as 'blocks' | 'structure',
    cursor: { x: 70, y: 90, down: false, visible: false },
    ghost: null as null | { label: string; icon: string },
    pressed: '' as string,
    score: 0,
});

const fullTitle = 'Meet the new editor';
let alive = true;
let timer = 0;
const wait = (ms: number) => new Promise<void>((resolve) => { timer = window.setTimeout(resolve, ms); });

function point(selector: string): { x: number; y: number } {
    const box = root.value?.getBoundingClientRect();
    const el = root.value?.querySelector(selector)?.getBoundingClientRect();
    if (!box || !el) return state.cursor;
    return { x: el.left - box.left + el.width / 2, y: el.top - box.top + el.height / 2 };
}

async function moveTo(selector: string, ms = 700) {
    const p = point(selector);
    state.cursor.x = p.x;
    state.cursor.y = p.y;
    await wait(ms);
}

async function click(selector: string, key = '') {
    await moveTo(selector);
    state.cursor.down = true;
    state.pressed = key;
    await wait(160);
    state.cursor.down = false;
    state.pressed = '';
}

let nextId = 1;
const block = (type: Block['type'], fresh = false): Block => ({ id: nextId++, type, fresh });

async function play() {
    while (alive) {
        // Reset
        state.blocks = [block('header'), block('hero'), block('text')];
        state.selected = 0;
        state.title = 'Your headline';
        state.device = 'desktop';
        state.tab = 'blocks';
        state.score = 0;
        state.cursor.visible = true;
        await nextTick();
        await wait(900);

        // 1. Drag "Features" into the email
        await moveTo('[data-tile="features"]');
        state.cursor.down = true;
        state.ghost = { label: 'Features', icon: '✓' };
        await wait(200);
        await moveTo('[data-slot="text"]', 900);
        state.cursor.down = false;
        state.ghost = null;
        state.blocks.splice(3, 0, block('features', true));
        await wait(700);

        // 2. Drag "Button" under the hero
        await moveTo('[data-tile="button"]');
        state.cursor.down = true;
        state.ghost = { label: 'Button', icon: '◉' };
        await wait(200);
        await moveTo('[data-slot="hero"]', 900);
        state.cursor.down = false;
        state.ghost = null;
        state.blocks.splice(2, 0, block('button', true));
        await wait(700);

        // 3. Select the hero and type a headline
        await click('[data-slot="hero"]');
        state.selected = state.blocks.find((b) => b.type === 'hero')!.id;
        await wait(300);
        await click('[data-field="title"]');
        state.title = '';
        for (const ch of fullTitle) {
            if (!alive) return;
            state.title += ch;
            await wait(55);
        }
        await wait(700);

        // 4. Preview on mobile
        await click('[data-device="mobile"]', 'mobile');
        state.device = 'mobile';
        await wait(1600);
        await click('[data-device="desktop"]', 'desktop');
        state.device = 'desktop';
        await wait(500);

        // 5. Pre-send check
        await click('[data-check]', 'check');
        for (let s = 0; s <= 96; s += 4) {
            state.score = s;
            await wait(22);
        }
        await wait(2200);
        state.cursor.visible = false;
        await wait(600);
    }
}

onMounted(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        state.blocks = [block('header'), block('hero'), block('button'), block('text'), block('features')];
        state.title = fullTitle;
        return;
    }
    play();
});
onBeforeUnmount(() => {
    alive = false;
    clearTimeout(timer);
});
</script>

<template>
    <div ref="root" class="mock" aria-label="Animated preview of the Ommicom editor" role="img">
        <div class="mock-bar">
            <span class="mock-chip mute">Undo</span>
            <span class="mock-chip mute">Redo</span>
            <span class="mock-sep"></span>
            <span class="mock-chip" data-device="desktop" :class="{ on: state.device === 'desktop', press: state.pressed === 'desktop' }">Desktop</span>
            <span class="mock-chip" data-device="mobile" :class="{ on: state.device === 'mobile', press: state.pressed === 'mobile' }">Mobile</span>
            <span class="mock-check" data-check :class="{ press: state.pressed === 'check', done: state.score > 0 }">
                {{ state.score ? `Score ${state.score}/100` : 'Pre-send check' }}
            </span>
        </div>

        <div class="mock-body">
            <aside class="mock-left">
                <div class="mock-tabs"><span class="on">Blocks</span><span>Structure</span></div>
                <div class="mock-search">Search blocks</div>
                <p class="mock-group">Content</p>
                <div class="mock-tiles">
                    <div v-for="t in tiles" :key="t.type" class="mock-tile" :data-tile="t.type">
                        <span class="mock-icon">{{ t.icon }}</span>{{ t.label }}
                    </div>
                </div>
            </aside>

            <div class="mock-canvas">
                <div class="mock-email" :class="{ mobile: state.device === 'mobile' }">
                    <TransitionGroup name="slot">
                        <div
                            v-for="b in state.blocks"
                            :key="b.id"
                            class="mock-slot"
                            :class="[`s-${b.type}`, { sel: state.selected === b.id, fresh: b.fresh }]"
                            :data-slot="b.type"
                        >
                            <template v-if="b.type === 'header'">
                                <strong>Ommicom</strong><small>Product updates</small>
                            </template>
                            <template v-else-if="b.type === 'hero'">
                                <h4>{{ state.title }}<span v-if="state.selected === b.id" class="caret"></span></h4>
                                <p>Drag blocks, edit them, send.</p>
                            </template>
                            <template v-else-if="b.type === 'button'">
                                <span class="mock-btn">Read more</span>
                            </template>
                            <template v-else-if="b.type === 'text'">
                                <i></i><i></i><i class="short"></i>
                            </template>
                            <template v-else-if="b.type === 'features'">
                                <div><b>⚡</b><span><strong>Fast</strong><i></i></span></div>
                                <div><b>🔒</b><span><strong>Safe</strong><i></i></span></div>
                            </template>
                        </div>
                    </TransitionGroup>
                </div>
            </div>

            <aside class="mock-right">
                <p class="mock-h">Block settings</p>
                <template v-if="state.selected">
                    <label>Title</label>
                    <div class="mock-input" data-field="title" :class="{ focus: state.selected }">{{ state.title }}</div>
                    <label>Subtitle</label>
                    <div class="mock-input">Drag blocks, edit them, send.</div>
                    <label>Background</label>
                    <div class="mock-swatches"><i class="on"></i><i></i><i></i><i></i></div>
                </template>
                <p v-else class="mock-hint">Select a block in the email to change it.</p>
            </aside>
        </div>

        <div v-if="state.ghost" class="mock-ghost" :style="{ transform: `translate(${state.cursor.x + 10}px, ${state.cursor.y + 8}px)` }">
            <span class="mock-icon">{{ state.ghost.icon }}</span>{{ state.ghost.label }}
        </div>
        <svg
            v-show="state.cursor.visible"
            class="mock-cursor"
            :class="{ down: state.cursor.down }"
            :style="{ transform: `translate(${state.cursor.x}px, ${state.cursor.y}px)` }"
            width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"
        ><path d="M4 2l15 9-6.5 1.5L16 20l-3 1.5-3.5-7.5L4 18z" fill="#0d0f0c" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>
    </div>
</template>
