<script setup lang="ts">
import shot from './editor-shot.png';
import { computed, onMounted, ref } from 'vue';
import StudioActions from './StudioActions.vue';
import EditorMock from './EditorMock.vue';
import { demoDocument, source, useStudio } from './studio';
import { highlight, snippets } from './snippets';

const { editor, pending, report, feedback, sessionReady, sessionStatus, runAction } = useStudio();

type Os = 'macos' | 'windows' | 'linux';
const guess = (): Os => /Mac/i.test(navigator.platform) ? 'macos' : /Linux/i.test(navigator.platform) ? 'linux' : 'windows';
const os = ref<Os>(guess());
const preview = ref<string>('editor');
const activeSnippet = computed(() => snippets.find((x) => x.id === preview.value));
const copied = ref('');

const release = `${source}/releases/latest/download`;
const platforms: Record<Os, { label: string; note: string; file: string; steps: string[] }> = {
    macos: {
        label: 'macOS',
        note: 'PHP included: unpack and run. One process, about 20 MB of RAM, works offline.',
        file: 'ommicom-mail-macos-arm64.tar.gz',
        steps: [`curl -fsSL ${release}/ommicom-mail-macos-arm64.tar.gz | tar xz`, './ommicom-mail/bin/ommicom'],
    },
    windows: {
        label: 'Windows',
        note: 'PHP included: unzip and double-click bin\\ommicom.cmd. About 20 MB of RAM, works offline.',
        file: 'ommicom-mail-windows-x64.zip',
        steps: ['Expand-Archive ommicom-mail-windows-x64.zip .', '.\\ommicom-mail\\bin\\ommicom.cmd'],
    },
    linux: {
        label: 'Linux',
        note: 'PHP included: unpack and run. One process, about 20 MB of RAM, works offline.',
        file: 'ommicom-mail-linux-x86_64.tar.gz',
        steps: [`curl -fsSL ${release}/ommicom-mail-linux-x86_64.tar.gz | tar xz`, './ommicom-mail/bin/ommicom'],
    },
};
const current = computed(() => platforms[os.value]);

// "Get started" stacks — mirrors the language tabs in the hero.
type Stack = 'self' | 'laravel' | 'node' | 'dotnet' | 'react';
const stack = ref<Stack>('self');
const stacks: { id: Stack; label: string; sub: string; badge: string; note?: string; steps?: string[]; done: string }[] = [
    { id: 'self', label: 'Self-host', sub: 'One bundle: editor, compiler and API', badge: '▣', done: 'Ommicom Mail is running at http://127.0.0.1:8000' },
    {
        id: 'laravel', label: 'Laravel', sub: 'Native PHP package, no server needed', badge: 'L',
        note: 'Laravel 12 or 13 on PHP 8.3+. Publishing is optional.',
        steps: ['composer require ommicom/mail', 'php artisan vendor:publish --tag=mail-builder-config'],
        done: 'Package installed. Build your first email with MailBuilder::document()',
    },
    {
        id: 'node', label: 'Node.js', sub: 'Typed client for the Ommicom server', badge: 'N',
        note: 'Node.js 18+, Bun or Deno. Talks to a running Ommicom server.',
        steps: ['npm install @ommicom/mail', 'node send-welcome.mjs'],
        done: 'Email rendered — HTML and plain text ready to send',
    },
    {
        id: 'dotnet', label: '.NET', sub: 'Client for ASP.NET Core and C#', badge: '#',
        note: '.NET 8 or later. Talks to a running Ommicom server.',
        steps: ['dotnet add package Ommicom.Mail', 'dotnet run'],
        done: 'Email rendered — HTML ready to send with MailKit or SMTP',
    },
    {
        id: 'react', label: 'React', sub: 'Hooks and a live <EmailPreview />', badge: '⚛',
        note: 'React 18 or 19. Wrap your app in <OmmicomProvider>.',
        steps: ['npm install @ommicom/mail-react', 'npm run dev'],
        done: '<EmailPreview /> renders your email in a sandboxed iframe',
    },
];
const activeStack = computed(() => stacks.find((x) => x.id === stack.value)!);
const lines = computed(() => activeStack.value.steps ?? current.value.steps);
const lineNote = computed(() => activeStack.value.note ?? current.value.note);
const runKey = computed(() => `${stack.value}-${os.value}`);
const downloadUrl = computed(() => `${release}/${current.value.file}`);

