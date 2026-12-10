# Brand kit

Set your colours, font, logo and company details once. Every email then uses them: the ones you open in the editor, the ready-made templates, and every render and audit through the API.

## In the editor

Click an empty spot of the canvas (or press **Esc**) to see the email settings, then open **Brand kit**.

| Field | What it does |
| --- | --- |
| Logo URL | Fills the logo of any header block that has none |
| Company name, postal address, website | Fill empty footer fields, and the `{{company.name}}`, `{{company.address}}` and `{{company.website}}` tags |
| Buttons and links, headings, text, backgrounds | The email's colours, wherever the email does not set its own |
| Font | The email's font, from fonts every mail app has or falls back from |

Changes show in the preview straight away. **Save brand for all emails** keeps them on the server (or in this browser, when the editor has no `brand-url`).

- A ready-made template takes your brand colour in place of its own accent colour when you apply it.
- Changing the brand colour also changes it in the open email, in one undo step.
- The email's own **General styles** still win over the brand, so one email can differ when it must.

## Where it is kept

| Setup | Storage |
| --- | --- |
| Ommicom app, `/editor` and `/embed?templates=server` | `apps/api/storage/app/brand.json` (set `OMMICOM_BRAND_PATH` to move it) |
| `<ommicom-mail-editor brand-url="/api/v1/brand">` | Your server, through `GET` and `PUT` on that URL |
| `<ommicom-mail-editor>` with no `brand-url` | This browser's `localStorage` (`brand-key` sets the key), sent with each preview |
| Laravel package | `config('mail-builder.brand')`, or bind `ommicom.brand` to a `BrandKit` |

Add `no-brand` to the element to hide the brand kit.

## The brand in JSON

```json
{
    "name": "Fieldwork",
    "logo_url": "https://example.com/logo.png",
    "company": { "name": "Fieldwork Coffee", "address": "12 Main Street, Springfield", "website": "https://example.com" },
    "theme": { "primary_color": "#e11d48", "heading_color": "#0f172a", "text_color": "#334155", "font_family": "Georgia, Times, serif" }
}
```

Unknown keys are dropped, colours must be hex, values are at most 300 characters and the logo must be an `http(s)` image URL.

- `GET /api/v1/brand` returns `{"brand": {…}}`; `PUT /api/v1/brand` saves one.
- `POST /api/v1/previews`, `/renders` and `/audits` use the saved brand. Send `"brand": {…}` with the document to use another one for that request.

In PHP:

```php
use Ommicom\MailBuilder\Brand\BrandKit;

$brand = BrandKit::fromArray(config('mail-builder.brand') ?? []);
$document = $brand->applyTo(EmailDocument::fromArray($payload));
```

## Lock blocks

Select a block and click **Lock** in its panel. A locked block cannot be edited, moved, dragged or deleted, by mouse or keyboard; its copy (Duplicate, Ctrl/⌘ + C) starts unlocked. Lock the footer of a template to keep the legal text and unsubscribe link in place.

Locks are saved in the document as `"locked": true` on the slot. With `lock-mode="strict"` the editor hides the Unlock button, so only whoever writes the template JSON can change them.

## Dark mode

- **Light / Dark** in the toolbar previews the email as mail apps that invert colours show it.
- The pre-send check has a **Dark mode** entry: it warns when the email does not declare light and dark colour schemes, and about transparent logos that can disappear on a dark background.
- `theme="dark"` (or `"auto"`, to follow the system) gives the editor itself a dark look. The Ommicom app follows the site's theme.

## Keyboard shortcuts

Press **?** in the editor, or click ⌨ in the toolbar, for the list.

| Keys | Action |
| --- | --- |
| Ctrl/⌘ + Z, Ctrl/⌘ + Shift + Z | Undo, redo |
| Ctrl/⌘ + C, V, D | Copy, paste after, duplicate the selected block |
| Delete | Delete the selected block |
| ↑ / ↓ | Select the block above or below |
| Alt + ↑ / ↓ | Move the selected block |
| Esc | Back to the email settings |
