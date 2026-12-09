<?php

declare(strict_types=1);

namespace Ommicom\MailBuilder\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Mail\Mailables\Headers;
use Illuminate\Queue\SerializesModels;
use Ommicom\MailBuilder\Data\EmailDocument;
use Ommicom\MailBuilder\MailBuilder;
use Ommicom\MailBuilder\Support\HtmlUrlScrubber;
use Ommicom\MailBuilder\Transport\CidImageEmbedder;

class TemplateMailable extends Mailable
{
    use Queueable, SerializesModels;

    public string $compiledHtml;

    public string $compiledPlainText;

    /**
     * @param  EmailDocument|list<array<string, mixed>>|string  $template
     * @param  array<string, mixed>  $data
     * @param  list<array<string, mixed>>  $customAttachments
     */
    public function __construct(
        EmailDocument|array|string $template,
        public array $data = [],
        public ?string $subjectLine = null,
        public ?string $fromEmail = null,
        public ?string $fromName = null,
        public ?string $replyToEmail = null,
        public ?string $listUnsubscribeUrl = null,
        public array $customAttachments = [],
        public bool $embedCidImages = false,
    ) {
        $subject = $this->subjectLine;

        $hostAuthored = is_string($template);

        if ($template instanceof EmailDocument) {
            $html = MailBuilder::compile($template);
            $plain = MailBuilder::plainText($template);
            $subject = $subject ?? $template->subject ?? 'Important Update';
        } elseif (is_array($template)) {
            $html = MailBuilder::compile($template, ['subject' => $subject ?? 'Important Update']);
            $plain = MailBuilder::plainText($template);
        } else {
            $html = $template;
            $plain = MailBuilder::plainText($template);
        }

        $this->compiledHtml = HtmlUrlScrubber::scrub(MailBuilder::interpolate($html, $this->data, escape: true, allowRaw: $hostAuthored));
        $this->compiledPlainText = MailBuilder::interpolate($plain, $this->data);
        $this->subjectLine = $subject !== null
            ? trim((string) preg_replace('/[\x00-\x1F\x7F]+/u', ' ', MailBuilder::interpolate($subject, $this->data)))
            : 'Important Update';

        if ($this->embedCidImages) {
            $embedResult = CidImageEmbedder::embed($this->compiledHtml);
            $this->compiledHtml = $embedResult['html'];
            foreach ($embedResult['attachments'] as $cidAtt) {
                $this->customAttachments[] = [
                    'name' => $cidAtt['name'],
                    'data' => $cidAtt['data'],
                    'mime' => $cidAtt['mime'],
                ];
            }
        }
    }

    public function envelope(): Envelope
    {
        $from = null;
        if (! empty($this->fromEmail)) {
            $from = new Address($this->fromEmail, $this->fromName ?? config('mail.from.name'));
        }

        $replyTo = ! empty($this->replyToEmail) ? [new Address($this->replyToEmail)] : [];

        return new Envelope(
            from: $from,
            replyTo: $replyTo,
            subject: $this->subjectLine,
        );
    }

    public function headers(): Headers
    {
        $unsub = $this->listUnsubscribeUrl ?? ($this->data['unsubscribe_url'] ?? null);

        // The List-Unsubscribe header carries an address a mailbox provider may call: only an http(s) or mailto address, with nothing
        // in it that could end the header value or add another.
        if (! empty($unsub) && is_string($unsub) && preg_match('~^(?:https?://|mailto:)[^\s<>"\'\x00-\x1F\x7F]+$~i', $unsub) === 1) {
            return new Headers(
                text: [
                    'List-Unsubscribe-Post' => 'List-Unsubscribe=One-Click',
                    'List-Unsubscribe' => "<{$unsub}>",
                ]
            );
        }

        return new Headers;
    }

    public function content(): Content
    {
        return new Content(
            htmlString: $this->compiledHtml,
        );
    }

    /**
     * Get the attachments for the message.
     *
     * @return array<int, Attachment>
     */
    public function attachments(): array
    {
        $built = [];
        foreach ($this->customAttachments as $att) {
            $name = (string) ($att['name'] ?? 'attachment');
            $mime = isset($att['mime']) ? (string) $att['mime'] : null;

            if (! empty($att['path']) && is_string($att['path'])) {
                $item = Attachment::fromPath($att['path'])->as($name);
                if ($mime !== null) {
                    $item->withMime($mime);
                }
                $built[] = $item;
            } elseif (! empty($att['data'])) {
                $data = is_string($att['data']) ? $att['data'] : '';
                $isBase64 = (bool) ($att['is_base64'] ?? false);
                $content = $isBase64 ? (base64_decode($data) ?: $data) : $data;

                $item = Attachment::fromData(fn () => $content, $name);
                if ($mime !== null) {
                    $item->withMime($mime);
                }
                $built[] = $item;
            }
        }

        return $built;
    }
}
