---
name: ommicom-email
description: Write marketing and transactional emails as Ommicom Mail JSON documents (responsive, Outlook-safe blocks). Use when asked to draft, redesign or translate an email, newsletter, promotion, receipt or notification for the Ommicom editor or REST API.
---

# Writing emails for Ommicom Mail

Ommicom Mail builds emails from blocks. You write a JSON document; Ommicom turns it into responsive HTML that renders in Outlook, Gmail and Apple Mail.

## Output

Answer with **one JSON object** and nothing else:

```json
{
  "subject": "max 60 characters",
  "preview_text": "max 90 characters, shown after the subject in the inbox",
  "slots": [
    { "type": "header", "data": { "brand_name": "{{company.name}}" } },
    { "type": "hero", "data": { "title": "…", "subtitle": "…", "button_text": "…", "button_url": "https://…" } },
    { "type": "footer", "data": { "company_name": "{{company.name}}", "unsubscribe_url": "{{unsubscribe_url}}" } }
  ]
}
```

The full contract is in [email-document.schema.json](email-document.schema.json). Every block and field is in [reference/blocks.md](reference/blocks.md).

## Rules

1. Use only the block types and field names in the reference. Leave out fields you do not need.
2. Start with `header`, end with `footer`. Most emails need 4 to 8 blocks.
3. One main call to action. Put it in the `hero` or a `button` block.
4. Subject under 60 characters, preview text under 90. No ALL CAPS, no "!!!".
5. No remote images unless the user gives URLs.
6. Write in the user's language. Short sentences, clear verbs.
7. Merge tags are written {{contact.first_name | "there"}} (the quoted text is the fallback), {{company.name}}, {{unsubscribe_url}}. Use them for personal details; never invent real names or addresses. A slot may also have "visibility": {"field": "contact.plan", "operator": "equals", "value": "pro"} (operators: equals, not_equals, contains, in, greater_than, less_than, is_empty, is_not_empty) to show it only to some recipients, and "repeat": {"each": "cart.items", "as": "item"} to render it once per item of a list, using {{item.name}} and {{loop.number}} in its fields. Use these only when the request needs them.
8. Rich-text fields take simple HTML: `<p>`, `<h2>`, `<h3>`, `<strong>`, `<em>`, `<a>`, `<ul>`, `<li>`.

## When editing an existing email

Keep every block and field the user did not ask to change, and return the whole document.

## Using the result

- **Editor:** AI tab → paste into "Paste the AI answer" → Apply. Or Templates → Import a `.json` file.
- **REST API:** `POST /api/v1/renders` with the document returns `{ html, text }`; `POST /api/v1/audits` checks it before sending.
- **embed.js:** `editor.setValue(document)`.

## Examples

- [Welcome](examples/welcome.json): Greet new sign-ups and point them to the first step.
- [Flash sale](examples/flash-sale.json): Coupon, countdown and best sellers to drive urgent purchases.
- [Order confirmation](examples/order-confirmation.json): Confirm a purchase with the receipt and what happens next.
- [Cart reminder (personalized)](examples/cart-reminder.json): Lists each item in the contact's cart, with a perk only Pro members see. Try "Preview as".
