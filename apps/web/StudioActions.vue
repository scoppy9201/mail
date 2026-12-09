<script setup lang="ts">
defineProps<{ ready: boolean; pending?: 'audit' | 'export' }>();
defineEmits<{ action: [action: 'audit' | 'export'] }>();
</script>

<template>
    <div class="studio-actions">
        <button class="studio-button" type="button" :disabled="!ready || !!pending" @click="$emit('action', 'audit')">
            {{ pending === 'audit' ? 'Checking…' : 'Run the pre-send check' }}
        </button>
        <button class="studio-button studio-primary" type="button" :disabled="!ready || !!pending" @click="$emit('action', 'export')">
            {{ pending === 'export' ? 'Preparing…' : 'Download the HTML' }}
        </button>
    </div>
</template>
