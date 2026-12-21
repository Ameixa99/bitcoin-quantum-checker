// Crypto bundle for the Quantum Checker pages.
// Built into one file (docs/assets/bqc-crypto.min.js) that exposes window.BQC.
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { slh_dsa_shake_128s } from '@noble/post-quantum/slh-dsa.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { bech32, bech32m, base58, createBase58check } from '@scure/base';

const base58check = createBase58check(sha256);

window.BQC = { ml_dsa65, slh_dsa_shake_128s, secp256k1, ed25519, sha256, keccak_256, bech32, bech32m, base58, base58check };
