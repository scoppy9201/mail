# Roadmap

What is planned after 1.0. Order can change; follow progress in the [issues](https://github.com/scoppy9201/mail/issues).

## Phase 1 — Project foundations (1.0.1) ✅

- Code of conduct, contributing guide, security policy, support page.
- Issue forms (bug, feature, template) and a pull request template.
- Dependabot for Composer, npm and GitHub Actions.
- README rewrite and this roadmap.

## Phase 2 — Template management (1.1) ✅

- Save, rename, update, duplicate and delete your own templates (REST: `/api/v1/templates`, or the browser when there is no server).
- Template categories, search and thumbnails in the editor.
- Import and export templates as JSON.
- More built-in templates: order confirmation, password reset, invoice, re-engagement.

## Phase 3 — Dynamic content (1.2)

- Merge-tag picker in every text field, with sample data to preview with.
- Conditional blocks (`show if contact.plan == "pro"`) and loops over lists such as cart items.
- Custom variables defined per workspace.

## Phase 4 — CRM integration (1.3)

- API keys with scopes, stored in the database instead of a single env key.
- Webhooks when a template is saved or published.
- Send through SMTP, Amazon SES, Mailgun or Postmark, with a test send from the editor.
- Publish the SDKs to npm, NuGet and Packagist.

## Phase 5 — Collaboration and quality (2.0)

- Version history and restore for each template.
- Comments on blocks and shared brand kits (colours, fonts, logo).
- Dark-mode preview and spam / accessibility scores in the audit.
- Hosted CI for the full Pest matrix.
