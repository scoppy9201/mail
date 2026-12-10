<?php

declare(strict_types=1);

namespace Ommicom\Api\Webhooks;

use Illuminate\Support\Str;
use InvalidArgumentException;
use Ommicom\Api\Support\JsonFile;

/**
 * Webhook endpoints (storage/app/webhooks.json), plus OMMICOM_WEBHOOK_URL / OMMICOM_WEBHOOK_SECRET from the
 * environment. Each one gets the events it asked for, signed with its own secret.
 */
final class WebhookStore
{
    public const EVENTS = ['template.created', 'template.updated', 'template.deleted', 'brand.updated'];

    private readonly JsonFile $file;

    private readonly JsonFile $log;

    public function __construct(?string $path = null)
    {
        $path ??= (string) env('OMMICOM_WEBHOOKS_PATH', storage_path('app/webhooks.json'));
        $this->file = new JsonFile($path);
        $this->log = new JsonFile(dirname($path).'/webhook-deliveries.json');
    }

    /** @return list<array<string, mixed>> without secrets */
    public function all(): array
    {
        return array_map(fn (array $hook): array => self::public($hook), $this->endpoints());
    }

    /**
     * Every endpoint, secrets included: the stored ones and the one from the environment.
     *
     * @return list<array{id: string, url: string, events: list<string>, secret: string, created_at: string|null, from_env?: bool}>
     */
    public function endpoints(): array
    {
        $hooks = [];

        foreach ($this->file->read() as $hook) {
            // A hand-edited record without a URL or secret is skipped rather than sent unsigned.
            if (is_array($hook) && is_string($hook['url'] ?? null) && is_string($hook['secret'] ?? null) && $hook['secret'] !== '') {
                $hooks[] = [...$hook, 'id' => (string) ($hook['id'] ?? ''), 'events' => array_values(array_filter((array) ($hook['events'] ?? ['*']), 'is_string'))];
            }
        }

        $url = (string) env('OMMICOM_WEBHOOK_URL', '');

        // The environment endpoint needs a secret too, or anyone could forge its requests.
        if ($url !== '' && (string) env('OMMICOM_WEBHOOK_SECRET', '') !== '') {
            $hooks[] = ['id' => 'env', 'url' => $url, 'events' => ['*'], 'secret' => (string) env('OMMICOM_WEBHOOK_SECRET', ''), 'created_at' => null, 'from_env' => true];
        }

        return $hooks;
    }

    /**
     * @param  list<string>  $events  event names, or `*`
     * @return array<string, mixed> the endpoint, with its secret: shown only now
     */
    public function create(string $url, array $events = ['*']): array
    {
        if (! self::validUrl($url)) {
            throw new InvalidArgumentException('The webhook URL must be an http or https URL.');
        }

        foreach ($events as $event) {
            if ($event !== '*' && ! in_array($event, self::EVENTS, true)) {
                throw new InvalidArgumentException("Unknown event [{$event}]. Use: ".implode(', ', self::EVENTS).' or *.');
            }
        }

        $hook = [
            'id' => 'wh_'.Str::lower(Str::random(12)),
            'url' => $url,
            'events' => array_values(array_unique($events === [] ? ['*'] : $events)),
            'secret' => 'whsec_'.bin2hex(random_bytes(24)),
            'created_at' => now()->toIso8601String(),
        ];

        $this->file->update(fn (array $hooks): array => [[...$hooks, $hook], null]);

        return [...self::public($hook), 'secret' => $hook['secret']];
    }

    public function delete(string $id): bool
    {
        return $this->file->update(function (array $hooks) use ($id): array {
            $left = array_values(array_filter($hooks, fn (array $hook): bool => ($hook['id'] ?? null) !== $id));

            return [$left, count($left) !== count($hooks)];
        });
    }

    /** @param  array<string, mixed>  $delivery */
    public function record(array $delivery): void
    {
        // The last 50 deliveries, newest first.
        $this->log->update(fn (array $log): array => [array_slice([$delivery, ...$log], 0, 50), null]);
    }

    /** @return list<array<string, mixed>> */
    public function deliveries(): array
    {
        return array_values($this->log->read());
    }

    /**
     * An http(s) URL that is not a cloud metadata or link-local address. Private hosts are allowed: a CRM on the same
     * network is the usual receiver.
     */
    public static function validUrl(string $url): bool
    {
        if (strlen($url) > 2000 || filter_var($url, FILTER_VALIDATE_URL) === false || preg_match('#^https?://#i', $url) !== 1) {
            return false;
        }

        $host = trim((string) parse_url($url, PHP_URL_HOST), '[]');
        $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);

        foreach ($ips as $ip) {
            if (self::isLinkLocal($ip)) {
                return false;
            }
        }

        return true;
    }

    public static function isLinkLocal(string $ip): bool
    {
        return str_starts_with($ip, '169.254.') || str_starts_with(strtolower($ip), 'fe80:') || $ip === '0.0.0.0' || strtolower($ip) === 'fd00:ec2::254';
    }

    /**
     * @param  array<string, mixed>  $hook
     * @return array<string, mixed>
     */
    private static function public(array $hook): array
    {
        return [
            'id' => (string) ($hook['id'] ?? ''),
            'url' => (string) ($hook['url'] ?? ''),
            'events' => array_values((array) ($hook['events'] ?? ['*'])),
            'created_at' => $hook['created_at'] ?? null,
            'from_env' => (bool) ($hook['from_env'] ?? false),
        ];
    }
}
