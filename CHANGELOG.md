# Changelog

All notable changes to `ommicom/mail` are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Nothing yet.

## [1.6.0] - 2026-12-10

The AI knows your brand and your past emails, and can change one block instead of the whole email.

### Added

- **Rewrite one block**: in the AI tab choose *The selected block*, then **Shorter**, **Friendlier**, **More formal**, **Translate** or your own request. Only the block's text changes; colours, links, images and list lengths are kept, locked blocks are refused, and Undo restores it in one step.
- **Subject line ideas**: five subject lines with preview text, each checked like the pre-send audit's subject check (length, spam words, repeated punctuation, ALL-CAPS). Click one to use it.
- **Brand-aware prompts**: every AI prompt includes the brand kit (company, colours, font) and the names and subjects of up to eight saved templates.
- Each release attaches the AI skill (`ommicom-email-skill.zip`) and `email-document.schema.json`, regenerated from that build's blocks.

### Changed

- The skill in `skills/ommicom-email` is regenerated: the cart reminder example matches the current template.

## [1.5.0] - 2026-12-10

From the editor to the inbox: test sends, inbox previews, webhooks and scoped keys, so a CRM can do the whole loop with the SDK.

### Added

- **Send test** in the editor and `POST /api/v1/sends`: up to five addresses, as the contact being previewed, `[Test]` before the subject. Through SMTP, Amazon SES, Mailgun or Postmark (`OMMICOM_MAIL_TRANSPORT`), or by default into an offline outbox of `.eml` files.
- **Inbox previews**: the email as Apple Mail, Gmail (web and app), Outlook for Windows, Outlook in dark mode and an iPhone show it, worked out locally from what each app drops, with a note for each change. `POST /api/v1/inbox-previews`, `InboxSimulator` in the package, and **Inboxes** in the editor.
- **Webhooks** for `template.created`, `template.updated`, `template.deleted` and `brand.updated`, signed with HMAC-SHA256 (`X-Ommicom-Signature`), retried once and logged. Managed through `/api/v1/webhooks` or `OMMICOM_WEBHOOK_URL`.
- **Scoped API keys** stored hashed on the server: `render`, `templates:read`, `templates:write`, `send`, `admin`. `php apps/api/artisan ommicom:key`, `/api/v1/keys`, and `OMMICOM_PUBLIC_SCOPES` for an editor on a private network.
- SDKs: templates, brand, `send`, `inboxPreviews`, keys, webhooks and `verifyWebhook` in Node, PHP and .NET. A workflow publishes them to npm, NuGet and Packagist on each release once their tokens are set.
- Editor attributes `send-url` and `inbox-url`, the `test-sent` event, and `/embed?send=1&inbox=1`. Docs: *Send from your CRM*.

### Changed

- API routes each need a scope. `OMMICOM_API_KEY` keeps working as a key with every scope, and with no keys at all the API stays open.

## [1.4.0] - 2026-12-10

Brand kits and locked blocks: every email on brand, and the parts that must not change stay put.

### Added

- **Brand kit**: logo, company name, address, website, colours and font, set once in the editor (*Brand kit* in the email settings) and used by every email. Colours and font apply where an email sets none; the logo and company details fill empty header and footer fields and the `{{company.*}}` tags.
- Ready-made templates take the brand colour in place of their accent colour, and changing the brand colour also changes the open email, in one undo step.
- `GET` and `PUT /api/v1/brand`, kept in `storage/app/brand.json` (`OMMICOM_BRAND_PATH`). Previews, renders and audits use it; a `"brand"` key in the request overrides it. In the package: `mail-builder.brand`, or bind `ommicom.brand`; `BrandKit::applyTo()`.
- Editor attributes `brand-url`, `brand-key`, `no-brand`, the `editor.brand` property and the `brand-change` event.
- **Lock blocks**: a locked block cannot be edited, moved, dragged or deleted. `lock-mode="strict"` hides Unlock. Copies start unlocked.
- **Dark mode**: a Light / Dark preview switch, a *Dark Mode* check in the pre-send audit, and a dark theme for the editor itself (`theme="dark"`, `"light"` or `"auto"`). The Ommicom app follows the site's theme.
- **Keyboard shortcuts**: copy, paste, duplicate, select the block above or below, move, delete, and a shortcut sheet (press `?`).
- Docs: *Brand kit*.

