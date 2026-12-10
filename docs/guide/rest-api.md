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
| `GET` | `/api/v1/templates` | Saved templates (`?q=`, `?category=`) | ✓ |
| `POST` | `/api/v1/templates` | Save a template | ✓ |
| `GET` | `/api/v1/templates/{id}` | One template, with its document | ✓ |
| `PATCH` | `/api/v1/templates/{id}` | Rename, recategorise or replace the document | ✓ |
| `POST` | `/api/v1/templates/{id}/duplicates` | Copy a template | ✓ |
| `DELETE` | `/api/v1/templates/{id}` | Delete a template | ✓ |

## Authentication

Each endpoint needs a scope: renders and audits `render`, reading templates and the brand `templates:read`, changing them `templates:write`, test sends `send`, keys and webhooks `admin`. With no keys set at all the API is open. See [Send from your CRM](/docs/crm-integration#1-keys-with-scopes).

Set `OMMICOM_API_KEY` in `apps/api/.env`, or create scoped keys, to protect the API. Clients then send:

```
Authorization: Bearer <OMMICOM_API_KEY>
```

A missing or wrong key returns `401 {"message": "Missing or wrong API key."}`, and a key without the scope `403`. Leave both unset for local development.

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

Theme keys ending in `_color` must be a hex, `rgb()/hsl()` or named colour; anything else falls back to the default. URLs must use an allowed scheme (`http`, `https`, `mailto`, `tel`, …) or are replaced with `#`. Merge tags such as `{{contact.first_name}}` are kept as written unless the request has a `context`. A slot may carry `"visibility": {"field", "operator", "value"}` and `"repeat": {"each", "as"}`.

## Endpoints

### `GET /api/v1/health`

`200 {"status": "ok", "version": "v1"}`

### `GET /api/v1/slots`

The block schema, the same as `SlotSchemaRegistry::toArray()`.

### `POST /api/v1/previews`

Body: the document, and an optional `"context"` to preview as a recipient. Returns `200 {"html": "…"}`, with each block wrapped in a `data-ommicom-slot` marker. Only the editor's sandboxed iframe should use it. Never send this HTML.

### `POST /api/v1/renders`

Body: the document, plus an optional `"options": {"text": true}`. Add `"context"`, one recipient's data, to render the email for that recipient: merge tags filled in (values escaped), blocks with a `visibility` rule left out when it does not match, and blocks with a `repeat` rule rendered once per item. See [Personalization](/docs/personalization).

`200 {"html": "<!DOCTYPE html>…", "text": "plain-text fallback or null"}`

### `POST /api/v1/audits`

Body: the document. Returns the pre-send report from `EmailPreFlightAuditor`: score, status and one entry per check (accessibility, size and Gmail clipping, links, dark mode, client support…). With a `"context"`, it also checks for merge tags that have no value for that recipient (`merge_tag_values`).

## Brand kit

### `GET /api/v1/brand`

`200 {"brand": {"name", "logo_url", "company": {…}, "theme": {…}}}`; an empty brand when none is saved.

### `PUT /api/v1/brand`

Body: the brand. Saved in `apps/api/storage/app/brand.json` (set `OMMICOM_BRAND_PATH` to move it) and used by every preview, render and audit from then on. A `"brand"` key in the body of those requests overrides it for one request. See [Brand kit](/docs/brand-kit).

## Sending, inbox previews, keys and webhooks

| Endpoint | Scope | Does |
| --- | --- | --- |
| `GET /api/v1/sends` | `send` | The test-send transport and what it still needs |
| `POST /api/v1/sends` | `send` | `{to: [...], document \| template_id, context?, subject?}`: send a test email |
| `POST /api/v1/inbox-previews` | `render` | The document, optional `clients`: `{data: [{id, name, engine, width, html, notes}]}` |
| `GET`, `POST /api/v1/keys`, `DELETE /api/v1/keys/{id}` | `admin` | API keys: `{name, scopes}`; the key is returned once |
| `GET`, `POST /api/v1/webhooks`, `DELETE /api/v1/webhooks/{id}` | `admin` | Webhooks: `{url, events}`; the secret is returned once |
| `POST /api/v1/webhooks/{id}/tests` | `admin` | Send a `ping` now |

See [Send from your CRM](/docs/crm-integration).

## Templates

Saved templates are JSON files in `apps/api/storage/app/templates` (set `OMMICOM_TEMPLATES_PATH` to move them), so the API still needs no database. Back up that folder to keep them.

### `POST /api/v1/templates`

```json
{
  "name": "Black Friday 2026",
  "category": "Promotion",
  "description": "Main campaign",
  "document": { "subject": "48 hours only", "slots": [{ "type": "hero", "data": { "title": "Up to 50% off" } }] }
}
```

`201` with `Location: /api/v1/templates/{id}` and the template:

```json
{ "data": { "id": "01M9DMBPBNECG1Q49CM6XBRQGA", "name": "Black Friday 2026", "category": "Promotion", "description": "Main campaign", "document": { … }, "created_at": "2026-12-09T14:47:14+00:00", "updated_at": "2026-12-09T14:47:14+00:00" } }
```

`name` (max 120) and `document.slots` (max 200 blocks) are required; `category` defaults to `Saved`.

### `GET /api/v1/templates`

`200 {"data": [ … ]}`, newest first. Each entry has the fields above without `document`, plus `subject` and `blocks` (the block count). Filter with `?q=` (name and description) and `?category=`.

### `GET`, `PATCH`, `DELETE /api/v1/templates/{id}`

`GET` returns the full template. `PATCH` takes any of `name`, `category`, `description` and `document`. `DELETE` returns `204`. An unknown id returns `404`.

### `POST /api/v1/templates/{id}/duplicates`

Copies the template as "*name* (copy)", or with the `name` you send. Returns `201`.

## Errors

`422` with Laravel field errors, so an editor can point at the field:

```json
{ "message": "The selected slots.0.type is invalid.", "errors": { "slots.0.type": ["The selected slots.0.type is invalid."] } }
```
