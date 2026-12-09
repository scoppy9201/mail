Put the editor inside any website, CRM or admin panel: a CMS page, a Laravel or Rails app, a React or Vue dashboard. Pick the level that fits.

| | For | Code |
| --- | --- | --- |
| **iframe** | Anyone. Paste one tag into a page builder | 1 line of HTML |
| **embed.js** | Most apps. Read and write the email from your page | A few lines of JavaScript |
| **Web component** | Apps that want the editor in their own DOM and their own API calls | Your own adapter |

All three talk to your Ommicom server (the download, or `apps/api`). Nothing is sent anywhere else, and it works without an internet connection on a local network.

## iframe: no code

```html
<iframe src="http://127.0.0.1:8000/embed" style="width:100%;height:760px;border:0"></iframe>
```

People can build emails, use the 36 ready-made templates and save their own (kept in their browser). Add `?templates=server` to keep saved templates on the server instead, and `?tab=templates` to open on the template list.

## embed.js: read and save the email

```html
<div id="mail" style="height:760px"></div>
<script src="http://127.0.0.1:8000/embed.js"></script>
<script>
  const editor = Ommicom.mount('#mail', {
    value: savedDocument,            // optional: the email to open
    templates: 'browser',            // or 'server'
    onChange: (doc) => autosave(doc),
    onSave: (doc) => save(doc),       // Ctrl/Cmd+S inside the editor
  });

  // Later, for example on a "Send" button:
  const { html, text } = await editor.exportHtml();
</script>
```

`embed.js` is about 1 KB gzipped. The editor runs in an iframe, so its styles and yours never clash.

| Option | Meaning |
| --- | --- |
| `value` | Document to open: `{ subject, preview_text, slots: [...] }` |
| `height` | Iframe height (number in px or CSS string). Default: the container's height, or 720 px |
| `templates` | `'browser'` (default) or `'server'` (`/api/v1/templates`) |
| `templatesKey` | A separate saved-template list per user or project, e.g. `'user-42'` |
| `device`, `tab` | Start on `'mobile'`, or on the `'templates'` or `'structure'` tab |
| `apiKey` | Bearer token for `exportHtml()` when the server sets `OMMICOM_API_KEY`. It is visible to the page's users: for a public site, render on your server instead |
| `onReady`, `onChange`, `onSave` | Callbacks. `onChange` is debounced to one call per 150 ms |

| Method | Returns |
| --- | --- |
| `getValue()` | `Promise<document>` |
| `setValue(doc)` | `Promise<void>` |
| `exportHtml()` | `Promise<{ html, text }>`: the final email, ready to send |
| `destroy()` | Removes the editor |
| `ready` | Promise that resolves once the editor has loaded |

### In a plain HTML form

No JavaScript needed: point `data-input` at a hidden field and the document is kept in it.

```html
<form method="post" action="/campaigns">
  <input type="hidden" name="email" id="email-json">
  <div data-ommicom-editor data-input="#email-json" style="height:700px"></div>
  <script src="http://127.0.0.1:8000/embed.js"></script>
  <button>Save campaign</button>
</form>
```

### React and Vue

```tsx
// React
useEffect(() => {
  const editor = Ommicom.mount(ref.current!, { value: doc, onChange: setDoc });
  return () => editor.destroy();
}, []);
```

```ts
// Vue 3
onMounted(() => { editor = Ommicom.mount(el.value!, { value: doc.value, onChange: (d) => (doc.value = d) }); });
onBeforeUnmount(() => editor.destroy());
```

## Web component: full control

For apps that bundle their own page, load the component itself and connect it to any backend:

```html
<link rel="stylesheet" href="http://127.0.0.1:8000/assets/editor.css">
<script type="module" src="http://127.0.0.1:8000/assets/ommicom-mail-editor.js"></script>
<ommicom-mail-editor schema-url="/api/v1/slots" preview-url="/api/v1/previews" templates-url="/api/v1/templates"></ommicom-mail-editor>
```

See [Drag-and-drop editor](editor.md) for attributes, events and custom adapters.

## Security

- The editor only answers messages from the origin that mounted it, and only sends messages to that origin.
- Limit which sites may frame it with `OMMICOM_EMBED_ORIGINS` in `apps/api/.env`, for example `OMMICOM_EMBED_ORIGINS="https://crm.example.com"`. Empty allows any site.
- The preview runs in a sandboxed iframe with scripts disabled.
