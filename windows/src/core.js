'use strict';
/* Copyit core: the part of the old background.js that does not need a browser.
   Loads the same lib.js and sensitive.js that the UI uses (inside a vm sandbox) so detection and retention
   behave exactly the same in the main process and in the pages. No Electron imports here, so it is unit-testable. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const MAX_TEXT = 2000000, MAX_HTML = 300000;

class Core {
  constructor(store, appDir) {
    this.store = store;
    const ctx = vm.createContext({ chrome: { storage: { local: { get() { }, set() { } } } }, crypto: crypto.webcrypto, TextEncoder, URL, console, setTimeout, clearTimeout });
    for (const f of ['sensitive.js', 'lib.js']) vm.runInContext(fs.readFileSync(path.join(appDir, f), 'utf8'), ctx, { filename: f });
    this.ctx = ctx;
    this.lib = ctx.CopyitLib;
    this.sens = ctx.CopyitSens;
  }
  settings() {
    const raw = this.store.get('local', this.lib.SETTINGS)[this.lib.SETTINGS] || {};
    return { ...this.lib.DEFAULT_SETTINGS, ...raw };
  }
  patchSettings(p) { this.store.set('local', { [this.lib.SETTINGS]: { ...this.settings(), ...p } }); }
  sensCfg(s = this.settings()) { return { enabled: s.sensDetect !== false, cats: s.sensCats, custom: s.sensCustom || [] }; }
  /** label of the sensitive data found in a text, or '' */
  detect(text, s) { return this.sens.detect(text, this.sensCfg(s)); }
  entries() { const v = this.store.get('local', this.lib.KEY)[this.lib.KEY]; return Array.isArray(v) ? v : []; }

  /** Saves one clip (same rules as the old extension). Returns {ok,id,duplicate} or {ok:false,error}. */
  saveEntry(input, blob) {
    const { KEY, BLOB_PREFIX, BLOB_KINDS, norm, detectKind, languageOf, isRichHtml, applyRetention } = this.lib;
    const items = this.entries();
    const settings = this.settings();
    const now = new Date().toISOString();
    const isImg = BLOB_KINDS.includes(input.kind) && input.image && typeof blob === 'string' && blob.startsWith('data:');
    let content = String(input.content == null ? '' : input.content);
    if (!isImg) {
      content = content.trim();
      if (!content) return { ok: false, error: 'Nothing to save.' };
      if (content.length > MAX_TEXT) return { ok: false, error: 'That text is too large to save (over 2 MB).' };
    }
    const existing = isImg ? items.find(x => x.hash && x.hash === input.hash) : items.find(x => !BLOB_KINDS.includes(x.kind) && norm(x.content) === norm(content));
    let id, duplicate = false;
    const writes = {};
    if (existing) {
      existing.copiedAt = now; existing.copies = (existing.copies || 1) + 1; existing.source = input.source || existing.source;
      id = existing.id; duplicate = true;
    } else {
      id = crypto.randomUUID();
      const e = { id, content, createdAt: now, copiedAt: now, updatedAt: null, favorite: false, pinned: false, copies: 1, source: input.source || 'manual' };
      if (isImg) {
        e.kind = input.kind; e.image = input.image; e.hash = input.hash || '';
        if (input.sens) e.sens = String(input.sens);
        writes[BLOB_PREFIX + id] = blob;
      } else {
        let kind = detectKind(content);
        const html = typeof input.html === 'string' ? input.html : '';
        if (html && html.length <= MAX_HTML && isRichHtml(html, content)) { kind = 'rich'; e.html = html.replace(/<script[\s\S]*?<\/script>/gi, ''); }
        e.kind = kind;
        if (kind === 'code') e.lang = languageOf(content);
      }
      items.unshift(e);
    }
    const { kept, removed } = applyRetention(items, settings);
    this.store.set('local', { ...writes, [KEY]: kept });
    const gone = removed.filter(x => BLOB_KINDS.includes(x.kind)).map(x => BLOB_PREFIX + x.id);
    if (gone.length) this.store.remove('local', gone);
    return { ok: true, id, duplicate };
  }

  /** marks a saved clip as sensitive (used by the on-device image scan) */
  markSensitive(id, label) {
    const items = this.entries(); const x = items.find(i => i.id === id);
    if (!x || x.sens === label) return false;
    x.sens = label; this.store.set('local', { [this.lib.KEY]: items }); return true;
  }

  /** auto-delete of sensitive clips after N minutes (never pinned or starred ones) */
  sweepSensitive() {
    const s = this.settings();
    if (!(s.sensTtl > 0) || s.sensDetect === false) return 0;
    const { KEY, BLOB_PREFIX, BLOB_KINDS, stamp } = this.lib;
    const items = this.entries(), cutoff = Date.now() - s.sensTtl * 60000;
    const drop = items.filter(x => !x.pinned && !x.favorite && stamp(x) < cutoff && (BLOB_KINDS.includes(x.kind) ? !!x.sens : !!this.detect(x.content, s)));
    if (!drop.length) return 0;
    const ids = new Set(drop.map(x => x.id));
    this.store.set('local', { [KEY]: items.filter(x => !ids.has(x.id)) });
    const blobs = drop.filter(x => BLOB_KINDS.includes(x.kind)).map(x => BLOB_PREFIX + x.id);
    if (blobs.length) this.store.remove('local', blobs);
    return drop.length;
  }
}
module.exports = { Core };
