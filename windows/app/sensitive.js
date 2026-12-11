/* Copyit sensitive-content detector (desktop edition).
   Pure function, runs fully on this PC. Used by the UI (to blur clips) and by the main process
   (clipboard auto-clear, auto-delete, image scan). Returns a short label ("Card number") or '' when the text looks safe.
   Categories can be switched on or off:  secrets, financial, identity, recovery, otp, contact  */
var CopyitSens = (() => {
  const DEFAULT_CATS = { secrets: true, financial: true, identity: true, recovery: true, otp: true, contact: false };
  const MAX_LEN = 20000;

  /* ---------- checksums ---------- */
  function luhn(d) { let sum = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; } return sum % 10 === 0; }
  const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
  const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
  function verhoeff(num) { let c = 0; const a = String(num).split('').reverse(); for (let i = 0; i < a.length; i++) c = VD[c][VP[i % 8][+a[i]]]; return c === 0; }
  function ibanOk(s) {
    const t = s.replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(t)) return false;
    const r = (t.slice(4) + t.slice(0, 4)).replace(/[A-Z]/g, ch => ch.charCodeAt(0) - 55);
    let rem = 0; for (let i = 0; i < r.length; i += 7) rem = +(rem + r.slice(i, i + 7)) % 97;
    return rem === 1;
  }

  const PLACEHOLDER = /^(your|my|the|example|sample|test|dummy|xxx+|\*{3,}|<[^>]*>|\$\{|\{\{|%\w+%|changeme|password|secret|token|null|none|undefined|true|false)/i;
  const KEYWORD = /\b(pass(?:word|wd|code|phrase)?|pwd|secret|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|access[_-]?token|refresh[_-]?token|bearer|token|credentials?)\b/i;
  const ASSIGN = /\b(pass(?:word|wd|code|phrase)?|pwd|secret|api[_-]?key|access[_-]?key|private[_-]?key|client[_-]?secret|auth[_-]?token|access[_-]?token|refresh[_-]?token|token)\b["']?\s*[:=]\s*["']?([^\s"',;]{6,})/gi;

  function secrets(t) {
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t)) return 'Private key';
    if (/-----BEGIN (PGP|OPENSSH|RSA|EC|DSA)[A-Z ]*-----/.test(t) && /PRIVATE/.test(t)) return 'Private key';
    if (/(^|[^\w-])eyJ[\w-]{5,}\.eyJ[\w-]{5,}\.[\w-]{5,}/.test(t) && t.length < 6000) return 'JWT token';
    if (/\b(AKIA|ASIA)[0-9A-Z]{16}\b|\bghp_[A-Za-z0-9]{30,}|\bgithub_pat_\w{20,}|\bgh[ousr]_[A-Za-z0-9]{30,}|\bsk-[A-Za-z0-9_-]{20,}|\bsk_(live|test)_[A-Za-z0-9]{16,}|\bxox[baprs]-[A-Za-z0-9-]{10,}|\bAIza[0-9A-Za-z_-]{35}\b|\bglpat-[\w-]{20}|\bnpm_[A-Za-z0-9]{36}\b|\bSG\.[\w-]{16,}\.[\w-]{16,}|\bhf_[A-Za-z0-9]{30,}/.test(t)) return 'API key';
    if (/\bBearer\s+[A-Za-z0-9._~+\/-]{20,}=*/.test(t)) return 'Access token';
    if (/\b[a-z][a-z0-9+.-]*:\/\/[^\s:@\/]+:[^\s@\/]{3,}@[^\s\/]+/i.test(t)) return 'Password in a link';
    let m; ASSIGN.lastIndex = 0;
    while ((m = ASSIGN.exec(t))) { if (!PLACEHOLDER.test(m[2])) return 'Password or secret'; }
    if (t.length < 80 && /^\s*(pass(word)?|pwd)\b/i.test(t) && /\S+\s+\S{6,}/.test(t) && KEYWORD.test(t)) return 'Password or secret';
    if (/^[A-Fa-f0-9]{64}$/.test(t.trim())) return 'Possible private key';
    return '';
  }

  function financial(t) {
    const re = /(?:\d[ -]?){13,19}/g; let m;
    while ((m = re.exec(t))) {
      const digits = m[0].replace(/[ -]/g, '');
      if (digits.length >= 13 && digits.length <= 19 && /^[2-6]/.test(digits) && luhn(digits)) return 'Card number';
    }
    if (/\b(cvv|cvc|cvv2|security code)\s*[:=]?\s*\d{3,4}\b/i.test(t)) return 'Card security code';
    const ib = t.match(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g);
    if (ib && ib.some(ibanOk)) return 'Bank account (IBAN)';
    if (/\b[A-Z]{4}0[A-Z0-9]{6}\b/.test(t) && /\b\d{9,18}\b/.test(t)) return 'Bank account';
    if (/\b(account|a\/c|acct)\s*(no|number|#)?\s*[:.\-]?\s*\d{9,18}\b/i.test(t)) return 'Bank account';
    if (/^\s*[\w.\-]{2,}@(okaxis|oksbi|okhdfcbank|okicici|ybl|ibl|axl|paytm|apl|upi|sbi|icici|hdfcbank|axisbank|barodampay|postbank|pnb|fbl|kotak|yesbank)\s*$/i.test(t)) return 'UPI ID';
    return '';
  }

  function identity(t) {
    const an = t.match(/(?<![\d])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![\d])/g);
    if (an && an.some(x => verhoeff(x.replace(/[ -]/g, '')))) return 'Aadhaar number';
    if (/\b[A-Z]{5}\d{4}[A-Z]\b/.test(t) && t.length < 400) return 'PAN number';
    const ssn = t.match(/\b(\d{3})-(\d{2})-(\d{4})\b/g);
    if (ssn && ssn.some(s => { const [a, b, c] = s.split('-'); return a !== '000' && a !== '666' && +a < 900 && b !== '00' && c !== '0000'; })) return 'Social security number';
    if (/\b(passport|licen[cs]e|dl)\s*(no|number|#)?\s*[:.\-]?\s*[A-Z0-9]{6,12}\b/i.test(t) && t.length < 300) return 'ID document number';
    if (/\b(dob|date of birth|birth ?date)\b\s*[:\-]?\s*\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}/i.test(t)) return 'Date of birth';
    return '';
  }

  function recovery(t) {
    const s = t.trim();
    if (s.length > 400 || s.length < 30) return '';
    const words = s.split(/\s+/);
    if (![12, 15, 18, 21, 24].includes(words.length)) return '';
    if (words.every(w => /^[a-z]{3,8}$/.test(w))) return 'Recovery phrase';
    return '';
  }

  function otp(t) {
    const s = t.trim();
    if (s.length > 160) return '';
    if (/\b(otp|one[- ]time|verification code|security code|login code|auth(entication)? code|passcode|2fa|mfa|pin)\b/i.test(s) && /(?<!\d)\d{4,8}(?!\d)/.test(s)) return 'One-time code';
    if (/^\d{3}[ -]?\d{3}$/.test(s)) return 'One-time code';
    return '';
  }

  function contact(t) {
    const s = t.trim();
    if (s.length > 80) return '';
    if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(s)) return 'Email address';
    if (/^\+?[\d\s().-]{9,18}$/.test(s) && (s.match(/\d/g) || []).length >= 9) return 'Phone number';
    return '';
  }

  const ORDER = [['secrets', secrets], ['financial', financial], ['identity', identity], ['recovery', recovery], ['otp', otp], ['contact', contact]];

  /** cfg: { enabled:boolean, cats:{secrets,financial,identity,recovery,otp,contact}, custom:[string regex] } */
  function detect(content, cfg) {
    const t = String(content == null ? '' : content);
    if (!t || t.length > MAX_LEN) return '';
    cfg = cfg || {};
    if (cfg.enabled === false) return '';
    const cats = { ...DEFAULT_CATS, ...(cfg.cats || {}) };
    for (const [name, fn] of ORDER) { if (!cats[name]) continue; let r = ''; try { r = fn(t); } catch { } if (r) return r; }
    if (Array.isArray(cfg.custom)) {
      for (const p of cfg.custom) { try { if (p && new RegExp(p, 'i').test(t)) return 'Custom rule'; } catch { } }
    }
    return '';
  }

  return { detect, luhn, verhoeff, ibanOk, DEFAULT_CATS };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CopyitSens;
