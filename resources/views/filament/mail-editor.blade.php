@php
    $key = $getKey();
    $statePath = $getStatePath();
@endphp

<x-dynamic-component :component="$getFieldWrapperView()" :field="$field">
    {{-- wire:ignore: the editor draws its own DOM, which Livewire must not morph. --}}
    <div
        wire:ignore
        x-load
        x-load-src="{{ \Filament\Support\Facades\FilamentAsset::getAlpineComponentSrc('ommicom-mail-editor', 'ommicom/mail') }}"
        x-data="ommicomMailEditorField({
            state: $wire.$entangle(@js($statePath)),
            key: @js($key),
            schema: @js(\Ommicom\MailBuilder\Schema\SlotSchemaRegistry::toArray()),
            disabled: @js($isDisabled()),
        })"
    >
        <ommicom-mail-editor x-ref="editor"></ommicom-mail-editor>
    </div>
</x-dynamic-component>
