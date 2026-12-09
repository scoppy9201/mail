`ommicom/mail-client` calls the [REST API](/docs/rest-api) from any PHP 8.1+ app: Symfony, WordPress or plain PHP. It has no dependencies. In a Laravel app, use the [package](/docs/quickstart) directly instead.

## Install

```bash
composer require ommicom/mail-client
```

## Render an email

```php
use Ommicom\MailClient\Client;
use Ommicom\MailClient\Slot;

$mail = new Client('http://127.0.0.1:8000', getenv('OMMICOM_API_KEY') ?: null);

['html' => $html, 'text' => $text] = $mail->render([
    'subject' => 'Welcome aboard',
    'slots' => [
        Slot::header(['brand_name' => 'Ommicom']),
        Slot::hero(['title' => 'Hi there']),
        Slot::footer(['company_name' => 'Ommicom']),
    ],
], text: true);
```

## Methods

| Method | Endpoint |
| --- | --- |
| `render(array $doc, bool $text = false)` | `POST /api/v1/renders` |
| `audit(array $doc)` | `POST /api/v1/audits` |
| `schema()` | `GET /api/v1/slots` |
| `health()` | `GET /api/v1/health` |

Errors throw `OmmicomException` with the status code and field errors.
