// Ethereum Quantum Checker: an externally owned account reveals its public key with the first
// transaction it sends (the signature lets anyone recover the key). The nonce says whether that happened.
(function () {
  'use strict';
  var B = window.BQC;
  var RPCS = ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://1rpc.io/eth'];
  var MAX = 25;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function hex(b) { return Array.from(b, function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }
  function eth(wei) {
    var s = wei.toString().padStart(19, '0');
    var i = s.slice(0, -18).replace(/^0+(?=\d)/, ''), f = s.slice(-18).replace(/0+$/, '').slice(0, 6);
    return i + (f ? '.' + f : '') + ' ETH';
  }

  function classify(raw) {
    var a = raw.trim();
    if (!a) return null;
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) {
      if (/\.eth$/i.test(a)) return { ok: false, error: 'ENS names are not looked up here. Paste the 0x address instead.' };
      return { ok: false, error: 'Not an Ethereum address (expected 0x followed by 40 hex characters).' };
    }
    var body = a.slice(2);
    if (body !== body.toLowerCase() && body !== body.toUpperCase()) {
      var h = hex(B.keccak_256(new TextEncoder().encode(body.toLowerCase())));
      for (var i = 0; i < 40; i++) {
        var c = body[i];
        if (/[a-f]/.test(c) && parseInt(h[i], 16) >= 8) return { ok: false, error: 'Checksum (EIP-55 capitalization) does not match: check for a typo.' };
        if (/[A-F]/.test(c) && parseInt(h[i], 16) < 8) return { ok: false, error: 'Checksum (EIP-55 capitalization) does not match: check for a typo.' };
      }
    }
    return { ok: true, address: '0x' + body.toLowerCase() };
  }

  function rpc(addr) {
    var body = JSON.stringify([
      { jsonrpc: '2.0', id: 1, method: 'eth_getTransactionCount', params: [addr, 'latest'] },
      { jsonrpc: '2.0', id: 2, method: 'eth_getBalance', params: [addr, 'latest'] },
      { jsonrpc: '2.0', id: 3, method: 'eth_getCode', params: [addr, 'latest'] }
    ]);
    var i = 0;
    function next() {
      if (i >= RPCS.length) return Promise.reject(new Error('lookup failed'));
      return fetch(RPCS[i++], { method: 'POST', headers: { 'content-type': 'application/json' }, body: body, referrerPolicy: 'no-referrer' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          if (!Array.isArray(j)) throw new Error('bad reply');
          var by = {}; j.forEach(function (x) { by[x.id] = x; });
          if (!by[1] || !by[2] || !by[3] || by[1].error || by[2].error || by[3].error) throw new Error('bad reply');
          return { nonce: parseInt(by[1].result, 16), balance: BigInt(by[2].result), code: by[3].result || '0x' };
        }).catch(next);
    }
    return next();
  }

  function verdict(st) {
    if (!st) return { level: 'info', badge: 'Format OK', title: 'Valid address',
      text: 'An account reveals its public key with the first transaction it sends. Turn on the history lookup to see whether that has happened.' };
    var bal = ' Balance: ' + eth(st.balance) + '.';
    var delegated = /^0xef0100/i.test(st.code);
    if (st.code && st.code !== '0x' && !delegated) {
      return { level: 'info', badge: 'Contract', title: 'Smart contract',
        text: 'Contracts have no private key of their own. Their safety depends on the keys that control them (owners, admins, signers of a multisig), which this check does not follow.' + bal };
    }
    var extra = delegated ? ' This account also delegates to contract code (EIP-7702), but its own key still controls it.' : '';
    if (st.nonce > 0) {
      var risk = st.balance > 0n;
      return { level: risk ? 'bad' : 'warn', badge: risk ? 'At risk' : 'Revealed', atRisk: risk,
        title: risk ? 'Funds sit behind a revealed key' : 'Key revealed, account empty',
        text: 'This account has sent ' + st.nonce + ' transaction' + (st.nonce === 1 ? '' : 's') + '. Every signed transaction lets anyone recover its public key, and an Ethereum account cannot change its key. ' +
          (risk ? 'The only way to hide a key again is to move the funds to a fresh address that has never sent anything.' : 'It holds no ETH now.') + extra + bal };
    }
    if (st.balance > 0n) {
      return { level: 'ok', badge: 'Hidden', title: 'Key not revealed yet',
        text: 'This account has received funds but never sent a transaction, so only the hash of its key is public.' + extra + bal };
    }
    return { level: 'ok', badge: 'Unused', title: 'No outgoing activity', text: 'No transaction was ever sent from this account and it holds no ETH.' + extra };
  }

  function render(results) {
    var out = document.getElementById('results'); out.textContent = '';
    var total = 0n, risk = 0n, counted = 0, n = 0;
    results.forEach(function (r) {
      var lvl = r.v ? r.v.level : 'bad';
      var box = el('div', 'result ' + lvl), head = el('div');
      head.appendChild(el('span', 'badge ' + lvl, r.v ? r.v.badge : 'Invalid'));
      head.appendChild(el('strong', null, r.v ? r.v.title : 'Not a valid address'));
      box.appendChild(head); box.appendChild(el('div', 'addr', r.input));
      box.appendChild(el('p', null, r.c && r.c.ok ? r.v.text : (r.c ? r.c.error : 'Invalid')));
      if (r.err) box.appendChild(el('p', 'small', 'History lookup failed (' + r.err + '). Try again in a minute.'));
      out.appendChild(box);
      if (r.st && !(r.st.code !== '0x' && !/^0xef0100/i.test(r.st.code))) {
        total += r.st.balance; counted++;
        if (r.v.atRisk) { risk += r.st.balance; n++; }
      }
    });
    var sum = document.getElementById('summary'); sum.textContent = '';
    if (counted) {
      var pct = total > 0n ? Number(risk * 1000n / total) / 10 : 0;
      [[eth(total), 'total ETH checked'], [eth(risk), 'behind a revealed key'], [pct + '%', 'of the ETH exposed'], [String(n), n === 1 ? 'account to move' : 'accounts to move']]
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
      if (!online) { r.v = verdict(null); return; }
      chain = chain.then(function () {
        status.innerHTML = '<span class="spinner"></span> Reading public data ' + (i + 1) + ' of ' + results.length + '…';
        return rpc(r.c.address).then(function (st) { r.st = st; r.v = verdict(st); }, function (e) { r.err = e.message; r.v = verdict(null); });
      }).then(function () { return new Promise(function (ok) { setTimeout(ok, 200); }); });
    });
    chain.then(function () {
      render(results); status.textContent = ''; btn.disabled = false;
      var res = document.getElementById('results'); if (res.scrollIntoView) res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  document.getElementById('check').addEventListener('click', run);
  document.getElementById('example').addEventListener('click', function () {
    document.getElementById('addrs').value = ['0x0000000000000000000000000000000000000000', '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'].join('\n');
  });
  window.BQCEth = { classify: classify, verdict: verdict };
})();
