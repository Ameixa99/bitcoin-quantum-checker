// Post-quantum signature demo: ECDSA, ML-DSA-65 and SLH-DSA side by side.
// SLH-DSA signing takes a few seconds, so it runs in a Web Worker to keep the page responsive.
(function () {
  'use strict';
  var B = window.BQC;
  var enc = function (s) { return new TextEncoder().encode(s); };
  var hex = function (b) { return Array.from(b, function (x) { return x.toString(16).padStart(2, '0'); }).join(''); };
  var state = null;
  var worker = null;

  function getWorker() {
    if (!worker) worker = new Worker('assets/slh-worker.js');
    return worker;
  }
  function slh(cmd, data) {
    return new Promise(function (resolve, reject) {
      var w = getWorker();
      var id = Math.random().toString(36).slice(2);
      function on(ev) {
        if (ev.data.id !== id) return;
        w.removeEventListener('message', on);
        if (ev.data.error) reject(new Error(ev.data.error)); else resolve(ev.data);
      }
      w.addEventListener('message', on);
      w.postMessage(Object.assign({ id: id, cmd: cmd }, data));
    });
  }

  function fill(cardId, rows, okText) {
    var body = document.querySelector('#' + cardId + ' .body');
    body.textContent = '';
    rows.forEach(function (r) {
      var p = document.createElement('div');
      p.className = 'small';
      p.textContent = r[0];
      body.appendChild(p);
      if (r[1] != null) {
        var o = document.createElement('div');
        o.className = 'out';
        o.textContent = r[1];
        body.appendChild(o);
      }
    });
    if (okText) {
      var v = document.createElement('p');
      v.innerHTML = okText;
      body.appendChild(v);
    }
  }
  function verdictHtml(ok, ms) {
    return ok ? '<span class="badge ok">Valid</span> verified in ' + ms + ' ms'
              : '<span class="badge bad">Rejected</span> the signature does not match (' + ms + ' ms)';
  }
  function t() { return performance.now(); }
  function ms(a) { return Math.max(0, Math.round(performance.now() - a)); }

  function go() {
    var btn = document.getElementById('go'), tam = document.getElementById('tamper'), st = document.getElementById('status');
    var msg = document.getElementById('msg').value;
    btn.disabled = true; tam.disabled = true;
    st.innerHTML = '<span class="spinner"></span> Generating keys and signing…';
    state = { msg: msg };
    setTimeout(function () {
      var a = t(); var ek = B.secp256k1.keygen(); var ekT = ms(a);
      a = t(); var es = B.secp256k1.sign(enc(msg), ek.secretKey, { format: 'der' }); var esT = ms(a);
      a = t(); var ev = B.secp256k1.verify(es, enc(msg), ek.publicKey, { format: 'der' }); var evT = ms(a);
      state.ecdsa = { pk: ek.publicKey, sig: es };
      fill('c-ecdsa', [['Public key: ' + ek.publicKey.length + ' bytes (keygen ' + ekT + ' ms)', hex(ek.publicKey)],
        ['Signature: ' + es.length + ' bytes (signed in ' + esT + ' ms)', hex(es)]], verdictHtml(ev, evT));

      a = t(); var mk = B.ml_dsa65.keygen(); var mkT = ms(a);
      a = t(); var msig = B.ml_dsa65.sign(enc(msg), mk.secretKey); var msT = ms(a);
      a = t(); var mv = B.ml_dsa65.verify(msig, enc(msg), mk.publicKey); var mvT = ms(a);
      state.mldsa = { pk: mk.publicKey, sig: msig };
      fill('c-mldsa', [['Public key: ' + mk.publicKey.length + ' bytes (keygen ' + mkT + ' ms)', hex(mk.publicKey)],
        ['Signature: ' + msig.length + ' bytes (signed in ' + msT + ' ms)', hex(msig)]], verdictHtml(mv, mvT));

      fill('c-slh', [['Signing with SLH-DSA in the background. This scheme is slow by design (a few seconds).', null]],
        '<span class="spinner"></span>');
      st.textContent = 'ECDSA and ML-DSA done. SLH-DSA is still signing…';
      slh('signNew', { msg: msg }).then(function (r) {
        state.slh = { pk: r.publicKey, sig: r.signature };
        fill('c-slh', [['Public key: ' + r.publicKey.length + ' bytes (keygen ' + r.keygenMs + ' ms)', hex(r.publicKey)],
          ['Signature: ' + r.signature.length + ' bytes (signed in ' + r.signMs + ' ms)', hex(r.signature)]], verdictHtml(r.ok, r.verifyMs));
        st.textContent = 'All three signatures made and verified. Now change the message and see them all fail.';
        btn.disabled = false; tam.disabled = false;
      }, function (e) {
        fill('c-slh', [['SLH-DSA could not run in this browser: ' + e.message, null]]);
        st.textContent = '';
        btn.disabled = false; tam.disabled = false;
      });
    }, 30);
  }

  function tamper() {
    if (!state) return;
    var m = state.msg || 'x';
    var i = Math.floor(m.length / 2);
    var c = m.charCodeAt(i);
    var changed = m.slice(0, i) + String.fromCharCode(c === 122 ? 121 : c + 1) + m.slice(i + 1);
    document.getElementById('msg').value = changed;
    var st = document.getElementById('status');
    st.textContent = 'Verifying the old signatures against "' + changed + '"…';
    var a = t(); var ev = B.secp256k1.verify(state.ecdsa.sig, enc(changed), state.ecdsa.pk, { format: 'der' }); var evT = ms(a);
    a = t(); var mv = B.ml_dsa65.verify(state.mldsa.sig, enc(changed), state.mldsa.pk); var mvT = ms(a);
    appendVerdict('c-ecdsa', ev, evT);
    appendVerdict('c-mldsa', mv, mvT);
    if (state.slh) {
      slh('verify', { msg: changed, publicKey: state.slh.pk, signature: state.slh.sig }).then(function (r) {
        appendVerdict('c-slh', r.ok, r.verifyMs);
        st.textContent = 'One changed letter and every signature is rejected. Press "Generate keys and sign" to start over.';
      });
    }
    document.getElementById('tamper').disabled = true;
  }
  function appendVerdict(cardId, ok, time) {
    var body = document.querySelector('#' + cardId + ' .body');
    var p = document.createElement('p');
    p.innerHTML = 'After the change: ' + verdictHtml(ok, time);
    body.appendChild(p);
  }

  document.getElementById('go').addEventListener('click', go);
  document.getElementById('tamper').addEventListener('click', tamper);
})();
