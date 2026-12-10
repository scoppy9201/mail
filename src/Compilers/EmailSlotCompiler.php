<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Compilers;

use Illuminate\Contracts\View\Factory as ViewFactory;
use Illuminate\Support\Arr;
use Ommicom\MailBuilder\Data\EmailDocument;
use Ommicom\MailBuilder\Data\EmailSlot;
use Ommicom\MailBuilder\Enums\SlotType;
use Ommicom\MailBuilder\Exceptions\DocumentTooLargeException;
use Ommicom\MailBuilder\MergeTags\MergeTagInterpolator;
use Ommicom\MailBuilder\Support\BlockMergeTags;
use Ommicom\MailBuilder\Support\HtmlUrlScrubber;
use Ommicom\MailBuilder\Support\MergeTagGuard;
use Ommicom\MailBuilder\Support\OutboundUrlGuard;
use Ommicom\MailBuilder\Support\PackageConfig;
use Ommicom\MailBuilder\Support\SafeColor;
use Ommicom\MailBuilder\Support\SlotDataSanitizer;
use Ommicom\MailBuilder\Themes\FontManager;
use TijsVerkoyen\CssToInlineStyles\CssToInlineStyles;

class EmailSlotCompiler
{
    protected ?MergeTagInterpolator $interpolator = null;

    protected ?CssToInlineStyles $inliner = null;

    /**
     * @param  array<string, mixed>  $defaultConfig
     */
    public function __construct(
        protected ViewFactory $view,
        protected array $defaultConfig = [],
        ?MergeTagInterpolator $interpolator = null,
        ?CssToInlineStyles $inliner = null,
    ) {
        $this->interpolator = $interpolator ?? app(MergeTagInterpolator::class);
        $this->inliner = $inliner ?? new CssToInlineStyles;
    }

    /**
     * Compile an EmailDocument into full bulletproof HTML.
     *
     * @param  array<string, mixed>  $options
     */
    public function compileDocument(EmailDocument $document, array $options = []): string
    {
        $theme = SafeColor::theme(array_merge($this->defaultConfig, $document->theme, $options['theme'] ?? []));
        /** @var array<string, mixed>|null $context */
        $context = $options['context'] ?? null;
        $inlineCss = (bool) ($options['inline_css'] ?? true);
        $interpolate = (bool) ($options['interpolate'] ?? false);
        /** @var array<string, mixed> $defaults Values every recipient has, such as the brand's `company.*`. */
        $defaults = is_array($options['defaults'] ?? null) ? $options['defaults'] : [];

        if ($context !== null && $defaults !== []) {
            $context = array_replace_recursive($defaults, $context);
        }

        $editorMarkers = (bool) ($options['editor_markers'] ?? false);

        BlockMergeTags::assertValid('subject', $document->subject);
        BlockMergeTags::assertValid('preview_text', $document->previewText);

        $limit = $this->maxDocumentBytes();
        $slotsHtml = '';
        foreach ($document->slots as $index => $slot) {
            if ($context !== null && ! $slot->matchesContext($context)) {
                continue;
            }

            $compiled = $this->compileSlot($slot, $theme, ['fetch_feeds' => $options['fetch_feeds'] ?? true]);

            if ($context !== null && ($rule = $slot->repeatRule()) !== null) {
                $compiled = $this->repeatSlot($compiled, $rule, $context, $interpolate, $limit);
            }

            $slotsHtml .= $editorMarkers ? '<div data-ommicom-slot="'.$index.'">'.$compiled.'</div>' : $compiled;

            if (strlen($slotsHtml) > $limit) {
                throw DocumentTooLargeException::exceeding($limit);
            }
        }

        $previewText = $document->previewText;
        $subject = $document->subject;

        $rawHtml = $this->view->make('mail-builder::layout', [
            'content' => $slotsHtml,
            'previewText' => $previewText,
            'subject' => $subject,
            'theme' => $theme,
            'direction' => $options['direction'] ?? ($theme['direction'] ?? 'ltr'),
        ])->render();

        if ($interpolate && $context !== null && $this->interpolator !== null) {
            $rawHtml = $this->interpolator->interpolate($rawHtml, self::unbrace($context), escape: true);
        } elseif ($defaults !== [] && $this->interpolator !== null) {
            $rawHtml = $this->fillDefaults($rawHtml, $defaults);
        }

        if (! empty($theme['font_family']) && is_string($theme['font_family']) && str_contains($rawHtml, '</head>')) {
            $typography = FontManager::generateHeadTypography($theme['font_family']);
            $rawHtml = str_replace('</head>', "{$typography}\n</head>", $rawHtml);
        }

        if (! empty($options['gmail_action']) || ! empty($options['gmail_actions'])) {
            $compiler = new GmailActionCompiler;
            if (! empty($options['gmail_action']) && is_array($options['gmail_action'])) {
                $compiler->addAction($options['gmail_action']);
            }
            if (! empty($options['gmail_actions']) && is_array($options['gmail_actions'])) {
                foreach ($options['gmail_actions'] as $act) {
                    if (is_array($act)) {
                        $compiler->addAction($act);
                    }
                }
            }
            $script = $compiler->toScript();
            if (! empty($script) && str_contains($rawHtml, '</head>')) {
                $rawHtml = str_replace('</head>', "    {$script}\n</head>", $rawHtml);
            }
        }

        if ($inlineCss && $this->inliner !== null) {
            $rawHtml = $this->inlineCss($this->inliner, $rawHtml);
            $rawHtml = preg_replace('/^<!doctype html>/i', '<!DOCTYPE html>', $rawHtml) ?? $rawHtml;
        }

        if ((bool) ($options['optimize_images'] ?? true)) {
            $rawHtml = EmailImageOptimizer::optimize($rawHtml);
        }

        return HtmlUrlScrubber::scrub($rawHtml);
    }

