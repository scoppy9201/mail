<script setup lang="ts">
import { computed, ref } from 'vue';
import { source } from './studio';

type Os = 'macos' | 'windows' | 'linux';
type Distro = 'debian' | 'fedora' | 'arch';

const guess = (): Os => /Mac/i.test(navigator.userAgent) ? 'macos' : /Linux|X11/i.test(navigator.userAgent) ? 'linux' : 'windows';
const os = ref<Os>(guess());
const distro = ref<Distro>('debian');
const more = ref(false);
const copied = ref('');

const version = '1.0.0';
const release = `${source}/releases/latest/download`;

const distros: Record<Distro, { label: string; php: string; note: string }> = {
    debian: { label: 'Debian and Ubuntu', php: 'sudo apt install php-cli php-xml php-mbstring php-curl', note: 'Ubuntu 24.04 or Debian 13 and later ship PHP 8.3+.' },
    fedora: { label: 'Fedora', php: 'sudo dnf install php-cli php-xml php-mbstring', note: 'Fedora 40 and later ship PHP 8.3+.' },
    arch: { label: 'Arch', php: 'sudo pacman -S php', note: 'Arch always ships the latest PHP.' },
};

const platforms = computed(() => ({
    macos: {
        label: 'macOS',
        button: 'Download for Mac',
        file: 'ommicom-mail.zip',
        note: `Ommicom Mail ${version} for macOS 12 or later, Apple silicon and Intel.`,
        steps: ['brew install php', 'unzip ommicom-mail.zip && cd ommicom-mail', './bin/ommicom'],
    },
    windows: {
        label: 'Windows',
        button: 'Download for Windows',
        file: 'ommicom-mail.zip',
        note: `Ommicom Mail ${version} for Windows 10 and 11, x64 and Arm. Already have Laragon or XAMPP? Skip the first line.`,
        steps: ['scoop install php', 'Expand-Archive ommicom-mail.zip .; cd ommicom-mail', '.\\bin\\ommicom.cmd'],
    },
    linux: {
        label: 'Linux',
        button: 'Download for Linux',
        file: 'ommicom-mail.tar.gz',
        note: `Ommicom Mail ${version} for any 64-bit distribution. ${distros[distro.value].note}`,
        steps: [distros[distro.value].php, `curl -fsSL ${release}/ommicom-mail.tar.gz | tar xz`, './ommicom-mail/bin/ommicom'],
    },
}));
const current = computed(() => platforms.value[os.value]);

async function copy(text: string, key: string) {
    await navigator.clipboard.writeText(text);
    copied.value = key;
    window.setTimeout(() => { if (copied.value === key) copied.value = ''; }, 1400);
}
</script>

<template>
    <main class="dl site-container">
        <h1>Download Ommicom Mail</h1>
        <p class="dl-lead">The editor, the compiler and the REST API in one small bundle. It runs as a single PHP process on your own machine.</p>

        <ul class="dl-facts" aria-label="Footprint">
            <li><strong>1</strong><span>process</span></li>
            <li><strong>≈30 MB</strong><span>RAM while running</span></li>
            <li><strong>0</strong><span>Node or database</span></li>
            <li><strong>MIT</strong><span>open source</span></li>
        </ul>

        <div class="dl-tabs" role="tablist" aria-label="Operating system">
            <button v-for="(p, key) in platforms" :key="key" type="button" role="tab" :aria-selected="os === key" @click="os = key">{{ p.label }}</button>
        </div>

        <section class="dl-panel" role="tabpanel">
            <a class="site-btn site-btn-primary dl-btn" :href="`${release}/${current.file}`">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" /></svg>
                {{ current.button }}
            </a>
            <p class="dl-note">
                {{ current.note }}
                <a href="/changelog">Release notes</a>
            </p>

            <h2>Start it</h2>
            <div v-if="os === 'linux'" class="dl-distros" role="tablist" aria-label="Distribution">
                <button v-for="(d, key) in distros" :key="key" type="button" role="tab" :aria-selected="distro === key" @click="distro = key">{{ d.label }}</button>
            </div>
            <div class="dl-term">
                <ol>
                    <li v-for="(line, i) in current.steps" :key="line">
                        <span class="dl-prompt" aria-hidden="true">{{ os === 'windows' ? '>' : '$' }}</span>
                        <code>{{ line }}</code>
                        <span class="dl-step">{{ i === 0 ? 'install PHP' : i === 1 ? 'unpack' : 'run' }}</span>
                    </li>
                </ol>
                <button type="button" class="dl-copy" @click="copy(current.steps.join('\n'), 'steps')">{{ copied === 'steps' ? 'Copied' : 'Copy' }}</button>
            </div>
            <p class="dl-after">Then open <code>http://127.0.0.1:8000</code>. The editor is at <code>/editor</code> and the API at <code>/api/v1</code>. Press <kbd>Ctrl</kbd> + <kbd>C</kbd> to stop it.</p>

            <div class="dl-more" :class="{ open: more }">
                <button type="button" class="dl-more-head" :aria-expanded="more" @click="more = !more">
                    More options
                    <span class="dl-more-icon" aria-hidden="true" />
                </button>
                <div v-show="more" class="dl-more-body">
                    <h3>Already on Laravel?</h3>
                    <p>Skip the bundle and add the package to your app. Nothing else runs.</p>
                    <div class="dl-term dl-term-sm">
                        <ol><li><span class="dl-prompt" aria-hidden="true">$</span><code>composer require ommicom/mail</code></li></ol>
                        <button type="button" class="dl-copy" @click="copy('composer require ommicom/mail', 'composer')">{{ copied === 'composer' ? 'Copied' : 'Copy' }}</button>
                    </div>

                    <h3>Another port, or on a server</h3>
                    <p>Set <code>PORT</code> and <code>HOST</code>. On a server, also set <code>OMMICOM_API_KEY</code> in <code>apps/api/.env</code>, or put it behind Nginx with PHP-FPM; see <a href="/docs/self-hosting">Self-hosting</a>.</p>
                    <div class="dl-term dl-term-sm">
                        <ol><li><span class="dl-prompt" aria-hidden="true">$</span><code>PORT=9000 HOST=0.0.0.0 ./bin/ommicom</code></li></ol>
                        <button type="button" class="dl-copy" @click="copy('PORT=9000 HOST=0.0.0.0 ./bin/ommicom', 'port')">{{ copied === 'port' ? 'Copied' : 'Copy' }}</button>
                    </div>

                    <h3>From source</h3>
                    <div class="dl-term dl-term-sm">
                        <ol><li><span class="dl-prompt" aria-hidden="true">$</span><code>git clone {{ source }}.git && cd mail && composer install</code></li></ol>
                        <button type="button" class="dl-copy" @click="copy(`git clone ${source}.git && cd mail && composer install`, 'git')">{{ copied === 'git' ? 'Copied' : 'Copy' }}</button>
                    </div>

                    <p class="dl-links">
                        <a :href="`${release}/ommicom-mail.zip`">.zip</a>
                        <a :href="`${release}/ommicom-mail.tar.gz`">.tar.gz</a>
                        <a :href="`${release}/SHA256SUMS`">SHA256SUMS</a>
                        <a :href="`${source}/releases`">All releases</a>
                    </p>
                </div>
            </div>
        </section>
    </main>
</template>
