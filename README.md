# Bitcoin Quantum Checker

**Is your bitcoin exposed to quantum computers?** Paste one or more Bitcoin addresses and see, in seconds, which ones have already revealed their public key on-chain and how much BTC sits behind it. Free, open source, no account, no server.

**Use it here: https://ameixa99.github.io/bitcoin-quantum-checker/**

![Bitcoin Quantum Checker](docs/assets/og.png)

## What it checks

A large enough quantum computer running Shor's algorithm could derive a private key from a **visible public key** and sign a transaction that takes the coins. Hashes (addresses before the first spend, mining with SHA-256) are not affected in the same way. So the question for each address is simple: is its public key on the blockchain, and does it still hold coins?

| Address type | Public key on-chain? | Result in the checker |
|---|---|---|
| Taproot `bc1p…` (P2TR) | Always, the address contains the key | **Exposed** |
| Native SegWit `bc1q…` (P2WPKH) | After the first spend | **Hidden** until spent, then **At risk** if coins remain |
| Legacy `1…` (P2PKH) | After the first spend | **Hidden** until spent, then **At risk** if coins remain |
| Script `3…` (P2SH) / long `bc1q…` (P2WSH) | Script and its keys, after the first spend | **Hidden** until spent, then **At risk** if coins remain |

For each address the page shows the address type, whether coins were ever spent from it (including unconfirmed spends), the balance, and a verdict. A summary adds up the total balance checked, how much of it is behind a visible key, and how many addresses should be moved.

## Privacy

- The page is static (GitHub Pages). There is no backend and nothing is stored.
- Address format and checksum validation (Base58Check, Bech32, Bech32m) run locally in your browser.
- The optional lookup goes straight from your browser to public APIs: [mempool.space](https://mempool.space/docs/api/rest) (with [blockstream.info](https://blockstream.info) as a fallback) for Bitcoin, PublicNode, dRPC and 1RPC for Ethereum, PublicNode and the public Solana endpoint for Solana. Turn it off and nothing leaves your browser.
- The tool never asks for a private key or seed phrase. Never paste those anywhere.

## Also on the site

- **[Ethereum Quantum Checker](https://ameixa99.github.io/bitcoin-quantum-checker/ethereum-quantum-checker.html)**: an Ethereum account reveals its public key with the first transaction it sends, and the key can never be changed. Paste addresses to see which accounts are exposed (nonce above zero), which only received funds, which are smart contracts, and how much ETH sits behind revealed keys. EIP-55 checksums are validated locally; the lookup uses public RPC endpoints.
- **[Solana Quantum Checker](https://ameixa99.github.io/bitcoin-quantum-checker/solana-quantum-checker.html)**: a normal Solana address is the Ed25519 public key itself. The checker tells key-controlled wallets apart from program-derived addresses (off the curve, no private key) and program-owned accounts, and adds up the SOL behind exposed keys.
- **[Post-quantum signatures in your browser](https://ameixa99.github.io/bitcoin-quantum-checker/post-quantum-signatures.html)**: generate ML-DSA-65 (FIPS 204) and SLH-DSA-SHAKE-128s (FIPS 205) keys, sign a message and verify it next to secp256k1 ECDSA. Compare key sizes, signature sizes and speed, then change one letter and watch every signature fail.
- **[Can quantum computers break Bitcoin?](https://ameixa99.github.io/bitcoin-quantum-checker/quantum-bitcoin-explained.html)**: a plain explanation of what is at risk (signatures) and what is not (mining, unspent hashed addresses), the long-range and short-range attack windows, and what post-quantum migration looks like.

## Limits

The checker sees one address at a time. A key can also be revealed elsewhere: the same key in another address type, an old pay-to-public-key output, a signed message, or an extended public key (xpub) shared with a service. Those cases do not show up here. No known quantum computer can break Bitcoin today; this tool shows exposure, not an imminent threat. Not financial advice.

## Run it locally

```
git clone https://github.com/Ameixa99/bitcoin-quantum-checker.git
cd bitcoin-quantum-checker/docs
python3 -m http.server 8000
```

Then open http://127.0.0.1:8000. Tests: `node test/unit.cjs` (Bitcoin address classification and verdicts against BIP-173/BIP-350 vectors), `node test/unit_multichain.cjs` (Ethereum EIP-55 and Solana checks), and `python3 test/browser.py docs` / `python3 test/browser_multichain.py docs` (end-to-end in a headless browser with Playwright, using mocked API replies).

## Reproducible crypto bundle

`docs/assets/bqc-crypto.min.js` is built from `build/bqc.mjs` with pinned versions of [noble-post-quantum](https://github.com/paulmillr/noble-post-quantum) 0.8.0, [noble-curves](https://github.com/paulmillr/noble-curves) 2.5.0, [noble-hashes](https://github.com/paulmillr/noble-hashes) 2.5.0 and [scure-base](https://github.com/paulmillr/scure-base) 2.5.1:

```
cd build
npm ci --ignore-scripts
./node_modules/.bin/esbuild bqc.mjs --bundle --minify --format=iife --target=es2020 \
    --legal-comments=eof --charset=ascii --outfile=bqc-crypto.min.js
sha256sum bqc-crypto.min.js
```

Expected SHA-256: `1a4d719bd4b6a551bfd50798d1ec360c4fb39b62333c56c42c84531408eb3e2c`.

## A coin that already uses post-quantum signatures

[Ameixa](https://ameixacoin.top) is a small, open-source proof-of-work coin built around the same idea: spending from its `AMEIXA1` addresses needs an ML-DSA-65 signature together with ECDSA (a hybrid), and each wallet has an SLH-DSA recovery key. Mining runs in a browser tab, by luck, with nothing to install. Nothing is sold and there is no market. Node source: [github.com/Ameixa99/ameixa-node](https://github.com/Ameixa99/ameixa-node).

## License

MIT, see [LICENSE](LICENSE). Third-party components: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
