/* App: Money (grown-ups only). Every number comes from a private money file that is NEVER in the
   Google Sheet or on Drive. The file on the site (money.enc.json) is locked with a passphrase; this screen decrypts it on the phone.
   The screen is hidden for kid links, and a kid cannot read the file without the passphrase.
   Real card rows say "Bank feed". Lines from the written plan say "From the plan, not a bank feed". */
(function () {
  'use strict';
  var C = window.HOMEOPS_CONFIG || {};
  var S = { data: null, err: '', loading: false, tab: 'overview', mode: 'year', month: '', cat: null, picking: null, root: null, sec: '' };
  var COLORS = ['#2f6fdb', '#e08a1e', '#2a9d8f', '#8e5cd9', '#d64f7a', '#5b8c2a', '#c7a020', '#1d8fb8', '#a0522d', '#6c7a89', '#b5651d', '#3c9d5d'];
  var UNACC = '#c62828', UNACC_NAME = 'Unaccounted for';
  var CATS = ['Groceries', 'Eating out', 'Clothing and shoes', 'Personal care', 'Home and household', 'Home and repairs', 'Kids and baby',
    'Health', 'Gas and car', 'Car insurance', 'Car payment', 'Subscriptions and apps', 'Outings and fun', 'Jewelry and gifts', 'Judaica and books',
    'Donations', 'Pets', 'Convenience stores', 'Phone and internet', 'Shopping, other', 'Electronics', 'Amazon, other items', 'Card fees and interest',
    'Mortgage', 'School tuition', 'Electric and gas', 'Loans', 'Household help', 'Insurance, other', 'Zelle and other payments'];
  var PLAN_CAT = { 'Mortgage': 'Mortgage', 'Yeshiva Har Torah': 'School tuition', 'PSEG electric and National Grid gas': 'Electric and gas',
    'MOHELA student loan': 'Loans', 'Aidvantage student loan': 'Loans', 'Ally car loan (Rogue)': 'Loans', 'T-Mobile': 'Phone and internet',
    'Verizon Fios': 'Phone and internet', 'Rogue car insurance': 'Car insurance', 'Kids allowances': 'Kids and baby', 'Google AI Pro': 'Subscriptions and apps' };
  var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var LS = 'homeops.money.cats';

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function svg(tag, at) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in at) e.setAttribute(k, at[k]); return e; }
  function $$(n) { return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }); }
  function $c(n) { return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function kfmt(v) { return v >= 10000 ? '$' + Math.round(v / 1000) + 'k' : v >= 1000 ? '$' + (Math.round(v / 100) / 10) + 'k' : '$' + Math.round(v); }
  function pct(a, b) {
    if (!(b >= 1) || !isFinite(a) || !isFinite(b)) return null;
    var p = Math.round(a / b * 100);
    if (!isFinite(p) || Math.abs(p) > 500) return null;
    return p;
  }
  function pctText(a, b) { var p = pct(a, b); return p == null ? '' : p + '%'; }
  var INCOME_FEED_FROM = '2026-10';
  var MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function mfull(ym) { var p = (ym || '').split('-'); return MONTH_FULL[+p[1] - 1] || ym; }
  function incomeReady(P) {
    if (!P || !(P.income >= 1)) return false;
    if (S.mode === 'month' && S.month && S.month < INCOME_FEED_FROM) return false;
    return true;
  }
  function noFeedMessage() {
    var when = S.mode === 'month' && S.month ? mfull(S.month) : 'this period';
    return 'Not enough bank data for ' + when + '. Your bank feeds start in late September.';
  }
  function completeWindow() {
    var cw = S.data && S.data.completeWindow;
    return (cw && cw[0] && cw[1]) ? cw : null;
  }
  function dayBefore(iso) {
    var d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  function compareLabel() {
    return (S.data && S.data.completeWindowLabel) || 'October and November 2026, when Citi and TD checking are both in the feed';
  }
  function usesCompareWindow() {
    return S.mode === 'year' && !!completeWindow();
  }
  function comparePicture() {
    var cw = completeWindow();
    if (usesCompareWindow()) return picture(cw[0], cw[1]);
    return picture();
  }
  function earlierCardSpend() {
    var cw = completeWindow();
    if (!cw || !S.data) return 0;
    var start = S.data.window[0], end = dayBefore(cw[0]);
    var cards = { 'Chase 3071': 1, 'Amex 4005': 1 };
    var spend = 0, refunds = 0;
    S.data.tx.forEach(function (t) {
      if (!t.account || !cards[t.account]) return;
      if (t.date < start || t.date > end) return;
      if (t.kind === 'spend') spend += t.amt;
      if (t.kind === 'refund') refunds += t.amt;
    });
    return spend - refunds;
  }
  function shortCompareLabel() {
    var cw = completeWindow();
    if (!cw) return plabel();
    return mfull(cw[0].slice(0, 7)) + ' and ' + mfull(cw[1].slice(0, 7)) + ' ' + cw[1].slice(0, 4);
  }
  function kpis(items) {
    var g = el('div', 'mo-kpis');
    items.forEach(function (it) {
      if (!it) return;
      var d = el('div', 'mo-kpi' + (it.tone ? ' mo-kpi--' + it.tone : ''));
      d.appendChild(el('div', 'mo-kpi-v', it.v));
      d.appendChild(el('div', 'mo-kpi-l', it.l));
      g.appendChild(d);
    });
    return g;
  }
  function disclosure(label, fill) {
    var box = el('div', 'mo-disc');
    var b = el('button', 'mo-why', label); b.type = 'button'; b.setAttribute('aria-expanded', 'false');
    var panel = el('div', 'mo-why-panel'); panel.hidden = true;
    var filled = false;
    b.addEventListener('click', function () {
      if (!filled) { fill(panel); filled = true; }
      var open = panel.hidden;
      panel.hidden = !open;
      b.classList.toggle('on', open);
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    box.appendChild(b); box.appendChild(panel);
    return box;
  }
  function sectionBar(items) {
    var bar = el('div', 'mo-sec');
    items.forEach(function (it) {
      var b = el('button', S.sec === it[0] ? 'on' : '', it[1]); b.type = 'button';
      b.addEventListener('click', function () { S.sec = S.sec === it[0] ? '' : it[0]; render(); });
      bar.appendChild(b);
    });
    return bar;
  }
  function aboutNumbers(panel) {
    panel.appendChild(el('p', 'mo-note', (S.data.source || 'Bank feeds') + ', pulled ' + S.data.built.split(' ')[0] + '.'));
    panel.appendChild(el('p', 'mo-note', 'Citi checking history starts Oct 1, 2026, and TD checking starts Sep 28, 2026. Earlier paychecks are not here. Mortgage, electric, gas, T-Mobile and tuition only show up once those bank accounts start.'));
    if (S.data.moneyInNote) panel.appendChild(el('p', 'mo-note', S.data.moneyInNote));
  }
  function mlabel(ym, long) { var p = ym.split('-'); return MN[+p[1] - 1] + (long ? ' ' + p[0] : ''); }
  function dlabel(d) { var p = d.split('-'); return MN[+p[1] - 1] + ' ' + (+p[2]); }
    function tag(kind) { var t = el('span', 'mo-tag mo-tag--' + kind, kind === 'bank' ? 'Bank feed' : kind === 'plan' ? 'From the plan, not a bank feed' : kind === 'none' ? 'Not connected yet' : 'Estimate'); return t; }

  function css() {
    if (document.getElementById('mo-css')) return;
    var s = el('style'); s.id = 'mo-css';
    s.textContent = [
      '.mo{padding:0 0 24px;font-size:15px;line-height:1.35;color:var(--ink,#1b1f24)}',
      '.mo-tabs-wrap{position:sticky;top:0;z-index:3;margin:4px 0 10px;padding-bottom:2px;background:var(--bg,#f3f5f7)}',
      '.mo-tabs{display:flex;gap:2px;background:#eef1f5;border-radius:12px;padding:3px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}',
      '.mo-tabs::-webkit-scrollbar{display:none}',
      '.mo-tabs button{flex:1 0 auto;border:0;background:none;border-radius:9px;padding:8px 7px;font:inherit;font-size:12px;font-weight:700;color:#4a5361;white-space:nowrap}',
      '.mo-tabs button.on{background:#fff;color:#1b1f24;box-shadow:0 1px 3px rgba(0,0,0,.12)}',
      '.mo-per{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none}.mo-per::-webkit-scrollbar{display:none}',
      '.mo-per button{flex:0 0 auto;border:1px solid #cfd6df;background:#fff;border-radius:999px;padding:6px 11px;font:inherit;font-size:13px;font-weight:600;color:#333}',
      '.mo-per button.on{background:#1b1f24;color:#fff;border-color:#1b1f24}',
      '.mo-card{background:#fff;border:1px solid #e3e7ec;border-radius:14px;padding:14px;margin:0 0 12px}',
      '.mo-h{font-size:17px;font-weight:800;margin:0 0 2px}.mo-sub{font-size:13px;color:#5d6673;margin:0 0 10px}',
      '.mo-line{font-size:13px;color:#5d6673;margin:6px 0 0;font-weight:600}',
      '.mo-big{font-size:40px;font-weight:900;line-height:1;color:' + UNACC + ';letter-spacing:-1px}',
      '.mo-hero{border:2px solid ' + UNACC + ';background:#fff6f5}',
      '.mo-hero--calm{border-color:#e3e7ec;background:#fff}',
      '.mo-row{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid #eef0f3;cursor:pointer}',
      '.mo-row:first-child{border-top:0}.mo-row .nm{flex:1;min-width:0}.mo-row .nm b{display:block;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mo-row .nm small{display:block;color:#66707c;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mo-row .am{text-align:right;font-weight:800;white-space:nowrap}.mo-row .am small{display:block;font-weight:600;color:#66707c;font-size:12px}',
      '.mo-sw{width:14px;height:14px;border-radius:4px;flex:0 0 14px}',
      '.mo-tag{display:inline-block;font-size:11.5px;font-weight:700;border-radius:6px;padding:2px 6px;margin:2px 0}',
      '.mo-tag--bank{background:#e5f3ea;color:#1e6b3a}.mo-tag--plan{background:#fff1db;color:#8a5300}.mo-tag--none{background:#f1f2f4;color:#4b5563}.mo-tag--est{background:#fff1db;color:#8a5300}',
      '.mo-split{display:flex;gap:8px}.mo-split>div{flex:1;background:#f6f8fa;border-radius:10px;padding:9px}',
      '.mo-split b{display:block;font-size:19px}.mo-split span{font-size:12.5px;color:#5d6673}',
      '.mo-chart{display:block;width:100%;height:auto;touch-action:manipulation}',
      '.mo-chart .sl{cursor:pointer}.mo-chart .sl.dim{opacity:.35}',
      '.mo-bar{height:12px;border-radius:6px;background:#eef1f5;overflow:hidden;margin-top:5px}.mo-bar i{display:block;height:100%}',
      '.mo-back{border:0;background:none;font:inherit;font-weight:700;color:#2f6fdb;padding:4px 0 10px}',
      '.mo-pick{display:flex;flex-wrap:wrap;gap:6px;padding:8px 0 4px}.mo-pick button{border:1px solid #cfd6df;background:#fff;border-radius:999px;padding:6px 10px;font:inherit;font-size:13px}',
      '.mo-btn{border:1px solid #2f6fdb;color:#2f6fdb;background:#fff;border-radius:9px;padding:5px 9px;font:inherit;font-size:12.5px;font-weight:700;white-space:nowrap}',
      '.mo-li{margin:6px 0 0;padding-left:20px}.mo-li li{margin:4px 0}',
      '.mo-note{font-size:13px;color:#5d6673;margin:8px 0 0}',
      '.mo-ys{display:grid;grid-template-columns:1fr 1fr;gap:8px}.mo-ys div{background:#f6f8fa;border-radius:10px;padding:10px}.mo-ys b{display:block;font-size:18px}.mo-ys span{font-size:12.5px;color:#5d6673}',
      '.mo-kpis{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0 0}',
      '.mo-kpi{background:#f6f8fa;border-radius:12px;padding:12px 10px}',
      '.mo-kpi-v{font-size:22px;font-weight:800;line-height:1.1;letter-spacing:-0.3px}',
      '.mo-kpi-l{font-size:12px;color:#5d6673;margin-top:4px;font-weight:600}',
      '.mo-kpi--warn .mo-kpi-v{color:#c62828}.mo-kpi--ok .mo-kpi-v{color:#1e6b3a}',
      '.mo-sec{display:flex;gap:6px;overflow-x:auto;padding:0 0 10px;scrollbar-width:none}.mo-sec::-webkit-scrollbar{display:none}',
      '.mo-sec button{flex:0 0 auto;border:1px solid #cfd6df;background:#fff;border-radius:999px;padding:7px 12px;font:inherit;font-size:13px;font-weight:700;color:#333}',
      '.mo-sec button.on{background:#1b1f24;color:#fff;border-color:#1b1f24}',
      '.mo-disc{margin:4px 0 12px}',
      '.mo-why{border:0;background:none;padding:6px 0;font:inherit;font-size:13px;font-weight:700;color:#2f6fdb}',
      '.mo-why.on{color:#1b1f24}',
      '.mo-why-panel{padding:4px 0 2px}',
      '.mo-neg{color:#c62828}.mo-pos{color:#1e6b3a}',
      '.mo-step{padding:9px 0;border-top:1px solid #eef0f3}',
      '.mo-step:first-child{border-top:0}',
      '.mo-hbar{height:10px;border-radius:5px;background:#eef1f5;overflow:hidden;margin-top:5px;position:relative}',
      '.mo-hbar i{display:block;height:100%;border-radius:5px}',
      '.mo-zero{position:absolute;top:-2px;bottom:-2px;width:2px;background:#1b1f24}',
      '.mo-key{display:flex;flex-wrap:wrap;gap:8px 14px;margin:8px 0 0}',
      '.mo-key span{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#5d6673}',
      '.mo-key i{display:inline-block;width:12px;height:12px;border-radius:3px;flex:0 0 12px}'
    ].join('\n');

    document.head.appendChild(s);
  }

  /* ---------- data: one encrypted file, unlocked on the phone with a passphrase ----------
     money.enc.json = {v, kdf:'PBKDF2-SHA256', iter, salt, iv, ct} (base64). Key = PBKDF2(passphrase, salt, iter >= 600000),
     cipher = AES-GCM 256. The passphrase is never sent anywhere and never saved. "Remember on this phone" saves only the
     derived key (a non-extractable key object in this browser's own storage), tied to this file's salt. */
  var MIN_ITER = 600000, FILE = C.MONEY_FILE || 'money.enc.json', IDB = 'homeops-money';
    var ADULT_RE = /\b(porn|pornhub|xvideos|xhamster|xnxx|onlyfans|fansly|chaturbate|stripchat|manyvids|justfor\.?fans|adultdvd|cam4\b|camsoda|myfreecams|livejasmin|camgirl|escort|ashleymadison|ashley madison|seeking\.com|adultfriend|fetlife|brazzers|tinder|bumble\b|hinge\b|grindr|feeld|match\.com|okcupid|sex.?shop|\bxxx\b|nutaku|fancentro|loyalfans)/i;
  function dropBlocked(list) {
    return (list || []).filter(function (t) {
      return !ADULT_RE.test(((t.name || '') + ' ' + (t.raw || '') + ' ' + (t.items || '') + ' ' + (t.note || '')));
    });
  }
function b64(s) { var r = atob(s), u = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u; }
  function idb(mode, fn) {
    return new Promise(function (res, rej) {
      var o = indexedDB.open(IDB, 1); o.onupgradeneeded = function () { o.result.createObjectStore('k'); };
      o.onerror = function () { rej(o.error); };
      o.onsuccess = function () { var tx = o.result.transaction('k', mode), st = tx.objectStore('k'), r = fn(st); tx.oncomplete = function () { res(r && r.result); }; tx.onerror = function () { rej(tx.error); }; };
    });
  }
  function fetchFile() {
    return fetch(FILE, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw { code: 'nofile' }; return r.json(); })
      .then(function (f) { if (!f || f.v !== 1 || f.kdf !== 'PBKDF2-SHA256' || !(f.iter >= MIN_ITER)) throw { code: 'net' }; return f; });
  }
  function decrypt(f, key) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(f.iv), additionalData: new TextEncoder().encode('gafni-money-v1') }, key, b64(f.ct))
      .then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
  }
  function deriveKey(pass, f) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b64(f.salt), iterations: f.iter }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    });
  }
  function ready(d) {
    d.tx = dropBlocked(d.tx); S.data = d; S.err = ''; S.loading = false; S.file = null; var o = overrides();
    d.tx.forEach(function (t) { if (o[t.id]) { t.cat = o[t.id]; t.why = 'you'; } });
    if (!S.month) S.month = d.window[1].slice(0, 7);
    render();
  }
  function load() {   // opens by itself only if this phone remembered the key for this exact file
    S.loading = true; S.err = ''; render();
    fetchFile().then(function (f) {
      S.file = f;
      if (!window.crypto || !crypto.subtle || !window.indexedDB) { S.loading = false; render(); return; }
      return idb('readonly', function (st) { return st.get('key'); }).then(function (saved) {
        if (!saved || saved.salt !== f.salt) throw 0;
        return decrypt(f, saved.key).then(ready);
      }).catch(function () { S.loading = false; render(); });
    }).catch(function (e) { S.loading = false; S.err = (e && e.code) || 'net'; render(); });
  }
  function unlock(pass, remember) {
    S.busy = true; S.wrong = false; render();
    var f = S.file, kk;
    deriveKey(pass, f).then(function (k) { kk = k; return decrypt(f, k); }).then(function (d) {
      S.busy = false;
      var done = function () { ready(d); };
      if (remember) idb('readwrite', function (st) { return st.put({ key: kk, salt: f.salt }, 'key'); }).then(done, done); else done();
    }).catch(function () { S.busy = false; S.wrong = true; render(); });
  }
  function lock() { S.data = null; S.cat = null; S.picking = null; try { idb('readwrite', function (st) { return st.delete('key'); }); } catch (e) {} load(); }
  function setCat(t, cat) {   // saved on this phone only (not shared between phones)
    t.cat = cat; t.why = 'you'; var o = overrides(); o[t.id] = cat; try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) {}
    S.picking = null; render();
  }
  function overrides() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } }
  function inPeriod(d) { return S.mode === 'month' ? d.slice(0, 7) === S.month : (d >= S.data.window[0] && d <= S.data.window[1]); }
  function months() { var out = [], d = S.data.window[0].slice(0, 7); while (d <= S.data.window[1].slice(0, 7)) { out.push(d); var p = d.split('-'), y = +p[0], m = +p[1] + 1; if (m > 12) { m = 1; y++; } d = y + '-' + (m < 10 ? '0' : '') + m; } return out; }
  function nMonths() { return S.mode === 'year' ? months().length : 1; }
  function spendTx() { return S.data.tx.filter(function (t) { return t.kind === 'spend' && inPeriod(t.date); }); }
  function byCat(list) { var m = {}; list.forEach(function (t) { m[t.cat] = (m[t.cat] || 0) + t.amt; }); return m; }
  function sum(list, f) { return list.reduce(function (a, t) { return a + (f ? f(t) : t.amt); }, 0); }
  function sorted(m) { return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; }); }
  function colorFor(name, i) { return name === UNACC_NAME || name === 'Not sorted yet' ? UNACC : COLORS[i % COLORS.length]; }
  function inWin(t, a, b) { return t.date >= a && t.date <= b; }
  function periodOf(from, to) { return from ? function (t) { return inWin(t, from, to); } : function (t) { return inPeriod(t.date); }; }
  function monthsIn(from, to) {
    if (!from) return nMonths();
    var n = 0, d = from.slice(0, 7), end = to.slice(0, 7);
    while (d <= end) { n++; var p = d.split('-'), y = +p[0], m = +p[1] + 1; if (m > 12) { m = 1; y++; } d = y + '-' + (m < 10 ? '0' : '') + m; }
    return n;
  }
  function picture(from, to) {
    var D = S.data, n = monthsIn(from, to), ok = periodOf(from, to);
    var sp = D.tx.filter(function (t) { return t.kind === 'spend' && ok(t); });
    var cats = byCat(sp);
    var refunds = sum(D.tx.filter(function (t) { return t.kind === 'refund' && ok(t); }));
    D.tx.filter(function (t) { return t.kind === 'refund' && t.cat && t.cat !== 'Refunds' && ok(t); }).forEach(function (t) { cats[t.cat] = (cats[t.cat] || 0) - t.amt; });
    D.tx.filter(function (t) { return t.kind === 'returned' && t.cat && t.amt > 0 && ok(t); }).forEach(function (t) { cats[t.cat] = (cats[t.cat] || 0) - t.amt; });
    var unsorted = cats['Not sorted yet'] || 0; delete cats['Not sorted yet'];
    delete cats['Refunds'];
    D.planBills.forEach(function (b) { var c = PLAN_CAT[b.name] || b.name; cats[c] = (cats[c] || 0) + b.monthly * n; });
    var income = sum(D.tx.filter(function (t) { return t.kind === 'income' && ok(t); }));
    var known = 0; Object.keys(cats).forEach(function (k) { if (cats[k] > 0) known += cats[k]; else delete cats[k]; });
    var byAcct = {};
    D.tx.forEach(function (t) {
      if (!ok(t) || !t.account) return;
      if (t.kind === 'spend') byAcct[t.account] = (byAcct[t.account] || 0) + t.amt;
      if (t.kind === 'refund') byAcct[t.account] = (byAcct[t.account] || 0) - t.amt;
      if (t.kind === 'returned' && t.cat && t.amt > 0) byAcct[t.account] = (byAcct[t.account] || 0) - t.amt;
    });
    var out = known + unsorted;
    var gap = Math.max(0, income - out);
    return { cats: cats, unsorted: unsorted, refunds: refunds, income: income, known: known, gap: gap, unacc: gap + unsorted, out: out, byAcct: byAcct, over: Math.max(0, out - income), months: n };
  }

  /* ---------- charts ---------- */
  function donut(items, total, onTap, center) {
    var W = 300, R = 120, r = 74, cx = W / 2, cy = W / 2, a0 = -Math.PI / 2;
    var g = svg('svg', { viewBox: '0 0 ' + W + ' ' + W, class: 'mo-chart', role: 'img', 'aria-label': 'Pie chart' });
    items.forEach(function (it) {
      if (!(total >= 1)) return; var frac = Math.max(0, it.v) / total; if (frac <= 0) return;
      var a1 = a0 + frac * Math.PI * 2 - 0.0001, big = frac > 0.5 ? 1 : 0;
      var p = function (rad, a) { return (cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2); };
      var d = 'M' + p(R, a0) + ' A' + R + ' ' + R + ' 0 ' + big + ' 1 ' + p(R, a1) + ' L' + p(r, a1) + ' A' + r + ' ' + r + ' 0 ' + big + ' 0 ' + p(r, a0) + ' Z';
      var s = svg('path', { d: d, fill: it.c, class: 'sl', stroke: '#fff', 'stroke-width': '2' });
      var ti = svg('title', {}); ti.textContent = it.n + ' ' + $$(it.v); s.appendChild(ti);
      s.addEventListener('click', function () { onTap(it.n); });
      g.appendChild(s);
      if (frac >= 0.06) {   // label on the slice itself: the percent
        var am = (a0 + a1) / 2, lr = (R + r) / 2, tx = svg('text', { x: cx + lr * Math.cos(am), y: cy + lr * Math.sin(am) + 5, 'text-anchor': 'middle', 'font-size': '15', 'font-weight': '800', fill: '#fff', 'pointer-events': 'none' });
        tx.textContent = Math.round(frac * 100) + '%'; g.appendChild(tx);
      }
      a0 = a1 + 0.0001;
    });
    if (center) {
      var t1 = svg('text', { x: cx, y: cy - 4, 'text-anchor': 'middle', 'font-size': '13', fill: '#5d6673', 'font-weight': '700' }); t1.textContent = center[0]; g.appendChild(t1);
      var t2 = svg('text', { x: cx, y: cy + 20, 'text-anchor': 'middle', 'font-size': '22', fill: '#1b1f24', 'font-weight': '900' }); t2.textContent = center[1]; g.appendChild(t2);
    }
    return g;
  }
  function legend(items, total, onTap) {
    var box = el('div');
    items.forEach(function (it) {
      var row = el('div', 'mo-row'); var sw = el('span', 'mo-sw'); sw.style.background = it.c; row.appendChild(sw);
      var nm = el('div', 'nm'); nm.appendChild(el('b', '', it.n)); if (it.sub) nm.appendChild(el('small', '', it.sub)); row.appendChild(nm);
      var am = el('div', 'am', $$(it.v)); var pt = pctText(it.v, total); if (pt) am.appendChild(el('small', '', pt)); row.appendChild(am);
      row.addEventListener('click', function () { onTap(it.n); }); box.appendChild(row);
    });
    return box;
  }
  function bars(vals, labels, sel, onTap, avgLine) {
    var W = 360, H = 200, L = 44, B = 26, T = 18, n = vals.length, max = Math.max.apply(null, vals.concat([1])) * 1.12;
    var bw = (W - L - 4) / n, g = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'mo-chart', role: 'img', 'aria-label': 'Bar chart' });
    [0, 0.5, 1].forEach(function (f) {
      var y = H - B - (H - B - T) * f; g.appendChild(svg('line', { x1: L, x2: W, y1: y, y2: y, stroke: '#e3e7ec' }));
      var t = svg('text', { x: L - 4, y: y + 4, 'text-anchor': 'end', 'font-size': '11', fill: '#66707c' }); t.textContent = kfmt(max * f); g.appendChild(t);
    });
    vals.forEach(function (v, i) {
      var h = (H - B - T) * v / max, x = L + i * bw + 3, y = H - B - h;
      var r = svg('rect', { x: x, y: y, width: bw - 6, height: Math.max(1, h), rx: 3, fill: i === sel ? '#1b1f24' : '#2f6fdb', class: 'sl' });
      r.addEventListener('click', function () { onTap(i); }); g.appendChild(r);
      var hit = svg('rect', { x: L + i * bw, y: T, width: bw, height: H - B - T, fill: 'transparent', class: 'sl' }); hit.addEventListener('click', function () { onTap(i); }); g.appendChild(hit);
      var t = svg('text', { x: x + (bw - 6) / 2, y: H - B + 15, 'text-anchor': 'middle', 'font-size': '11', fill: i === sel ? '#1b1f24' : '#66707c', 'font-weight': i === sel ? '800' : '500' }); t.textContent = labels[i]; g.appendChild(t);
      if (i === sel) { var tv = svg('text', { x: x + (bw - 6) / 2, y: y - 5, 'text-anchor': 'middle', 'font-size': '11.5', 'font-weight': '800', fill: '#1b1f24' }); tv.textContent = $$(v); g.appendChild(tv); }
    });
    return g;
  }
  function line(vals, labels) {
    var W = 360, H = 190, L = 44, B = 26, T = 14, n = vals.length, max = Math.max.apply(null, vals.concat([1])) * 1.12;
    var g = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'mo-chart', role: 'img', 'aria-label': 'Trend line' });
    var X = function (i) { return L + 8 + i * (W - L - 16) / (n - 1); }, Y = function (v) { return H - B - (H - B - T) * v / max; };
    [0, 0.5, 1].forEach(function (f) { var y = Y(max * f); g.appendChild(svg('line', { x1: L, x2: W, y1: y, y2: y, stroke: '#e3e7ec' }));
      var t = svg('text', { x: L - 4, y: y + 4, 'text-anchor': 'end', 'font-size': '11', fill: '#66707c' }); t.textContent = kfmt(max * f); g.appendChild(t); });
    var avg = vals.map(function (v, i) { var a = vals.slice(Math.max(0, i - 2), i + 1); return a.reduce(function (x, y) { return x + y; }, 0) / a.length; });
    var pth = function (arr) { return arr.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' '); };
    g.appendChild(svg('path', { d: pth(vals), fill: 'none', stroke: '#2f6fdb', 'stroke-width': '2.5' }));
    g.appendChild(svg('path', { d: pth(avg), fill: 'none', stroke: '#e08a1e', 'stroke-width': '2.5', 'stroke-dasharray': '6 4' }));
    vals.forEach(function (v, i) { g.appendChild(svg('circle', { cx: X(i), cy: Y(v), r: 3.5, fill: '#2f6fdb' }));
      var t = svg('text', { x: X(i), y: H - B + 15, 'text-anchor': 'middle', 'font-size': '11', fill: '#66707c' }); t.textContent = labels[i]; g.appendChild(t); });
    return g;
  }
  function keyRow(pairs) { var k = el('div', 'mo-note'); pairs.forEach(function (p) { var s = el('span'); s.style.cssText = 'display:inline-block;margin-right:12px'; var b = el('span'); b.style.cssText = 'display:inline-block;width:16px;height:3px;vertical-align:middle;margin-right:5px;background:' + p[1]; s.appendChild(b); s.appendChild(document.createTextNode(p[0])); k.appendChild(s); }); return k; }

  /* ---------- screens ---------- */
  function periodBar(root) {
    var bar = el('div', 'mo-per');
    var y = el('button', S.mode === 'year' ? 'on' : '', 'Whole year'); y.type = 'button'; y.addEventListener('click', function () { S.mode = 'year'; render(); }); bar.appendChild(y);
    months().slice().reverse().forEach(function (m) { var b = el('button', S.mode === 'month' && S.month === m ? 'on' : '', mlabel(m, m.slice(0, 4) !== S.data.window[1].slice(0, 4)));
      b.type = 'button'; b.addEventListener('click', function () { S.mode = 'month'; S.month = m; render(); }); bar.appendChild(b); });
    root.appendChild(bar);
  }
  function plabel() { return S.mode === 'year' ? 'Dec 2025 to Nov 2026' : mlabel(S.month, true); }
  function openCat(n) { S.more = false; S.cat = n; S.tabBeforeCat = S.tab; render(); window.scrollTo(0, 0); }

  function overview(root) {
    var compare = usesCompareWindow();
    var P = compare ? comparePicture() : picture();
    var ready = compare ? (P.income >= 1) : incomeReady(P);
    var earlier = compare ? earlierCardSpend() : 0;
    var planAmt = sum(S.data.planBills, function (b) { return b.monthly * P.months; });
    var hero = el('div', 'mo-card ' + (ready ? 'mo-hero' : 'mo-hero mo-hero--calm'));
    hero.appendChild(el('div', 'mo-h', UNACC_NAME));
    if (ready) {
      var pctx = pctText(P.unacc, P.income);
      if (pctx) hero.appendChild(el('div', 'mo-big', pctx));
      var period = compare ? shortCompareLabel() : plabel();
      hero.appendChild(el('p', 'mo-line', $$(P.unacc) + ' of ' + $$(P.income) + ' in, ' + period));
      var items = [
        { v: $$(P.income), l: 'Money in' + (compare ? ', when both feeds exist' : '') },
        { v: $$(P.out), l: 'Spent' + (compare ? ', same months' : '') },
        { v: $$(P.unsorted), l: 'Not sorted yet', tone: P.unsorted ? 'warn' : '' }
      ];
      if (P.over) items.push({ v: $$(P.over), l: 'Spent more than money in', tone: 'warn' });
      else items.push({ v: $$(P.gap), l: 'In, with no known place' });
      hero.appendChild(kpis(items));
      if (compare && earlier >= 1) {
        hero.appendChild(el('p', 'mo-line', $$(earlier) + ' went out on the Chase and Amex cards from December 2025 through September 2026. Paychecks for those months are not in the feed, so they are left out of the comparison above.'));
      }
    } else {
      hero.appendChild(el('p', 'mo-line', noFeedMessage()));
      hero.appendChild(kpis([
        { v: $$(P.out), l: 'Spent on linked cards' },
        { v: $$(P.unsorted), l: 'Not sorted yet', tone: P.unsorted ? 'warn' : '' }
      ]));
    }
    if (P.unsorted) {
      var sb = el('button', 'mo-btn', 'Sort charges'); sb.type = 'button'; sb.style.marginTop = '10px';
      sb.addEventListener('click', function () { openCat('Not sorted yet'); }); hero.appendChild(sb);
    }
    hero.appendChild(disclosure('Why?', function (panel) {
      if (compare) {
        panel.appendChild(el('p', 'mo-note', 'Money in and spent are compared only for ' + shortCompareLabel() + ', when Citi and TD checking and the cards all have feeds. Citi history starts Oct 1, 2026, and TD checking starts Sep 28, 2026.'));
        if (planAmt) panel.appendChild(el('p', 'mo-note', 'Spent in those months includes ' + $$(planAmt) + ' from the plan for student loans, Rogue insurance, and allowances, which are not in the linked bank lines.'));
        if (earlier >= 1) panel.appendChild(el('p', 'mo-note', 'Card spending from December 2025 through September 2026 is ' + $$(earlier) + '. It is not included in the spent figure above, because there is no paycheck history for those months to compare it with.'));
      } else {
        panel.appendChild(el('p', 'mo-note', 'Money in is real deposits from the bank feed, not an estimate. Citi checking history starts Oct 1, 2026, and TD checking starts Sep 28, 2026.'));
      }
      if (ready && P.over) panel.appendChild(el('p', 'mo-note', 'Known spending is ' + $$(P.over) + ' more than visible money in in this period.'));
      panel.appendChild(el('p', 'mo-note', 'Payments from a bank toward a card, and transfers between your own accounts, are not counted as spending.'));
      panel.appendChild(el('p', 'mo-note', 'To fill the gap: sort unknown charges, link any other cards or banks that are yours, and add cash you spend.'));
    }));
    root.appendChild(hero);

    var card = el('div', 'mo-card');
    card.appendChild(el('div', 'mo-h', 'Where it went'));
    if (compare) card.appendChild(el('p', 'mo-line', shortCompareLabel()));
    var donutItems = sorted(P.cats).map(function (x, i) { return { n: x[0], v: x[1], c: colorFor(x[0], i) }; });
    var top = donutItems.slice(0, 5), rest = donutItems.slice(5), rv = sum(rest, function (x) { return x.v; });
    if (rv > 0) top.push({ n: 'Everything else', v: rv, c: '#9aa4b0', sub: rest.length + ' smaller categories' });
    if (P.unacc && ready) top.unshift({ n: UNACC_NAME, v: P.unacc, c: UNACC });
    var tot = Math.max(ready ? P.income : 0, P.out, sum(top, function (x) { return x.v; }), 1);
    var tap = function (n) { if (n === UNACC_NAME) openCat('Not sorted yet'); else if (n !== 'Everything else') openCat(n); };
    card.appendChild(donut(top, tot, tap, [ready && P.income >= P.out * 0.8 ? 'Came in' : 'Spent', $$(ready && P.income >= P.out * 0.8 ? P.income : P.out)]));
    card.appendChild(legend(top, tot, tap));
    root.appendChild(card);

    root.appendChild(sectionBar([['in', 'Money in'], ['paid', 'How it was paid']]));
    if (S.sec === 'in') moneyInCard(root, P);
    if (S.sec === 'paid') payTypes(root, P);
  }
  function moneyInCard(root, P) {
    var inc = el('div', 'mo-card'); inc.appendChild(el('div', 'mo-h', 'Money in'));
    var incMap = {}; S.data.tx.forEach(function (t) { if (t.kind === 'income' && inPeriod(t.date) && t.amt >= 1) incMap[t.name] = (incMap[t.name] || 0) + t.amt; });
    sorted(incMap).forEach(function (x) { var r = el('div', 'mo-row'); r.style.cursor = 'default'; var nm = el('div', 'nm'); nm.appendChild(el('b', '', x[0])); var sm = el('small'); sm.appendChild(tag('bank')); nm.appendChild(sm); r.appendChild(nm); r.appendChild(el('div', 'am', $$(x[1]))); inc.appendChild(r); });
    if (P.refunds) { var rr = el('div', 'mo-row'); rr.style.cursor = 'default'; var nm2 = el('div', 'nm'); nm2.appendChild(el('b', '', 'Refunds back')); var sm2 = el('small'); sm2.appendChild(tag('bank')); nm2.appendChild(sm2); rr.appendChild(nm2); rr.appendChild(el('div', 'am', $$(P.refunds))); inc.appendChild(rr); }
    if (!sorted(incMap).length) inc.appendChild(el('p', 'mo-note', noFeedMessage()));
    root.appendChild(inc);
  }

  function payTypes(root, P) {
    var card = el('div', 'mo-card');
    card.appendChild(el('div', 'mo-h', 'How it was paid'));
    card.appendChild(el('p', 'mo-sub', plabel() + '. Spending on each linked card or bank, after refunds. Transfers between your own accounts and payments toward a card are left out so they are not counted twice.'));
    var labels = [
      ['Chase 3071', 'Chase 3071 card', 'bank', 'Charges, minus refunds. Full 12 months.'],
      ['Amex 4005', 'Amex Blue Cash 4005', 'bank', 'Charges, minus refunds. Full 12 months.'],
      ['Citi 9644', 'Citi checking 9644', 'bank', 'Bills and debit-card charges. History starts Oct 1, 2026.'],
      ['TD 5579', 'TD checking 5579', 'bank', 'Bills and debit-card charges. History starts Sep 28, 2026.'],
      ['TD 6110', 'TD checking 6110', 'bank', 'Debit-card and PayPal charges. History starts Oct 9, 2026.'],
      ['TD 1395', 'TD savings 1395', 'bank', 'Fees (card payments to Amex are left out). Full 12 months.']
    ];
    var planAmt = sum(S.data.planBills, function (b) { return b.monthly * P.months; });
    var rows = labels.map(function (r) { return [r[1], P.byAcct[r[0]] || 0, r[2], r[3]]; });
    if (planAmt) rows.push(['Not in a linked feed', planAmt, 'plan', 'Student loans, Rogue insurance and allowances, from the plan']);
    rows.push(['Visa 7430', null, 'none', 'Not connected yet']);
    rows.push(['Amex 83007', null, 'none', 'Not connected yet']);
    rows.push(['Cash', null, 'none', 'Not tracked']);
    var max = Math.max.apply(null, rows.map(function (r) { return r[1] || 0; }).concat([1]));
    rows.forEach(function (r, i) {
      var row = el('div', 'mo-row'); row.style.display = 'block'; row.style.cursor = 'default';
      var top = el('div'); top.style.cssText = 'display:flex;justify-content:space-between;gap:8px';
      top.appendChild(el('b', '', r[0])); top.appendChild(el('b', '', r[1] == null ? (r[0] === 'Cash' ? 'Not tracked' : 'No numbers') : $$(r[1]))); row.appendChild(top);
      var sm = el('div', 'mo-note'); sm.style.margin = '2px 0 0'; var tg = tag(r[2]); if (r[0] === 'Cash') tg.textContent = 'Not tracked'; sm.appendChild(tg); sm.appendChild(document.createTextNode(' ' + r[3])); row.appendChild(sm);
      if (r[1] != null) { var br = el('div', 'mo-bar'); var f = el('i'); f.style.width = Math.max(1, r[1] / max * 100) + '%'; f.style.background = COLORS[i % COLORS.length]; br.appendChild(f); row.appendChild(br); }
      card.appendChild(row);
    });
    var pays = S.data.tx.filter(function (t) { return t.kind === 'payment' && t.why === 'card payment from bank' && inPeriod(t.date); });
    if (pays.length) card.appendChild(el('p', 'mo-note', 'Paid toward cards from a bank: ' + $$(sum(pays)) + ' in ' + pays.length + ' payments. Those payments are not in the bars above, because the charges already are.'));
    root.appendChild(card);
  }

  function spending(root) {
    var sp = spendTx(), cats = byCat(sp), tot = sum(sp);
    var card = el('div', 'mo-card');
    card.appendChild(el('div', 'mo-h', 'Spending'));
    card.appendChild(el('div', 'mo-big', $$(tot))).style.color = '#1b1f24';
    card.appendChild(el('p', 'mo-line', sp.length + ' charges, ' + plabel()));
    var all = sorted(cats).map(function (x, i) { return { n: x[0], v: x[1], c: colorFor(x[0], i) }; });
    var items = S.showAll ? all : all.slice(0, 5), rest = all.slice(5);
    if (!S.showAll && rest.length) items.push({ n: 'Everything else', v: sum(rest, function (x) { return x.v; }), c: '#9aa4b0', sub: rest.length + ' smaller categories' });
    var tap = function (n) { if (n === 'Everything else') { S.showAll = true; render(); } else openCat(n); };
    if (tot >= 1) {
      card.appendChild(donut(items, tot, tap, ['Spent', $$(tot)]));
      card.appendChild(legend(items, tot, tap));
    }
    if (S.showAll && rest.length) { var lb = el('button', 'mo-btn', 'Show fewer'); lb.type = 'button'; lb.addEventListener('click', function () { S.showAll = false; render(); }); card.appendChild(lb); }
    root.appendChild(card);
    root.appendChild(sectionBar([['stores', 'Stores'], ['amazon', 'Amazon']]));
    if (S.sec === 'stores') storesCard(root, sp, tot);
    if (S.sec === 'amazon') amazon(root, sp);
  }
  function storesCard(root, sp, tot) {
    var m = {}; sp.forEach(function (t) { m[t.name] = (m[t.name] || 0) + t.amt; });
    var tm = el('div', 'mo-card'); tm.appendChild(el('div', 'mo-h', 'Top stores'));
    sorted(m).slice(0, 10).forEach(function (x, i) {
      var r = el('div', 'mo-row'); r.style.cursor = 'default'; r.appendChild(el('b', '', (i + 1) + '.'));
      var nm = el('div', 'nm'); nm.appendChild(el('b', '', x[0]));
      nm.appendChild(el('small', '', sp.filter(function (t) { return t.name === x[0]; }).length + ' charges')); r.appendChild(nm);
      var am = el('div', 'am', $$(x[1])); var pt = pctText(x[1], tot); if (pt) am.appendChild(el('small', '', pt)); r.appendChild(am); tm.appendChild(r);
    });
    root.appendChild(tm);
  }
  function amazon(root, sp) {
    var az = sp.filter(function (t) { return t.amazon; }); if (!az.length) return;
    var tot = sum(az), c = {}; az.forEach(function (t) { var k = t.why === 'amazon order' || t.why === 'you' || t.why === 'rule' ? t.cat : t.why === 'amazon order, no category' ? 'Order found, no category' : t.why === 'amazon, after order list ends' ? 'After Oct 28, no order list yet' : 'No matching order found'; c[k] = (c[k] || 0) + t.amt; });
    var card = el('div', 'mo-card'); card.appendChild(el('div', 'mo-h', 'What Amazon was for'));
    card.appendChild(el('p', 'mo-sub', plabel() + '. ' + $$(tot) + ' in ' + az.length + ' Amazon charges, matched to orders by exact amount and date. Order list runs to ' + dlabel(S.data.amazonOrdersThrough) + '.'));
    var items = sorted(c).map(function (x, i) { return { n: x[0], v: x[1], c: /No matching|After Oct|no category/.test(x[0]) ? UNACC : COLORS[i % COLORS.length] }; });
    card.appendChild(legend(items, tot, function (n) { if (/No matching|After Oct|no category/.test(n)) openCat('Not sorted yet'); else openCat(n); }));
    var pend = S.data.tx.filter(function (t) { return t.kind === 'refund' && t.pending && t.amazon; });
    pend.forEach(function (t) { card.appendChild(el('p', 'mo-note', 'Refund on the way: ' + $c(-t.amt) + ' from Amazon, ' + dlabel(t.date) + ' (still pending).')); });
    root.appendChild(card);
  }

  function catView(root) {
    var n = S.cat, list = (n === 'Not sorted yet' ? S.data.tx.filter(function (t) { return t.kind === 'spend' && t.cat === n; }) : spendTx().filter(function (t) { return t.cat === n; }));
    var back = el('button', 'mo-back', '\u2190 Back'); back.type = 'button'; back.addEventListener('click', function () { S.cat = null; S.picking = null; render(); }); root.appendChild(back);
    var head = el('div', 'mo-card'); head.appendChild(el('div', 'mo-h', n));
    var tot = sum(list);
    var planLine = S.data.planBills.filter(function (b) { return (PLAN_CAT[b.name] || b.name) === n; });
    head.appendChild(el('div', 'mo-big', $$(tot + sum(planLine, function (b) { return b.monthly * nMonths(); })))).style.color = '#1b1f24';
    head.appendChild(el('p', 'mo-sub', (n === 'Not sorted yet' ? 'Whole year' : plabel()) + '. ' + list.length + ' charges' + (planLine.length ? ' plus plan lines below' : '') + '.'));
    if (n === 'Not sorted yet') head.appendChild(el('p', 'mo-note', 'Tap "Pick" on any charge to give it a category. It moves out of Unaccounted for right away.'));
    if (list.length && n !== 'Not sorted yet') {
      var ms = months(), vals = ms.map(function (m) { return sum(list.filter(function (t) { return t.date.slice(0, 7) === m; })); });
      if (S.mode === 'year') { head.appendChild(bars(vals, ms.map(function (m) { return mlabel(m).charAt(0); }), -1, function (i) { S.mode = 'month'; S.month = ms[i]; render(); })); }
    }
    root.appendChild(head);
    if (planLine.length) { var pc = el('div', 'mo-card'); pc.appendChild(el('div', 'mo-h', 'From the plan')); planLine.forEach(function (b) { var r = el('div', 'mo-row'); r.style.cursor = 'default'; var nm = el('div', 'nm'); nm.appendChild(el('b', '', b.name)); var sm = el('small'); sm.appendChild(tag('plan')); nm.appendChild(sm); r.appendChild(nm); var am = el('div', 'am', $$(b.monthly * nMonths())); am.appendChild(el('small', '', $c(b.monthly) + ' a month')); r.appendChild(am); pc.appendChild(r); }); root.appendChild(pc); }
    if (!list.length) return;
    var lc = el('div', 'mo-card'); lc.appendChild(el('div', 'mo-h', 'Charges')); var s2 = el('p', 'mo-sub', 'Newest first. '); s2.appendChild(tag('bank')); lc.appendChild(s2);
    list.slice().sort(function (a, b) { return b.date < a.date ? -1 : 1; }).slice(0, S.more ? 400 : 40).forEach(function (t) {
      var r = el('div', 'mo-row'); r.style.cursor = 'default'; var nm = el('div', 'nm'); nm.appendChild(el('b', '', t.name));
      nm.appendChild(el('small', '', dlabel(t.date) + (t.items ? ' \u00b7 ' + t.items : '') + (t.pending ? ' \u00b7 pending' : '') + (t.note ? ' \u00b7 ' + t.note : '')));
      r.appendChild(nm); r.appendChild(el('div', 'am', $c(t.amt)));
      if (n === 'Not sorted yet') { var pb = el('button', 'mo-btn', 'Pick'); pb.type = 'button'; pb.addEventListener('click', function () { S.picking = S.picking === t.id ? null : t.id; render(); }); r.appendChild(pb); }
      lc.appendChild(r);
      if (S.picking === t.id) { var pk = el('div', 'mo-pick'); CATS.forEach(function (c) { var b = el('button', '', c); b.type = 'button'; b.addEventListener('click', function () { setCat(t, c); }); pk.appendChild(b); }); lc.appendChild(pk); }
    });
    if (list.length > (S.more ? 400 : 40)) { var mb = el('button', 'mo-btn', 'Show more (' + list.length + ' in all)'); mb.type = 'button'; mb.style.marginTop = '8px'; mb.addEventListener('click', function () { S.more = true; render(); }); lc.appendChild(mb); }
    root.appendChild(lc);
  }

  function monthNet(m) {
    var P = picture(m + '-01', m + '-31');
    return P.out - sum(S.data.planBills, function (b) { return b.monthly; }); // bank+card only for the bars
  }
  function monthsView(root) {
    var ms = months();
    var vals = ms.map(function (m) { return monthNet(m); });
    var sel = S.mode === 'month' ? ms.indexOf(S.month) : -1;
    var c1 = el('div', 'mo-card'); c1.appendChild(el('div', 'mo-h', 'By month'));
    if (S.mode === 'year') {
      var yearP = picture();
      var bank = sum(vals);
      var bi = vals.indexOf(Math.max.apply(null, vals)), lo = vals.indexOf(Math.min.apply(null, vals));
      var yearItems = [
        { v: $$(bank), l: 'Spent on linked accounts, 12 months' },
        { v: $$(bank / Math.max(1, ms.length)), l: 'Average a month' },
        { v: $$(vals[bi]), l: 'Biggest: ' + mlabel(ms[bi], true) },
        { v: $$(vals[lo]), l: 'Smallest: ' + mlabel(ms[lo], true) }
      ];
      if (completeWindow()) {
        var Q = comparePicture();
        yearItems.push({ v: $$(Q.income), l: 'Money in, Oct and Nov only' });
      }
      c1.appendChild(kpis(yearItems));
    }
    c1.appendChild(bars(vals, ms.map(function (m) { return mlabel(m); }).map(function (x) { return x.slice(0, 3); }), sel, function (i) { S.mode = 'month'; S.month = ms[i]; render(); }));
    if (sel >= 0) {
      var P = picture(S.month + '-01', S.month + '-31');
      var ready = (S.month >= INCOME_FEED_FROM) && (P.income >= 1);
      var monthK = [{ v: $$(vals[sel]), l: 'Spent, ' + mlabel(S.month, true) }, { v: $$(P.unsorted), l: 'Not sorted yet' }];
      if (ready) {
        monthK.splice(1, 0, { v: $$(P.income), l: 'Money in' });
        var up = pctText(P.unacc, P.income);
        monthK.push({ v: up || $$(P.unacc), l: up ? 'Unaccounted for' : 'Unaccounted for (amount)', tone: P.unacc ? 'warn' : '' });
      } else {
        monthK.push({ v: 'No feed yet', l: 'Money in' });
      }
      c1.appendChild(kpis(monthK));
      if (!ready) c1.appendChild(el('p', 'mo-line', noFeedMessage()));
      var items = sorted(P.cats).concat(P.unsorted ? [['Not sorted yet', P.unsorted]] : []).sort(function (a, b) { return b[1] - a[1]; });
      if (vals[sel] >= 1) c1.appendChild(legend(items.slice(0, 5).map(function (x, i) { return { n: x[0], v: x[1], c: colorFor(x[0], i) }; }), vals[sel], openCat));
    }
    root.appendChild(c1);
    root.appendChild(sectionBar([['trend', 'Trend'], ['year', 'Year summary']]));
    if (S.sec === 'trend') {
      var c2 = el('div', 'mo-card'); c2.appendChild(el('div', 'mo-h', 'Trend'));
      c2.appendChild(line(vals, ms.map(function (m) { return mlabel(m).charAt(0); })));
      c2.appendChild(keyRow([['Each month', '#2f6fdb'], ['3-month average', '#e08a1e']]));
      c2.appendChild(disclosure('Details', function (panel) {
        panel.appendChild(el('p', 'mo-note', 'Earlier months are mostly the Chase and Amex cards, because Citi and TD checking history starts in fall 2026.'));
      }));
      root.appendChild(c2);
    }
    if (S.sec === 'year') yearSummary(root, ms, vals);
  }
  function yearSummary(root, ms, vals) {
    var P = picture();
    var bank = P.out - sum(S.data.planBills, function (b) { return b.monthly * P.months; });
    var bi = vals.indexOf(Math.max.apply(null, vals)), lo = vals.indexOf(Math.min.apply(null, vals));
    var cats = sorted(P.cats);
    var st = {}; S.data.tx.forEach(function (t) { if (t.kind === 'spend' && inPeriod(t.date)) st[t.name] = (st[t.name] || 0) + t.amt; });
    var ts = sorted(st);
    var charges = S.data.tx.filter(function (t) { return t.kind === 'spend' && inPeriod(t.date); }).length;
    var c = el('div', 'mo-card'); c.appendChild(el('div', 'mo-h', 'Your year'));
    var Q = completeWindow() ? comparePicture() : P;
    var incLabel = (Q.income >= 1) ? $$(Q.income) : 'Not enough data';
    var unaccLabel = (Q.income >= 1) ? $$(Q.unacc) : 'Not enough data';
    var g = el('div', 'mo-ys');
    [[$$(bank), 'Spent on linked accounts, 12 months'], [$$(bank / ms.length), 'Average a month (linked accounts)'], [$$(vals[bi]), 'Biggest month: ' + mlabel(ms[bi], true)], [$$(vals[lo]), 'Smallest month: ' + mlabel(ms[lo], true)],
     [cats[0][0], 'Top category: ' + $$(cats[0][1])], [ts[0][0], 'Top store: ' + $$(ts[0][1])], [String(charges), 'Charges, 12 months'], [incLabel, 'Money in, Oct and Nov only'], [$$(P.refunds), 'Refunds back, 12 months'], [unaccLabel, 'Unaccounted for, Oct and Nov']]
      .forEach(function (x) { var d = el('div'); d.appendChild(el('b', '', x[0])); d.appendChild(el('span', '', x[1])); g.appendChild(d); });
    c.appendChild(g);
    c.appendChild(disclosure('Details', function (panel) {
      panel.appendChild(el('p', 'mo-note', 'Spending figures are December 2025 to November 2026 across every linked account. Money in and unaccounted for are only October and November 2026, when checking feeds exist. Top category includes leftover plan lines if they are large.'));
    }));
    root.appendChild(c);
  }

  function billsView(root) {
    var D = S.data;
    var all = D.planBills.map(function (b) { return { b: b, src: 'plan' }; }).concat((D.chaseRecurring || []).map(function (b) { return { b: b, src: b.src === 'bank' ? 'bank' : 'plan' }; }));
    all.sort(function (a, b) {
      function num(x) { var m = String(x.b.due).match(/(\d+)/); return m ? +m[1] : 99; }
      return num(a) - num(b);
    });
    var tot = sum(all, function (x) { return x.b.monthly; });
    var debtTot = sum(D.debts, function (x) { return x.owed || 0; });
    var hero = el('div', 'mo-card');
    hero.appendChild(el('div', 'mo-h', 'Bills and debts'));
    hero.appendChild(kpis([
      { v: $$(tot), l: 'Bills a month' },
      { v: $$(debtTot), l: 'Debts, where known' },
      { v: String(all.length), l: 'Monthly bills' },
      { v: String(D.debts.length), l: 'Debts listed' }
    ]));
    root.appendChild(hero);
    var c = el('div', 'mo-card'); c.appendChild(el('div', 'mo-h', 'Bills every month'));
    all.forEach(function (x) {
      var r = el('div', 'mo-row'); r.style.cursor = 'default';
      var nm = el('div', 'nm'); nm.appendChild(el('b', '', x.b.name));
      nm.appendChild(el('small', '', 'Due: ' + x.b.due)); r.appendChild(nm);
      r.appendChild(el('div', 'am', $c(x.b.monthly))); c.appendChild(r);
    });
    c.appendChild(disclosure('Details', function (panel) {
      all.forEach(function (x) {
        panel.appendChild(el('p', 'mo-note', x.b.name + ': paid from ' + x.b.paidFrom + (x.b.note ? '. ' + x.b.note : '') + '.'));
      });
    }));
    root.appendChild(c);
    root.appendChild(sectionBar([['debts', 'Debts'], ['accounts', 'Accounts']]));
    if (S.sec === 'debts') {
      var d = el('div', 'mo-card'); d.appendChild(el('div', 'mo-h', 'Debts'));
      D.debts.forEach(function (x) {
        var r = el('div', 'mo-row'); r.style.cursor = 'default';
        var nm = el('div', 'nm'); nm.appendChild(el('b', '', x.name));
        r.appendChild(nm);
        var am = el('div', 'am', x.owed != null ? $c(x.owed) : 'Not known'); if (x.monthly) am.appendChild(el('small', '', $c(x.monthly) + ' due')); r.appendChild(am); d.appendChild(r);
      });
      d.appendChild(disclosure('Details', function (panel) {
        D.debts.forEach(function (x) { if (x.note) panel.appendChild(el('p', 'mo-note', x.name + ': ' + x.note)); });
      }));
      root.appendChild(d);
    }
    if (S.sec === 'accounts') {
      var n = el('div', 'mo-card'); n.appendChild(el('div', 'mo-h', 'Accounts and history'));
      D.accounts.forEach(function (a) {
        var r = el('div', 'mo-row'); r.style.display = 'block'; r.style.cursor = 'default';
        var top = el('div'); top.style.cssText = 'display:flex;justify-content:space-between;gap:8px;align-items:flex-start';
        var nm = el('div', 'nm'); nm.appendChild(el('b', '', a.name));
        if (a.historyLabel) nm.appendChild(el('small', '', a.historyLabel));
        top.appendChild(nm);
        var right = el('div', 'am');
        if (a.status === 'connected' && a.balance != null) right.textContent = (a.kind === 'card' ? 'Owes ' : '') + $c(a.balance);
        else if (a.status === 'not tracked') right.textContent = 'Not tracked';
        else right.textContent = 'Not connected yet';
        top.appendChild(right); r.appendChild(top);
        var sm = el('div', 'mo-note'); sm.style.margin = '2px 0 0'; sm.appendChild(tag(a.status === 'connected' ? 'bank' : 'none'));
        if (a.status === 'connected') sm.lastChild.textContent = 'Connected';
        if (a.status === 'not tracked') sm.lastChild.textContent = 'Not tracked';
        r.appendChild(sm); n.appendChild(r);
      });
      n.appendChild(el('p', 'mo-note', 'Nothing here is made up. A short history means earlier months are missing, not zero.'));
      root.appendChild(n);
    }
  }


  function stackBars(series, labels, totals) {
    var W = 360, H = 210, L = 36, R = 8, B = 28, T = 22, n = labels.length;
    var max = Math.max.apply(null, totals.concat([1])) * 1.18;
    var bw = (W - L - R) / n;
    var g = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'mo-chart', role: 'img', 'aria-label': 'Credit card payments by month, stacked bars' });
    [0, 0.5, 1].forEach(function (f) {
      var y = H - B - (H - B - T) * f;
      g.appendChild(svg('line', { x1: L, x2: W - R, y1: y, y2: y, stroke: '#e3e7ec' }));
      var t = svg('text', { x: L - 4, y: y + 4, 'text-anchor': 'end', 'font-size': '11', fill: '#66707c' });
      t.textContent = kfmt(max * f); g.appendChild(t);
    });
    var axis = svg('text', { x: 4, y: 12, 'font-size': '10', fill: '#66707c' });
    axis.textContent = 'Dollars paid'; g.appendChild(axis);
    for (var i = 0; i < n; i++) {
      var x = L + i * bw + 3, y = H - B, w = Math.max(4, bw - 6);
      series.forEach(function (s) {
        var v = s.vals[i] || 0; if (v <= 0) return;
        var h = (H - B - T) * v / max;
        y -= h;
        g.appendChild(svg('rect', { x: x, y: y, width: w, height: Math.max(0.8, h), fill: s.color }));
      });
      var lab = svg('text', { x: x + w / 2, y: H - B + 15, 'text-anchor': 'middle', 'font-size': '10.5', fill: '#66707c' });
      lab.textContent = labels[i]; g.appendChild(lab);
      if (totals[i] > 0) {
        var tv = svg('text', { x: x + w / 2, y: y - 4, 'text-anchor': 'middle', 'font-size': '10', 'font-weight': '800', fill: '#1b1f24' });
        tv.textContent = kfmt(totals[i]); g.appendChild(tv);
      }
    }
    return g;
  }
  function hBarList(card, items, valueOf, nameOf, colorOf, labelOf) {
    var max = Math.max.apply(null, items.map(valueOf).concat([1]));
    items.forEach(function (it) {
      var row = el('div', 'mo-row'); row.style.display = 'block'; row.style.cursor = 'default';
      var top = el('div'); top.style.cssText = 'display:flex;justify-content:space-between;gap:8px;align-items:flex-start';
      var nm = el('div', 'nm'); nm.appendChild(el('b', '', nameOf(it)));
      if (labelOf && labelOf(it)) nm.appendChild(el('small', '', labelOf(it)));
      top.appendChild(nm);
      top.appendChild(el('div', 'am', $$(valueOf(it))));
      row.appendChild(top);
      var br = el('div', 'mo-bar'); var f = el('i'); f.style.width = Math.max(2, valueOf(it) / max * 100) + '%'; f.style.background = colorOf(it); br.appendChild(f); row.appendChild(br);
      card.appendChild(row);
    });
  }
  function colorKey(pairs) {
    var k = el('div', 'mo-key');
    pairs.forEach(function (p) {
      var s = el('span'); var i = el('i'); i.style.background = p.color || p[1]; s.appendChild(i);
      s.appendChild(document.createTextNode(p.label || p[0])); k.appendChild(s);
    });
    return k;
  }

  function planView(root) {
    var P = S.data.decPlan; if (!P) return;
    var hero = el('div', 'mo-card');
    hero.appendChild(el('div', 'mo-h', 'December plan'));
    hero.appendChild(el('p', 'mo-line', 'As of ' + P.asOfLabel));
    hero.appendChild(kpis([
      { v: $c(P.cashTotal), l: 'Cash today', tone: P.cashTotal < 0 ? 'warn' : '' },
      { v: $$(P.paycheck && P.paycheck.amount || 0), l: 'Expected paycheck' },
      { v: $c(P.low), l: 'Low point before paycheck', tone: P.low < 0 ? 'warn' : '' },
      { v: $c(P.end), l: 'After the paycheck', tone: P.end < 0 ? 'warn' : 'ok' }
    ]));
    hero.appendChild(disclosure('Why?', function (panel) {
      panel.appendChild(el('p', 'mo-note', 'Citi and the TD accounts are treated as one pool of cash.'));
      if (P.disclaimer) panel.appendChild(el('p', 'mo-note', P.disclaimer));
      var ol = el('ol', 'mo-li');
      (P.meaning || []).forEach(function (x) { ol.appendChild(el('li', '', x)); });
      panel.appendChild(ol);
      P.cash.forEach(function (a) {
        var line = a.name + ': ' + $c(a.amount);
        if (a.note) line += '. ' + a.note;
        panel.appendChild(el('p', 'mo-note', line));
      });
      if (P.paycheck && P.paycheck.note) panel.appendChild(el('p', 'mo-note', P.paycheck.name + ': ' + $$(P.paycheck.amount) + '. ' + P.paycheck.note));
    }));
    root.appendChild(hero);
    root.appendChild(sectionBar([['days', 'Day by day'], ['cards', 'Cards'], ['decbills', 'Bills'], ['options', 'Options']]));
    if (S.sec === 'days') {
    var tl = el('div', 'mo-card');
    tl.appendChild(el('div', 'mo-h', 'Cash, day by day'));
    var start = el('div', 'mo-row'); start.style.cursor = 'default';
    start.appendChild(el('div', 'nm')).appendChild(el('b', '', 'Start today'));
    start.appendChild(el('div', 'am', $c(P.cashTotal)));
    tl.appendChild(start);
    var lo = Math.min.apply(null, P.steps.map(function (s) { return s.after; }).concat([0, P.cashTotal]));
    var hi = Math.max.apply(null, P.steps.map(function (s) { return s.after; }).concat([0, P.cashTotal]));
    var span = Math.max(1, hi - lo);
    function zeroLeft() { return ((0 - lo) / span * 100); }
    P.steps.forEach(function (s) {
      var row = el('div', 'mo-step');
      var top = el('div'); top.style.cssText = 'display:flex;justify-content:space-between;gap:8px;align-items:flex-start';
      var nm = el('div', 'nm');
      nm.appendChild(el('b', '', s.when + '  ' + s.name));
      var bits = [];
      if (s.tag === 'est') bits.push('Estimate');
      if (s.tag === 'exp') bits.push('Expected, date is a guess');
      if (s.tag === 'you said') bits.push('Amount you gave, date unknown');
      if (bits.length) nm.appendChild(el('small', '', bits.join('. ')));
      top.appendChild(nm);
      var am = el('div', 'am', (s.amount > 0 ? '+' : '') + $c(s.amount));
      if (s.amount > 0) am.className = 'am mo-pos';
      if (s.amount < 0 && s.after < 0) am.className = 'am mo-neg';
      top.appendChild(am); row.appendChild(top);
      var after = el('div', 'mo-note'); after.style.margin = '2px 0 0';
      var al = el('span'); al.textContent = 'Cash after this: ';
      var av = el('b'); av.textContent = $c(s.after); if (s.after < 0) av.className = 'mo-neg';
      after.appendChild(al); after.appendChild(av); row.appendChild(after);
      var bar = el('div', 'mo-hbar');
      var z = el('span', 'mo-zero'); z.style.left = zeroLeft() + '%'; z.setAttribute('title', 'Zero dollars'); bar.appendChild(z);
      var fill = el('i');
      var left = (Math.min(0, s.after) - lo) / span * 100;
      var width = Math.abs(s.after) / span * 100;
      fill.style.marginLeft = Math.max(0, left) + '%';
      fill.style.width = Math.max(1.2, width) + '%';
      fill.style.background = s.amount > 0 ? '#2e8b57' : (s.after < 0 ? '#c0392b' : '#2f6fdb');
      bar.appendChild(fill); row.appendChild(bar);
      tl.appendChild(row);
    });
    tl.appendChild(disclosure('Details', function (panel) {
      panel.appendChild(el('p', 'mo-note', 'Low point before the paycheck: ' + $c(P.low) + '. After the expected paycheck: ' + $c(P.end) + '. Blue bars stay at or above $0. Red bars are below $0. Green is money in. A tag of Estimate means the amount is from the last two months, not a fixed bill.'));
    }));
    root.appendChild(tl);
    }

    if (S.sec === 'cards') {
      var cp = P.cardPayments;
      var c1 = el('div', 'mo-card');
      c1.appendChild(el('div', 'mo-h', cp.title));
      c1.appendChild(stackBars(cp.series, cp.labels, cp.totals));
      c1.appendChild(colorKey(cp.series.map(function (s) { return { color: s.color, label: s.name }; })));
      c1.appendChild(disclosure('Details', function (panel) {
        if (cp.sub) panel.appendChild(el('p', 'mo-note', cp.sub));
        if (cp.bounced) { var bn = el('p', 'mo-note'); bn.style.color = '#c62828'; bn.style.fontWeight = '700'; bn.textContent = cp.bounced; panel.appendChild(bn); }
        if (cp.chaseNote) panel.appendChild(el('p', 'mo-note', cp.chaseNote));
        if (cp.otherNote) panel.appendChild(el('p', 'mo-note', cp.otherNote));
      }));
      root.appendChild(c1);
      var cs = P.cardSpend;
      var c2 = el('div', 'mo-card');
      c2.appendChild(el('div', 'mo-h', cs.title));
      hBarList(c2, cs.items, function (x) { return x.amount; }, function (x) { return x.name; }, function () { return '#2f6fdb'; });
      var tot2 = el('p', 'mo-line'); tot2.style.fontWeight = '800'; tot2.style.color = '#1b1f24'; tot2.textContent = 'About ' + $$(cs.total) + ' a month on the two cards.';
      c2.appendChild(tot2);
      if (cs.note) c2.appendChild(disclosure('Details', function (panel) { panel.appendChild(el('p', 'mo-note', cs.note)); if (cs.sub) panel.appendChild(el('p', 'mo-note', cs.sub)); }));
      root.appendChild(c2);
    }
    if (S.sec === 'decbills') {
      var bl = P.bills;
      var c3 = el('div', 'mo-card');
      c3.appendChild(el('div', 'mo-h', bl.title));
      c3.appendChild(el('p', 'mo-line', bl.items.length + ' bills, about ' + $$(bl.total) + ' a month'));
      var toneColor = { bank: '#2f6fdb', card: '#e08a1e', loan: '#c0392b' };
      function dayLabel(d) { var suf = (d === 1 || d === 21 || d === 31) ? 'st' : (d === 2 || d === 22) ? 'nd' : (d === 3 || d === 23) ? 'rd' : 'th'; return d + suf; }
      hBarList(c3, bl.items, function (x) { return x.amount; }, function (x) { return dayLabel(x.day) + '  ' + x.name; }, function (x) { return toneColor[x.tone] || '#2f6fdb'; }, function (x) { return 'Paid from: ' + x.paidFrom + (x.note ? '. ' + x.note : ''); });
      c3.appendChild(colorKey(bl.key));
      if (bl.also) c3.appendChild(disclosure('Details', function (panel) { panel.appendChild(el('p', 'mo-note', bl.also)); }));
      root.appendChild(c3);
    }
    if (S.sec === 'options') {
      var opt = el('div', 'mo-card');
      opt.appendChild(el('div', 'mo-h', 'Ways to make December work'));
      opt.appendChild(el('p', 'mo-line', 'Options only. Nothing has been requested or cancelled.'));
      var ul = el('ol', 'mo-li');
      P.options.forEach(function (x) { ul.appendChild(el('li', '', x)); });
      opt.appendChild(ul);
      root.appendChild(opt);
    }
  }

  function render() {
    css();
    var root = S.root; if (!root) return;
    root.innerHTML = ''; root.className = 'mo';
    if (S.err === 'nofile') { var e1 = el('div', 'mo-card'); e1.appendChild(el('div', 'mo-h', 'Money is not published yet')); e1.appendChild(el('p', 'mo-sub', 'The locked money file is not on this site yet.')); root.appendChild(e1); return; }
    if (S.err === 'weak') { var e2 = el('div', 'mo-card'); e2.appendChild(el('div', 'mo-h', 'Couldn\u2019t open money')); e2.appendChild(el('p', 'mo-sub', 'This file is not locked with a strong enough method. Ask for a new file.')); root.appendChild(e2); return; }
    if (S.err) { var e3 = el('div', 'mo-card'); e3.appendChild(el('div', 'mo-h', 'Couldn\u2019t load money')); e3.appendChild(el('p', 'mo-sub', 'Check your connection, then open Money again.')); root.appendChild(e3); return; }
    if (!S.data) { if (S.loading || !S.file) { root.appendChild(el('p', 'mo-sub', 'Loading...')); return; } unlockScreen(root); return; }
    if (S.cat) { catView(root); return; }
    var wrap = el('div', 'mo-tabs-wrap');
    var tabs = el('div', 'mo-tabs');
    var tabList = [['overview', 'Overview'], ['spending', 'Spending'], ['months', 'Months'], ['bills', 'Bills']];
    if (S.data.decPlan) tabList.push(['december', 'December']);
    if (S.tab === 'december' && !S.data.decPlan) S.tab = 'overview';
    tabList.forEach(function (t) {
      var b = el('button', S.tab === t[0] ? 'on' : '', t[1]); b.type = 'button';
      b.addEventListener('click', function () { S.tab = t[0]; S.sec = ''; render(); window.scrollTo(0, 0); }); tabs.appendChild(b); });
    wrap.appendChild(tabs); root.appendChild(wrap);
    requestAnimationFrame(function () {
      var on = tabs.querySelector('.on');
      if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    });
    if (S.tab === 'overview' || S.tab === 'spending') periodBar(root);
    ({ overview: overview, spending: spending, months: monthsView, bills: billsView, december: planView })[S.tab](root);
    root.appendChild(disclosure('About these numbers', aboutNumbers));
    var lk = el('button', 'mo-btn', 'Lock Money'); lk.type = 'button'; lk.style.margin = '4px 0 20px'; lk.addEventListener('click', lock); root.appendChild(lk);
  }
  function unlockScreen(root) {
    var c = el('form', 'mo-card'); c.setAttribute('autocomplete', 'off'); c.noValidate = true;
    c.appendChild(el('div', 'mo-h', 'Money is locked'));
    c.appendChild(el('p', 'mo-sub', 'Type the Money passphrase to open it. It is checked on this phone only and is never sent anywhere.'));
    var lb = el('label', '', 'Passphrase'); lb.setAttribute('for', 'moPass'); lb.style.cssText = 'display:block;font-weight:700;margin:4px 0'; c.appendChild(lb);
    var inp = el('input'); inp.id = 'moPass'; inp.type = 'password'; inp.setAttribute('autocomplete', 'off'); inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('spellcheck', 'false');
    inp.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:12px;border:1px solid #9aa4b0;border-radius:10px'; c.appendChild(inp);
    var rl = el('label'); rl.style.cssText = 'display:flex;gap:10px;align-items:center;margin:12px 0;font-weight:600';
    var cb = el('input'); cb.type = 'checkbox'; cb.id = 'moRemember'; cb.style.cssText = 'width:22px;height:22px'; rl.appendChild(cb); rl.appendChild(document.createTextNode('Remember on this phone')); c.appendChild(rl);
    c.appendChild(el('p', 'mo-note', 'If you remember it, anyone who opens this app on this phone can see Money.')).style.marginTop = '0';
    if (S.wrong) { var w = el('p', 'mo-note', 'That passphrase did not work. Try again.'); w.style.cssText = 'color:#c62828;font-weight:700'; w.setAttribute('role', 'alert'); c.appendChild(w); }
    var go = el('button', 'btn btn--block', S.busy ? 'Unlocking\u2026' : 'Unlock Money'); go.type = 'submit'; go.disabled = !!S.busy; go.style.marginTop = '8px'; c.appendChild(go);
    c.addEventListener('submit', function (ev) { ev.preventDefault(); if (inp.value && !S.busy) unlock(inp.value, cb.checked); });
    root.appendChild(c);
  }

  window.HOMEOPS_MONEY = {
    show: function (root) { S.root = root; if (!S.data && !S.loading && !S.file) load(); else render(); },
    reset: function () { S.data = null; S.err = ''; S.cat = null; S.file = null; },
    _state: S
  };
})();
