/* Capture Studio: "Private share" for a screenshot. Makes one small .html page that holds the picture.
   Private = encrypted with a code (AES-GCM, key from PBKDF2). Public = anyone with the file can open it. No server. */
(() => {
  'use strict';
  const B = window.copyitBridge; if (!B) return;
  const $ = id => document.getElementById(id);
  const out = $('shotOut'), row = out && out.querySelector('.cp-row'); if (!row) return;
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const utf8b64 = t => b64(new TextEncoder().encode(t));
  const code8 = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(8)); return [...r].map(n => A[n % A.length]).join(''); };
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  async function key(code, salt, it) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: it, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
  const TPL = (payload, priv) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Shared screenshot</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#0f1115;color:#eef0f4;font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
.c{width:min(980px,100%);text-align:center}.logo{font-weight:700;opacity:.8;margin-bottom:14px}.box{background:#181b21;border:1px solid rgba(255,255,255,.1);border-radius:18px;padding:22px}
img{max-width:100%;height:auto;border-radius:12px;display:block;margin:0 auto}input{padding:12px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#1f232b;color:#fff;font:600 17px ui-monospace,Consolas,monospace;letter-spacing:.12em;text-align:center;width:min(260px,100%)}
button,a.b{display:inline-block;margin:12px 6px 0;padding:11px 20px;border-radius:10px;border:0;background:#4f7cff;color:#fff;font:600 14px system-ui;cursor:pointer;text-decoration:none}.m{color:#ff8a9a;min-height:22px;margin-top:8px;font-size:13px}.f{opacity:.5;font-size:12px;margin-top:14px}</style></head><body><div class="c"><div class="logo">Copyit · Shared screenshot</div><div class="box" id="b">${priv ? '<p>This screenshot is private.<br>Enter the code you were given.</p><input id="k" autocomplete="off" spellcheck="false" placeholder="CODE"><br><button id="go">Unlock</button><div class="m" id="m"></div>' : '<p>Loading…</p>'}</div><div class="f">Made with Copyit. The picture is inside this file.</div></div><script>
var P=${JSON.stringify(payload)};
function u8(s){var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
function show(url){document.getElementById('b').innerHTML='<img alt="Screenshot" src="'+url+'"><a class="b" download="screenshot.'+(url.indexOf('jpeg')>0?'jpg':'png')+'" href="'+url+'">Download</a>'}
if(!P.enc){show(P.d)}else{var go=function(){var m=document.getElementById('m');m.textContent='';if(!window.crypto||!crypto.subtle){m.textContent='Open this file from a secure page (https) or download it and open it from your computer.';return}
crypto.subtle.importKey('raw',new TextEncoder().encode(document.getElementById('k').value.trim()),'PBKDF2',false,['deriveKey']).then(function(k){return crypto.subtle.deriveKey({name:'PBKDF2',salt:u8(P.s),iterations:P.it,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['decrypt'])}).then(function(k){return crypto.subtle.decrypt({name:'AES-GCM',iv:u8(P.i)},k,u8(P.d))}).then(function(b){show(new TextDecoder().decode(b))}).catch(function(){m.textContent='Wrong code. Try again.'})};
document.getElementById('go').onclick=go;document.getElementById('k').onkeydown=function(e){if(e.key==='Enter')go()}}
</scr` + `ipt></body></html>`;

  const css = document.createElement('style'); css.textContent = `#shDlg{width:min(520px,calc(100vw - 20px));max-height:calc(100dvh - 24px);overflow:auto;border:1px solid var(--line);border-radius:22px;background:var(--card-solid);color:var(--ink);padding:20px;box-sizing:border-box}#shDlg::backdrop{background:rgba(10,12,24,.55)}#shDlg h2{margin:0 0 6px;font-size:20px}#shDlg .n{color:var(--muted);font-size:13px;line-height:1.5}#shDlg .o{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;padding:12px;margin:10px 0;border:1px solid var(--line);border-radius:14px}#shDlg .o span{grid-column:2;color:var(--muted);font-size:12.5px}#shDlg .cr{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 12px}#shDlg .cr input{flex:1 1 140px;min-width:0;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--field);color:var(--ink);font:700 17px ui-monospace,monospace;letter-spacing:.12em}#shDlg .ac{display:flex;gap:8px;flex-wrap:wrap}#shDlg .ac .btn{flex:1 1 auto;justify-content:center}`;
  document.head.append(css);
  const dlg = document.createElement('dialog'); dlg.id = 'shDlg';
  dlg.innerHTML = `<h2>Private share</h2><p class="n">Copyit makes one small web page (.html) that holds this picture. Send the file in any chat or mail, or upload it anywhere to get a link. No account, no server.</p>
  <label class="o"><input type="radio" name="shAcc" value="private" checked><b>Private code</b><span>The picture is encrypted. Only people with the code can see it.</span></label>
  <label class="o"><input type="radio" name="shAcc" value="public"><b>Public</b><span>Anyone who gets the file or link can see it.</span></label>
  <div class="cr" id="shCodeRow"><input id="shCode" maxlength="32" autocomplete="off" spellcheck="false"><button type="button" class="btn sm" id="shNew">New code</button><button type="button" class="btn sm" id="shCopy">Copy code</button></div>
  <div class="ac"><button type="button" class="btn primary" id="shMake">Create and share</button><button type="button" class="btn" id="shClose">Close</button></div><p class="n" id="shMsg" role="status"></p>`;
  document.body.append(dlg);
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn sm'; btn.id = 'shotPriv'; btn.textContent = 'Private share'; row.append(btn);
  const mode = () => dlg.querySelector('input[name=shAcc]:checked').value, sync = () => { $('shCodeRow').hidden = mode() !== 'private'; };
  const msg = t => { $('shMsg').textContent = t || ''; };
  btn.onclick = () => { if (!$('shCode').value) $('shCode').value = code8(); msg(''); sync(); dlg.showModal(); };
  dlg.querySelectorAll('input[name=shAcc]').forEach(r => r.onchange = sync);
  $('shNew').onclick = () => { $('shCode').value = code8(); };
  $('shCopy').onclick = async () => { try { await navigator.clipboard.writeText($('shCode').value); msg('Code copied.'); } catch { try { await B.invoke('clip:write', { text: $('shCode').value }); msg('Code copied.'); } catch { } } };
  $('shClose').onclick = () => dlg.close();
  $('shMake').onclick = async () => {
    const shot = window.__copyitLastShot; if (!shot) { msg('Take a screenshot first.'); return; }
    const priv = mode() === 'private', code = $('shCode').value.trim(); if (priv && code.length < 4) { msg('Use a code with at least 4 characters.'); return; }
    $('shMake').disabled = true; msg('Working…');
    try {
      const r = await B.invoke('cap:readImage', { uri: shot.uri, mime: shot.mime || 'image/png' }); if (!r || !r.ok) throw new Error((r && r.error) || 'Could not read the screenshot.');
      let payload;
      if (priv) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), it = 150000, k = await key(code, salt, it); payload = { enc: 1, s: b64(salt), i: b64(iv), it, d: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(r.dataUrl)))) }; }
      else payload = { enc: 0, d: r.dataUrl };
      const saved = await B.invoke('file:save', { name: `copyit-share-${stamp()}.html`, dataUrl: 'data:text/html;base64,' + utf8b64(TPL(payload, priv)) });
      if (!saved || !saved.ok) throw new Error('Could not save the share page.');
      msg(priv ? `Saved in Downloads/Copyit. Give people the code ${code} separately.` : 'Saved in Downloads/Copyit.');
      await B.invoke('cap:shareFile', { uri: saved.uri, mime: 'text/html' });
    } catch (e) { msg(e.message || String(e)); }
    $('shMake').disabled = false;
  };
})();
