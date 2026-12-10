<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Editor;

use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Ommicom\MailBuilder\Brand\BrandKit;
use Ommicom\MailBuilder\Compilers\EmailSlotCompiler;
use Ommicom\MailBuilder\Data\EmailDocument;
use Ommicom\MailBuilder\Enums\SlotType;
use Ommicom\MailBuilder\Exceptions\DocumentTooLargeException;
use Ommicom\MailBuilder\Exceptions\InvalidMergeTagStructureException;
use Ommicom\MailBuilder\Exceptions\RawHtmlTooLargeException;
use Ommicom\MailBuilder\Schema\SlotRegistry;
use Ommicom\MailBuilder\Support\BlockMergeTags;
use Ommicom\MailBuilder\Support\SlotDataSanitizer;

/**
 * Renders the editor's preview: validates a document the browser sent, and compiles it with a marker on each slot.
 *
 * The result is only for the editor's sandboxed preview, never for sending. The HTTP route and the Filament field
 * both use this, so they accept and reject the same input.
 */
final class PreviewRenderer
{
    public function __construct(private readonly EmailSlotCompiler $compiler) {}

    /**
     * @param  array<string, mixed>  $payload  `{slots: [{type, data, visibility?, repeat?}], subject?, preview_text?, theme?, context?, brand?}`.
     *                                         With `context`, the email is rendered for that recipient: tags filled in,
     *                                         visibility rules applied and repeats expanded.
     *
     * @throws ValidationException
     */
    public function render(array $payload, bool $editorMarkers = true): string
    {
        /** @var array<string, mixed> $data */
        $data = Validator::make($payload, [
            'slots' => ['present', 'array', 'max:'.(int) config('mail-builder.editor.max_slots', 200)],
            'slots.*' => ['array'],
            'slots.*.type' => ['required', 'string', Rule::in([...array_map(fn (SlotType $type): string => $type->value, SlotType::cases()), ...app(SlotRegistry::class)->keys()])],
            'slots.*.data' => ['nullable', 'array'],
            'slots.*.visibility' => ['nullable', 'array'],
            'slots.*.repeat' => ['nullable', 'array'],
            'slots.*.repeat.each' => ['nullable', 'string', 'max:120'],
            'slots.*.repeat.as' => ['nullable', 'string', 'max:40'],
            'subject' => ['nullable', 'string', 'max:255'],
            'preview_text' => ['nullable', 'string', 'max:255'],
            'theme' => ['nullable', 'array'],
            'context' => ['nullable', 'array'],
            'brand' => ['nullable', 'array'],
        ])->validate();

        // The brand the request brings (the editor sends the one being edited), or the one saved for this app.
        $brand = isset($data['brand']) ? BrandKit::fromArray($data['brand']) : BrandKit::current();
        unset($data['brand']);

        /** @var array<string, mixed>|null $context */
        $context = isset($data['context']) && is_array($data['context']) ? $data['context'] : null;
        unset($data['context']);

        $document = $brand->applyTo(EmailDocument::fromArray($data));

        try {
            return $this->compiler->compileDocument($document, [
                'editor_markers' => $editorMarkers,
                'fetch_feeds' => false,
                'defaults' => $brand->values(),
                ...($context !== null ? ['context' => $context, 'interpolate' => true] : []),
            ]);
        } catch (RawHtmlTooLargeException $exception) {
            throw ValidationException::withMessages([$this->offendingSlot($document) => [$exception->getMessage()]]);
        } catch (DocumentTooLargeException $exception) {
            throw ValidationException::withMessages(['slots' => [$exception->getMessage()]]);
        } catch (InvalidMergeTagStructureException $exception) {
            throw ValidationException::withMessages([$this->offendingField($document, $exception) => $exception->descriptions()]);
        }
    }

    private function offendingSlot(EmailDocument $document): string
    {
        foreach ($document->slots as $index => $slot) {
            try {
                SlotDataSanitizer::slot($slot);
            } catch (RawHtmlTooLargeException) {
                return "slots.{$index}.data";
            } catch (InvalidMergeTagStructureException) {
                continue;
            }
        }

        return 'slots';
    }

    private function offendingField(EmailDocument $document, InvalidMergeTagStructureException $exception): string
    {
        foreach (['subject' => $document->subject, 'preview_text' => $document->previewText] as $field => $text) {
            if ($exception->field === $field && $text !== null && BlockMergeTags::validate($text) !== []) {
                return $field;
            }
        }

        foreach ($document->slots as $index => $slot) {
            try {
                SlotDataSanitizer::slot($slot);
            } catch (InvalidMergeTagStructureException $found) {
                return "slots.{$index}.data.{$found->field}";
            } catch (RawHtmlTooLargeException) {
                continue;
            }
        }

        return 'slots';
    }
}
