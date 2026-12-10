# Send from your CRM

Embed the editor in your CRM, keep templates on the Ommicom server, get told when one changes, and send it to a contact. Everything below runs on your own server and works offline until you choose a real mail service.

## 1. Keys with scopes

With no keys the API is open, which suits a laptop. On a shared server, create one key per app, with only what it needs:

```bash
php apps/api/artisan ommicom:key create "Admin" --scope="*"
php apps/api/artisan ommicom:key create "CRM" --scope=templates:write --scope=send
php apps/api/artisan ommicom:key list
```

| Scope | Allows |
| --- | --- |
| `render` | Renders, audits, inbox previews |
| `templates:read` | Read templates and the brand kit |
| `templates:write` | Also save, change and delete them (includes `templates:read`) |
| `send` | Test emails |
| `admin` | Keys and webhooks |

A key is shown once and stored only as a SHA-256 hash in `storage/app/api-keys.json`. `OMMICOM_API_KEY` in `.env` still works and may do everything. Keys can also be managed through `GET`/`POST /api/v1/keys` and `DELETE /api/v1/keys/{id}` with an `admin` key.

While there are no keys, managing keys and webhooks, and test sends through a real mail service, only answer requests from the server itself (`127.0.0.1`): create the first key there. A keys file that cannot be read makes the API answer `503` rather than open up.

Once keys exist, every request needs one, except `GET /api/v1/slots` and `POST /api/v1/previews`, which the editor needs and which only render a preview. The Ommicom website and an editor embedded with `/embed` call the API from the browser without a key: give them what they need with `OMMICOM_PUBLIC_SCOPES=render,templates:write` on a private network, give the element an `api-key` attribute with a key limited to what its users may do (anyone with the page can read it), or put your CRM's own login in front of Ommicom.

## 2. Webhooks

```js
import { OmmicomMail } from '@ommicom/mail';

const admin = new OmmicomMail({ baseUrl: 'https://mail.internal', apiKey: process.env.OMMICOM_ADMIN_KEY });
const hook = await admin.webhooks.create('https://crm.internal/ommicom', ['template.created', 'template.updated']);
// Store hook.secret: it is only returned now.
```

Events: `template.created`, `template.updated`, `template.deleted`, `brand.updated`, and `ping` from `POST /api/v1/webhooks/{id}/tests`. Each request carries:

```
X-Ommicom-Event: template.updated
X-Ommicom-Delivery: evt_…
X-Ommicom-Signature: t=1796878550,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with the secret>
```

```json
{ "id": "evt_…", "event": "template.updated", "created_at": "2026-12-10T05:00:00+00:00", "data": { "template": { "id": "01M…", "name": "Welcome", "document": { … } } } }
```

Check it with the SDK, on the raw body:

```js
import { verifyWebhook } from '@ommicom/mail';

const event = await verifyWebhook(secret, req.headers['x-ommicom-signature'], rawBody);   // throws when forged or older than 5 minutes
```

PHP: `Client::verifyWebhook($secret, $signature, $body)`. .NET: `OmmicomMailClient.VerifyWebhook(secret, signature, body)`.

Deliveries are sent after the response, with a 5-second timeout and one retry; redirects are not followed, and link-local and cloud metadata addresses are refused. Without PHP-FPM, the worker waits for the deliveries before taking the next request. `GET /api/v1/webhooks` lists the last 50 with their status. One more endpoint for every event can be set with `OMMICOM_WEBHOOK_URL` and `OMMICOM_WEBHOOK_SECRET`.

## 3. Test sends

**Send test** in the editor (with `send-url`), `POST /api/v1/sends`, or the SDK:

```js
const crm = new OmmicomMail({ baseUrl: 'https://mail.internal', apiKey: process.env.OMMICOM_CRM_KEY });
await crm.send({ to: 'me@example.com', templateId: event.data.template.id, context: { contact: { first_name: 'Linh' } } });
```

Up to five addresses; the subject gets `[Test]` in front. `OMMICOM_MAIL_TRANSPORT` picks how it goes out:

| Transport | Settings |
| --- | --- |
| `outbox` (default) | None. Writes an `.eml` file to `storage/app/outbox`; open it in any mail app. Works offline. |
| `smtp` | `OMMICOM_SMTP_DSN=smtp://user:pass@smtp.example.com:587` |
| `ses` | `OMMICOM_SES_REGION`, `OMMICOM_SES_USERNAME`, `OMMICOM_SES_PASSWORD` (SES SMTP credentials) |
| `mailgun` | `OMMICOM_MAILGUN_DOMAIN`, `OMMICOM_MAILGUN_KEY`, `OMMICOM_MAILGUN_REGION` (`us` or `eu`) |
| `postmark` | `OMMICOM_POSTMARK_TOKEN` |

`OMMICOM_MAIL_FROM` sets the sender. `GET /api/v1/sends` says which transport is used and what is missing. For campaigns, render with `/renders` and send through your own service.

## 4. Inbox previews

**Inboxes** in the editor (with `inbox-url`), `POST /api/v1/inbox-previews`, or `mail.inboxPreviews(doc)` shows the email as Apple Mail, Gmail (web and app), Outlook for Windows, Outlook in dark mode and an iPhone show it. The server applies what each app is known to drop (Outlook's Word engine ignores rounded corners, `max-width` and background images; the Gmail app ignores the `<style>` block; Gmail clips emails over 102 KB) and lists each change. It is a close approximation computed locally, not a screenshot.

## 5. The editor in the CRM

```html
<iframe src="https://mail.internal/embed?origin=https://crm.internal&templates=server&send=1&inbox=1"></iframe>
```

See [Embedding](/docs/embedding) for the messages between the page and the editor.

## The whole loop

1. The CRM embeds the editor; a marketer saves a template.
2. Ommicom calls the CRM's webhook with `template.created`.
3. The CRM checks the signature and stores the template id.
4. When a contact qualifies, the CRM renders it (`render(doc, { context })`) and sends it with its own service, or sends a test with `send()`.
