<?php

declare(strict_types=1);

namespace Ommicom\MailClient;

/**
 * Client for the Ommicom Mail HTTP API (/api/v1). No dependencies: uses PHP's HTTP stream wrapper.
 *
 *     $mail = new Client('http://127.0.0.1:8000', getenv('OMMICOM_API_KEY') ?: null);
 *     $result = $mail->render(['subject' => 'Hi', 'slots' => [Slot::hero(['title' => 'Hello'])]], text: true);
 */
final class Client
{
    /** @var callable(string, string, array<string, string>, ?string): array{int, string} */
    private $transport;

    public function __construct(
        private readonly string $baseUrl = 'http://127.0.0.1:8000',
        private readonly ?string $apiKey = null,
        private readonly float $timeout = 15.0,
        ?callable $transport = null,
    ) {
        $this->transport = $transport ?? $this->streamTransport(...);
    }

    /**
     * @param  array<string, mixed>  $document  {subject?, preview_text?, theme?, slots: list<array{type: string, data?: array}>}
     * @return array{html: string, text: ?string}
     */
    public function render(array $document, bool $text = false, ?array $context = null): array
    {
        return $this->request('POST', '/renders', [...$document, ...($context !== null ? ['context' => $context] : []), 'options' => ['text' => $text]]);
    }

    /** @return array{score: int, status: string, html_size_bytes: int, checks: list<array<string, mixed>>} */
    public function audit(array $document, ?array $context = null): array
    {
        return $this->request('POST', '/audits', [...$document, ...($context !== null ? ['context' => $context] : [])]);
    }

    // Templates -------------------------------------------------------------------------------------------------

    /** @return list<array<string, mixed>> newest first, without documents */
    public function templates(string $query = '', string $category = ''): array
    {
        $params = http_build_query(array_filter(['q' => $query, 'category' => $category]));

        return $this->request('GET', '/templates'.($params !== '' ? '?'.$params : ''))['data'];
    }

    /** @return array<string, mixed> */
    public function template(string $id): array
    {
        return $this->request('GET', '/templates/'.rawurlencode($id))['data'];
    }

    /**
     * @param  array<string, mixed>  $document
     * @return array<string, mixed>
     */
    public function createTemplate(string $name, array $document, ?string $category = null, ?string $description = null): array
    {
        return $this->request('POST', '/templates', array_filter(['name' => $name, 'document' => $document, 'category' => $category, 'description' => $description], fn ($v) => $v !== null))['data'];
    }

    /**
     * @param  array{name?: string, document?: array<string, mixed>, category?: string, description?: string}  $changes
     * @return array<string, mixed>
     */
    public function updateTemplate(string $id, array $changes): array
    {
        return $this->request('PATCH', '/templates/'.rawurlencode($id), $changes)['data'];
    }

    /** @return array<string, mixed> */
    public function duplicateTemplate(string $id, ?string $name = null): array
    {
        return $this->request('POST', '/templates/'.rawurlencode($id).'/duplicates', $name !== null ? ['name' => $name] : [])['data'];
    }

    public function deleteTemplate(string $id): void
    {
        $this->request('DELETE', '/templates/'.rawurlencode($id));
    }

    // Brand, sending, inbox previews ------------------------------------------------------------------------------

    /** @return array<string, mixed> */
    public function brand(): array
    {
        return $this->request('GET', '/brand')['brand'];
    }

    /**
     * @param  array<string, mixed>  $brand
     * @return array<string, mixed>
     */
    public function saveBrand(array $brand): array
    {
        return $this->request('PUT', '/brand', $brand)['brand'];
    }

    /**
     * Send a test email of a document or a saved template ("[Test]" before the subject, up to 5 addresses).
     *
     * @param  string|list<string>  $to
     * @param  array<string, mixed>|null  $document
     * @return array{transport: string, message_id: ?string, file?: string, to: list<string>}
     */
    public function send(string|array $to, ?array $document = null, ?string $templateId = null, ?array $context = null, ?string $subject = null): array
    {
        return $this->request('POST', '/sends', array_filter([
            'to' => (array) $to,
            'document' => $document,
            'template_id' => $templateId,
            'context' => $context,
            'subject' => $subject,
        ], fn ($v) => $v !== null))['data'];
    }

    /**
     * @param  array<string, mixed>  $document
     * @param  list<string>|null  $clients
     * @return list<array{id: string, name: string, engine: string, width: int, html: string, notes: list<string>}>
     */
    public function inboxPreviews(array $document, ?array $context = null, ?array $clients = null): array
    {
        return $this->request('POST', '/inbox-previews', [...$document, ...array_filter(['context' => $context, 'clients' => $clients], fn ($v) => $v !== null)])['data'];
    }

