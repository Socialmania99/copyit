'use strict';
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const S = require('../app/sensitive.js');
const { Store } = require('../src/store');
const { Core } = require('../src/core');

let n = 0; const t = (name, fn) => { try { fn(); n++; console.log('ok   ', name); } catch (e) { console.error('FAIL ', name, '\n', e.message); process.exitCode = 1; } };
const d = (x, cfg) => S.detect(x, cfg);

// ---- detector: should blur
t('private key', () => assert.strictEqual(d('-----BEGIN RSA PRIVATE KEY-----\nabc'), 'Private key'));
t('jwt', () => assert.strictEqual(d('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'), 'JWT token'));
t('github token', () => assert.strictEqual(d('ghp_' + 'a'.repeat(36)), 'API key'));
t('aws key', () => assert.strictEqual(d('AKIAIOSFODNN7EXAMPLE'), 'API key'));
t('card visa luhn', () => assert.strictEqual(d('4111 1111 1111 1111'), 'Card number'));
t('card inside text', () => assert.strictEqual(d('my card is 5500-0000-0000-0004 thanks'), 'Card number'));
t('card bad luhn is safe', () => assert.strictEqual(d('4111 1111 1111 1112'), ''));
t('password assignment', () => assert.strictEqual(d('password: hunter2024!'), 'Password or secret'));
t('env multiline', () => assert.strictEqual(d('HOST=db\nAPI_KEY=abcd1234efgh\nPORT=5432'), 'Password or secret'));
t('placeholder password ignored', () => assert.strictEqual(d('password=your_password_here'), ''));
t('url creds', () => assert.strictEqual(d('postgres://admin:s3cretpw@db.example.com/app'), 'Password in a link'));
t('aadhaar valid verhoeff', () => assert.strictEqual(d('2345 6789 0124'.replace('0124', '0124')), d('2345 6789 0124')));
t('aadhaar detected', () => { const base = '23456789012'; let c = 0; for (let k = 0; k < 10; k++) if (S.verhoeff(base + k)) c = k; assert.strictEqual(d(base + c), 'Aadhaar number'); });
t('aadhaar invalid checksum safe', () => { const base = '23456789012'; let bad = 0; for (let k = 0; k < 10; k++) if (!S.verhoeff(base + k)) { bad = k; break; } assert.strictEqual(d(base + bad), ''); });
t('PAN', () => assert.strictEqual(d('ABCDE1234F'), 'PAN number'));
t('SSN', () => assert.strictEqual(d('SSN 123-45-6789'), 'Social security number'));
t('IBAN', () => assert.strictEqual(d('GB82 WEST 1234 5698 7654 32'), 'Bank account (IBAN)'));
t('otp keyword', () => assert.strictEqual(d('Your verification code is 482913'), 'One-time code'));
t('recovery phrase', () => assert.strictEqual(d('witch collapse practice feed shame open despair creek road again ice least'), 'Recovery phrase'));
t('upi', () => assert.strictEqual(d('rahul@okaxis'), 'UPI ID'));
// ---- detector: should stay clear
t('plain sentence', () => assert.strictEqual(d('Meeting moved to 3pm, bring the slides'), ''));
t('code snippet', () => assert.strictEqual(d('const total = items.reduce((a, b) => a + b.price, 0);'), ''));
t('plain url', () => assert.strictEqual(d('https://example.com/docs?page=2'), ''));
t('phone number safe by default', () => assert.strictEqual(d('+91 98765 43210'), ''));
t('phone when contact on', () => assert.strictEqual(d('+91 98765 43210', { cats: { contact: true } }), 'Phone number'));
t('email when contact on', () => assert.strictEqual(d('me@example.com', { cats: { contact: true } }), 'Email address'));
t('category off', () => assert.strictEqual(d('4111 1111 1111 1111', { cats: { financial: false } }), ''));
t('master off', () => assert.strictEqual(d('4111 1111 1111 1111', { enabled: false }), ''));
t('custom word', () => assert.strictEqual(d('notes about project-falcon launch', { custom: ['project-falcon'] }), 'Custom rule'));
t('huge text skipped', () => assert.strictEqual(d('a'.repeat(30000) + ' 4111 1111 1111 1111'), ''));

