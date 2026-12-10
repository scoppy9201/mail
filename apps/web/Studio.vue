<script setup lang="ts">
import logo from './ommicom-logo.png';
import SiteHeader from './SiteHeader.vue';
import SiteFooter from './SiteFooter.vue';
import HomePage from './HomePage.vue';
import StudioActions from './StudioActions.vue';
import AuditDialog from './AuditDialog.vue';
import { defineAsyncComponent } from 'vue';
import { starter, useStudio } from './studio';

// The editor follows the site's light or dark theme.
const siteTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

// Loaded on demand: the docs, changelog and download pages are split into their own files.
const DocsPage = defineAsyncComponent(() => import('./DocsPage.vue'));
const ChangelogPage = defineAsyncComponent(() => import('./ChangelogPage.vue'));
const DownloadPage = defineAsyncComponent(() => import('./DownloadPage.vue'));

const props = defineProps<{ page: 'home' | 'editor' | 'docs' | 'changelog' | 'download' }>();
const studio = props.page === 'editor' ? useStudio() : undefined;
</script>

<template>
    <template v-if="page === 'editor' && studio">
        <header class="site-header">
            <div class="site-header-inner site-app-bar">
                <a class="site-brand" href="/" aria-label="Ommicom home"><img :src="logo" alt="Ommicom" class="site-logo"></a>
                <h1 class="studio-document">{{ starter.subject }}</h1>
                <StudioActions :ready="studio.sessionReady.value" :pending="studio.pending.value" @action="studio.runAction" />
            </div>
        </header>
        <p role="status" class="studio-feedback">{{ studio.feedback.value }}</p>
        <AuditDialog v-if="studio.report.value" :report="studio.report.value" @close="studio.report.value = undefined" />
        <div class="studio-frame studio-frame-full">
            <ommicom-mail-editor
                v-if="studio.sessionReady.value"
                :ref="(el: any) => (studio!.editor.value = el)"
                :value.prop="starter"
                schema-url="/api/v1/slots"
                preview-url="/api/v1/previews"
                templates-url="/api/v1/templates"
                brand-url="/api/v1/brand"
                send-url="/api/v1/sends"
                inbox-url="/api/v1/inbox-previews"
                :theme="siteTheme"
                document-settings=""
            />
            <p v-else role="status" class="studio-feedback">{{ studio.sessionStatus.value }}</p>
        </div>
    </template>
    <template v-else>
        <SiteHeader :page="page" />
        <HomePage v-if="page === 'home'" />
        <DocsPage v-else-if="page === 'docs'" />
        <DownloadPage v-else-if="page === 'download'" />
        <ChangelogPage v-else />
        <SiteFooter v-if="page !== 'docs'" />
    </template>
</template>
