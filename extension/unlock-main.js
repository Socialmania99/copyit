/* Copyit "Copy from protected pages". Runs in the page itself, only while that switch is on.
   Some sites block copying: they turn off text selection, cancel the copy / right-click events, or block Ctrl+C.
   This stops those blocks. It never reads or sends page text anywhere. */
(() => {
  if (window.__copyitUnlock) return; window.__copyitUnlock = true;
  const TYPES = new Set(['contextmenu', 'copy', 'cut', 'selectstart', 'dragstart']);
  const editable = t => { try { return !!(t && t.closest && t.closest('input,textarea,select,[contenteditable],[contenteditable="true"]')); } catch { return false; } };
  const keyBlock = e => e.type === 'keydown' && (e.ctrlKey || e.metaKey) && !e.altKey && /^[ca]$/i.test(e.key || '');

  // 1) a site can no longer cancel these events
  const pd = Event.prototype.preventDefault;
  try {
    Event.prototype.preventDefault = function () {
      if ((TYPES.has(this.type) && !editable(this.target)) || keyBlock(this) && !editable(this.target)) return;
      return pd.apply(this, arguments);
    };
    const rv = Object.getOwnPropertyDescriptor(Event.prototype, 'returnValue');
    if (rv && rv.set) Object.defineProperty(Event.prototype, 'returnValue', { configurable: true, enumerable: rv.enumerable, get: rv.get, set(v) { if (v === false && ((TYPES.has(this.type) && !editable(this.target)) || keyBlock(this))) return; rv.set.call(this, v); } });
  } catch { }

  // 2) the site's own handlers for those events do not run (so "return false" and clipboard rewriting do nothing)
  const stop = e => { if (!editable(e.target)) e.stopPropagation(); };
  for (const t of TYPES) window.addEventListener(t, stop, true);
  window.addEventListener('keydown', e => { if (keyBlock(e) && !editable(e.target)) e.stopPropagation(); }, true);

  // 3) old-style "document.oncontextmenu = ..." assignments are ignored
  const props = ['oncontextmenu', 'oncopy', 'oncut', 'onselectstart', 'ondragstart'];
  for (const proto of [Document.prototype, HTMLElement.prototype, window]) {
    for (const p of props) { try { Object.defineProperty(proto, p, { configurable: true, get() { return null; }, set() { } }); } catch { } }
  }

  // 4) text can be selected again
  const css = '*,*::before,*::after{-webkit-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important}';
  const addCss = () => {
    const root = document.head || document.documentElement; if (!root) return false;
    if (document.getElementById('copyit-unlock-css')) return true;
    const st = document.createElement('style'); st.id = 'copyit-unlock-css'; st.textContent = css; root.appendChild(st); return true;
  };
  addCss();
  document.addEventListener('DOMContentLoaded', addCss);
  const mo = new MutationObserver(() => { if (addCss() && document.readyState !== 'loading') mo.disconnect(); });
  mo.observe(document, { childList: true, subtree: true });
  window.addEventListener('load', () => { addCss(); mo.disconnect(); });
})();
