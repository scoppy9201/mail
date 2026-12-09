<?php

declare(strict_types=1);

namespace Ommicom\Api\Templates;

use Illuminate\Support\Str;

/**
 * Saved email templates, one JSON file each under storage/app/templates. Files keep the API free of a database, so the
 * download bundle still runs as a single PHP process.
 */
final class TemplateStore
{
    private readonly string $directory;

    public function __construct(?string $directory = null)
    {
        $this->directory = $directory ?? (string) env('OMMICOM_TEMPLATES_PATH', storage_path('app/templates'));

        if (! is_dir($this->directory)) {
            mkdir($this->directory, 0775, true);
        }
    }

    /** @return list<array<string, mixed>> newest first, without the document */
    public function all(string $query = '', string $category = ''): array
    {
        $templates = [];

        foreach (glob($this->directory.'/*.json') ?: [] as $file) {
            $template = $this->read($file);

            if ($template === null) {
                continue;
            }
            if ($category !== '' && strcasecmp($template['category'], $category) !== 0) {
                continue;
            }
            if ($query !== '' && ! Str::contains($template['name'].' '.$template['description'], $query, ignoreCase: true)) {
                continue;
            }

            $templates[] = $this->summary($template);
        }

        usort($templates, fn (array $a, array $b): int => strcmp($b['updated_at'], $a['updated_at']));

        return $templates;
    }

    /** @return array<string, mixed>|null */
    public function find(string $id): ?array
    {
        return $this->isId($id) ? $this->read($this->path($id)) : null;
    }

    /**
     * @param  array{name: string, category?: string|null, description?: string|null, document: array<string, mixed>}  $attributes
     * @return array<string, mixed>
     */
    public function create(array $attributes): array
    {
        $now = now()->toIso8601String();

        return $this->write([
            'id' => (string) Str::ulid()->toBase32(),
            'name' => $attributes['name'],
            'category' => $attributes['category'] ?? 'Saved',
            'description' => $attributes['description'] ?? '',
            'document' => $attributes['document'],
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }

    /**
     * @param  array<string, mixed>  $template
     * @param  array<string, mixed>  $changes
     * @return array<string, mixed>
     */
    public function update(array $template, array $changes): array
    {
        $allowed = array_intersect_key($changes, array_flip(['name', 'category', 'description', 'document']));

        return $this->write([...$template, ...array_filter($allowed, fn ($value) => $value !== null), 'updated_at' => now()->toIso8601String()]);
    }

    /**
     * @param  array<string, mixed>  $template
     * @return array<string, mixed>
     */
    public function duplicate(array $template, ?string $name = null): array
    {
        return $this->create([
            'name' => $name ?? $template['name'].' (copy)',
            'category' => $template['category'],
            'description' => $template['description'],
            'document' => $template['document'],
        ]);
    }

    public function delete(string $id): bool
    {
        return $this->isId($id) && is_file($this->path($id)) && unlink($this->path($id));
    }

    /**
     * @param  array<string, mixed>  $template
     * @return array<string, mixed>
     */
    public function summary(array $template): array
    {
        $document = $template['document'];
        unset($template['document']);

        return [...$template, 'subject' => $document['subject'] ?? null, 'blocks' => count($document['slots'] ?? [])];
    }

    private function isId(string $id): bool
    {
        return preg_match('/^[0-9A-Za-z]{26}$/', $id) === 1;
    }

    private function path(string $id): string
    {
        return $this->directory.'/'.strtolower($id).'.json';
    }

    /** @return array<string, mixed>|null */
    private function read(string $file): ?array
    {
        if (! is_file($file)) {
            return null;
        }

        $template = json_decode((string) file_get_contents($file), true);

        return is_array($template) && isset($template['id'], $template['document']) ? $template : null;
    }

    /**
     * @param  array<string, mixed>  $template
     * @return array<string, mixed>
     */
    private function write(array $template): array
    {
        $file = $this->path($template['id']);
        file_put_contents($file.'.tmp', json_encode($template, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), LOCK_EX);
        rename($file.'.tmp', $file);

        return $template;
    }
}
