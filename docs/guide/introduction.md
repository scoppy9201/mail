Ommicom Mail lets you build an email from responsive blocks, check it before it goes out, and compile it to HTML that renders the same in Gmail, Apple Mail and Outlook.

Without it, a good-looking email means hand-written tables, inline styles and `<!--[if mso]>` comments, tested again in every client each time something changes.

![The drag-and-drop editor](/assets/editor.png)

## Where it runs

::: tabs
== Laravel
Install the PHP package and compile emails in your own app. Nothing else runs at send time.

```bash
composer require ommicom/mail
```
== Other stacks
Run the small Laravel API in `apps/api` and call it from Node.js, React, .NET or any PHP app through the SDKs.

```bash
php apps/api/artisan serve      # http://127.0.0.1:8000/api/v1
```
== Editor only
Drop the `<ommicom-mail-editor>` web component into any page. It needs a schema URL and a preview URL, nothing else.

```html
<ommicom-mail-editor schema-url="/api/v1/slots" preview-url="/api/v1/previews"></ommicom-mail-editor>
```
:::

## What it does

- **31 blocks.** Header, hero, text, buttons, columns, product cards, pricing, countdown, social links, footer and more. Each one collapses to full width on phones and keeps its layout in Outlook.
- **A drag-and-drop editor.** The preview is rendered by the same compiler that builds the email, so what you see is what is sent.
- **Merge tags.** `{{ contact.first_name | default: "there" }}`, dates, currency and `{% if %}` blocks.
- **Pre-send audits.** Unsubscribe link, alt text, contrast, Gmail clipping, Outlook support and DNS records, with a score.
- **Many outputs.** Inlined HTML, plain text, AMP for Email and MJML, and import from HTML or MJML.

## Requirements

| | Version |
| --- | --- |
| PHP | 8.3 or later |
| Laravel | 12 or 13 |
| Node.js (web app and JS SDKs only) | 18 or later |
| .NET (SDK only) | 8 or later |

## Where to go next

- [Quickstart](/docs/quickstart): your first email in five minutes.
- [Install](/docs/install): every way to set it up, on each OS.
- [Editor](/docs/editor): add the drag-and-drop editor to your admin.
