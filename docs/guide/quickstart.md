Build an email in code, check it and send it. This takes about five minutes in an existing Laravel app.

## 1. Install

```bash
composer require ommicom/mail
```

## 2. Build the email

```php
use Ommicom\MailBuilder\MailBuilder;

$slots = [
    ['type' => 'header', 'data' => ['brand_name' => 'Ommicom', 'tagline' => 'Product updates']],
    ['type' => 'hero', 'data' => [
        'title' => 'Hi {{ contact.first_name | default: "there" }}',
        'subtitle' => 'Your workspace is ready.',
        'button_text' => 'Open dashboard',
        'button_url' => 'https://example.com/app',
    ]],
    ['type' => 'body_text', 'data' => ['content' => '<p>Here is what to do first.</p>']],
    ['type' => 'footer', 'data' => ['company_name' => 'Ommicom', 'unsubscribe_url' => '{{ unsubscribe_url }}']],
];

$html = MailBuilder::compile($slots);
$text = MailBuilder::plainText($slots);
```

## 3. Check it

```php
$report = MailBuilder::audit($html, ['subject' => 'Welcome aboard']);

$report->score;      // 0–100
$report->toArray();  // every check, with a fix for each one that failed
```

## 4. Send it

```php
use Illuminate\Support\Facades\Mail;
use Ommicom\MailBuilder\Mail\TemplateMailable;

Mail::to($user)->send(new TemplateMailable(subject: 'Welcome aboard', slots: $slots));
```

`TemplateMailable` adds the plain-text part and one-click unsubscribe headers. See [Sending](/docs/sending).

## Next

- Let people edit the email themselves with the [editor](/docs/editor).
- Personalise it with [merge tags](/docs/merge-tags).
- Not on Laravel? Use the [REST API](/docs/rest-api) and an SDK.