### Fixed

- The dark-mode simulator no longer swaps part of a longer colour value.

## [1.3.0] - 2026-12-10

Personalization: one template, a different email for each person, checked before it goes out.

### Added

- **Merge-tag picker**: type `{{` in any text field of the editor to pick a tag, with arrow keys, Enter and Escape. It offers the fields of your sample contacts, and the item fields inside a repeating block.
- **Preview as a contact**: a toolbar menu renders the email with one contact's data. Three sample contacts are built in; set your own with `editor.contacts`. `editor.previewContext` and the `preview-as` event tell the host which one is shown.
- **Missing values**: while previewing as a contact, a note lists the tags that contact has no value for. Hidden blocks and links the sender fills in are not counted.
- **Show a block to some contacts**: *Personalize* in a block's panel sets a visibility rule. New operators: `in`, `greater_than`, `less_than`; `contains` also matches an item of a list.
- **Repeat a block for each item** of a list (`"repeat": {"each": "cart.items", "as": "item"}`), with `loop.number`, `loop.first`, `loop.last` and `loop.count`. Values from the list are escaped and cannot add merge tags. At most `mail-builder.max_repeat_items` (50) copies.
- **Fallback shorthand**: `{{ contact.first_name | "there" }}`. Encoded quotes (`&quot;`) in a subject or rich text work too.
- `context` on `POST /api/v1/previews`, `/renders` and `/audits`: render or audit the email for one recipient. The audit adds a *Merge Tag Values* check. The Node, PHP and .NET SDKs take it as an option.
- The *Layers* list shows each block's rules. The AI tab and the `ommicom-email` skill know about visibility and repeat; the skill's JSON Schema describes them.
- Template **Cart reminder (personalized)**, for 37 in all. Docs: *Personalization*.

### Changed

- The pre-send check on the site runs for the contact being previewed.
- Context values are rendered so that `{{` and `{%` in them can never be read as tags by a later pass.

### Removed

- The 1.1.1 entry: it was a re-release of 1.1.0 with no changes of its own.

## [1.2.0] - 2026-12-09

Light, offline and embeddable: about 10× more requests per second on half the memory, downloads that need nothing installed, an editor you can put in any app, and 25 more templates.

### Added

- **Portable downloads** with PHP included: `ommicom-mail-windows-x64.zip`, `-macos-arm64`, `-macos-x86_64`, `-linux-x86_64` and `-linux-arm64`. Unpack and run, no installer and no internet. Each one is started and checked on its own OS before release.
- **Embed the editor anywhere**: `/embed` for an `<iframe>`; `embed.js` with `Ommicom.mount()` (`getValue`, `setValue`, `exportHtml`, `onChange`, `onSave`); `<div data-ommicom-editor data-input="#field">` for plain forms; the bare web component at `/assets/ommicom-mail-editor.js`. `OMMICOM_EMBED_ORIGINS` limits which sites may frame it.
- **Template library**: 25 new templates in ten categories (e-commerce, SaaS, education, food and drink, travel, real estate, health, non-profit, seasonal, internal), for 36 in all. Category filters in the Templates tab. Library templates load no remote images.
- **Offline**: fonts are served locally, a service worker keeps the site and block list, and the site can be installed as an app.
- **Load protection**: `OMMICOM_RATE_LIMIT` (300 requests per minute per IP), `OMMICOM_MAX_BODY_KB` (512), `OMMICOM_CACHE_ENTRIES` (400).
- **Write with AI** (AI tab in the editor): describe an email and get it built from your blocks. Free with any chat app (copy the prompt, paste the answer back), offline with Ollama or LM Studio, or with your own key for Gemini, Groq, OpenRouter, OpenAI, Anthropic or any OpenAI-compatible server. Keys stay in the browser; results are undoable.
- **`skills/ommicom-email`**: a skill that teaches any AI the Ommicom document format, with a block reference, a JSON Schema and examples. `scripts/build-skill.mjs` regenerates it from your own blocks.
- `scripts/bench.mjs`, a small load test for the API.
- Docs: *Embed anywhere*, *Performance and offline* and *Write with AI*.

