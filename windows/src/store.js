'use strict';
/* chrome.storage.local replacement: one JSON file for settings and clip list, one file per image/video blob.
   Writes are atomic (temp file then rename) and a .bak copy is kept, so a crash never loses the history. */
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

const BLOB_PREFIX = 'copyitBlob:';
const safe = s => String(s).replace(/[^\w.-]/g, '_').slice(0, 120);

class Store extends EventEmitter {
  constructor(dir) {
    super();
    this.dir = dir;
    this.file = path.join(dir, 'store.json');
    this.blobDir = path.join(dir, 'blobs');
    fs.mkdirSync(this.blobDir, { recursive: true });
    this.data = this._load();
    this.session = {};
    this._timer = null;
    this._lastBak = 0;
  }
  _load() {
    for (const f of [this.file, this.file + '.bak']) {
      try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); if (v && typeof v === 'object') return v; } catch { /* try next */ }
    }
    return {};
  }
  _blobPath(key) { return path.join(this.blobDir, safe(key.slice(BLOB_PREFIX.length)) + '.dat'); }
  _isBlob(key) { return key.startsWith(BLOB_PREFIX); }
  _area(area) { return area === 'session' ? this.session : this.data; }

  get(area, keys) {
    const src = this._area(area), out = {};
    let list, defaults = {};
    if (keys == null) list = Object.keys(src);
    else if (typeof keys === 'string') list = [keys];
    else if (Array.isArray(keys)) list = keys;
    else { defaults = keys; list = Object.keys(keys); }
    for (const k of list) {
      if (area !== 'session' && this._isBlob(k)) {
        try { out[k] = fs.readFileSync(this._blobPath(k), 'utf8'); } catch { if (k in defaults) out[k] = defaults[k]; }
      } else if (k in src) out[k] = JSON.parse(JSON.stringify(src[k]));
      else if (k in defaults) out[k] = defaults[k];
    }
    return out;
  }
  set(area, items) {
    const src = this._area(area), changes = {};
    for (const [k, v] of Object.entries(items || {})) {
      if (area !== 'session' && this._isBlob(k)) {
        fs.writeFileSync(this._blobPath(k), String(v));
        changes[k] = { newValue: true };
        continue;
      }
      const nv = v === undefined ? undefined : JSON.parse(JSON.stringify(v));
      changes[k] = { oldValue: src[k], newValue: nv };
      if (nv === undefined) delete src[k]; else src[k] = nv;
    }
    this._done(area, changes);
  }
  remove(area, keys) {
    const src = this._area(area), changes = {};
    for (const k of [].concat(keys || [])) {
      if (area !== 'session' && this._isBlob(k)) { try { fs.unlinkSync(this._blobPath(k)); } catch { } changes[k] = { oldValue: true }; continue; }
      if (k in src) { changes[k] = { oldValue: src[k] }; delete src[k]; }
    }
    this._done(area, changes);
  }
  clear(area) {
    const changes = {};
    if (area !== 'session') { for (const f of fs.readdirSync(this.blobDir)) { try { fs.unlinkSync(path.join(this.blobDir, f)); } catch { } } }
    const src = this._area(area);
    for (const k of Object.keys(src)) { changes[k] = { oldValue: src[k] }; delete src[k]; }
    this._done(area, changes);
  }
  bytes() {
    let n = Buffer.byteLength(JSON.stringify(this.data));
    try { for (const f of fs.readdirSync(this.blobDir)) n += fs.statSync(path.join(this.blobDir, f)).size; } catch { }
    return n;
  }
  _done(area, changes) {
    if (!Object.keys(changes).length) return;
    if (area !== 'session') this._schedule();
    this.emit('changed', changes, area);
  }
  _schedule() { if (this._timer) return; this._timer = setTimeout(() => { this._timer = null; this.flush(); }, 400); }
  flush() {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    try {
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      if (fs.existsSync(this.file) && Date.now() - this._lastBak > 300000) { try { fs.copyFileSync(this.file, this.file + '.bak'); this._lastBak = Date.now(); } catch { } }
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('Copyit: could not save', e && e.message); }
  }
}
module.exports = { Store, BLOB_PREFIX };
