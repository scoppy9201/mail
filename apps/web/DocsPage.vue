<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { findPage, pages, sections } from './docs';
import { enhance, renderMarkdown } from './markdown';

const slugFromPath = () => window.location.pathname.replace(/^\/docs\/?/, '').replace(/\/$/, '') || 'introduction';

const slug = ref(slugFromPath());
const page = computed(() => findPage(slug.value));
const doc = computed(() => renderMarkdown(page.value.source));
const toc = computed(() => doc.value.headings.filter((h) => h.level === 2 || h.level === 3));
const index = computed(() => pages.indexOf(page.value));
const prev = computed(() => pages[index.value - 1]);
const next = computed(() => pages[index.value + 1]);

const query = ref('');
const results = computed(() => {
    const q = query.value.trim().toLowerCase();
    if (!q) return [];
    return pages
        .map((p) => ({ p, score: p.title.toLowerCase().includes(q) ? 2 : p.source.toLowerCase().includes(q) ? 1 : 0 }))
        .filter((r) => r.score)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
        .map((r) => r.p);
});

const menuOpen = ref(false);
const navOpen = ref(false);
const copied = ref(false);
const active = ref('');
const article = ref<HTMLElement>();
const searchBox = ref<HTMLInputElement>();

const markdown = computed(() => `# ${page.value.title}\n\n${page.value.description}\n\n${page.value.source}`);

async function copyPage() {
    await navigator.clipboard.writeText(markdown.value);
    copied.value = true;
    menuOpen.value = false;
    window.setTimeout(() => (copied.value = false), 1500);
}

function viewMarkdown() {
    const url = URL.createObjectURL(new Blob([markdown.value], { type: 'text/plain;charset=utf-8' }));
    window.open(url, '_blank', 'noopener');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    menuOpen.value = false;
}

function go(to: string, event?: MouseEvent) {
    if (event && (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0)) return;
    event?.preventDefault();
    const url = new URL(to, window.location.href);
    history.pushState({}, '', url.pathname + url.hash);
    slug.value = slugFromPath();
    query.value = '';
    navOpen.value = false;
    nextTick(() => {
        if (url.hash) document.getElementById(url.hash.slice(1))?.scrollIntoView();
        else window.scrollTo({ top: 0 });
    });
}

// Links inside the article that point to other docs pages stay in the app.
function onArticleClick(event: MouseEvent) {
    const link = (event.target as HTMLElement).closest('a');
    const href = link?.getAttribute('href');
    if (href?.startsWith('/docs')) go(href, event);
}

const onPop = () => { slug.value = slugFromPath(); };
const onKey = (event: KeyboardEvent) => {
    if ((event.key === 'k' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && document.activeElement === document.body)) {
        event.preventDefault();
        searchBox.value?.focus();
    }
    if (event.key === 'Escape') menuOpen.value = false;
};
const onDocClick = (event: MouseEvent) => {
    if (!(event.target as HTMLElement).closest('.copy-page')) menuOpen.value = false;
};

let observer: IntersectionObserver | undefined;
let unenhance: (() => void) | undefined;

function watchHeadings() {
    observer?.disconnect();
    active.value = toc.value[0]?.id ?? '';
    observer = new IntersectionObserver((entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) active.value = visible[0].target.id;
    }, { rootMargin: '-90px 0px -65% 0px' });
    toc.value.forEach((h) => { const el = document.getElementById(h.id); if (el) observer!.observe(el); });
}

watch(page, () => {
    document.title = `${page.value.title} · Ommicom Mail docs`;
    nextTick(watchHeadings);
}, { immediate: true });

onMounted(() => {
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    document.addEventListener('click', onDocClick);
    if (article.value) unenhance = enhance(article.value);
    if (window.location.hash) nextTick(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView());
    watchHeadings();
});

onBeforeUnmount(() => {
    window.removeEventListener('popstate', onPop);
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('click', onDocClick);
    observer?.disconnect();
    unenhance?.();
});
</script>

