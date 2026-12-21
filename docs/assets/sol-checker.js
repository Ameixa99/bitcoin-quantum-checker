// Solana Quantum Checker: a normal Solana address is the Ed25519 public key itself, so it is visible
// from the start. Program-derived addresses are off the curve and have no private key at all.
(function () {
  'use strict';
  var B = window.BQC;
  var RPCS = ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'];
  var MAX = 25;
  var SYSTEM = '11111111111111111111111111111111';
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function sol(l) { var s = (l / 1e9).toFixed(9).replace(/0+$/, '').replace(/\.$/, ''); return s + ' SOL'; }

  function classify(raw) {
    var a = raw.trim();
    if (!a) return null;
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return { ok: false, error: 'Not a Solana address (expected 32 to 44 Base58 characters).' };
    var b;
    try { b = B.base58.decode(a); } catch (e) { return { ok: false, error: 'Not valid Base58.' }; }
    if (b.length !== 32) return { ok: false, error: 'Not a Solana address (it must decode to 32 bytes).' };
    var onCurve = true;
    try { B.ed25519.Point.fromBytes(b); } catch (e2) { onCurve = false; }
    return { ok: true, address: a, onCurve: onCurve };
  }

  function rpc(addr) {
    var body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [addr, { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }] });
    var i = 0;
    function next() {
      if (i >= RPCS.length) return Promise.reject(new Error('lookup failed'));
      return fetch(RPCS[i++], { method: 'POST', headers: { 'content-type': 'application/json' }, body: body, referrerPolicy: 'no-referrer' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          if (j.error || !j.result) throw new Error('bad reply');
          var v = j.result.value;
          return v ? { exists: true, lamports: v.lamports, owner: v.owner, executable: v.executable } : { exists: false, lamports: 0 };
        }).catch(next);
    }
    return next();
  }

  function verdict(c, st) {
    var bal = st ? ' Balance: ' + sol(st.lamports) + '.' : '';
    if (!c.onCurve) {
      return { level: 'ok', badge: 'No key', title: 'Program-derived address',
        text: 'This address is not a point on the Ed25519 curve, so no private key exists for it. Programs control it, and their safety depends on the keys of whoever can upgrade or command them.' + bal };
    }
    if (st && st.executable) {
      return { level: 'info', badge: 'Program', title: 'Program account',
        text: 'This is a program. If it is upgradeable, the upgrade authority key matters more than this address.' + bal };
    }
    if (!st) {
      return { level: 'warn', badge: 'Exposed', title: 'The address is the public key',
        text: 'On Solana, a wallet address is its Ed25519 public key, so it is public from the moment the address exists, whether or not it has sent anything. Turn on the lookup to see the balance.' };
    }
    if (!st.exists || st.lamports === 0) {
      return { level: 'warn', badge: 'Exposed', title: 'The address is the public key',
        text: 'This address holds no SOL. Its key is still public, so avoid using it for funds you keep for years.' };
    }
    if (st.owner && st.owner !== SYSTEM) {
      return { level: 'info', badge: 'Program-owned', title: 'Account controlled by a program',
        text: 'This account belongs to a program (for example a token mint or token account), so only that program can change it, not a private key. Tokens in a token account follow the key of the wallet that owns it: check that wallet address.' + bal };
    }
    return { level: 'bad', badge: 'At risk', atRisk: true, title: 'Funds sit behind a public key',
      text: 'On Solana the address is the Ed25519 public key itself, so a large enough quantum computer could try to derive the private key without waiting for any transaction. Today the only protection is an opt-in hash-based vault.' + bal };
  }

  function render(results) {
    var out = document.getElementById('results'); out.textContent = '';
    var total = 0, risk = 0, counted = 0, n = 0;
    results.forEach(function (r) {
      var lvl = r.v ? r.v.level : 'bad';
      var box = el('div', 'result ' + lvl), head = el('div');
      head.appendChild(el('span', 'badge ' + lvl, r.v ? r.v.badge : 'Invalid'));
      head.appendChild(el('strong', null, r.v ? r.v.title : 'Not a valid address'));
      box.appendChild(head); box.appendChild(el('div', 'addr', r.input));
      box.appendChild(el('p', null, r.c && r.c.ok ? r.v.text : (r.c ? r.c.error : 'Invalid')));
      if (r.err) box.appendChild(el('p', 'small', 'Balance lookup failed (' + r.err + '). Try again in a minute.'));
      out.appendChild(box);
      if (r.st) { total += r.st.lamports; counted++; if (r.v.atRisk) { risk += r.st.lamports; n++; } }
    });
    var sum = document.getElementById('summary'); sum.textContent = '';
    if (counted) {
      var pct = total > 0 ? Math.round(risk * 1000 / total) / 10 : 0;
      [[sol(total), 'total SOL checked'], [sol(risk), 'behind a public key'], [pct + '%', 'of the SOL exposed'], [String(n), n === 1 ? 'funded address' : 'funded addresses']]
        .forEach(function (s) { var d = el('div', 'stat'); d.appendChild(el('b', null, s[0])); d.appendChild(el('span', null, s[1])); sum.appendChild(d); });
    }
  }

  function run() {
    var btn = document.getElementById('check'), status = document.getElementById('status');
    var online = document.getElementById('online').checked;
    var seen = {}, lines = document.getElementById('addrs').value.split(/[\s,;]+/).filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; });
    if (!lines.length) { status.textContent = 'Paste at least one address.'; return; }
    if (lines.length > MAX) { lines = lines.slice(0, MAX); status.textContent = 'Only the first ' + MAX + ' addresses are checked.'; } else status.textContent = '';
    btn.disabled = true;
    var results = lines.map(function (x) { return { input: x, c: classify(x) }; });
    var chain = Promise.resolve();
    results.forEach(function (r, i) {
      if (!r.c || !r.c.ok) return;
      if (!online) { r.v = verdict(r.c, null); return; }
      chain = chain.then(function () {
        status.innerHTML = '<span class="spinner"></span> Reading public data ' + (i + 1) + ' of ' + results.length + '…';
        return rpc(r.c.address).then(function (st) { r.st = st; r.v = verdict(r.c, st); }, function (e) { r.err = e.message; r.v = verdict(r.c, null); });
      }).then(function () { return new Promise(function (ok) { setTimeout(ok, 200); }); });
    });
    chain.then(function () {
      render(results); status.textContent = ''; btn.disabled = false;
      var res = document.getElementById('results'); if (res.scrollIntoView) res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  document.getElementById('check').addEventListener('click', run);
  document.getElementById('example').addEventListener('click', function () {
    document.getElementById('addrs').value = ['9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', 'So11111111111111111111111111111111111111112'].join('\n');
  });
  window.BQCSol = { classify: classify, verdict: verdict };
})();
