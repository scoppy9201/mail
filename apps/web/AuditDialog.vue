<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

type Check = { id: string; title: string; status: string; message: string; recommendation: string | null };
const props = defineProps<{ report: { score: number; checks: Check[] } }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();

const rank = (s: string) => (s === 'fail' ? 0 : s === 'warn' || s === 'warning' ? 1 : 2);
const kind = (s: string) => ['fail', 'warn', 'pass'][rank(s)];
const sorted = computed(() => [...props.report.checks].sort((a, b) => rank(a.status) - rank(b.status)));
const counts = computed(() => {
    const c = { fail: 0, warn: 0, pass: 0 };
    props.report.checks.forEach((check) => c[kind(check.status) as keyof typeof c]++);
    return c;
});
const verdict = computed(() => (counts.value.fail ? 'Fix these before sending' : counts.value.warn ? 'Good to go, with a few tips' : 'Ready to send'));
const tone = computed(() => (props.report.score >= 85 ? 'pass' : props.report.score >= 60 ? 'warn' : 'fail'));

onMounted(() => dialog.value?.showModal());
</script>

<template>
    <dialog ref="dialog" class="audit" aria-labelledby="audit-title" @close="emit('close')" @click.self="dialog?.close()">
        <header class="audit-head">
            <div class="audit-score" :data-tone="tone" :style="{ '--score': report.score }">
                <b>{{ report.score }}</b><small>/100</small>
            </div>
            <div>
                <p class="eyebrow">Pre-send check</p>
                <h2 id="audit-title">{{ verdict }}</h2>
                <p class="audit-counts">
                    <span data-kind="fail">{{ counts.fail }} to fix</span>
                    <span data-kind="warn">{{ counts.warn }} tips</span>
                    <span data-kind="pass">{{ counts.pass }} passed</span>
                </p>
            </div>
            <button class="audit-close" type="button" aria-label="Close" @click="dialog?.close()">✕</button>
        </header>
        <ul class="audit-list">
            <li v-for="check in sorted" :key="check.id" :data-kind="kind(check.status)">
                <span class="audit-icon" aria-hidden="true">{{ { fail: '!', warn: '•', pass: '✓' }[kind(check.status)] }}</span>
                <div>
                    <strong>{{ check.title }}</strong>
                    <p>{{ check.recommendation ?? check.message }}</p>
                </div>
            </li>
        </ul>
        <footer class="audit-foot">
            <button class="studio-button studio-primary" type="button" autofocus @click="dialog?.close()">Back to the editor</button>
        </footer>
    </dialog>
</template>
