<?php

declare(strict_types=1);

namespace Ommicom\Api\Webhooks;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

/**
 * Sends an event to every webhook that wants it. Each request carries
 *
 *   X-Ommicom-Event:      template.updated
 *   X-Ommicom-Delivery:   evt_…
 *   X-Ommicom-Signature:  t=<unix time>,v1=<hex HMAC-SHA256 of "<t>.<body>" with the endpoint's secret>
 *
 * Deliveries run after the response has been sent, with a short timeout and one retry, and are logged.
 */
final class WebhookDispatcher
{
    public function __construct(private readonly WebhookStore $store) {}

    /** @param  array<string, mixed>  $data */
    public function dispatch(string $event, array $data): void
    {
        $hooks = array_filter($this->store->endpoints(), fn (array $hook): bool => in_array('*', $hook['events'], true) || in_array($event, $hook['events'], true));

        if ($hooks === []) {
            return;
        }

        $payload = ['id' => 'evt_'.Str::lower(Str::random(16)), 'event' => $event, 'created_at' => now()->toIso8601String(), 'data' => $data];

        app()->terminating(function () use ($hooks, $payload): void {
            foreach ($hooks as $hook) {
                $this->deliver($hook, $payload);
            }
        });
    }

    /**
     * Send one payload now and log it.
     *
     * @param  array<string, mixed>  $hook
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed> the delivery record
     */
    public function deliver(array $hook, array $payload): array
    {
        $body = (string) json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $time = time();
        $headers = [
            'Content-Type' => 'application/json',
            'User-Agent' => 'Ommicom-Webhooks/1',
            'X-Ommicom-Event' => (string) $payload['event'],
            'X-Ommicom-Delivery' => (string) $payload['id'],
            'X-Ommicom-Signature' => self::signature((string) $hook['secret'], $time, $body),
        ];
        $status = 0;
        $error = null;

        // The address is checked again at send time (DNS may have changed), and redirects are not followed.
        if (! WebhookStore::validUrl((string) $hook['url'])) {
            $error = 'The URL points to a link-local or metadata address.';
        }

        for ($attempt = 1; $error === null && $attempt <= 2; $attempt++) {
            try {
                $response = Http::withHeaders($headers)->timeout(5)->connectTimeout(3)->withoutRedirecting()->withBody($body, 'application/json')->post((string) $hook['url']);
                $status = $response->status();
                $error = $response->successful() ? null : "HTTP {$status}";
            } catch (Throwable) {
                // Not the exception text: it could describe internal hosts to whoever reads the log.
                $error = 'No answer (connection failed or timed out).';
            }

            if ($error === null) {
                break;
            }
        }

        $delivery = [
            'id' => $payload['id'],
            'webhook_id' => $hook['id'],
            'event' => $payload['event'],
            'url' => $hook['url'],
            'status' => $status,
            'ok' => $error === null,
            'error' => $error === null ? null : mb_substr($error, 0, 300),
            'at' => now()->toIso8601String(),
        ];

        $this->store->record($delivery);

        return $delivery;
    }

    public static function signature(string $secret, int $time, string $body): string
    {
        return 't='.$time.',v1='.hash_hmac('sha256', $time.'.'.$body, $secret);
    }

    /** Check a received signature header; for receivers written in PHP. */
    public static function verify(string $secret, string $header, string $body, int $toleranceSeconds = 300): bool
    {
        if (preg_match('/^t=(\d+),v1=([0-9a-f]{64})$/', $header, $m) !== 1 || abs(time() - (int) $m[1]) > $toleranceSeconds) {
            return false;
        }

        return hash_equals(hash_hmac('sha256', $m[1].'.'.$body, $secret), $m[2]);
    }
}