### Changed

- `bin/ommicom` turns on OPcache and caches config, routes and events on each start. It uses `runtime/php` when the download includes it.
- Schema, previews, renders and audits are cached on disk, with `ETag` and `304` for `GET`. JSON over 1 KB is gzipped.
- Site files are served without booting Laravel and are precompressed at build time.
- The website loads 172 KB of JavaScript instead of 407 KB: docs, changelog and download pages load on demand, and images are files instead of inline data.
- The editor cancels preview requests made stale by a newer edit, reuses its last 24 previews and never sends an unchanged document twice.
- The download page and README point to the portable downloads.

### Fixed

- The header block's brand name now follows the block's text colour, so it is readable on dark backgrounds.
- The "We miss you" template used a button style that does not exist.

## [1.1.0] - 2026-12-09

Template management: save your own templates, find them again and move them between installs.

### Added

- `GET/POST /api/v1/templates`, `GET/PATCH/DELETE /api/v1/templates/{id}` and `POST /api/v1/templates/{id}/duplicates`. Templates are JSON files in `storage/app/templates` (`OMMICOM_TEMPLATES_PATH`), so the API still needs no database. They sit behind `OMMICOM_API_KEY` like `renders` and `audits`.
- Editor: **Save as template**, and for each saved template Apply, Update, Rename, Duplicate, Export and Delete.
- Editor: search across saved and ready-made templates by name, description and category.
- Editor: import and export templates as JSON files. Imports that use unknown blocks are refused.
- Editor: `templates-url` stores templates on the server; without it they stay in the browser's localStorage (`templates-key`). A custom store can be set with `editor.adapter.templates`. The element fires `templates-change`.
- Four ready-made templates: order confirmation, password reset, monthly invoice and "We miss you". A new Transactional category.

### Changed

- GitHub Actions: checkout v7, setup-node v7, setup-dotnet v6, action-gh-release v3.
- esbuild 0.28.2 for the website build.

## [1.0.1] - 2026-12-09

Project housekeeping. No code changes to the package, API or editor.

### Added

- Code of conduct, contributing guide, security policy and support page in `.github/`.
- Issue forms for bug reports, feature requests and template requests, and a pull request template.
- Dependabot updates for Composer, npm and GitHub Actions.
- A roadmap of the next releases in `ROADMAP.md`.

### Changed

- Rewrote the README with a feature overview, quick start, badges and SDK table.

## [1.0.0] - 2026-12-09

The first release of Ommicom Mail: a Laravel package that builds responsive, Outlook-safe emails from blocks, checks them before they go out, and compiles them to HTML. It also ships a REST API, a website with docs and an editor, and SDKs for Node.js, React, .NET and PHP.

Requires PHP 8.3+ and Laravel 12 or 13.

### Added

#### Blocks and compiler

- 31 responsive blocks in seven groups: structure, content, columns and layout, commerce, engagement, data and feeds, and advanced. Every block collapses to full width on phones and keeps its layout in Outlook through MSO conditional tables.
- `MailBuilder::compile()` turns a list of slots or an `EmailDocument` into inlined HTML. `MailBuilder::plainText()` builds the plain-text part.
- `AmpEmailCompiler` for AMP for Email, with an HTML fallback.
- Export to HTML, plain text, MJML or a ZIP package with `TemplatePackageExporter`.
- Import from raw HTML or MJML into native blocks.
- Themes and typography: five presets (Corporate Slate, Midnight Indigo, Emerald SaaS, Warm Sunset, Monochrome Minimal), Google Fonts imports and Outlook fallback font stacks.
- Custom blocks. Implement `CustomSlotType` and register it with `SlotRegistry`. A custom block compiles, validates, previews and appears in the schema and the Filament builder like a built-in one.
- `SlotSchemaRegistry::toArray()` describes every block and field, so editors can build their forms from it.

