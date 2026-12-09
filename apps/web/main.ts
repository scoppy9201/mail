import { createApp } from 'vue';
import Studio from './Studio.vue';
import '../../resources/js/editor/ommicom-mail-editor.js';
import './studio.css';

const saved = localStorage.getItem('ommicom-theme');
document.documentElement.dataset.theme = saved ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

const routes: Record<string, 'home' | 'editor' | 'docs' | 'changelog' | 'download'> = { '/editor': 'editor', '/docs': 'docs', '/changelog': 'changelog', '/download': 'download' };
const path = window.location.pathname.replace(/\/$/, '');
const page = path.startsWith('/docs') ? 'docs' : routes[path] ?? 'home';
const titles = { home: 'Ommicom Mail Builder', editor: 'Editor · Ommicom', docs: 'Docs · Ommicom Mail Builder', changelog: 'Changelog · Ommicom Mail Builder', download: 'Download · Ommicom Mail' };
document.title = titles[page];

const host = document.querySelector<HTMLElement>('#studio');
if (host) {
    host.classList.add(page === 'editor' ? 'studio-app' : 'studio-site');
    createApp(Studio, { page }).mount(host);
}
