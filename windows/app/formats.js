/* Copyit format viewer: finds what a text clip is (web page, Markdown, JSON, table, XML, CSS, colours, settings file, token...)
   and draws it the way that format is meant to be seen. Pages run in a locked frame: no scripts, no forms, no access to Copyit. */
var CopyitFmt = (() => {
  const L = (typeof CopyitLib !== 'undefined') ? CopyitLib : null;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MAX = 1500000;
  const LABEL = { html: 'Web page', markdown: 'Markdown', json: 'JSON', csv: 'Table', xml: 'XML', css: 'CSS', color: 'Colours', ini: 'Settings file', jwt: 'Token', yaml: 'YAML', svg: 'Image' };
  const COLOR_RE = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|hsl)a?\([^)]+\))$/i;
  const HTML_TAGS = /<\/(div|p|span|h[1-6]|ul|ol|li|table|tr|td|a|section|body|head|html|style|button|form|nav|main|header|footer|article|label|select|option|figure|strong|em|b|i)>/gi;

  function detect(text) {
    const t = String(text ?? '').trim();
    if (!t || t.length > MAX) return '';
    if (L && L.isSvg && L.isSvg(t)) return 'svg';
    if (/^<!doctype html|^<html[\s>]/i.test(t)) return 'html';
    if (/^<\?xml/i.test(t)) return parseXml(t) ? 'xml' : '';
    if (t[0] === '<' && (t.match(HTML_TAGS) || []).length >= 1 && /<[a-z][^>]*>/i.test(t)) return 'html';
    if (t[0] === '<' && t.length > 12 && parseXml(t)) return 'xml';
    if (L && L.jsonInfo && L.jsonInfo(t)) return 'json';
    const lines = t.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (lines.length && lines.length <= 40 && lines.every(s => COLOR_RE.test(s))) return 'color';
    if (/^[\w-]+\.[\w-]+\.[\w-]+$/.test(t) && t.length > 40 && jwt(t)) return 'jwt';
    if (L && L.csvInfo && L.csvInfo(t)) return 'csv';
    if (L && L.isMarkdown && L.isMarkdown(t)) return 'markdown';
    if (/(^|\n)\s*[.#@:\w\[\]>*,\s-]+\{[^{}]*:[^{}]*\}/.test(t) && !/\b(function|const|let|var|=>)\b/.test(t)) return 'css';
    if (lines.length >= 2 && /^\[[^\]\n]+\]$/m.test(t) && lines.filter(s => /^[\w.\- ]+\s*=/.test(s)).length >= 1) return 'ini';
    if (lines.length >= 3 && lines.filter(s => /^[\w.\-]+\s*=\s*\S/.test(s)).length / lines.length > .8) return 'ini';
    if (lines.length >= 3 && lines.filter(s => /^(- |[\w.\-]+:(\s|$))/.test(s)).length / lines.length > .8 && !/[{};]/.test(t)) return 'yaml';
    return '';
  }

  function parseXml(t) {
    try { const d = new DOMParser().parseFromString(t, 'application/xml'); return d.getElementsByTagName('parsererror').length ? null : d; } catch { return null; }
  }
  function b64json(s) { try { const p = s.replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '='.repeat((4 - p.length % 4) % 4))))); } catch { return null; } }
  function jwt(t) { const p = t.split('.'); if (p.length !== 3) return null; const h = b64json(p[0]), b = b64json(p[1]); return h && b && typeof h === 'object' ? { h, b } : null; }

  /* ---------- pieces ---------- */
  const CSP = "default-src 'none'; img-src data: https: http:; style-src 'unsafe-inline' https:; font-src data: https:; media-src data: https:";
  const frame = doc => ({ kind: 'frame', doc });
  const wrapDoc = (inner, extraHead = '') => `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><base target="_blank">${extraHead}</head><body>${inner}</body></html>`;

  function htmlDoc(t) {
    const full = /<html[\s>]|<!doctype/i.test(t);
    const head = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><base target="_blank">`;
    if (full) return /<head[\s>]/i.test(t) ? t.replace(/<head([^>]*)>/i, `<head$1>${head}`) : t.replace(/<html([^>]*)>/i, `<html$1><head>${head}</head>`).replace(/^(\s*<!doctype[^>]*>)?/i, m => m || '') ;
    return `<!doctype html><html><head><meta charset="utf-8">${head}<style>body{font:16px/1.55 system-ui,'Segoe UI',sans-serif;margin:16px;color:#111;background:#fff}img{max-width:100%}</style></head><body>${t}</body></html>`;
  }
  function cssDoc(css) {
    const sample = `<header><h1>Heading one</h1><h2>Heading two</h2><h3>Heading three</h3></header>
<main><p>This is a paragraph with <a href="#">a link</a>, <strong>bold</strong>, <em>italic</em> and <code>inline code</code>.</p>
<ul><li>First item</li><li>Second item</li><li>Third item</li></ul>
<button>Button</button> <input type="text" placeholder="Text field" value="Text field"> <select><option>Option</option></select>
<table><thead><tr><th>Name</th><th>Value</th></tr></thead><tbody><tr><td>One</td><td>1</td></tr><tr><td>Two</td><td>2</td></tr></tbody></table>
<div class="box card container">.box .card .container</div><blockquote>A quoted line.</blockquote></main>`;
    return wrapDoc(sample, `<style>body{font:16px/1.55 system-ui,sans-serif;margin:16px;color:#111;background:#fff}</style><style>${String(css).replace(/<\/style/gi, '<\\/style')}</style>`);
  }
  function jsonTree(v, key, depth = 0, budget = { n: 4000 }) {
    const k = key === undefined ? '' : `<span class="k">${esc(key)}</span><span class="p">: </span>`;
    if (budget.n-- <= 0) return `<div class="row">${k}<span class="p">…</span></div>`;
    if (v === null) return `<div class="row">${k}<span class="nl">null</span></div>`;
    if (Array.isArray(v) || typeof v === 'object') {
      const arr = Array.isArray(v), ent = arr ? v.map((x, i) => [i, x]) : Object.entries(v);
      if (!ent.length) return `<div class="row">${k}<span class="p">${arr ? '[ ]' : '{ }'}</span></div>`;
      return `<details${depth < 2 ? ' open' : ''}><summary>${k}<span class="p">${arr ? `[ ${ent.length} ]` : `{ ${ent.length} }`}</span></summary><div class="in">${ent.map(([a, b]) => jsonTree(b, a, depth + 1, budget)).join('')}</div></details>`;
    }
    const cls = typeof v === 'string' ? 's' : typeof v === 'number' ? 'n' : 'b';
    return `<div class="row">${k}<span class="${cls}">${esc(typeof v === 'string' ? JSON.stringify(v) : String(v))}</span></div>`;
  }
  function xmlTree(node, depth = 0, budget = { n: 4000 }) {
    if (budget.n-- <= 0) return '';
    if (node.nodeType === 3) { const s = node.nodeValue.trim(); return s ? `<div class="row"><span class="s">${esc(s.length > 600 ? s.slice(0, 600) + '…' : s)}</span></div>` : ''; }
    if (node.nodeType === 4) return `<div class="row"><span class="s">${esc(node.nodeValue)}</span></div>`;
    if (node.nodeType === 8) return `<div class="row"><span class="p">&lt;!-- ${esc(node.nodeValue.trim())} --&gt;</span></div>`;
    if (node.nodeType !== 1) return '';
    const attrs = [...node.attributes].map(a => ` <span class="n">${esc(a.name)}</span><span class="p">=</span><span class="s">"${esc(a.value)}"</span>`).join('');
    const kids = [...node.childNodes].map(n => xmlTree(n, depth + 1, budget)).join('');
    if (!kids) return `<div class="row"><span class="k">&lt;${esc(node.nodeName)}</span>${attrs}<span class="k"> /&gt;</span></div>`;
    return `<details${depth < 3 ? ' open' : ''}><summary><span class="k">&lt;${esc(node.nodeName)}</span>${attrs}<span class="k">&gt;</span></summary><div class="in">${kids}</div></details>`;
  }
  const TREE_CSS = `body{font:13px/1.6 ui-monospace,Consolas,monospace;margin:12px;color:#1f2328;background:#fff}summary{cursor:pointer}.in{margin-left:18px;border-left:1px solid #e3e6ea;padding-left:10px}.k{color:#0550ae}.s{color:#0a7d33}.n{color:#b35900}.b{color:#8250df}.nl{color:#888}.p{color:#6e7781}.row{padding:1px 0;word-break:break-word}@media(prefers-color-scheme:dark){body{background:#14161b;color:#e6e8ec}.k{color:#79b8ff}.s{color:#7ee787}.n{color:#ffb86b}.b{color:#d2a8ff}.in{border-color:#2d3138}}`;
  const table = (head, rows) => `<div class="tablewrap"><table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

  /* returns { kind:'frame', doc } for a locked frame, or { kind:'html', html } for markup Copyit built itself */
  function render(text, fmt) {
    const t = String(text ?? '').trim();
    switch (fmt) {
      case 'html': return frame(htmlDoc(t));
      case 'css': return frame(cssDoc(t));
      case 'markdown': return L ? { kind: 'html', html: `<div class="entry-text md">${L.mdToHtml(t)}</div>` } : null;
      case 'json': { const j = L && L.jsonInfo(t); return frame(wrapDoc(jsonTree(j ? j.value ?? JSON.parse(t) : JSON.parse(t)), `<style>${TREE_CSS}</style>`)); }
      case 'xml': { const d = parseXml(t); return d ? frame(wrapDoc(xmlTree(d.documentElement), `<style>${TREE_CSS}</style>`)) : null; }
      case 'csv': { const i = L && L.csvInfo(t); return i ? { kind: 'html', html: table(i.rows[0], i.rows.slice(1, 1001)) + (i.count > 1000 ? `<p class="vw-more">Showing 1000 of ${i.count} rows.</p>` : '') } : null; }
      case 'color': return { kind: 'html', html: `<div class="vw-swatches">${t.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(c => `<div class="vw-sw"><i style="background:${esc(c)}"></i><code>${esc(c)}</code></div>`).join('')}</div>` };
      case 'ini': {
        const rows = []; let sec = '';
        for (const ln of t.split(/\r?\n/)) { const s = ln.trim(); if (!s || /^[;#]/.test(s)) continue; const m = s.match(/^\[(.+)\]$/); if (m) { sec = m[1]; continue; } const e = s.indexOf('='); if (e > 0) rows.push([sec, s.slice(0, e).trim(), s.slice(e + 1).trim()]); }
        return { kind: 'html', html: table(['Section', 'Key', 'Value'], rows) };
      }
      case 'yaml': {
        const rows = t.split(/\r?\n/).filter(s => s.trim() && !/^\s*#/.test(s)).map(s => { const ind = s.match(/^\s*/)[0].length, m = s.trim().match(/^(- )?([\w.\-]+):\s*(.*)$/); return m ? `<div class="row" style="padding-left:${ind * 7}px">${m[1] ? '<span class="p">• </span>' : ''}<span class="k">${esc(m[2])}</span><span class="p">: </span><span class="s">${esc(m[3])}</span></div>` : `<div class="row" style="padding-left:${ind * 7}px"><span class="p">${esc(s.trim().startsWith('- ') ? '• ' + s.trim().slice(2) : s.trim())}</span></div>`; });
        return frame(wrapDoc(rows.join(''), `<style>${TREE_CSS}</style>`));
      }
      case 'jwt': { const j = jwt(t); if (!j) return null; return frame(wrapDoc(`<div class="row"><b>Header</b></div>${jsonTree(j.h)}<div class="row" style="margin-top:10px"><b>Payload</b></div>${jsonTree(j.b)}<p class="p">The signature is not checked. Decoded on this PC.</p>`, `<style>${TREE_CSS}</style>`)); }
      default: return null;
    }
  }
  return { detect, render, LABEL };
})();
