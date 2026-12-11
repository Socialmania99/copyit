/* Copyit screen text: draws the frozen screenshot and lets the user drag a box. The main process crops and reads it. */
(async () => {
  const B = window.copyitBridge, $ = id => document.getElementById(id);
  const init = await B.invoke('snip:init');
  if (!init) { B.invoke('snip:done', null); return; }
  $('shot').src = init.image;
  if (init.mode === 'shot') $('tip').innerHTML = 'Drag a box to take a screenshot. <b>Esc</b> to cancel.';
  if (init.mode === 'pick') $('tip').innerHTML = 'Drag a box around the area to record. <b>Esc</b> to cancel.';
  const box = $('box'); let a = null, busy = false;
  const rectOf = (p, q) => ({ x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) });
  addEventListener('mousedown', e => { if (e.button !== 0) { B.invoke('snip:done', null); return; } a = { x: e.clientX, y: e.clientY }; $('tip').style.display = 'none'; box.style.display = 'block'; draw(e); });
  /* the area outside the box stays dimmed: a cut-out in one dim layer (a giant box-shadow made the page freeze while dragging) */
  function draw(e) { const r = rectOf(a, { x: e.clientX, y: e.clientY }); Object.assign(box.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); $('dim').style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${r.x}px ${r.y}px, ${r.x}px ${r.y + r.h}px, ${r.x + r.w}px ${r.y + r.h}px, ${r.x + r.w}px ${r.y}px, ${r.x}px ${r.y}px)`; }
  addEventListener('mousemove', e => { if (a && !busy) draw(e); });
  addEventListener('mouseup', e => { if (!a || busy) return; busy = true; const r = rectOf(a, { x: e.clientX, y: e.clientY }); B.invoke('snip:done', r.w < 6 || r.h < 6 ? null : r); });
  addEventListener('keydown', e => { if (e.key === 'Escape') B.invoke('snip:done', null); });
  addEventListener('contextmenu', e => { e.preventDefault(); B.invoke('snip:done', null); });
})();