#### Personalization

- Liquid-style merge tags such as `{{ contact.first_name | default: "there" }}`, with filters for upper, lower, capitalize, date, currency, number and pluralize.
- `{% if %}`, `{% else %}` and `{% endif %}` blocks in text fields. A tag structure that cannot render safely throws `InvalidMergeTagStructureException` instead of producing broken HTML.
- Per-block visibility rules for audience targeting.

#### Checks before sending

- `MailBuilder::audit()` scores an email from 0 to 100 and gives a fix for every failed check. It checks the unsubscribe link, subject line, image alt text, mailing address, Gmail clipping, Outlook support and render performance.
- WCAG 2.1 AA contrast checks for text and buttons.
- DNS checks for SPF, DMARC and BIMI.
- A dark mode simulator and an adapter interface for device screenshots (Outlook Windows, Apple Mail, Gmail Android).

#### Sending

- `TemplateMailable` sends through any Laravel mailer. It adds the plain-text part and RFC 8058 one-click unsubscribe headers, and embeds local images as CID attachments.
- Gmail actions markup (`GmailActionCompiler`).

#### Editors

- `<ommicom-mail-editor>`, a drag-and-drop editor built as a web component with no framework. It has a block palette, a structure list and a settings panel, and its live preview is rendered by the real compiler. It supports undo and redo, a mobile preview, keyboard shortcuts for every action and screen reader announcements.
- Seven ready-made marketing templates in the editor's Templates tab: welcome, newsletter, product launch, flash sale, abandoned cart, event invitation and feedback request.
- Email settings in the editor: subject line and preview text with length counters, a live inbox preview and one-click merge tags.
- Optional editor routes (`mail-builder.editor.routes`) for the schema and the preview, behind middleware you choose.
- A Filament builder component (`EmailSlotBuilder`) and a Filament field (`MailEditor`) that embeds the drag-and-drop editor in a form.

#### REST API, website and SDKs

- `apps/api`: a small Laravel app with a stateless REST API at `/api/v1`. It has `GET /health`, `GET /slots`, `POST /previews`, `POST /renders` and `POST /audits`, with open CORS and an optional `OMMICOM_API_KEY` bearer key.
- `apps/web`: a Vue 3 website with the home page, the full editor at `/editor`, the docs at `/docs` and this changelog.
- SDKs that call the REST API:
  - `@ommicom/mail` for Node.js, Bun and Deno
  - `@ommicom/mail-react`, with a provider, hooks and an `<EmailPreview>` component
  - `Ommicom.Mail` for .NET 8+
  - `ommicom/mail-client` for PHP apps that do not use Laravel
- A download bundle for macOS, Windows and Linux: unpack it and run `bin/ommicom`. The site, editor and API then run as one PHP process with about 30 MB of RAM, with no Node or database.
- `workbench`: a Vue 3 demo of the editor and a Filament demo, for working on the package.

### Security

- Rich text and raw HTML go through `symfony/html-sanitizer`. Scripts, event handlers and unsafe CSS are removed.
- URLs must use an allowed scheme (`mail-builder.url_schemes`). Anything else, such as `javascript:`, becomes `#`. Image fields allow only safe schemes and raster `data:` images, never SVG.
- Colors in themes and blocks are checked, and an invalid value falls back to the default.
- Size limits: `raw_html_max_bytes` (100 KB per field) and `max_document_bytes` (1.5 MB per email).
- Feed blocks fetch only public addresses. They do not follow redirects, they time out, and they ignore responses over 1 MB.
- The editor preview runs in a sandboxed iframe and is never sent as an email.

[Unreleased]: https://github.com/scoppy9201/mail/compare/v1.6.0...HEAD
[1.6.0]: https://github.com/scoppy9201/mail/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/scoppy9201/mail/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/scoppy9201/mail/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/scoppy9201/mail/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/scoppy9201/mail/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/scoppy9201/mail/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/scoppy9201/mail/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/scoppy9201/mail/releases/tag/v1.0.0