const icon = (d: string) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const securityChecks = [
    { title: 'HTML sanitizer', text: 'Allowlist-based, strips scripts and unsafe tags', icon: icon('<path d="M4 7h16M4 12h10M4 17h7"/><path d="m16 15 4 4m0-4-4 4"/>') },
    { title: 'URL & colour checks', text: 'Only safe link schemes and valid colours', icon: icon('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>') },
    { title: 'Size limits', text: 'Caps per field and per email to stop abuse', icon: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>') },
    { title: 'Merge-tag checks', text: 'Rejects broken or nested conditional blocks', icon: icon('<path d="M8 4H6a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h2M16 4h2a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-2"/>') },
];

// Fade tiles in as they scroll into view.
onMounted(() => {
    const tiles = document.querySelectorAll<HTMLElement>('.tile');
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }, { threshold: .15 });
    tiles.forEach((t, i) => { t.style.setProperty('--delay', `${(i % 3) * 90}ms`); t.classList.add('reveal'); io.observe(t); });
});

async function copy(text: string) {
    await navigator.clipboard?.writeText(text);
    copied.value = text;
    window.setTimeout(() => (copied.value = ''), 1500);
}


</script>

<template>
    <main>
        <!-- Hero -->
        <section class="site-container hero">
            <div class="hero-copy">
                <p class="eyebrow"><span class="eyebrow-dot"></span>Open source · MIT</p>
                <h1>Ommicom <span>Mail Builder</span></h1>
                <p class="hero-lead">Design responsive, Outlook-safe emails from drag-and-drop blocks — then self-host it on your own machine.</p>

                <div id="download" class="os-tabs" role="tablist" aria-label="Choose your platform">
                    <button v-for="(p, key) in platforms" :key="key" role="tab" type="button" :aria-selected="os === key" @click="os = key">{{ p.label }}</button>
                </div>

                <div class="hero-download">
                    <a class="site-btn site-btn-primary site-btn-lg" :href="downloadUrl">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3v12m0 0-5-5m5 5 5-5M4 21h16"/></svg>
                        Download for {{ current.label }}
                    </a>
                    <p class="hero-note">{{ current.note }}</p>
                    <a class="hero-link" href="/download">All download options →</a>
                </div>

                <div class="works-with">
                    <p>Works with</p>
                    <ul>
                        <li><strong>Laravel</strong> 12 · 13</li>
                        <li><strong>Filament</strong> 5</li>
                        <li><strong>Outlook</strong> · Gmail · Apple Mail</li>
                    </ul>
                </div>
            </div>

            <div class="hero-visual">
                <div class="seg" role="tablist" aria-label="Preview">
                    <button type="button" role="tab" :aria-selected="preview === 'editor'" @click="preview = 'editor'">Editor</button>
                    <button v-for="x in snippets" :key="x.id" type="button" role="tab" :aria-selected="preview === x.id" @click="preview = x.id">{{ x.label }}</button>
                </div>
                <div class="hero-frame">
                    <div class="window">
                        <div class="window-bar">
                            <span class="dots"><i></i><i></i><i></i></span>
                            <span class="window-title">{{ activeSnippet ? activeSnippet.file : 'ommicom — editor' }}</span>
                            <button v-if="activeSnippet" type="button" class="window-copy" @click="copy(activeSnippet.code)">{{ copied === activeSnippet.code ? 'Copied ✓' : 'Copy' }}</button>
                        </div>
                        <EditorMock v-if="!activeSnippet" />
                        <pre v-else class="window-code"><code v-html="highlight(activeSnippet.code)"></code></pre>
                    </div>
                </div>
                <p class="hero-caption">{{ activeSnippet ? activeSnippet.caption : 'Drag blocks, edit settings, preview on desktop and mobile.' }}</p>
            </div>
        </section>

        <!-- Features -->
        <section id="features" class="band">
            <div class="site-container">
                <div class="features-head">
                    <div>
                        <p class="eyebrow">Features</p>
                        <h2 class="section-title">Everything an email needs.<br><span class="muted-title">Nothing it doesn’t.</span></h2>
                    </div>
                    <p class="muted">One package for building, checking and shipping email that looks right in every inbox, from Outlook to Apple Mail.</p>
                </div>

                <div class="bento">
                    <article class="tile tile-wide">
                        <div class="tile-text">
                            <span class="tile-kicker">Blocks</span>
                            <h3>31 responsive blocks</h3>
                            <p>Headers, heroes, pricing grids, receipts, countdowns and more. Every block stacks on mobile and renders in Outlook.</p>
                        </div>
                        <div class="viz-blocks" aria-hidden="true">
                            <span v-for="b in ['Header','Hero','Button','Image','Features','Pricing','Receipt','Countdown','Gallery','Event','Coupon','Footer']" :key="b">{{ b }}</span>
                        </div>
                    </article>

                    <article class="tile">
                        <span class="tile-kicker">Pre-send audit</span>
                        <div class="viz-score" aria-hidden="true">
                            <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" class="track"/><circle cx="60" cy="60" r="50" class="bar"/></svg>
                            <strong>96<small>/100</small></strong>
                        </div>
                        <h3>Catch problems before you send</h3>
                        <p>Unsubscribe link, alt text, Gmail clipping, contrast, plus SPF, DMARC and BIMI.</p>
                    </article>

                    <article class="tile">
                        <span class="tile-kicker">Output</span>
                        <div class="viz-formats" aria-hidden="true">
                            <span class="fmt-pill" />
                            <span>HTML</span><span>Text</span><span>AMP</span><span>MJML</span>
                        </div>
                        <div class="fmt-out" aria-hidden="true">
                            <code v-pre>&lt;table role="presentation" width="600"&gt;</code>
                            <code v-pre>Hi Linh, here is what is new…</code>
                            <code v-pre>&lt;amp-img layout="responsive"&gt;</code>
                            <code v-pre>&lt;mj-section&gt;&lt;mj-column&gt;</code>
                        </div>
                        <h3>Every format you need</h3>
                        <p>Inlined HTML, plain text, AMP for Email and MJML. Import HTML or MJML and keep editing.</p>
                    </article>

                    <article class="tile">
                        <span class="tile-kicker">Personalise</span>
                        <div class="viz-tags" aria-hidden="true">
                            Hi <mark class="mt-swap"><b v-pre>{{ contact.first_name }}</b><b>Linh</b><b>Sarah</b><b>Minh</b></mark>,<br>
                            <em v-pre>{% if plan == 'pro' %}</em> thanks for upgrading! <em v-pre>{% endif %}</em><i class="mt-caret" />
                        </div>
                        <h3>Merge tags &amp; conditionals</h3>
                        <p>Personalise every email and ship one-click unsubscribe headers.</p>
                    </article>

                    <article class="tile">
                        <span class="tile-kicker">Editor</span>
                        <div class="viz-drag" aria-hidden="true">
                            <span class="d-slot"></span><span class="d-slot d-drop">Drop here</span><span class="d-slot"></span>
                            <span class="d-chip">✦ Hero</span>
                        </div>
                        <h3>Drag, drop, done</h3>
                        <p>Use the editor standalone, as a Filament field, or skip it and build in plain PHP.</p>
                    </article>

                    <article class="tile tile-full sec">
                        <div class="sec-intro">
                            <span class="tile-kicker">Security</span>
                            <h3>Safe by default</h3>
                            <p>Tenant content can’t break your mail, your layout or your users. Every field is checked before it reaches an inbox.</p>
                        </div>
                        <dl class="sec-list">
                            <div v-for="c in securityChecks" :key="c.title">
                                <dt>{{ c.title }}</dt>
                                <dd>{{ c.text }}</dd>
                            </div>
                        </dl>
                    </article>
                </div>
            </div>
        </section>

        <!-- Live demo -->
        <section id="workspace" class="site-container demo" aria-labelledby="demo-title">
            <div class="demo-head">
                <div>
                    <p class="eyebrow">Try it live</p>
                    <h2 id="demo-title" class="section-title">The real editor, right here.</h2>
                    <p class="muted">Drag blocks from the palette and edit them in the side panel. The preview comes from the same compiler that builds the email you send. Nothing you type is saved or sent.</p>
                </div>
                <StudioActions :ready="sessionReady" :pending="pending" @action="runAction" />
            </div>

            <p role="status" class="studio-feedback">{{ feedback }}</p>
            <section v-if="report" class="studio-report" aria-live="polite">
                <h3>Pre-send results · <span class="studio-score">{{ report.score }}/100</span></h3>
                <ul>
                    <li v-for="check in report.checks" :key="check.id" :data-status="check.status">
                        <strong>{{ check.title }}</strong>
                        <p>{{ check.recommendation ?? check.message }}</p>
                    </li>
                </ul>
            </section>

            <div class="studio-frame">
                <ommicom-mail-editor
                    v-if="sessionReady"
                    ref="editor"
                    :value.prop="demoDocument"
                    schema-url="/api/v1/slots"
                    preview-url="/api/v1/previews"
                    @change="report = undefined"
                />
                <div v-else class="studio-offline">
                    <img :src="shot" alt="" aria-hidden="true">
                    <p role="status">{{ sessionStatus }}</p>
                </div>
            </div>
        </section>

        <!-- Install -->
        <section id="install" class="band">
            <div class="site-container">
                <div class="features-head">
                    <div>
                        <p class="eyebrow">Get started</p>
                        <h2 class="section-title">Up and running in minutes.<br><span class="muted-title">On whatever you build with.</span></h2>
                    </div>
                    <p class="muted">Download the bundle, add the PHP package to your Laravel app, or use the SDKs for Node.js, .NET and React — all on the same compiler.</p>
                </div>

                <div class="install">
                    <div class="stack-list" role="tablist" aria-label="Choose your stack">
                        <button v-for="(x, i) in stacks" :key="x.id" type="button" role="tab" class="stack" :aria-selected="stack === x.id" @click="stack = x.id">
                            <span class="stack-n" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
                            <span class="stack-text"><strong>{{ x.label }}</strong><small>{{ x.sub }}</small></span>
                        </button>
                        <a class="install-docs" href="/docs#installation">Full installation guide <span aria-hidden="true">→</span></a>
                    </div>

                    <div class="terminal">
                        <div class="terminal-bar">
                            <span class="dots"><i></i><i></i><i></i></span>
                            <div v-if="stack === 'self'" class="terminal-tabs" role="tablist" aria-label="Choose your platform">
                                <button v-for="(p, key) in platforms" :key="key" role="tab" type="button" :aria-selected="os === key" @click="os = key">{{ p.label }}</button>
                            </div>
                            <span v-else class="terminal-name">~/{{ activeStack.label.toLowerCase().replace(/[^a-z]/g, '') }} — zsh</span>
                            <button type="button" class="terminal-copy" @click="copy(lines.join('\n'))">{{ copied === lines.join('\n') ? 'Copied ✓' : 'Copy all' }}</button>
                        </div>
                        <div :key="runKey" class="terminal-body">
                            <p class="terminal-comment"># {{ lineNote }}</p>
                            <div v-for="(step, i) in lines" :key="step" class="terminal-line" :style="{ '--i': i }">
                                <span class="terminal-n">{{ i + 1 }}</span>
                                <code><span class="prompt">$</span> <span class="typed">{{ step }}</span></code>
                                <button type="button" class="line-copy" :aria-label="`Copy step ${i + 1}`" @click="copy(step)">{{ copied === step ? '✓' : '⧉' }}</button>
                            </div>
                            <p class="terminal-ok" :style="{ '--i': lines.length }"><span>✓</span> {{ activeStack.done }}</p>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    </main>
</template>
