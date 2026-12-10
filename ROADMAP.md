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

### 1.3 — "Every email I send is a little different for each person"

| Problem | Answer |
| --- | --- |
| Typing tags by hand, and typos in them | Type `{{` in any field and pick from your contacts' fields |
| "Hi {{contact.first_name}}" reaching a customer | Preview as a contact; missing values listed, and checked by the pre-send audit; `\| "fallback"` shorthand |
| One email for free and paying customers | Show a block only to contacts that match a rule |
| Cart and order emails | Repeat a block for each item of a list |

### 1.4 — "Our brand keeps drifting"

| Problem | Answer |
| --- | --- |
| Every email has slightly different colours and footers | A brand kit set once, used by every email, template, render and audit |
| Ready-made templates are not in our colours | They take the brand colour when applied; changing it changes the open email |
| Someone deleted the legal footer | Lock blocks: no edit, move or delete |
| Emails that break in dark mode | Dark preview, a dark-mode audit check, and a dark editor |
| Too much clicking | Keyboard shortcuts and a shortcut sheet |

### 1.5 — "Getting the email out of the tool is manual"

| Problem | Answer |
| --- | --- |
| Downloading HTML to test it | Send test from the editor: SMTP, SES, Mailgun, Postmark, or an offline outbox |
| Not knowing how Outlook or Gmail will show it | Inbox previews for six mail apps, computed locally |
| The CRM does not know a template changed | Signed webhooks on every template and brand change |
| One key in `.env` that can do everything | Scoped API keys stored hashed on the server |
| Calling the API by hand | Node, PHP and .NET SDKs cover templates, sends, keys and webhooks; a publish workflow for npm, NuGet, Packagist |

### 1.6 — "The AI should know our brand and our past emails"

| Problem | Answer |
| --- | --- |
| AI copy ignores our brand | Prompts carry the brand kit and saved emails |
| Asking for a small change rewrites everything | Rewrite one block: shorter, friendlier, more formal, translate |
| Weak or spammy subject lines | Subject ideas, each checked like the pre-send audit |
| The skill drifts from the editor | Regenerated from each release's build and attached to it |

Also on `main` since 1.2: the pre-send results dialog, one font across the editor with its own checkboxes and selects, and the new favicon.

## Next

Each version lists the problem, what ships, and how we know it is done.

### 2.0 — "We work on emails as a team"

- Version history with diff and restore.
- Comments on blocks; review and approve before sending.
- Roles: who may edit, who may only fill in content.
- Live presence: see who else is editing a template.

**Done when:** two people review one template, one approves, and the history shows who changed what.

## Not planned

- Sending bulk campaigns or managing contact lists: Ommicom builds emails; CRMs and sending services send them.
- A hosted cloud service: Ommicom runs on your machine or your server.
