# Roadmap

Each release answers real problems people have with email tools. A release ships only when a whole problem is solved; small fixes go to `main` without a release.

Follow progress in the [issues](https://github.com/scoppy9201/mail/issues). Suggest a problem with the feature request form.

## Done

### 1.0 — "I need emails that look right everywhere"

- 31 responsive blocks that keep their layout in Outlook, Gmail and Apple Mail.
- Pre-send audit, merge tags, HTML / text / MJML / AMP export, REST API and SDKs.

### 1.1 — "I rebuild the same email every week"

- Save, update, rename, duplicate, search, import and export your own templates.

### 1.2 — "It is heavy, needs internet, and I can't put it in my own app"

| Problem | Answer |
| --- | --- |
| Old laptops and small servers struggle | OPcache, cached answers, gzip, site files without Laravel: about 10× more requests per second, half the memory |
| One user can overload the server | Rate limit per IP, body size limit, bounded cache |
| Installing PHP is a hurdle | Portable downloads with PHP included for Windows, macOS and Linux |
| No internet at the office or on the road | Self-hosted fonts, service worker, everything renders locally |
| "Our CRM needs an email editor" | `/embed` iframe, `embed.js` with `Ommicom.mount()`, the web component, a plain-form mode |
| Starting from a blank page | 36 ready-made templates in 16 categories, with filters |
| "I can't design, and I can't pay for AI" | AI tab: free through any chat app, offline with a local model, or your own key; a skill and JSON Schema for any AI |

## Next

### 1.3 — "Every email I send is a little different for each person"

- Merge-tag picker in every text field, with sample contacts to preview with.
- Conditional blocks (`show if contact.plan == "pro"`) and loops over lists such as cart items.
- Preview as a specific contact; warn about tags with no value.

### 1.4 — "Our brand keeps drifting"

- Brand kits: colours, fonts, logo and footer saved once, applied to every template.
- Lock blocks so a template's structure cannot be broken by accident.
- Dark-mode preview and checks.

### 1.5 — "Getting the email out of the tool is manual"

- Send a test email from the editor (SMTP, Amazon SES, Mailgun, Postmark).
- Webhooks when a template is saved, so a CRM picks up the change.
- Scoped API keys stored on the server, instead of one key in `.env`.
- SDKs published to npm, NuGet and Packagist.

### 2.0 — "We work on emails as a team"

- Version history with diff and restore.
- Comments on blocks, review and approve before sending.
- Roles: who may edit, who may only fill in content.
