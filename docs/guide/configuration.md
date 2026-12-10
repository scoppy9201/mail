`config/mail-builder.php` sets the default layout theme (width, fonts, colors) and the footer identity used when a slot doesn't provide one:

```env
MAIL_BUILDER_COMPANY_NAME="Acme Inc."   # defaults to APP_NAME
MAIL_BUILDER_ADDRESS="123 Example St, Springfield"
```

`raw_html_max_bytes` (default `100000`) is the largest a rich text or raw HTML field may be, and `max_document_bytes` (default `1500000`) is the largest the slots of one email may add up to; see [Security](/docs/security).

CAN-SPAM and similar laws require a physical mailing address in marketing email, so set `MAIL_BUILDER_ADDRESS` or pass `address` to each footer slot.

`max_repeat_items` (default `50`) caps how many copies a repeating block renders; see [Personalization](/docs/personalization).

`brand` sets a brand kit for every render: theme colours and font under each email's own theme, the logo and company details for empty header and footer fields, and the `{{company.*}}` tags. Leave it `null` for none, or bind `ommicom.brand` to a `BrandKit` to load it from somewhere else; see [Brand kit](/docs/brand-kit).

```php
'brand' => [
    'logo_url' => 'https://example.com/logo.png',
    'company' => ['name' => 'Acme Inc.', 'address' => '123 Example St, Springfield'],
    'theme' => ['primary_color' => '#e11d48', 'font_family' => 'Georgia, Times, serif'],
],
```
