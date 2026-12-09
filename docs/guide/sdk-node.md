`@ommicom/mail` is a typed client for the [REST API](/docs/rest-api). It works in Node.js 18+, Bun, Deno and browsers, with no dependencies.

## Install

```bash
npm install @ommicom/mail
```

## Render an email

```ts
import { OmmicomMail, slot } from '@ommicom/mail';

const mail = new OmmicomMail({
  baseUrl: 'http://127.0.0.1:8000',
  apiKey: process.env.OMMICOM_API_KEY,
});

const { html, text } = await mail.render({
  subject: 'Welcome aboard',
  slots: [
    slot.header({ brand_name: 'Ommicom' }),
    slot.hero({ title: 'Hi there', button_text: 'Get started', button_url: 'https://example.com' }),
    slot.footer({ company_name: 'Ommicom' }),
  ],
}, { text: true });
```

Send `html` and `text` with Nodemailer, Resend, SES or any other provider.

## Methods

| Method | Endpoint | Returns |
| --- | --- | --- |
| `render(doc, { text })` | `POST /api/v1/renders` | `{ html, text }` |
| `audit(doc)` | `POST /api/v1/audits` | The audit report |
| `schema()` | `GET /api/v1/slots` | Block types and fields |
| `health()` | `GET /api/v1/health` | `true` when the server is up |

## Errors

Failed calls throw `OmmicomError` with `status` and, for `422`, `errors` keyed by field (`slots.0.data.url`).

```ts
try {
  await mail.render(doc);
} catch (error) {
  if (error instanceof OmmicomError && error.status === 422) console.log(error.errors);
}
```
