// Bitcoin Quantum Checker: classifies each address locally, then (optionally) reads its public
// history from an Esplora API to see whether its public key or script has been revealed on-chain.
(function () {
  'use strict';
  var B = window.BQC;
  var APIS = ['https://mempool.space/api', 'https://blockstream.info/api'];
  var MAX = 25;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btc(sats) {
    var s = (sats / 1e8).toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
    return s + ' BTC';
  }

  // Returns {ok, network, type, label, error}
  function classify(raw) {
    var a = raw.trim();
    if (!a) return null;
    var low = a.toLowerCase();
    if (/^(bc1|tb1|bcrt1)/.test(low)) {
      if (a !== low && a !== a.toUpperCase()) return { ok: false, error: 'Mixed upper and lower case is not a valid address.' };
      var dec = null, variant = null;
      try { dec = B.bech32.decode(low, 90); variant = 'bech32'; } catch (e) {
        try { dec = B.bech32m.decode(low, 90); variant = 'bech32m'; } catch (e2) { dec = null; }
      }
      if (!dec) return { ok: false, error: 'Checksum does not match: this is not a valid address (check for a typo).' };
      var network = dec.prefix === 'bc' ? 'mainnet' : 'test';
      var ver = dec.words[0];
      var prog;
      try { prog = B.bech32.fromWords(dec.words.slice(1)); } catch (e3) { return { ok: false, error: 'Invalid address data.' }; }
      if (ver === 0) {
        if (variant !== 'bech32') return { ok: false, error: 'Invalid checksum type for a version 0 address.' };
        if (prog.length === 20) return { ok: true, address: low, network: network, type: 'p2wpkh', label: 'Native SegWit (P2WPKH, bc1q…)' };
        if (prog.length === 32) return { ok: true, address: low, network: network, type: 'p2wsh', label: 'SegWit script (P2WSH, bc1q…)' };
        return { ok: false, error: 'Invalid program length for a version 0 address.' };
      }
      if (variant !== 'bech32m') return { ok: false, error: 'Invalid checksum type for this address version.' };
      if (ver === 1 && prog.length === 32) return { ok: true, address: low, network: network, type: 'p2tr', label: 'Taproot (P2TR, bc1p…)' };
      return { ok: true, address: low, network: network, type: 'future', label: 'Witness version ' + ver + ' (not in use yet)' };
    }
    var payload;
    try { payload = B.base58check.decode(a); } catch (e4) {
      return { ok: false, error: 'Not a valid Bitcoin address (checksum or characters are wrong).' };
    }
    if (payload.length !== 21) return { ok: false, error: 'Not a Bitcoin address (wrong length).' };
    var v = payload[0];
    if (v === 0x00) return { ok: true, address: a, network: 'mainnet', type: 'p2pkh', label: 'Legacy (P2PKH, 1…)' };
    if (v === 0x05) return { ok: true, address: a, network: 'mainnet', type: 'p2sh', label: 'Script (P2SH, 3…)' };
    if (v === 0x6f) return { ok: true, address: a, network: 'test', type: 'p2pkh', label: 'Testnet legacy' };
    if (v === 0xc4) return { ok: true, address: a, network: 'test', type: 'p2sh', label: 'Testnet script' };
    return { ok: false, error: 'This is a Base58 address, but not a Bitcoin one.' };
  }

  function fetchStats(addr) {
    var i = 0;
    function next() {
      if (i >= APIS.length) return Promise.reject(new Error('lookup failed'));
      var url = APIS[i++] + '/address/' + encodeURIComponent(addr);
      return fetch(url, { cache: 'no-store', referrerPolicy: 'no-referrer' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).catch(next);
    }
    return next();
  }

  // Verdict from type + history. Returns {level, badge, title, text, atRisk}
  function verdict(c, st) {
    var cs = st ? st.chain_stats : null, ms = st ? st.mempool_stats : null;
    var spent = st ? (cs.spent_txo_count + ms.spent_txo_count) : null;
    var funded = st ? (cs.funded_txo_count + ms.funded_txo_count) : null;
    var bal = st ? (cs.funded_txo_sum - cs.spent_txo_sum + ms.funded_txo_sum - ms.spent_txo_sum) : null;
    var balText = st ? ' Balance: ' + btc(bal) + '.' : '';

    if (c.type === 'p2tr') {
      return { level: bal > 0 ? 'bad' : 'warn', badge: 'Exposed', atRisk: bal > 0,
        title: 'Public key is visible on-chain',
        text: 'Taproot addresses contain the public key itself, so a large enough quantum computer could try to derive the private key at any time, spent or not.' + balText };
    }
    if (c.type === 'future') {
      return { level: 'info', badge: 'Unknown', atRisk: false, title: 'Address version not in use yet', text: 'No rules exist yet for this witness version.' + balText };
    }
    if (!st) {
      var t = (c.type === 'p2pkh' || c.type === 'p2wpkh')
        ? 'The public key stays hidden behind a hash until the first time coins are spent from this address. Turn on the history lookup to see whether that has already happened.'
        : 'The script (and the public keys inside it) stays hidden behind a hash until the first spend. Turn on the history lookup to see whether that has already happened.';
      return { level: 'info', badge: 'Format OK', atRisk: false, title: 'Valid address', text: t };
    }
    if (funded === 0) {
      return { level: 'ok', badge: 'Unused', atRisk: false, title: 'No history', text: 'This address has never received coins, so nothing about its key is on-chain.' };
    }
    if (spent > 0) {
      var what = (c.type === 'p2pkh' || c.type === 'p2wpkh') ? 'public key' : 'script and the public keys in it';
      if (bal > 0) {
        return { level: 'bad', badge: 'At risk', atRisk: true, title: 'Coins sit behind a revealed key',
          text: 'Coins were already spent from this address, which revealed its ' + what + '. The coins still here are protected only by that revealed key. Moving them to a new, never-used address hides the key again.' + balText };
      }
      return { level: 'warn', badge: 'Revealed', atRisk: false, title: 'Key revealed, address empty',
        text: 'Spending from this address revealed its ' + what + '. It holds nothing now; avoid sending coins to it again.' + balText };
    }
    return { level: 'ok', badge: 'Hidden', atRisk: false, title: 'Key not revealed yet',
      text: 'Coins were received but never spent from this address, so its key is still hidden behind a hash. When you spend, send the change to a new address.' + balText };
  }

  function render(list, results) {
    var out = document.getElementById('results');
    out.textContent = '';
    var total = 0, risk = 0, counted = 0, exposedAddrs = 0;
    results.forEach(function (r) {
      var box = el('div', 'result ' + (r.v ? r.v.level : 'bad'));
      var head = el('div');
      head.appendChild(el('span', 'badge ' + (r.v ? r.v.level : 'bad'), r.v ? r.v.badge : 'Invalid'));
      head.appendChild(el('strong', null, r.v ? r.v.title : 'Not a valid address'));
      box.appendChild(head);
      box.appendChild(el('div', 'addr', r.input));
      if (r.c && r.c.ok) {
        box.appendChild(el('p', 'small', r.c.label + (r.c.network === 'test' ? ' · test network' : '')));
        box.appendChild(el('p', null, r.v.text));
      } else {
        box.appendChild(el('p', null, r.c ? r.c.error : 'Invalid'));
      }
      if (r.err) box.appendChild(el('p', 'small', 'History lookup failed (' + r.err + '). The format check above is still valid; try again in a minute.'));
      out.appendChild(box);
      if (r.st) {
        var cs = r.st.chain_stats, ms = r.st.mempool_stats;
        var bal = cs.funded_txo_sum - cs.spent_txo_sum + ms.funded_txo_sum - ms.spent_txo_sum;
        total += bal; counted++;
        if (r.v && (r.v.badge === 'At risk' || r.v.badge === 'Exposed')) { risk += bal; if (bal > 0) exposedAddrs++; }
      }
    });
    var sum = document.getElementById('summary');
    sum.textContent = '';
    if (counted > 0) {
      var pct = total > 0 ? Math.round(risk * 1000 / total) / 10 : 0;
      [[btc(total), 'total balance checked'], [btc(risk), 'behind a visible key'], [pct + '%', 'of the balance exposed'],
       [String(exposedAddrs), exposedAddrs === 1 ? 'address to move' : 'addresses to move']].forEach(function (s) {
        var d = el('div', 'stat'); d.appendChild(el('b', null, s[0])); d.appendChild(el('span', null, s[1])); sum.appendChild(d);
      });
    }
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function run() {
    var btn = document.getElementById('check');
    var status = document.getElementById('status');
    var online = document.getElementById('online').checked;
    var lines = document.getElementById('addrs').value.split(/[\s,;]+/).filter(Boolean);
    var seen = {};
    lines = lines.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; });
    if (!lines.length) { status.textContent = 'Paste at least one address.'; return; }
    if (lines.length > MAX) { status.textContent = 'Only the first ' + MAX + ' addresses are checked.'; lines = lines.slice(0, MAX); }
    else status.textContent = '';
    btn.disabled = true;
    var results = lines.map(function (x) { var c = classify(x); return { input: x, c: c }; });
    var chain = Promise.resolve();
    results.forEach(function (r, i) {
      if (!r.c || !r.c.ok) return;
      if (!online || r.c.network !== 'mainnet' || r.c.type === 'future') { r.v = verdict(r.c, null); return; }
      chain = chain.then(function () {
        status.innerHTML = '<span class="spinner"></span> Reading public history ' + (i + 1) + ' of ' + results.length + '…';
        return fetchStats(r.c.address).then(function (st) { r.st = st; r.v = verdict(r.c, st); },
          function (e) { r.err = e.message; r.v = verdict(r.c, null); });
      }).then(function () { return sleep(250); });
    });
    chain.then(function () {
      results.forEach(function (r) { if (r.c && r.c.ok && !r.v) r.v = verdict(r.c, null); });
      render(lines, results);
      status.textContent = '';
      btn.disabled = false;
      var res = document.getElementById('results');
      if (res.scrollIntoView) res.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  document.getElementById('check').addEventListener('click', run);
  document.getElementById('example').addEventListener('click', function () {
    document.getElementById('addrs').value = [
      '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy',
      'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
      'bc1p5d7rjq7g6rdk2yhzks9smlaqtedr4dekq08ge8ztwac72sfr9rusxg3297'
    ].join('\n');
  });

  window.BQCChecker = { classify: classify, verdict: verdict };
})();
