<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Brand;

use Ommicom\MailBuilder\Data\EmailDocument;
use Ommicom\MailBuilder\Data\EmailSlot;
use Ommicom\MailBuilder\Enums\SlotType;
use Ommicom\MailBuilder\Support\SafeUrl;

/**
 * A brand kit: the colours, font, logo and company details of one brand, saved once and applied to every email.
 *
 * Applying it never overrides what an email sets for itself: its theme sits under the document's own theme, the logo
 * and company details fill only empty header and footer fields, and its values (`{{company.name}}`, `{{brand.*}}`)
 * sit under a recipient's own context.
 */
final class BrandKit
{
    /** Theme keys a brand may set. */
    public const THEME_KEYS = ['primary_color', 'heading_color', 'text_color', 'background_color', 'content_background_color', 'border_color', 'font_family', 'border_radius'];

    /** Company details a brand may set, read by templates as `{{company.*}}`. */
    public const COMPANY_KEYS = ['name', 'address', 'website'];

    private const MAX_LENGTH = 300;

    /**
     * @param  array<string, string>  $theme
     * @param  array<string, string>  $company
     */
    public function __construct(
        public readonly array $theme = [],
        public readonly array $company = [],
        public readonly ?string $logoUrl = null,
        public readonly ?string $name = null,
    ) {}

    /**
     * Read a brand kit from untrusted input: unknown keys are dropped, values are trimmed strings, the logo must be an
     * http(s) URL. Colours are checked later, with the rest of the theme, by SafeColor.
     */
    public static function fromArray(mixed $raw): self
    {
        if (! is_array($raw)) {
            return new self;
        }

        $pick = function (mixed $source, array $keys): array {
            $out = [];

            foreach ($keys as $key) {
                $value = is_array($source) ? ($source[$key] ?? null) : null;

                if ((is_string($value) || is_int($value) || is_float($value)) && trim((string) $value) !== '') {
                    $out[$key] = mb_substr(trim((string) $value), 0, self::MAX_LENGTH);
                }
            }

            return $out;
        };

        $logo = is_string($raw['logo_url'] ?? null) ? trim($raw['logo_url']) : '';
        $logo = $logo !== '' && preg_match('#^https?://#i', $logo) === 1 && SafeUrl::for($logo, forImage: true) !== '#' ? mb_substr($logo, 0, 2000) : null;
        $name = is_string($raw['name'] ?? null) && trim($raw['name']) !== '' ? mb_substr(trim($raw['name']), 0, 120) : null;

        return new self($pick($raw['theme'] ?? null, self::THEME_KEYS), $pick($raw['company'] ?? null, self::COMPANY_KEYS), $logo, $name);
    }

    /** The brand set in config (`mail-builder.brand`), or the one an app bound as `ommicom.brand`. */
    public static function current(): self
    {
        if (app()->bound('ommicom.brand')) {
            $bound = app('ommicom.brand');

            return $bound instanceof self ? $bound : self::fromArray($bound);
        }

        return self::fromArray(config('mail-builder.brand'));
    }

    public function isEmpty(): bool
    {
        return $this->theme === [] && $this->company === [] && $this->logoUrl === null;
    }

    /**
     * @return array{name?: string, theme: array<string, string>, company: array<string, string>, logo_url?: string}
     */
    public function toArray(): array
    {
        return [
            ...($this->name !== null ? ['name' => $this->name] : []),
            'theme' => $this->theme,
            'company' => $this->company,
            ...($this->logoUrl !== null ? ['logo_url' => $this->logoUrl] : []),
        ];
    }

    /**
     * The merge-tag values a brand provides: `company.name`, `company.address`, `company.website`, `brand.logo_url`.
     *
     * @return array<string, array<string, string>>
     */
    public function values(): array
    {
        return array_filter([
            'company' => $this->company,
            'brand' => array_filter(['logo_url' => $this->logoUrl, 'name' => $this->name]),
        ]);
    }

    /**
     * A copy of the document with the brand applied: its theme under the document's, and its logo and company details
     * in header and footer fields that are empty.
     */
    public function applyTo(EmailDocument $document): EmailDocument
    {
        if ($this->isEmpty()) {
            return $document;
        }

        $slots = array_map(function (EmailSlot $slot): EmailSlot {
            $data = $slot->data;
            $empty = fn (string $key): bool => ! isset($data[$key]) || (is_string($data[$key]) && trim($data[$key]) === '');

            if ($slot->type === SlotType::Header && $this->logoUrl !== null && $empty('logo_url')) {
                $data['logo_url'] = $this->logoUrl;
            }

            if ($slot->type === SlotType::Header && isset($this->company['name']) && $empty('brand_name')) {
                $data['brand_name'] = $this->company['name'];
            }

            if ($slot->type === SlotType::Footer) {
                foreach (['company_name' => 'name', 'address' => 'address'] as $field => $key) {
                    if (isset($this->company[$key]) && $empty($field)) {
                        $data[$field] = $this->company[$key];
                    }
                }
            }

            return $data === $slot->data ? $slot : new EmailSlot($slot->type, $data, $slot->visibility, $slot->repeat);
        }, $document->slots);

        return new EmailDocument(
            subject: $document->subject,
            previewText: $document->previewText,
            theme: [...$this->theme, ...$document->theme],
            slots: $slots,
        );
    }
}
