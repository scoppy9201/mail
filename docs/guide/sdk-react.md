`@ommicom/mail-react` adds a provider, hooks and a preview component on top of the [Node.js SDK](/docs/sdk-node).

## Install

```bash
npm install @ommicom/mail-react
```

## Preview an email

```tsx
import { OmmicomProvider, EmailPreview, slot } from '@ommicom/mail-react';

const doc = {
  subject: 'Welcome aboard',
  slots: [slot.header({ brand_name: 'Ommicom' }), slot.hero({ title: 'Hi there' })],
};

export function App() {
  return (
    <OmmicomProvider baseUrl="http://127.0.0.1:8000">
      <EmailPreview document={doc} device="mobile" height={640} />
    </OmmicomProvider>
  );
}
```

`EmailPreview` renders inside a sandboxed iframe and re-renders, debounced, when the document changes.

## Hooks

| Hook | Use |
| --- | --- |
| `useRenderedEmail(doc, { text, debounceMs })` | `{ data: { html, text }, error, loading }` |
| `useEmailAudit(doc, { debounceMs })` | `{ data: report, error, loading }` |
| `useOmmicom()` | The client from the nearest provider |

Do not put your API key in browser code. Proxy the API through your own backend, or leave `OMMICOM_API_KEY` unset on a private network.
