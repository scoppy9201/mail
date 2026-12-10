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

### Since 1.2 (on `main`)

- Pre-send results open in a dialog with a score ring, grouped checks and counts.
- The editor uses one font everywhere, with its own checkboxes, switches and selects; tabs stay on one line.
- Favicon from the Ommicom mark.

## Next

Each version lists the problem, what ships, and how we know it is done.

### 1.3 — "Every email I send is a little different for each person"

- Merge-tag picker in every text field (`{{` opens it), with sample contacts.
- Preview as a chosen contact; warn about tags that have no value.
- Conditional blocks (`show if contact.plan == "pro"`) and repeat blocks over lists such as cart items.
- Fallbacks: `{{ first_name | "there" }}`.

**Done when:** one template sends a correct cart email to three sample contacts with different data, and the audit flags a missing value.

### 1.4 — "Our brand keeps drifting"

- Brand kits: colours, fonts, logo, buttons and footer saved once, applied to every template.
- Lock blocks or whole sections so a template's structure cannot be broken by accident.
- Dark-mode preview, dark-mode checks in the audit, and a dark theme for the editor itself.
- Keyboard shortcuts (copy, paste, move, delete, duplicate) and a shortcut sheet.

**Done when:** changing the brand colour once updates every template, and a locked footer cannot be removed.

### 1.5 — "Getting the email out of the tool is manual"

- Send a test email from the editor (SMTP, Amazon SES, Mailgun, Postmark).
- Inbox previews across clients, rendered locally where possible.
- Webhooks when a template is saved, so a CRM picks up the change.
- Scoped API keys stored on the server, instead of one key in `.env`.
- SDKs published to npm, NuGet and Packagist.

**Done when:** a CRM can embed the editor, save a template, receive the webhook and send it, using only the published SDK.

### 1.6 — "The AI should know our brand and our past emails"

- The AI tab uses the brand kit and saved templates as context.
- Rewrite one block (shorter, friendlier, translate) instead of the whole email.
- Subject-line and preview-text suggestions, checked by the audit.
- The skill and JSON Schema regenerate on every release.

**Done when:** "make this friendlier" changes one block, in the brand's colours, and Undo restores it.

### 2.0 — "We work on emails as a team"

- Version history with diff and restore.
- Comments on blocks; review and approve before sending.
- Roles: who may edit, who may only fill in content.
- Live presence: see who else is editing a template.

**Done when:** two people review one template, one approves, and the history shows who changed what.

## Not planned

- Sending bulk campaigns or managing contact lists: Ommicom builds emails; CRMs and sending services send them.
- A hosted cloud service: Ommicom runs on your machine or your server.
