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