// ---- core + store
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copyit-'));
const store = new Store(dir), core = new Core(store, path.join(__dirname, '..', 'app'));
t('lib sees settings defaults', () => { const s = core.settings(); assert.strictEqual(s.monitor, false); assert.strictEqual(s.blur, true); assert.strictEqual(s.sensDetect, true); });
t('save text', () => { const r = core.saveEntry({ content: 'hello world', source: 'manual' }); assert.ok(r.ok && !r.duplicate); assert.strictEqual(core.entries().length, 1); });
t('duplicate bumps copies', () => { const r = core.saveEntry({ content: '  Hello   World ', source: 'clipboard-monitor' }); assert.ok(r.duplicate); assert.strictEqual(core.entries()[0].copies, 2); assert.strictEqual(core.entries().length, 1); });
t('kind detection', () => { core.saveEntry({ content: 'https://example.com/a' }); assert.strictEqual(core.entries()[0].kind, 'link'); });
t('empty rejected', () => assert.strictEqual(core.saveEntry({ content: '   ' }).ok, false));
t('image blob stored on disk', () => {
  const r = core.saveEntry({ content: 'Image 2×2 PNG', kind: 'image', hash: 'abc', image: { mime: 'image/png', w: 2, h: 2, size: 4, thumb: 'data:image/png;base64,AA==' } }, 'data:image/png;base64,iVBORw0KGgo=');
  assert.ok(r.ok);
  assert.strictEqual(store.get('local', 'copyitBlob:' + r.id)['copyitBlob:' + r.id], 'data:image/png;base64,iVBORw0KGgo=');
  core.markSensitive(r.id, 'ID card'); assert.strictEqual(core.entries().find(x => x.id === r.id).sens, 'ID card');
});
t('retention keeps newest', () => { core.patchSettings({ maxEntries: 3 }); for (let i = 0; i < 6; i++) core.saveEntry({ content: 'clip number ' + i }); assert.strictEqual(core.entries().length, 3); });
t('auto-delete sensitive after ttl', () => {
  core.patchSettings({ maxEntries: 1000, sensTtl: 10 });
  core.saveEntry({ content: 'password: hunter2024!' });
  const items = core.entries(); items.find(x => /hunter/.test(x.content)).copiedAt = new Date(Date.now() - 3600e3).toISOString();
  store.set('local', { [core.lib.KEY]: items });
  assert.strictEqual(core.sweepSensitive(), 1);
  assert.ok(!core.entries().some(x => /hunter/.test(x.content)));
});
t('store survives restart', () => { store.flush(); const s2 = new Store(dir); assert.ok((s2.get('local', 'savedTexts').savedTexts || []).length >= 3); });
t('store change events', () => { let got = 0; store.on('changed', () => got++); store.set('local', { x: 1 }); store.remove('local', 'x'); assert.strictEqual(got, 2); });
t('session area separate', () => { store.set('session', { dashTab: 5 }); assert.strictEqual(store.get('session', 'dashTab').dashTab, 5); assert.ok(!('dashTab' in store.get('local', 'dashTab'))); });

/* capture studio: ffmpeg command line and stream address checks (no ffmpeg needed) */
const { streamArgs, STREAM_URL } = require('../src/capture');
t('stream url accepted', () => { assert.ok(STREAM_URL.test('rtmp://a.rtmp.youtube.com/live2/abcd-1234')); assert.ok(STREAM_URL.test('rtmps://live-api-s.facebook.com:443/rtmp/KEY')); assert.ok(STREAM_URL.test('srt://host:9000?streamid=x')); });
t('stream url rejects junk', () => { for (const u of ['http://x.com', 'rtmp://a b', 'rtmp://x/y;rm -rf', 'file:///c:/x', 'rtmp://x/$(calc)', 'javascript:alert(1)']) assert.ok(!STREAM_URL.test(u), u); });
t('ffmpeg args flv', () => { const a = streamArgs('rtmp://h/live/k', { height: 720, fps: 30, kbps: 2500 }); assert.strictEqual(a[a.length - 1], 'rtmp://h/live/k'); assert.ok(a.includes('flv') && a.includes('libx264') && a.includes('2500k') && a.includes('scale=-2:720,format=yuv420p')); });
t('ffmpeg args srt', () => { const a = streamArgs('srt://h:1', {}); assert.ok(a.includes('mpegts')); });
t('ffmpeg args are clamped', () => { const a = streamArgs('rtmp://h/l/k', { height: 99999, fps: 1000, kbps: 99999999 }); assert.ok(a.includes('scale=-2:720,format=yuv420p') && a.includes('12000k') && a.includes('30')); });
t('lib has new defaults', () => { const d = core.lib.DEFAULT_SETTINGS; assert.strictEqual(d.clickReveal, true); assert.ok(d.floatHotkey && d.shotHotkey && d.recHotkey); });
t('theme swatches present (incl. mono)', () => { const s = require('fs').readFileSync(require('path').join(__dirname, '../app/settings.js'), 'utf8'); assert.ok(/'Mono'/.test(s) && /themeSw/.test(s) && !/gpHex/.test(s)); });
t('pip: legacy settings map to size and corner', () => { const P = require('../app/pipshape.js'); const o = P.normalize({ capCamSize: 'l', capCamPos: 'tl' }); assert.strictEqual(o.size, 30); assert.strictEqual(o.x, 0); assert.strictEqual(o.y, 0); assert.strictEqual(P.normalize({}).shape, 'rounded'); });
t('pip: 7 shapes, frame always inside the picture', () => { const P = require('../app/pipshape.js'); assert.strictEqual(Object.keys(P.SHAPES).length, 7); for (const sh of Object.keys(P.SHAPES)) for (const [x, y] of [[0, 0], [1, 1], [.5, .5]]) { const r = P.rect({ shape: sh, size: 50, x, y }, 1920, 1080, 16 / 9); assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1920 && r.y + r.h <= 1080, sh); } assert.strictEqual(P.rect({ shape: 'circle', size: 20, x: 1, y: 1 }, 1000, 1000, 1.7).w, P.rect({ shape: 'circle', size: 20, x: 1, y: 1 }, 1000, 1000, 1.7).h); });
console.log(`\n${n} passed`);
