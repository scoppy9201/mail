<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import changelog from '../../CHANGELOG.md';
import { enhance, renderMarkdown, slug } from './markdown';
import { source } from './studio';

interface Release { version: string; id: string; date?: Date; iso?: string; month: string; html: string; kinds: string[]; prerelease: boolean }

const months = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });
const days = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' });

// "## [1.0.0] - 2026-12-09" starts a release; everything up to the next one is its notes.
// Link reference lines ("[1.0.0]: https://…") are dropped, and so is an empty Unreleased section.
const blocks = changelog.replace(/\r/g, '').replace(/^\[[^\]]+\]:\s.*$/gm, '').split(/^## /m).slice(1)
    .filter((block) => !/^\[?unreleased\]?\s*\n+\s*(nothing yet\.?)?\s*$/i.test(block.trim() + '\n'));
const releases: Release[] = blocks.map((block) => {
    const [head, ...rest] = block.split('\n');
    const match = head.match(/^\[?([^\]\s]+)\]?(?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/);
    const version = match?.[1] ?? head.trim();
    const date = match?.[2] ? new Date(`${match[2]}T00:00:00`) : undefined;
    const id = `v${slug(version)}`;
    // Links such as (#upgrade-notes) point at this release's own, prefixed headings.
    const body = rest.join('\n').replace(/^### /gm, '## ').replace(/\]\(#/g, `](#${id}-`);
    return {
        version,
        id,
        date,
        iso: match?.[2],
        month: date ? months.format(date) : 'Unreleased',
        html: renderMarkdown(body, { idPrefix: `${id}-` }).html,
        kinds: [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim()),
        prerelease: /-(alpha|beta|rc)/i.test(version) || version.toLowerCase() === 'unreleased',
    };
});

const latest = releases.find((r) => !r.prerelease)?.id;
const active = ref(releases[0]?.id ?? '');
const list = ref<HTMLElement>();
let observer: IntersectionObserver | undefined;
let unenhance: (() => void) | undefined;

onMounted(() => {
    document.title = 'Changelog · Ommicom Mail';
    observer = new IntersectionObserver((entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) active.value = hit.target.id;
    }, { rootMargin: '-100px 0px -70% 0px' });
    releases.forEach((r) => { const el = document.getElementById(r.id); if (el) observer!.observe(el); });
    if (list.value) unenhance = enhance(list.value);
});
onBeforeUnmount(() => { observer?.disconnect(); unenhance?.(); });

const kindClass = (kind: string) => `k-${slug(kind).split('-')[0]}`;
</script>

<template>
    <main class="cl site-container">
        <header class="cl-head">
            <h1>Changelog</h1>
            <p>Every release of <code>ommicom/mail</code>: what was added, changed and fixed. Follow along on <a :href="`${source}/releases`" target="_blank" rel="noopener">GitHub releases</a>.</p>
        </header>

        <div class="cl-grid">
            <nav class="cl-versions" aria-label="Versions">
                <p>Versions</p>
                <a v-for="r in releases" :key="r.id" :href="`#${r.id}`" :class="{ on: active === r.id }">
                    {{ r.version }}
                    <small v-if="r.iso">{{ r.iso }}</small>
                </a>
            </nav>

            <div ref="list" class="cl-list">
                <template v-for="(r, i) in releases" :key="r.id">
                    <h2 v-if="i === 0 || releases[i - 1].month !== r.month" class="cl-month">{{ r.month }}</h2>
                    <section :id="r.id" class="cl-release">
                        <div class="cl-meta">
                            <h3><a :href="`#${r.id}`">{{ r.version }}</a></h3>
                            <time v-if="r.date" :datetime="r.iso">{{ days.format(r.date) }}</time>
                            <span v-if="r.id === latest" class="cl-badge latest">Latest</span>
                            <span v-if="r.prerelease" class="cl-badge">Pre-release</span>
                        </div>
                        <ul v-if="r.kinds.length" class="cl-kinds">
                            <li v-for="k in r.kinds" :key="k" :class="kindClass(k)">{{ k }}</li>
                        </ul>
                        <div class="prose cl-body" v-html="r.html" />
                    </section>
                </template>
            </div>
        </div>
    </main>
</template>
