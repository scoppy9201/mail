The Laravel app in `apps/api` serves a small, stateless JSON API. Every SDK in `/sdks` is a thin client for it, and the web editor in `apps/web` uses it too.

```bash
composer install
php apps/api/artisan serve          # http://127.0.0.1:8000
```

Base URL: `http://127.0.0.1:8000/api/v1`. Requests and responses are JSON (send `Accept: application/json`). CORS is open on `/api/*`, and there is no CSRF or session.

| Method | Path | Purpose | Key |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Server status | – |
| `GET` | `/api/v1/slots` | Block types and their fields | – |
| `POST` | `/api/v1/previews` | Editor preview HTML, with slot markers | – |
| `POST` | `/api/v1/renders` | Final email HTML, plus plain text if asked | ✓ |
| `POST` | `/api/v1/audits` | Pre-send audit report | ✓ |

## Authentication

Set `OMMICOM_API_KEY` in `apps/api/.env` to protect `renders` and `audits`. Clients then send:

```
Authorization: Bearer <OMMICOM_API_KEY>
```

A missing or wrong key returns `401 {"message": "Missing or wrong API key."}`. Leave it empty for local development.

## The email document

```json
{
  "subject": "Welcome aboard",
  "preview_text": "Optional inbox preview line",
  "theme": {
    "primary_color": "#4f8a2a",
    "heading_color": "#13210d",
    "container_width": 600
  },
  "slots": [
    { "type": "header",    "data": { "brand_name": "Ommicom", "tagline": "Product updates" } },
    { "type": "hero",      "data": { "title": "Hi there", "subtitle": "…", "button_text": "Get started", "button_url": "https://example.com" } },
    { "type": "body_text", "data": { "content": "<p>Rich text, sanitized on the server.</p>" } },
    { "type": "button",    "data": { "text": "Open", "url": "https://example.com", "style": "primary" } },
    { "type": "features",  "data": { "heading": "Why", "items": [{ "icon": "⚡", "title": "Fast", "text": "…" }] } },
    { "type": "divider",   "data": {} },
    { "type": "footer",    "data": { "company_name": "Ommicom", "address": "1 Main St", "unsubscribe_url": "{{unsubscribe_url}}" } }
  ]
}
```

Field names match the PHP package. `GET /api/v1/slots` lists every block and field the server supports.

Theme keys ending in `_color` must be a hex, `rgb()/hsl()` or named colour; anything else falls back to the default. URLs must use an allowed scheme (`http`, `https`, `mailto`, `tel`, …) or are replaced with `#`. Merge tags such as `{{contact.first_name}}` are kept as written.

## Endpoints

### `GET /api/v1/health`

`200 {"status": "ok", "version": "v1"}`

### `GET /api/v1/slots`

The block schema, the same as `SlotSchemaRegistry::toArray()`.

### `POST /api/v1/previews`

Body: the document. Returns `200 {"html": "…"}`, with each block wrapped in a `data-ommicom-slot` marker. Only the editor's sandboxed iframe should use it. Never send this HTML.

### `POST /api/v1/renders`

Body: the document, plus an optional `"options": {"text": true}`.

`200 {"html": "<!DOCTYPE html>…", "text": "plain-text fallback or null"}`

### `POST /api/v1/audits`

Body: the document. Returns the pre-send report from `EmailPreFlightAuditor`: score, status and one entry per check (accessibility, size and Gmail clipping, links, dark mode, client support…).

## Errors

`422` with Laravel field errors, so an editor can point at the field:

```json
{ "message": "The selected slots.0.type is invalid.", "errors": { "slots.0.type": ["The selected slots.0.type is invalid."] } }
```
