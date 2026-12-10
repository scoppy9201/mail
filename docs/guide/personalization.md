One template, a different email for each person: their name, their cart, the parts that apply to them. Write it once in the editor, check it as three different contacts, and send it with each contact's data.

## In the editor

| You want | Do this |
| --- | --- |
| A merge tag | Type `{{` in any text field and pick one. Arrow keys and Enter work too. |
| A fallback for contacts without a value | `{{ contact.first_name \| "there" }}` |
| To see the email as a contact | **Preview as** in the toolbar |
| A block only some contacts see | Select the block → **Personalize** → **Show this block to** → *Only contacts where…* |
| A block once per item of a list | Select the block → **Personalize** → **Repeat for each item of** `cart.items` |

While you preview as a contact, a note above the email lists the tags that contact has no value for, so nobody gets `Hi {{contact.first_name}}`. Tags inside blocks hidden for that contact, and links the sending service fills in (`unsubscribe_url`, `web_view_url`, `preferences_url`), are not counted. **Pre-send check** runs for the previewed contact too.

The **Cart reminder (personalized)** template uses all of it: try it as Alex, Sam and the new subscriber.

### Show a block to some contacts

| Condition | Shows when the contact's value… |
| --- | --- |
| is | equals the text exactly |
| is not | differs, or is missing |
| contains | contains the text; for a list, has it as one item |
| is one of | is one of a comma-separated list: `gold, silver` |
| is more than / is less than | is a number above / below |
| has a value / has no value | is set and not empty / is missing or empty |

In JSON:

```json
{ "type": "body_text", "data": { "content": "<p>Free shipping for Pro members.</p>" },
  "visibility": { "field": "contact.plan", "operator": "equals", "value": "pro" } }
```

### Repeat a block for each item

```json
{ "type": "body_text",
  "data": { "content": "<p>{{ loop.number }}. {{ item.name }} × {{ item.qty }}</p>" },
  "repeat": { "each": "cart.items", "as": "item" } }
```

Inside the block, `{{ item.… }}` is the current item, and `loop` has `number` (1, 2, 3…), `index` (from 0), `first`, `last` and `count`: `{% if loop.last %}…{% endif %}` works. Without a contact (the template preview) the block shows once, with its tags. A contact with an empty or missing list gets no copy at all. At most 50 copies are made (`mail-builder.max_repeat_items`).

Values from the list are escaped, and they cannot add merge tags of their own: a product called `{{ contact.email }}` prints as text.

## Your own contacts

The editor ships with three sample contacts. Give it yours, the same data you will send with:

```js
const editor = document.querySelector('ommicom-mail-editor');

editor.contacts = [
  { id: 'c1', label: 'Linh · VIP', data: { contact: { first_name: 'Linh', plan: 'vip' }, cart: { items: [{ name: 'Tea set', qty: 1 }] } } },
];
editor.mergeTags = [['{{ order.number }}', 'Order number']]; // extra entries for the picker
editor.addEventListener('preview-as', (e) => console.log(e.detail.context));
```

`editor.previewContext` is the data of the contact being previewed (or `null`).

## When you send

Send the template with one contact's data as `context`. The same rules apply: tags filled in, hidden blocks left out, repeats expanded.

```bash
curl -X POST http://127.0.0.1:8000/api/v1/renders -H 'Content-Type: application/json' -d '{
  "subject": "{{ contact.first_name | \"Hey\" }}, your cart is waiting",
  "slots": [ … ],
  "context": { "contact": { "first_name": "Alex", "plan": "pro" }, "cart": { "items": [ { "name": "Mug", "qty": 2 } ] } }
}'
```

```js
const { html } = await mail.render(template, { context });   // Node SDK
$html = $client->render($template, context: $context)['html']; // PHP SDK
```

`POST /api/v1/audits` with a `context` adds a **Merge Tag Values** check. In Laravel, `MailBuilder::compile($slots, ['context' => $context, 'interpolate' => true])` does the same; see [Merge tags](/docs/merge-tags) for filters and escaping.
