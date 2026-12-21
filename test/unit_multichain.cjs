// Unit tests for the Ethereum and Solana checkers (run: node test/unit_multichain.cjs)
global.window = {}; global.crypto = require('crypto').webcrypto;
const path = require('path'); const dir = path.join(__dirname, '..', 'docs', 'assets');
require(path.join(dir, 'bqc-crypto.min.js'));
global.document = { getElementById: () => ({ addEventListener() {}, value: '' }) };
require(path.join(dir, 'eth-checker.js')); require(path.join(dir, 'sol-checker.js'));
const E = window.BQCEth, S = window.BQCSol; let fail = 0;
function eq(n, g, w) { if (g !== w) { fail++; console.log('FAIL', n, 'got', g, 'want', w); } else console.log('ok  ', n); }
// EIP-55 vectors
eq('eip55 valid', E.classify('0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed').ok, true);
eq('eip55 valid 2', E.classify('0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359').ok, true);
eq('eip55 bad', E.classify('0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAeD').ok, false);
eq('all lower ok', E.classify('0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed').ok, true);
eq('short rejected', E.classify('0x5aaeb6053f').ok, false);
eq('ens hint', /ENS/.test(E.classify('vitalik.eth').error), true);
eq('eth unused', E.verdict({ nonce: 0, balance: 0n, code: '0x' }).badge, 'Unused');
eq('eth hidden', E.verdict({ nonce: 0, balance: 10n ** 18n, code: '0x' }).badge, 'Hidden');
eq('eth at risk', E.verdict({ nonce: 5, balance: 10n ** 18n, code: '0x' }).badge, 'At risk');
eq('eth revealed', E.verdict({ nonce: 5, balance: 0n, code: '0x' }).badge, 'Revealed');
eq('eth contract', E.verdict({ nonce: 1, balance: 5n, code: '0x6080' }).badge, 'Contract');
eq('eth 7702', E.verdict({ nonce: 3, balance: 5n, code: '0xef0100' + 'ab'.repeat(20) }).badge, 'At risk');
eq('eth offline', E.verdict(null).badge, 'Format OK');
// Solana
const w = S.classify('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM');
eq('sol valid', w.ok, true);
eq('sol bad char', S.classify('0WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM').ok, false);
eq('sol eth rejected', S.classify('0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed').ok, false);
eq('sol btc rejected', S.classify('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2').ok, false);
eq('sol funded', S.verdict(w, { exists: true, lamports: 2e9, owner: '11111111111111111111111111111111', executable: false }).badge, 'At risk');
eq('sol program-owned', S.verdict(w, { exists: true, lamports: 1e9, owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', executable: false }).badge, 'Program-owned');
eq('sol empty', S.verdict(w, { exists: false, lamports: 0 }).badge, 'Exposed');
eq('sol offline', S.verdict(w, null).badge, 'Exposed');
const off = S.classify('Vote111111111111111111111111111111111111111');
eq('pda off curve', off.onCurve, false);
eq('pda verdict', S.verdict(off, null).badge, 'No key');
console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