    // Keys and webhooks (admin scope) -----------------------------------------------------------------------------

    /** @return list<array<string, mixed>> */
    public function keys(): array
    {
        return $this->request('GET', '/keys')['data'];
    }

    /**
     * @param  list<string>  $scopes  render, templates:read, templates:write, send, admin or *
     * @return array<string, mixed> the key record, with `key`: shown only now
     */
    public function createKey(string $name, array $scopes): array
    {
        $result = $this->request('POST', '/keys', ['name' => $name, 'scopes' => $scopes]);

        return [...$result['data'], 'key' => $result['key']];
    }

    public function deleteKey(string $id): void
    {
        $this->request('DELETE', '/keys/'.rawurlencode($id));
    }

    /** @return list<array<string, mixed>> */
    public function webhooks(): array
    {
        return $this->request('GET', '/webhooks')['data'];
    }

    /**
     * @param  list<string>  $events  template.created, template.updated, template.deleted, brand.updated or *
     * @return array<string, mixed> with `secret`: shown only now
     */
    public function createWebhook(string $url, array $events = ['*']): array
    {
        return $this->request('POST', '/webhooks', ['url' => $url, 'events' => $events])['data'];
    }

    public function deleteWebhook(string $id): void
    {
        $this->request('DELETE', '/webhooks/'.rawurlencode($id));
    }

    /**
     * Check a webhook from Ommicom and return its payload. `$signature` is the X-Ommicom-Signature header, `$body` the
     * raw request body.
     *
     * @return array{id: string, event: string, created_at: string, data: array<string, mixed>}
     */
    public static function verifyWebhook(string $secret, ?string $signature, string $body, int $toleranceSeconds = 300): array
    {
        if (preg_match('/^t=(\d+),v1=([0-9a-f]{64})$/', (string) $signature, $m) !== 1) {
            throw new OmmicomException('Missing or malformed X-Ommicom-Signature header.', 400);
        }
        if (abs(time() - (int) $m[1]) > $toleranceSeconds) {
            throw new OmmicomException('The webhook signature is too old.', 400);
        }
        if (! hash_equals(hash_hmac('sha256', $m[1].'.'.$body, $secret), $m[2])) {
            throw new OmmicomException('The webhook signature does not match.', 400);
        }

        return json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    }

    /** @return array<string, mixed> */
    public function schema(): array
    {
        return $this->request('GET', '/slots');
    }

    public function health(): bool
    {
        try {
            return ($this->request('GET', '/health')['status'] ?? null) === 'ok';
        } catch (OmmicomException) {
            return false;
        }
    }

    /** @return array<string, mixed> */
    private function request(string $method, string $path, ?array $body = null): array
    {
        $headers = ['Accept' => 'application/json'];
        if ($body !== null) {
            $headers['Content-Type'] = 'application/json';
        }
        if ($this->apiKey) {
            $headers['Authorization'] = 'Bearer '.$this->apiKey;
        }

        $url = rtrim($this->baseUrl, '/').'/api/v1'.$path;
        [$status, $raw] = ($this->transport)($method, $url, $headers, $body === null ? null : json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));

        if ($status === 204) {
            return [];
        }

        $payload = json_decode($raw, true);
        $payload = is_array($payload) ? $payload : [];

        if ($status < 200 || $status >= 300) {
            throw new OmmicomException($payload['message'] ?? "Request failed with status {$status}", $status, $payload['errors'] ?? []);
        }

        return $payload;
    }

    /** @return array{int, string} */
    private function streamTransport(string $method, string $url, array $headers, ?string $body): array
    {
        $lines = [];
        foreach ($headers as $name => $value) {
            $lines[] = "{$name}: {$value}";
        }

        $context = stream_context_create(['http' => [
            'method' => $method,
            'header' => implode("\r\n", $lines),
            'content' => $body ?? '',
            'timeout' => $this->timeout,
            'ignore_errors' => true,
        ]]);

        $raw = @file_get_contents($url, false, $context);
        if ($raw === false) {
            throw new OmmicomException("Cannot reach Ommicom at {$this->baseUrl}", 0);
        }

        $status = 0;
        foreach ($http_response_header ?? [] as $line) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m)) {
                $status = (int) $m[1];
            }
        }

        return [$status, $raw];
    }
}
