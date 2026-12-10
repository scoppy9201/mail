<?php

declare(strict_types=1);

namespace Ommicom\Api\Brand;

use Ommicom\MailBuilder\Brand\BrandKit;

/** The app's brand kit, one JSON file (storage/app/brand.json): no database, like the templates. */
final class BrandStore
{
    private readonly string $file;

    public function __construct(?string $file = null)
    {
        $this->file = $file ?? (string) env('OMMICOM_BRAND_PATH', storage_path('app/brand.json'));
    }

    public function get(): BrandKit
    {
        $raw = is_file($this->file) ? json_decode((string) file_get_contents($this->file), true) : null;

        return BrandKit::fromArray($raw);
    }

    public function save(BrandKit $brand): BrandKit
    {
        if (! is_dir(dirname($this->file))) {
            mkdir(dirname($this->file), 0775, true);
        }

        file_put_contents($this->file, json_encode($brand->toArray(), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);
        clearstatcache(true, $this->file);

        return $brand;
    }

    /** Changes whenever the brand is saved: part of the response cache key, so cached renders follow the brand. */
    public function version(): string
    {
        return is_file($this->file) ? (string) hash_file('xxh128', $this->file) : '0';
    }
}
