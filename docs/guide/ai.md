Describe an email in a sentence; an AI builds it from the same blocks as the editor. You stay in control: the result appears in the editor, Undo brings your email back, and nothing is sent anywhere you did not choose.

## Three ways, cheapest first

| | Cost | Internet | Setup |
| --- | --- | --- | --- |
| **Any chat app** (ChatGPT, Claude, Gemini, Copilot…) | Free | Yes, for the chat | None |
| **A model on your computer** (Ollama, LM Studio) | Free | No | Install once |
| **Your own API key** (Gemini, Groq, OpenRouter, OpenAI, Anthropic) | Free tiers, or pay per use | Yes | Paste a key |

Open the editor, choose the **AI** tab and describe the email, for example *"Black Friday sale for a coffee shop: 30% off beans, ends Sunday, friendly tone"*. Tick **Change the current email** to edit what is on screen instead of starting over.

### 1. Any chat app: free, no key

1. **Copy prompt**. It holds the instructions, the list of blocks and your request.
2. Paste it into the chat you already use and send it.
3. Copy the answer, paste it into **Paste the AI answer** and **Apply answer**.

The answer may include fences or a sentence around the JSON; the editor finds the JSON and skips blocks it does not know.

### 2. A model on your computer: free and offline

[Ollama](https://ollama.com):

```bash
ollama pull llama3.2
OLLAMA_ORIGINS="*" ollama serve        # Windows PowerShell: $env:OLLAMA_ORIGINS="*"; ollama serve
```

In the AI tab pick **Ollama (this computer)** and **Write with AI**. Larger models (`qwen2.5:14b`, `llama3.3`) write better emails; small ones are faster.

LM Studio works the same way: start its local server, turn on CORS, pick **LM Studio**.

### 3. Your own key

Pick a provider, paste the key, **Write with AI**.

| Provider | Default model | Notes |
| --- | --- | --- |
| Google Gemini | `gemini-2.5-flash` | Free tier, key from Google AI Studio |
| Groq | `llama-3.3-70b-versatile` | Free tier, very fast |
| OpenRouter | `meta-llama/llama-3.3-70b-instruct:free` | Free models end in `:free` |
| OpenAI | `gpt-4o-mini` | Paid |
| Anthropic | `claude-opus-5-5` | Paid. Falls back to another model automatically if a request is declined |
| Other | — | Any OpenAI-compatible server: set its address and model |

Change the model name to any model the provider offers.

**Where the key goes.** The browser calls the provider directly; Ommicom's server never sees the key. It is kept only for this page unless you tick **Remember on this device**, which stores it in this browser's local storage. On a shared computer, leave that off.

## Change one block, or the subject line

**Change** at the top of the AI tab picks what the AI works on:

- **The whole email**: writes or rewrites every block, as above.
- **The selected block**: select a block in the email, then pick **Shorter**, **Friendlier**, **More formal** or **Translate** (set the language), or type your own request. Only that block's text changes: its colours, links and images stay, so it stays on brand. Undo brings the old text back in one step. Locked blocks are refused.
- **Subject line ideas**: five subject lines with preview text, written from the email's copy. Each is checked like the pre-send audit (length, spam words, `!!`, ALL-CAPS); clean ones come first. Click one to use it.

All three work with any chat app (Copy prompt, then Apply answer) or a connected model.

## The AI knows your brand

Every prompt includes the [brand kit](brand-kit.md) (company name, colours, font) and the names and subject lines of up to eight saved templates, so new copy matches your tone and uses your colours. Nothing else from your account is sent, and only to the AI you chose.

## The skill: teach any AI to write Ommicom emails

[`skills/ommicom-email`](https://github.com/scoppy9201/mail/tree/main/skills/ommicom-email) is a ready-made skill:

| File | Use |
| --- | --- |
| `SKILL.md` | Instructions and rules. Claude skills read it as-is; for a ChatGPT custom GPT or a Gemini Gem, paste it as the instructions |
| `reference/blocks.md` | Every block and field, in a compact form |
| `email-document.schema.json` | JSON Schema of a document, for structured outputs and validation |
| `examples/*.json` | Complete example emails |

- **Claude**: add the folder as a skill (Claude apps or Claude Code: put it in `.claude/skills/`).
- **ChatGPT**: create a custom GPT, paste `SKILL.md` into its instructions and upload `reference/blocks.md` as knowledge.
- **Any API**: send `SKILL.md` and `reference/blocks.md` as the system prompt; optionally pass the schema as the response format.

Regenerate it after adding custom blocks, so the AI knows them too:

```bash
node scripts/build-skill.mjs                    # reads http://127.0.0.1:8000/api/v1/slots
node scripts/build-skill.mjs http://host:9000   # another server
```

## From code

The functions behind the AI tab are plain JavaScript in `resources/js/editor/ai.js`:

```js
import { systemPrompt, userPrompt, generate, extractJson, cleanDocument } from './ai.js';

const text = await generate({ provider: 'ollama' }, systemPrompt(schemas), userPrompt('A welcome email'));
const { document } = cleanDocument(extractJson(text), schemas.map((s) => s.type));
await fetch('/api/v1/renders', { method: 'POST', body: JSON.stringify(document), headers: { 'Content-Type': 'application/json' } });
```