    /**
     * Render a compiled slot once per item of a context list. Each copy is interpolated once, with the item under its
     * name and `loop` (index, number, first, last, count); values are escaped and their braces neutralised, so data
     * from the list can never add merge tags of its own. A missing or empty list renders nothing.
     *
     * @param  array{each: string, as: string}  $rule
     * @param  array<string, mixed>  $context
     */
    protected function repeatSlot(string $compiled, array $rule, array $context, bool $interpolate, int $limit): string
    {
        $items = Arr::get($context, $rule['each']);

        if (! is_array($items) || $items === []) {
            return '';
        }

        $items = array_slice(array_values($items), 0, $this->maxRepeatItems());
        $count = count($items);
        $copies = '';

        foreach ($items as $index => $item) {
            $scope = [...$context, $rule['as'] => $item, 'loop' => [
                'index' => $index,
                'number' => $index + 1,
                'first' => $index === 0,
                'last' => $index === $count - 1,
                'count' => $count,
            ]];

            $copies .= $interpolate && $this->interpolator !== null
                ? $this->interpolator->interpolate($compiled, self::unbrace($scope), escape: true)
                : $compiled;

            if (strlen($copies) > $limit) {
                throw DocumentTooLargeException::exceeding($limit);
            }
        }

        return $copies;
    }

    /**
     * Put an invisible zero-width space after every `{` in a context's strings. Values then read the same, but can never
     * form a merge tag or a conditional, alone or joined with the value next to them (`{` + `{ secret }}`), in a later
     * pass, after CSS inlining decodes entities, or in a sender that interpolates the HTML again.
     */
    protected static function unbrace(mixed $value): mixed
    {
        if (is_array($value)) {
            return array_map(self::unbrace(...), $value);
        }

        return is_string($value) ? str_replace('{', "{\u{200B}", $value) : $value;
    }

