<?php

declare(strict_types=1);

namespace Ommicom\Api\Auth;

use Illuminate\Support\Str;
use InvalidArgumentException;
use Ommicom\Api\Support\JsonFile;

/**
 * API keys kept on the server (storage/app/api-keys.json), each with a name and scopes. Only a SHA-256 hash of a key is
 * stored: the key itself is shown once, when it is created.
 */
final class ApiKeyStore
{
    /** What a key may do. `*` is everything. */
    public const SCOPES = [
        'render' => 'Render, audit and preview emails, inbox previews',
        'templates:read' => 'List and read saved templates, read the brand kit',
        'templates:write' => 'Save, change and delete templates, save the brand kit',
        'send' => 'Send test emails',
        'admin' => 'Manage API keys and webhooks',
    ];

    private readonly JsonFile $file;

    public function __construct(?string $path = null)
    {
        $this->file = new JsonFile($path ?? (string) env('OMMICOM_KEYS_PATH', storage_path('app/api-keys.json')));
    }

    /** @return list<array{id: string, name: string, prefix: string, scopes: list<string>, created_at: string, last_used_at: string|null}> */
    public function all(): array
    {
        return array_values(array_map(fn (array $key): array => self::public($key), $this->file->read()));
    }

    /** No keys at all: the API is open. A keys file that cannot be read throws, so the API never falls open by accident. */
    public function isEmpty(): bool
    {
        return ! $this->file->exists() || $this->file->read() === [];
    }

    /**
     * @param  list<string>  $scopes
     * @return array{key: string, record: array<string, mixed>} the plain key, shown only now
     */
    public function create(string $name, array $scopes): array
    {
        $scopes = self::cleanScopes($scopes);
        $plain = 'omk_'.bin2hex(random_bytes(24));
        $record = [
            'id' => 'key_'.Str::lower(Str::random(12)),
            'name' => mb_substr(trim($name) === '' ? 'Unnamed key' : trim($name), 0, 80),
            'prefix' => substr($plain, 0, 12),
            'hash' => hash('sha256', $plain),
            'scopes' => $scopes,
            'created_at' => now()->toIso8601String(),
            'last_used_at' => null,
        ];

        $this->file->update(fn (array $keys): array => [[...$keys, $record], null]);

        return ['key' => $plain, 'record' => self::public($record)];
    }

    public function delete(string $id): bool
    {
        return $this->file->update(function (array $keys) use ($id): array {
            $left = array_values(array_filter($keys, fn (array $key): bool => ($key['id'] ?? null) !== $id));

            return [$left, count($left) !== count($keys)];
        });
    }

    /** The key's record when `$plain` is a stored key, else null. Notes when it was last used (once a minute at most). */
    public function find(string $plain): ?array
    {
        if ($plain === '') {
            return null;
        }

        $hash = hash('sha256', $plain);

        foreach ($this->file->read() as $key) {
            if (is_string($key['hash'] ?? null) && hash_equals($key['hash'], $hash)) {
                $this->touch($key);

                return self::public($key);
            }
        }

        return null;
    }

    /** @param  array{scopes?: list<string>}  $key */
    public static function allows(array $key, string $scope): bool
    {
        $scopes = $key['scopes'] ?? [];

        // Writing templates includes reading them.
        return in_array('*', $scopes, true) || in_array($scope, $scopes, true)
            || ($scope === 'templates:read' && in_array('templates:write', $scopes, true));
    }

    /**
     * @param  list<mixed>  $scopes
     * @return list<string>
     */
    public static function cleanScopes(array $scopes): array
    {
        $clean = [];

        foreach ($scopes as $scope) {
            if (! is_string($scope) || ($scope !== '*' && ! array_key_exists($scope, self::SCOPES))) {
                throw new InvalidArgumentException('Unknown scope ['.(is_string($scope) ? $scope : gettype($scope)).']. Use: '.implode(', ', array_keys(self::SCOPES)).' or *.');
            }

            $clean[$scope] = true;
        }

        if ($clean === []) {
            throw new InvalidArgumentException('Give the key at least one scope.');
        }

        return array_keys($clean);
    }

    /** @param  array<string, mixed>  $key */
    private function touch(array $key): void
    {
        $last = is_string($key['last_used_at'] ?? null) ? strtotime($key['last_used_at']) : false;

        if ($last !== false && time() - $last < 60) {
            return;
        }

        $this->file->update(fn (array $keys): array => [array_map(
            fn (array $k): array => ($k['id'] ?? null) === $key['id'] ? [...$k, 'last_used_at' => now()->toIso8601String()] : $k,
            $keys,
        ), null]);
    }

    /**
     * @param  array<string, mixed>  $key
     * @return array{id: string, name: string, prefix: string, scopes: list<string>, created_at: string, last_used_at: string|null}
     */
    private static function public(array $key): array
    {
        return [
            'id' => (string) ($key['id'] ?? ''),
            'name' => (string) ($key['name'] ?? ''),
            'prefix' => (string) ($key['prefix'] ?? ''),
            'scopes' => array_values(array_filter((array) ($key['scopes'] ?? []), 'is_string')),
            'created_at' => (string) ($key['created_at'] ?? ''),
            'last_used_at' => is_string($key['last_used_at'] ?? null) ? $key['last_used_at'] : null,
        ];
    }
}
