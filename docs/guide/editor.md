An editor for the slots, built as a web component with no framework: `<ommicom-mail-editor>`. It shows the email as it will be sent, with a palette of blocks, a structure list, and a settings panel for the selected block. Drag a block from the palette onto the email, or drag a block to move it. Every action also has a button and a keyboard shortcut, and changes are announced to screen readers. Undo and redo (Ctrl or Cmd + Z, Shift + Z) cover everything.

The editor edits the slot document as data and never touches HTML. The server renders the preview with the same compiler that builds the email, so what you see is what is sent, and the preview cannot be broken by editing. Every slot type is editable (see [Slot schema](/docs/slot-schema)). A slot of a type the editor does not know, such as one from a newer version, is kept as it is: you can move, duplicate and delete it, and its preview is rendered.

**1. Turn on the routes.** The editor needs two routes, a slot schema and a preview. They are off by default, because anyone who can reach them can render email HTML. Switch them on in `config/mail-builder.php` and set your own middleware:

```php
'editor' => [
    'routes' => [
        'enabled' => true,
        'prefix' => 'admin/mail-editor',
        'middleware' => ['web', 'auth'],   // your authentication and authorization
    ],
],
```

**2. Publish the editor files** (plain JavaScript modules and one stylesheet, no build step):

```bash
php artisan vendor:publish --tag=mail-builder-assets
```

**3. Use the element:**

```html
<script type="module" src="/vendor/mail-builder/editor/ommicom-mail-editor.js"></script>

<ommicom-mail-editor id="editor"
    schema-url="/admin/mail-editor/schema"
    preview-url="/admin/mail-editor/preview"></ommicom-mail-editor>

<script type="module">
    const editor = document.getElementById('editor');

    editor.value = { subject: 'News', slots: [{ type: 'hero', data: { title: 'Hello' } }] };
    editor.addEventListener('change', (event) => console.log(event.detail));   // the new document
</script>
```

- `value` is the document, in the shape `EmailDocument::fromArray()` takes: `{subject?, preview_text?, theme?, slots: [{type, data, visibility?, repeat?}]}`. Keys other than `slots` are kept untouched.
- The `change` event carries the new document. With a `name` attribute the element also keeps a hidden input in sync with the JSON, for a plain form post.
- The element's own `change` event is a `CustomEvent`; the browser's native `change` and `input` events from the fields inside the editor do not leave it, so a surrounding form never sees them.
- The page needs `<meta name="csrf-token">` for Laravel's CSRF check; the editor sends it as `X-CSRF-TOKEN`.
- To talk to the server some other way, set `editor.adapter = { loadSchema(), preview(document) }`.

## Personalization

Type `{{` in any field to insert a merge tag, choose a contact in **Preview as** to see their version of the email, and use **Personalize** in a block's panel to show it to some contacts or repeat it for each item of a list. Set your own sample contacts with `editor.contacts`. See [Personalization](/docs/personalization).

## Brand kit, locks, dark mode and shortcuts

- `brand-url="/api/v1/brand"` keeps the brand kit on your server (`GET` and `PUT`); without it the brand stays in `localStorage` under `brand-key`. `no-brand` hides it. `editor.brand` reads or sets it, and `brand-change` fires on each change (`detail.saved` is true after saving).
- **Lock** in a block's panel stops it from being edited, moved or deleted (`"locked": true` in the document). `lock-mode="strict"` hides Unlock.
- `theme="dark"`, `"light"` or `"auto"` sets the editor's own look. **Light / Dark** in the toolbar previews the email in dark mode.
- Press **?** for the keyboard shortcuts: copy, paste, duplicate, move, select and delete blocks.

See [Brand kit](/docs/brand-kit).

`send-url="/api/v1/sends"` adds **Send test** (the `test-sent` event fires after each), and `inbox-url="/api/v1/inbox-previews"` adds **Inboxes**, the email as each mail app shows it. Both send the contact being previewed. See [Send from your CRM](/docs/crm-integration).

## Templates

The **Templates** tab has 37 ready-made emails in 16 categories (onboarding, newsletter, promotion, transactional, lifecycle, events, e-commerce, SaaS, education, food and drink, travel, real estate, health, non-profit, seasonal and internal), with category filters and your own saved templates. Applying one replaces the blocks; Undo brings yours back.

- **Save as template** stores the current email with a name, category and description.
- Each saved template can be applied, **updated** with the current email, renamed, duplicated, exported as JSON or deleted.
- **Import** reads a JSON file written by Export (or a bare `{slots: [...]}` document). Files that use blocks the editor does not have are refused.
- The search box filters both lists by name, description and category.

Where saved templates are kept:

| Setup | Storage |
| --- | --- |
| `templates-url="/api/v1/templates"` | On the server, through the [REST API](rest-api.md#templates) |
| No `templates-url` | In this browser's `localStorage` (key `ommicom-mail:templates`, change it with `templates-key`) |
| `editor.adapter.templates = { list, get, create, update, duplicate, remove }` | Your own store, for example a Laravel controller |

The element fires `templates-change` with `{ templates }` after any save, rename, duplicate, import or delete.

The preview is rendered into a sandboxed iframe with scripts disabled, so a slot that holds HTML cannot run code in your admin page.

To try it while developing the package: `vendor/bin/testbench serve`, then open the home page.
