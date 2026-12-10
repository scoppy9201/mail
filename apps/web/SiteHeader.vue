<script setup lang="ts">
import logo from './ommicom-logo.png';
import { onMounted, ref } from 'vue';
import { repo, source } from './studio';

defineProps<{ page: string }>();

// Star count from GitHub's public API, cached for an hour; the link works without it.
const stars = ref<number>();
onMounted(async () => {
    const key = `ommicom-stars:${repo}`;
    const cached = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (cached && Date.now() - cached.at < 3_600_000) {
        stars.value = cached.count;
        return;
    }
    try {
        const response = await fetch(`https://api.github.com/repos/${repo}`, { headers: { Accept: 'application/vnd.github+json' } });
        if (!response.ok) return;
        const { stargazers_count: count } = await response.json();
        stars.value = count;
        sessionStorage.setItem(key, JSON.stringify({ count, at: Date.now() }));
    } catch {
        // Offline or rate-limited: show the link without a count.
    }
});

const dark = ref(document.documentElement.dataset.theme === 'dark');
function toggleTheme() {
    dark.value = !dark.value;
    document.documentElement.dataset.theme = dark.value ? 'dark' : 'light';
    localStorage.setItem('ommicom-theme', dark.value ? 'dark' : 'light');
}
</script>

<template>
    <header class="site-header">
        <div class="site-container site-header-inner">
            <a class="site-brand" href="/" aria-label="Ommicom home">
                <img :src="logo" alt="Ommicom" class="site-logo">
                <span class="site-brand-tag" aria-hidden="true"></span><span class="site-brand-product">Mail</span>
            </a>
            <nav class="site-nav" aria-label="Main navigation">
                <a href="/docs" :aria-current="page === 'docs' ? 'page' : undefined">Docs</a>
                <a href="/changelog" :aria-current="page === 'changelog' ? 'page' : undefined">Changelog</a>
                <a href="/download" :aria-current="page === 'download' ? 'page' : undefined">Download</a>
                <a :href="source" class="site-nav-github" target="_blank" rel="noopener" :aria-label="`${repo} on GitHub${stars !== undefined ? `, ${stars} stars` : ''}`">
                    <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
                    <span>{{ repo }}</span>
                    <span v-if="stars !== undefined" class="site-nav-stars">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>{{ stars }}
                    </span>
                </a>
                <a href="/editor" class="site-btn site-btn-primary site-nav-cta">Open editor</a>
                <button class="site-theme" type="button" :aria-label="dark ? 'Switch to light theme' : 'Switch to dark theme'" @click="toggleTheme">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>
                </button>
            </nav>
        </div>
    </header>
</template>
