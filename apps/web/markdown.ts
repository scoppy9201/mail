// Small Markdown renderer for the docs and changelog (trusted local files only).
// Extras: `::: tabs` / `== Label` / `:::` blocks, copy buttons on code, heading anchors.
import { highlight } from './snippets';

export interface Heading { id: string; text: string; level: number }

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const slug = (text: string) => text.toLowerCase().replace(/<[^>]+>/g, '').replace(/`/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');

const safeHref = (href: string) => (/^(https?:|#|\/|mailto:)/.test(href) ? href : '#');

function inline(text: string): string {
    const codes: string[] = [];
    let out = escape(text).replace(/`([^`]+)`/g, (_, code) => `\u0000${codes.push(code) - 1}\u0000`);
    out = out
        .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
        .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => (/^(https:|\/)/.test(src) ? `<img src="${src}" alt="${alt}" loading="lazy">` : ''))
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
            const url = safeHref(href);
            return `<a href="${url}"${/^https?:/.test(url) ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
        })
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|\W)\*([^*\s][^*]*)\*(?=\W|$)/g, '$1<em>$2</em>');
    return out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

const shell = new Set(['bash', 'sh', 'shell', 'powershell', 'env', 'nginx', '']);

function codeBlock(lang: string, code: string): string {
    const body = shell.has(lang) || lang === 'json' || lang === 'html'
        ? escape(code).replace(/(^|\s)(#[^\n]*)/g, (_, pre, c) => lang === 'html' || lang === 'json' ? pre + c : `${pre}<span class="tk-c">${c}</span>`)
        : highlight(code);
    return `<div class="md-code"><div class="md-code-bar"><span>${escape(lang || 'text')}</span><button type="button" class="md-copy" data-copy>Copy</button></div><pre data-lang="${escape(lang)}"><code>${body}</code></pre></div>`;
}

export function renderMarkdown(source: string, options: { idPrefix?: string } = {}): { html: string; headings: Heading[] } {
    const lines = source.replace(/\r/g, '').split('\n');
    const headings: Heading[] = [];
    const html: string[] = [];
    let para: string[] = [];
    let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
    let tabsCount = 0;

    const flush = () => {
        const text = para.length ? inline(para.join(' ')).trim() : '';
        if (text) html.push(`<p>${text}</p>`);
        para = [];
        if (list) html.push(`<${list.tag}>${list.items.map((item) => `<li>${inline(item)}</li>`).join('')}</${list.tag}>`);
        list = null;
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (/^:::\s*tabs\s*$/.test(line)) {
            flush();
            const tabs: { label: string; body: string[] }[] = [];
            let inFence = false;
            while (++i < lines.length && (inFence || !/^:::\s*$/.test(lines[i]))) {
                if (/^\s*```/.test(lines[i])) inFence = !inFence;
                const label = !inFence && lines[i].match(/^==\s+(.+)$/);
                if (label) tabs.push({ label: label[1].trim(), body: [] });
                else tabs[tabs.length - 1]?.body.push(lines[i]);
            }
            const id = `tabs-${tabsCount++}`;
            html.push(`<div class="md-tabs" data-tabs><div class="md-tablist" role="tablist">${tabs.map((t, n) =>
                `<button type="button" role="tab" id="${id}-t${n}" aria-controls="${id}-p${n}" aria-selected="${n === 0}" data-tab="${n}">${escape(t.label)}</button>`).join('')}</div>${tabs.map((t, n) =>
                `<div class="md-tabpanel" role="tabpanel" id="${id}-p${n}" aria-labelledby="${id}-t${n}"${n ? ' hidden' : ''}>${renderMarkdown(t.body.join('\n')).html}</div>`).join('')}</div>`);
            continue;
        }

        const fence = line.match(/^\s*```(\w*)/);
        if (fence) {
            flush();
            const code: string[] = [];
            while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
            html.push(codeBlock(fence[1], code.join('\n')));
            continue;
        }
        const heading = line.match(/^(#{1,4})\s+(.*)$/);
        if (heading) {
            flush();
            const level = heading[1].length;
            const text = inline(heading[2]);
            const id = (options.idPrefix ?? '') + slug(heading[2]);
            headings.push({ id, text: text.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&'), level });
            html.push(`<h${level} id="${id}"><a class="md-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${text}</h${level}>`);
            continue;
        }
        if (/^\s*\|/.test(line)) {
            flush();
            const rows: string[][] = [];
            for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
                if (/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) continue;
                rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((cell) => inline(cell.trim())));
            }
            i--;
            const [head, ...body] = rows;
            html.push(`<div class="md-table"><table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
            continue;
        }
        const item = line.match(/^\s*([-*]|\d+\.)\s+(.*)$/);
        if (item) {
            if (para.length) { html.push(`<p>${inline(para.join(' '))}</p>`); para = []; }
            const tag = /\d/.test(item[1]) ? 'ol' : 'ul';
            if (!list || list.tag !== tag) { flush(); list = { tag, items: [] }; }
            list.items.push(item[2]);
            continue;
        }
        if (list && /^\s{2,}\S/.test(line)) { list.items[list.items.length - 1] += ' ' + line.trim(); continue; }
        if (/^>\s?/.test(line)) { flush(); html.push(`<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`); continue; }
        if (/^\s*(---|\*\*\*)\s*$/.test(line)) { flush(); html.push('<hr>'); continue; }
        if (line.trim() === '') { flush(); continue; }
        if (list) flush();
        para.push(line.trim());
    }
    flush();
    return { html: html.join('\n'), headings };
}

/** Tabs and copy buttons in rendered Markdown, via one delegated listener on the container. */
export function enhance(root: HTMLElement): () => void {
    const onClick = async (event: Event) => {
        const target = event.target as HTMLElement;
        const tab = target.closest<HTMLButtonElement>('[data-tab]');
        if (tab) {
            const box = tab.closest('[data-tabs]')!;
            const n = tab.dataset.tab;
            box.querySelectorAll<HTMLButtonElement>(':scope > .md-tablist > [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === n)));
            box.querySelectorAll<HTMLElement>(':scope > .md-tabpanel').forEach((p, i) => { p.hidden = String(i) !== n; });
            return;
        }
        const copy = target.closest<HTMLButtonElement>('[data-copy]');
        if (copy) {
            const code = copy.closest('.md-code')?.querySelector('code')?.textContent ?? '';
            await navigator.clipboard.writeText(code);
            copy.textContent = 'Copied';
            window.setTimeout(() => { copy.textContent = 'Copy'; }, 1400);
        }
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
}
