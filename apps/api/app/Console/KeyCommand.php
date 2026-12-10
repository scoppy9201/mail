<?php

declare(strict_types=1);

namespace Ommicom\Api\Console;

use Illuminate\Console\Command;
use InvalidArgumentException;
use Ommicom\Api\Auth\ApiKeyStore;

/** `php apps/api/artisan ommicom:key create "CRM" --scope=templates:write --scope=send`, `list`, `delete key_…`. */
final class KeyCommand extends Command
{
    protected $signature = 'ommicom:key {action=list : create, list or delete} {name? : the key name, or the id to delete} {--scope=* : a scope; repeat for several, or * for all}';

    protected $description = 'Create, list or delete Ommicom API keys';

    public function handle(ApiKeyStore $keys): int
    {
        return match ($this->argument('action')) {
            'create' => $this->create($keys),
            'delete' => $this->delete($keys),
            default => $this->list($keys),
        };
    }

    private function create(ApiKeyStore $keys): int
    {
        try {
            $created = $keys->create((string) ($this->argument('name') ?? 'CLI key'), array_values((array) $this->option('scope')) ?: ['*']);
        } catch (InvalidArgumentException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info('Created '.$created['record']['id'].' with scopes: '.implode(', ', $created['record']['scopes']));
        $this->line('Key (shown once, keep it safe): '.$created['key']);

        return self::SUCCESS;
    }

    private function delete(ApiKeyStore $keys): int
    {
        if (! $keys->delete((string) $this->argument('name'))) {
            $this->error('No such key.');

            return self::FAILURE;
        }

        $this->info('Deleted.');

        return self::SUCCESS;
    }

    private function list(ApiKeyStore $keys): int
    {
        $this->table(['id', 'name', 'prefix', 'scopes', 'last used'], array_map(fn (array $k): array => [$k['id'], $k['name'], $k['prefix'].'…', implode(', ', $k['scopes']), $k['last_used_at'] ?? 'never'], $keys->all()));

        return self::SUCCESS;
    }
}
