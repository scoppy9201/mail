Personalization supports dot-notation object paths, Liquid filters, and inline conditionals:

```php
$template = "Hello {{ contact.first_name | capitalize }}! Member since {{ contact.created_at | date: 'F Y' }}. Balance: {{ account.balance | currency: 'USD' }}. {% if contact.is_vip %}Your VIP bonus is ready.{% else %}Upgrade today.{% endif %}";

$interpolated = MailBuilder::interpolate($template, [
    'contact' => [
        'first_name' => 'alexandra',
        'created_at' => '2026-03-15 10:00:00',
        'is_vip' => true,
    ],
    'account' => [
        'balance' => 1250.00,
    ],
]);
```

Built-in tags are `{{unsubscribe_url}}`, `{{current_year}}`, and `{{web_view_url}}`. Register your application's own tags so they appear in the Filament builder's tag picker and in previews:

```php
use Ommicom\MailBuilder\MergeTags\MergeTagRegistry;

// In a service provider's register() method
$this->callAfterResolving(MergeTagRegistry::class, function (MergeTagRegistry $registry): void {
    $registry->register('Customer', [
        '{{customer.first_name}}' => 'Customer first name',
        '{{customer.plan}}' => 'Subscription plan',
    ], [
        // Sample values used when previewing templates
        'customer' => ['first_name' => 'Alex', 'plan' => 'Pro'],
    ]);
});
```

Available Filters:
- `capitalize`, `title`, `lower`, `upper`, `trim`
- `date: 'Format'` (PHP `date()` formatting)
- `currency: 'USD'`
- `number: 2` (decimal places)
- `pluralize: 'item', 'items'`
- `truncate: 50`
- `default: 'fallback value'`, or just `| "fallback value"`
- `raw` (see below)

**Escaping.** `TemplateMailable` (the transactional send) HTML-escapes every value that comes from the data you pass in, where it lands
in the message's HTML: a name or a note a customer typed cannot add markup or a link to your email. Text you wrote in the template,
including a `default` fallback, is left as written. If a value really is markup you trust (an order table you built), say so in the
template: `{{ order_table | raw }}`. The plain-text part and the subject are text and are not escaped; the subject is always one line,
and `unsubscribe_url` / `listUnsubscribeUrl` must be an http(s) or mailto address to become a `List-Unsubscribe` header.

The `raw` filter is honored only for a template string you wrote. `TemplateMailable` accepts it when you pass an HTML string, and
ignores it (the value is escaped) when you pass a document or slot arrays, because a tenant user authored those. The same goes for
`compileDocument()` with `interpolate: true`, which always escapes and never honors `raw`. `MailBuilder::interpolate()` and
`MergeTagInterpolator::interpolate()` ignore `raw` unless you pass `allowRaw: true`; never do that for HTML a tenant user authored.

`MailBuilder::interpolate($content, $context)` does not escape (callers that escape their own values rely on that); pass
`escape: true` to escape.

Conditionals (`{% if %}`) work in text and in `body_text`, one block at a time: blocks must be balanced and cannot be nested, or the email is rejected. They are not supported in the raw `html` slot; see [Security](/docs/security). To show content to part of the audience, prefer the slot's visibility rules.