    /**
     * Fill in only the tags whose first part is a key of `$defaults` (`company.name` for a `company` default). Other tags
     * and conditionals stay as written, so a template preview without a recipient still shows them.
     *
     * @param  array<string, mixed>  $defaults
     */
    protected function fillDefaults(string $html, array $defaults): string
    {
        $values = self::unbrace($defaults);

        return (string) preg_replace_callback(
            '/\{\{\s*([a-zA-Z0-9_]+)(?:\.[a-zA-Z0-9_]+)*\s*(?:\|[^}]*)?\}\}/',
            fn (array $match): string => array_key_exists($match[1], $defaults)
                ? $this->interpolator->interpolate($match[0], $values, escape: true)
                : $match[0],
            $html,
        );
    }

    protected function maxRepeatItems(): int
    {
        $configured = PackageConfig::get('mail-builder.max_repeat_items', 50);

        return is_numeric($configured) ? max(1, (int) $configured) : 50;
    }

    protected function maxDocumentBytes(): int
    {
        $configured = PackageConfig::get('mail-builder.max_document_bytes', 1500000);

        return is_numeric($configured) ? max(1, (int) $configured) : 1500000;
    }

    protected function inlineCss(CssToInlineStyles $inliner, string $html): string
    {
        [$protected, $mergeTags] = MergeTagGuard::protect($html);

        return MergeTagGuard::restore($inliner->convert($protected), $mergeTags);
    }

    /**
     * Compile a raw array of slots into full HTML.
     *
     * @param  list<array<string, mixed>>  $slots
     * @param  array<string, mixed>  $options
     */
    public function compileSlots(array $slots, array $options = []): string
    {
        $document = EmailDocument::fromArray([
            'slots' => $slots,
            'preview_text' => $options['preview_text'] ?? null,
            'subject' => $options['subject'] ?? null,
            'theme' => $options['theme'] ?? $options,
        ]);

        return $this->compileDocument($document, $options);
    }

    /**
     * Render an individual slot to HTML.
     *
     * @param  array<string, mixed>  $theme
     * @param  array<string, mixed>  $options
     */
    public function compileSlot(EmailSlot $slot, array $theme = [], array $options = []): string
    {
        $viewName = $slot->viewName();

        if (! $this->view->exists($viewName)) {
            return '';
        }

        $data = $slot->data;

        // If slot has a remote feed URL, attempt runtime hydration
        $fetchFeeds = (bool) ($options['fetch_feeds'] ?? true);

        if ($fetchFeeds && ($slot->type === SlotType::DynamicFeed || $slot->type === SlotType::RssFeed) && ! empty($data['feed_url'])) {
            $data = $this->hydrateFeedSlot($data);
            $slot = new EmailSlot(
                type: $slot->type,
                data: $data,
                visibility: $slot->visibility
            );
        }

        $slot = SlotDataSanitizer::slot(new EmailSlot(type: $slot->type, data: $data, visibility: $slot->visibility));
        $data = $slot->data;

        return $this->view->make($viewName, [
            'slot' => $slot,
            'data' => $data,
            'theme' => SafeColor::theme(array_merge($this->defaultConfig, $theme)),
        ])->render();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function hydrateFeedSlot(array $data): array
    {
        $feedUrl = (string) ($data['feed_url'] ?? '');
        if (! str_starts_with($feedUrl, 'http://') && ! str_starts_with($feedUrl, 'https://')) {
            return $data;
        }

        try {
            $guard = app(OutboundUrlGuard::class);
            $response = $guard->request($feedUrl)->get($feedUrl);

            if ($response->successful() && strlen($response->body()) <= $guard->maxBytes()) {
                $json = $response->json();
                if (is_array($json)) {
                    $items = isset($json['items']) && is_array($json['items']) ? $json['items'] : $json;
                    if (! empty($items)) {
                        $data['items'] = array_values($items);
                    }
                }
            }
        } catch (\Throwable) {
            // A refused or failed fetch falls back to the configured static items.
        }

        return $data;
    }
}
