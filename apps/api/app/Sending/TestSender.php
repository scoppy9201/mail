<?php

declare(strict_types=1);

namespace Ommicom\Api\Sending;

use Illuminate\Support\Facades\Http;
use RuntimeException;
use Symfony\Component\Mailer\Transport;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;

/**
 * Sends test emails. OMMICOM_MAIL_TRANSPORT picks the way out:
 *
 *   outbox    (default) writes an .eml file to storage/app/outbox: works offline, open it in any mail app
 *   smtp      OMMICOM_SMTP_DSN, e.g. smtp://user:pass@smtp.example.com:587
 *   ses       Amazon SES over SMTP: OMMICOM_SES_REGION, OMMICOM_SES_USERNAME, OMMICOM_SES_PASSWORD (SMTP credentials)
 *   mailgun   OMMICOM_MAILGUN_DOMAIN, OMMICOM_MAILGUN_KEY, OMMICOM_MAILGUN_REGION (us or eu)
 *   postmark  OMMICOM_POSTMARK_TOKEN
 *
 * The sender is OMMICOM_MAIL_FROM (default "Ommicom Mail <test@ommicom.local>").
 */
final class TestSender
{
    public const TRANSPORTS = ['outbox', 'smtp', 'ses', 'mailgun', 'postmark'];

    public function transport(): string
    {
        $transport = strtolower((string) env('OMMICOM_MAIL_TRANSPORT', 'outbox'));

        return in_array($transport, self::TRANSPORTS, true) ? $transport : 'outbox';
    }

    public function from(): string
    {
        return (string) env('OMMICOM_MAIL_FROM', 'Ommicom Mail <test@ommicom.local>');
    }

    /** What is missing before this transport can send: an empty list when it is ready. */
    public function missing(): array
    {
        $need = match ($this->transport()) {
            'smtp' => ['OMMICOM_SMTP_DSN'],
            'ses' => ['OMMICOM_SES_REGION', 'OMMICOM_SES_USERNAME', 'OMMICOM_SES_PASSWORD'],
            'mailgun' => ['OMMICOM_MAILGUN_DOMAIN', 'OMMICOM_MAILGUN_KEY'],
            'postmark' => ['OMMICOM_POSTMARK_TOKEN'],
            default => [],
        };

        return array_values(array_filter($need, fn (string $name): bool => (string) env($name, '') === ''));
    }

    /**
     * @param  list<string>  $to
     * @return array{transport: string, message_id: string|null, file?: string}
     */
    public function send(array $to, string $subject, string $html, ?string $text): array
    {
        if (($missing = $this->missing()) !== []) {
            throw new RuntimeException('Sending is not set up: set '.implode(', ', $missing).'.');
        }

        $email = (new Email)
            ->from(Address::create($this->from()))
            ->to(...array_map(fn (string $address): Address => new Address($address), $to))
            ->subject($subject)
            ->html($html);

        if ($text !== null && $text !== '') {
            $email->text($text);
        }

        $email->getHeaders()->addTextHeader('X-Ommicom-Test', '1');

        return match ($this->transport()) {
            'smtp' => $this->smtp($email, (string) env('OMMICOM_SMTP_DSN')),
            'ses' => $this->smtp($email, sprintf(
                'smtp://%s:%s@email-smtp.%s.amazonaws.com:587',
                rawurlencode((string) env('OMMICOM_SES_USERNAME')),
                rawurlencode((string) env('OMMICOM_SES_PASSWORD')),
                preg_replace('/[^a-z0-9-]/', '', strtolower((string) env('OMMICOM_SES_REGION'))),
            ), 'ses'),
            'mailgun' => $this->mailgun($email, $to, $subject, $html, $text),
            'postmark' => $this->postmark($to, $subject, $html, $text),
            default => $this->outbox($email),
        };
    }

    /** @return array{transport: string, message_id: string|null} */
    private function smtp(Email $email, string $dsn, string $name = 'smtp'): array
    {
        $sent = Transport::fromDsn($dsn)->send($email);

        return ['transport' => $name, 'message_id' => $sent?->getMessageId()];
    }

    /**
     * @param  list<string>  $to
     * @return array{transport: string, message_id: string|null}
     */
    private function mailgun(Email $email, array $to, string $subject, string $html, ?string $text): array
    {
        $host = strtolower((string) env('OMMICOM_MAILGUN_REGION', 'us')) === 'eu' ? 'api.eu.mailgun.net' : 'api.mailgun.net';
        $domain = rawurlencode((string) env('OMMICOM_MAILGUN_DOMAIN'));
        $response = Http::asForm()->withBasicAuth('api', (string) env('OMMICOM_MAILGUN_KEY'))->timeout(15)
            ->post("https://{$host}/v3/{$domain}/messages", array_filter([
                'from' => $this->from(),
                'to' => $to,
                'subject' => $subject,
                'html' => $html,
                'text' => $text,
                'h:X-Ommicom-Test' => '1',
            ]));

        if (! $response->successful()) {
            throw new RuntimeException('Mailgun refused the email: '.mb_substr($response->body(), 0, 300));
        }

        return ['transport' => 'mailgun', 'message_id' => $response->json('id')];
    }

    /**
     * @param  list<string>  $to
     * @return array{transport: string, message_id: string|null}
     */
    private function postmark(array $to, string $subject, string $html, ?string $text): array
    {
        $response = Http::withHeaders(['X-Postmark-Server-Token' => (string) env('OMMICOM_POSTMARK_TOKEN'), 'Accept' => 'application/json'])->timeout(15)
            ->post('https://api.postmarkapp.com/email', array_filter([
                'From' => $this->from(),
                'To' => implode(',', $to),
                'Subject' => $subject,
                'HtmlBody' => $html,
                'TextBody' => $text,
                'MessageStream' => (string) env('OMMICOM_POSTMARK_STREAM', 'outbound'),
                'Headers' => [['Name' => 'X-Ommicom-Test', 'Value' => '1']],
            ]));

        if (! $response->successful()) {
            throw new RuntimeException('Postmark refused the email: '.($response->json('Message') ?? mb_substr($response->body(), 0, 300)));
        }

        return ['transport' => 'postmark', 'message_id' => $response->json('MessageID')];
    }

    /** @return array{transport: string, message_id: string|null, file: string} */
    private function outbox(Email $email): array
    {
        $directory = (string) env('OMMICOM_OUTBOX_PATH', storage_path('app/outbox'));

        if (! is_dir($directory)) {
            mkdir($directory, 0775, true);
        }

        $id = bin2hex(random_bytes(8)).'@ommicom.local';
        $email->getHeaders()->addIdHeader('Message-ID', $id);
        $file = $directory.'/'.date('Ymd-His').'-'.substr($id, 0, 8).'.eml';
        file_put_contents($file, $email->toString());

        return ['transport' => 'outbox', 'message_id' => $id, 'file' => basename($file)];
    }
}