<template>
    <div class="dx site-container">
        <button class="dx-menu-toggle" type="button" :aria-expanded="navOpen" @click="navOpen = !navOpen">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
            {{ page.group }} <span aria-hidden="true">/</span> <strong>{{ page.title }}</strong>
        </button>

        <aside class="dx-side" :class="{ open: navOpen }" aria-label="Documentation">
            <label class="dx-search">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
                <input ref="searchBox" v-model="query" type="search" placeholder="Search docs" aria-label="Search docs">
                <kbd>Ctrl K</kbd>
            </label>

            <nav v-if="query" class="dx-results" aria-label="Search results">
                <a v-for="r in results" :key="r.slug" :href="`/docs/${r.slug}`" @click="go(`/docs/${r.slug}`, $event)">
                    <span>{{ r.title }}</span><small>{{ r.group }}</small>
                </a>
                <p v-if="!results.length" class="dx-empty">No pages match “{{ query }}”.</p>
            </nav>

            <nav v-else class="dx-nav">
                <a class="dx-top" href="/download">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
                    Download
                </a>
                <a class="dx-top" href="/changelog">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>
                    Changelog
                </a>
                <div v-for="s in sections" :key="s.group" class="dx-group">
                    <p>{{ s.group }}</p>
                    <a
                        v-for="p in s.pages"
                        :key="p.slug"
                        :href="`/docs/${p.slug}`"
                        :aria-current="p.slug === page.slug ? 'page' : undefined"
                        @click="go(`/docs/${p.slug}`, $event)"
                    >{{ p.title }}</a>
                </div>
            </nav>
        </aside>

        <main class="dx-main">
            <header class="dx-head">
                <p class="dx-kicker">{{ page.group }}</p>
                <div class="dx-title-row">
                    <h1>{{ page.title }}</h1>
                    <div class="copy-page">
                        <button type="button" class="copy-page-main" @click="copyPage">
                            <svg v-if="!copied" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2" /></svg>
                            <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
                            {{ copied ? 'Copied' : 'Copy page' }}
                        </button>
                        <button type="button" class="copy-page-more" :aria-expanded="menuOpen" aria-label="More page actions" @click="menuOpen = !menuOpen">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" :style="{ transform: menuOpen ? 'rotate(180deg)' : '' }"><path d="m6 9 6 6 6-6" /></svg>
                        </button>
                        <Transition name="pop">
                            <div v-if="menuOpen" class="copy-page-menu" role="menu">
                                <button type="button" role="menuitem" @click="copyPage">
                                    <span class="ico"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2" /></svg></span>
                                    <span><strong>Copy page</strong><small>Copy as Markdown for LLMs</small></span>
                                </button>
                                <button type="button" role="menuitem" @click="viewMarkdown">
                                    <span class="ico">M↓</span>
                                    <span><strong>View as Markdown ↗</strong><small>Open this page as plain text</small></span>
                                </button>
                                <a role="menuitem" :href="`https://github.com/scoppy9201/mail/blob/main/docs/guide/${page.slug}.md`" target="_blank" rel="noopener">
                                    <span class="ico"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg></span>
                                    <span><strong>Edit on GitHub ↗</strong><small>Suggest a change to this page</small></span>
                                </a>
                            </div>
                        </Transition>
                    </div>
                </div>
                <p class="dx-lead">{{ page.description }}</p>
            </header>

            <article ref="article" class="prose dx-prose" @click="onArticleClick" v-html="doc.html" />

            <nav class="dx-pager" aria-label="Previous and next page">
                <a v-if="prev" :href="`/docs/${prev.slug}`" @click="go(`/docs/${prev.slug}`, $event)">
                    <small>← Previous</small><span>{{ prev.title }}</span>
                </a>
                <span v-else />
                <a v-if="next" class="next" :href="`/docs/${next.slug}`" @click="go(`/docs/${next.slug}`, $event)">
                    <small>Next →</small><span>{{ next.title }}</span>
                </a>
            </nav>
        </main>

        <aside class="dx-toc" aria-label="On this page">
            <template v-if="toc.length">
                <p>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h10M4 18h13" /></svg>
                    On this page
                </p>
                <a
                    v-for="h in toc"
                    :key="h.id"
                    :href="`#${h.id}`"
                    :class="[`l${h.level}`, { on: active === h.id }]"
                >{{ h.text }}</a>
            </template>
        </aside>
    </div>
</template>
