// Runs SLH-DSA (slow by design) off the main thread.
self.window = self;
importScripts('bqc-crypto.min.js');
self.onmessage = function (ev) {
  var d = ev.data;
  var enc = function (s) { return new TextEncoder().encode(s); };
  var now = function () { return performance.now(); };
  try {
    var S = self.BQC.slh_dsa_shake_128s;
    if (d.cmd === 'signNew') {
      var a = now(); var k = S.keygen(); var keygenMs = Math.round(now() - a);
      a = now(); var sig = S.sign(enc(d.msg), k.secretKey); var signMs = Math.round(now() - a);
      a = now(); var ok = S.verify(sig, enc(d.msg), k.publicKey); var verifyMs = Math.round(now() - a);
      self.postMessage({ id: d.id, publicKey: k.publicKey, signature: sig, ok: ok,
        keygenMs: keygenMs, signMs: signMs, verifyMs: verifyMs });
    } else if (d.cmd === 'verify') {
      var b = now(); var ok2 = S.verify(d.signature, enc(d.msg), d.publicKey);
      self.postMessage({ id: d.id, ok: ok2, verifyMs: Math.round(now() - b) });
    }
  } catch (e) {
    self.postMessage({ id: d.id, error: String(e && e.message || e) });
  }
};
