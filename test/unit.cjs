// Unit tests for address classification and verdicts (run: node test/unit.cjs)
global.window = {}; global.crypto = require('crypto').webcrypto;
const path = require('path');
const dir = path.join(__dirname, '..', 'docs', 'assets');
require(path.join(dir, 'bqc-crypto.min.js'));
const els = {}; global.document = { getElementById: (id) => (els[id] = els[id] || { addEventListener() {}, value: '' }) };
require(path.join(dir, 'checker.js'));
const { classify, verdict } = window.BQCChecker;
let fail = 0;
function eq(name, got, want) { if (got !== want) { fail++; console.log('FAIL', name, 'got', got, 'want', want); } else console.log('ok  ', name); }
// BIP-173 / BIP-350 vectors and well-known formats
eq('p2wpkh', classify('BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4').type, 'p2wpkh');
eq('p2wsh', classify('bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3').type, 'p2wsh');
eq('p2tr', classify('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0').type, 'p2tr');
eq('p2pkh', classify('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2').type, 'p2pkh');
eq('p2sh', classify('3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy').type, 'p2sh');
eq('testnet', classify('tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx').network, 'test');
eq('bad checksum b58', classify('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN3').ok, false);
eq('bad checksum bech32', classify('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5').ok, false);
eq('v0 with bech32m rejected', classify('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kemeawh').ok, false);
eq('v1 with bech32 rejected', classify('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqh2y7hd').ok, false);
eq('mixed case', classify('bc1QW508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4').ok, false);
eq('ethereum rejected', classify('0x742d35Cc6634C0532925a3b844Bc454e4438f44e').ok, false);
const S = (funded, spent, fsum, ssum) => ({ chain_stats: { funded_txo_count: funded, spent_txo_count: spent, funded_txo_sum: fsum, spent_txo_sum: ssum }, mempool_stats: { funded_txo_count: 0, spent_txo_count: 0, funded_txo_sum: 0, spent_txo_sum: 0 } });
const pk = classify('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2');
eq('unused', verdict(pk, S(0, 0, 0, 0)).badge, 'Unused');
eq('hidden', verdict(pk, S(2, 0, 5e7, 0)).badge, 'Hidden');
eq('at risk', verdict(pk, S(3, 1, 5e7, 1e7)).badge, 'At risk');
eq('revealed empty', verdict(pk, S(2, 2, 5e7, 5e7)).badge, 'Revealed');
eq('taproot exposed', verdict(classify('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0'), S(1, 0, 1e8, 0)).badge, 'Exposed');
eq('offline format', verdict(pk, null).badge, 'Format OK');
const mp = S(1, 0, 1e8, 0); mp.mempool_stats.spent_txo_count = 1; mp.mempool_stats.spent_txo_sum = 2e7;
eq('mempool spend counts', verdict(pk, mp).badge, 'At risk');
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
