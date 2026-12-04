/* Starlify Wallet: адреса и балансы других сетей (BTC, LTC, DOGE, ETH, BNB Smart Chain, Solana).
   Адреса считаются из той же секретной фразы по стандартам BIP39/BIP44/BIP84/SLIP-0010, ключи нигде не хранятся.
   Сейчас только приём и просмотр баланса, отправка есть в TON и TRON. Хэши и кривая берутся из trx.js. */
(() => {
  'use strict';
  const T = TRX._t, enc = new TextEncoder();
  const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  async function hmac512(key, data) {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
  }
  const ser32 = i => Uint8Array.of(i >>> 24, (i >>> 16) & 255, (i >>> 8) & 255, i & 255);
  const compress = pt => cat(Uint8Array.of(pt[1] & 1n ? 3 : 2), T.i2b(pt[0]));

  /* BIP32 для secp256k1 по пути вида m/84'/0'/0'/0/0 */
  async function bip32(words, path) {
    const seed = await T.seedFromWords(words);
    let I = await hmac512(enc.encode('Bitcoin seed'), seed), k = T.b2i(I.slice(0, 32)), c = I.slice(32);
    for (const seg of path.split('/').slice(1)) {
      const hard = seg.endsWith("'"), idx = (parseInt(seg, 10) + (hard ? 0x80000000 : 0)) >>> 0;
      I = await hmac512(c, cat(hard ? cat(Uint8Array.of(0), T.i2b(k)) : compress(T.pmul(k)), ser32(idx)));
      const il = T.b2i(I.slice(0, 32));
      if (il >= N) throw new Error('bad derivation');
      k = (il + k) % N; c = I.slice(32);
      if (k === 0n) throw new Error('bad derivation');
    }
    seed.fill(0);
    return k;
  }
  /* SLIP-0010 для ed25519 (Solana): все уровни закалённые */
  async function slip10(words, path) {
    const seed = await T.seedFromWords(words);
    let I = await hmac512(enc.encode('ed25519 seed'), seed), k = I.slice(0, 32), c = I.slice(32);
    for (const seg of path.split('/').slice(1)) {
      I = await hmac512(c, cat(Uint8Array.of(0), k, ser32((parseInt(seg, 10) + 0x80000000) >>> 0)));
      k = I.slice(0, 32); c = I.slice(32);
    }
    seed.fill(0);
    return k;
  }

  /* RIPEMD-160 (в WebCrypto его нет) */
  const rl = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 7, 4, 13, 1, 10, 6, 15, 3, 12, 0, 9, 5, 2, 14, 11, 8, 3, 10, 14, 4, 9, 15, 8, 1, 2, 7, 0, 6, 13, 11, 5, 12, 1, 9, 11, 10, 0, 8, 12, 4, 13, 3, 7, 15, 14, 5, 6, 2, 4, 0, 5, 9, 7, 12, 2, 10, 14, 1, 3, 8, 11, 6, 15, 13];
  const rr = [5, 14, 7, 0, 9, 2, 11, 4, 13, 6, 15, 8, 1, 10, 3, 12, 6, 11, 3, 7, 0, 13, 5, 10, 14, 15, 8, 12, 4, 9, 1, 2, 15, 5, 1, 3, 7, 14, 6, 9, 11, 8, 12, 2, 10, 0, 4, 13, 8, 6, 4, 1, 3, 11, 15, 0, 5, 12, 2, 13, 9, 7, 10, 14, 12, 15, 10, 4, 1, 5, 8, 7, 6, 2, 13, 14, 0, 3, 9, 11];
  const sl = [11, 14, 15, 12, 5, 8, 7, 9, 11, 13, 14, 15, 6, 7, 9, 8, 7, 6, 8, 13, 11, 9, 7, 15, 7, 12, 15, 9, 11, 7, 13, 12, 11, 13, 6, 7, 14, 9, 13, 15, 14, 8, 13, 6, 5, 12, 7, 5, 11, 12, 14, 15, 14, 15, 9, 8, 9, 14, 5, 6, 8, 6, 5, 12, 9, 15, 5, 11, 6, 8, 13, 12, 5, 12, 13, 14, 11, 8, 5, 6];
  const sr = [8, 9, 9, 11, 13, 15, 15, 5, 7, 7, 8, 11, 14, 14, 12, 6, 9, 13, 15, 7, 12, 8, 9, 11, 7, 7, 12, 7, 6, 15, 13, 11, 9, 7, 15, 11, 8, 6, 6, 14, 12, 13, 5, 14, 13, 13, 7, 5, 15, 5, 8, 11, 14, 14, 6, 14, 6, 9, 12, 9, 12, 5, 15, 8, 8, 5, 12, 9, 12, 5, 14, 6, 8, 13, 6, 5, 15, 13, 11, 11];
  const KL = [0, 0x5A827999, 0x6ED9EBA1, 0x8F1BBCDC, 0xA953FD4E], KR = [0x50A28BE6, 0x5C4DD124, 0x6D703EF3, 0x7A6D76E9, 0];
  const rot = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
  const fn = (j, x, y, z) => j < 16 ? (x ^ y ^ z) >>> 0 : j < 32 ? ((x & y) | (~x & z)) >>> 0 : j < 48 ? ((x | ~y) ^ z) >>> 0 : j < 64 ? ((x & z) | (y & ~z)) >>> 0 : (x ^ (y | ~z)) >>> 0;
  function ripemd160(msg) {
    const len = msg.length, padLen = ((len + 9 + 63) >> 6) << 6, m = new Uint8Array(padLen);
    m.set(msg); m[len] = 0x80;
    const bits = BigInt(len) * 8n; for (let i = 0; i < 8; i++) m[padLen - 8 + i] = Number((bits >> BigInt(8 * i)) & 255n);
    let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
    for (let off = 0; off < padLen; off += 64) {
      const X = []; for (let i = 0; i < 16; i++) X.push((m[off + 4 * i] | (m[off + 4 * i + 1] << 8) | (m[off + 4 * i + 2] << 16) | (m[off + 4 * i + 3] << 24)) >>> 0);
      let a = h0, b = h1, c = h2, d = h3, e = h4, a2 = h0, b2 = h1, c2 = h2, d2 = h3, e2 = h4;
      for (let j = 0; j < 80; j++) {
        let t = (rot((a + fn(j, b, c, d) + X[rl[j]] + KL[j >> 4]) >>> 0, sl[j]) + e) >>> 0;
        a = e; e = d; d = rot(c, 10); c = b; b = t;
        t = (rot((a2 + fn(79 - j, b2, c2, d2) + X[rr[j]] + KR[j >> 4]) >>> 0, sr[j]) + e2) >>> 0;
        a2 = e2; e2 = d2; d2 = rot(c2, 10); c2 = b2; b2 = t;
      }
      const t = (h1 + c + d2) >>> 0; h1 = (h2 + d + e2) >>> 0; h2 = (h3 + e + a2) >>> 0; h3 = (h4 + a + b2) >>> 0; h4 = (h0 + b + c2) >>> 0; h0 = t;
    }
    const out = new Uint8Array(20);
    [h0, h1, h2, h3, h4].forEach((h, i) => { out[4 * i] = h & 255; out[4 * i + 1] = (h >>> 8) & 255; out[4 * i + 2] = (h >>> 16) & 255; out[4 * i + 3] = (h >>> 24) & 255; });
    return out;
  }
  const hash160 = async b => ripemd160(await T.sha256(b));

  /* bech32 (витнесс-версия 0) и base58check */
  const CS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  function polymod(v) {
    const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]; let chk = 1;
    for (const x of v) { const b = chk >>> 25; chk = (((chk & 0x1ffffff) << 5) ^ x) >>> 0; for (let i = 0; i < 5; i++) if ((b >>> i) & 1) chk = (chk ^ G[i]) >>> 0; }
    return chk;
  }
  function bech32(hrp, prog) {
    const out = [0]; let acc = 0, bits = 0;
    for (const byte of prog) { acc = (acc << 8) | byte; bits += 8; while (bits >= 5) { bits -= 5; out.push((acc >> bits) & 31); } acc &= (1 << bits) - 1; }
    if (bits) out.push((acc << (5 - bits)) & 31);
    const v = [...hrp].map(c => c.charCodeAt(0) >> 5).concat([0], [...hrp].map(c => c.charCodeAt(0) & 31));
    const pm = (polymod(v.concat(out, [0, 0, 0, 0, 0, 0])) ^ 1) >>> 0;
    return hrp + '1' + out.concat([0, 1, 2, 3, 4, 5].map(i => (pm >>> (5 * (5 - i))) & 31)).map(x => CS[x]).join('');
  }
  async function b58check(payload) { return T.b58enc(cat(payload, (await T.sha256(await T.sha256(payload))).slice(0, 4))); }
  function eip55(addr20) {
    const a = T.hex(addr20), h = T.hex(T.keccak256(enc.encode(a)));
    return '0x' + [...a].map((c, i) => parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c).join('');
  }

  async function addresses(words) {
    const w = words.slice();
    const btcLike = async (path, hrp) => bech32(hrp, await hash160(compress(T.pmul(await bip32(w, path)))));
    const out = {};
    out.BTC = await btcLike("m/84'/0'/0'/0/0", 'bc');
    out.LTC = await btcLike("m/84'/2'/0'/0/0", 'ltc');
    out.DOGE = await b58check(cat(Uint8Array.of(0x1e), await hash160(compress(T.pmul(await bip32(w, "m/44'/3'/0'/0/0"))))));
    const ep = T.pmul(await bip32(w, "m/44'/60'/0'/0/0"));
    out.EVM = eip55(T.keccak256(cat(T.i2b(ep[0]), T.i2b(ep[1]))).slice(12));
    const seed = await slip10(w, "m/44'/501'/0'/0'");
    out.SOL = T.b58enc(window.TonWeb.utils.nacl.sign.keyPair.fromSeed(seed).publicKey);
    seed.fill(0);
    return out;
  }

  /* ---- балансы через публичные узлы (только чтение) ---- */
  const U6 = 1e6;
  const rpc = async (url, method, params) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); if (j.error) throw new Error(j.error.message || 'rpc');
    return j.result;
  };
  const getJson = async url => { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  const evmCall = (url, token, addr) => rpc(url, 'eth_call', [{ to: token, data: '0x70a08231' + '0'.repeat(24) + addr.slice(2).toLowerCase() }, 'latest']).then(h => BigInt(h));
  const ESPLORA = async (base, a) => { const j = await getJson(base + '/api/address/' + a); const c = j.chain_stats, m = j.mempool_stats; return BigInt(c.funded_txo_sum - c.spent_txo_sum + m.funded_txo_sum - m.spent_txo_sum); };
  const EVM = {
    ETH: { url: 'https://ethereum-rpc.publicnode.com', usdt: '0xdAC17F958D2ee523a2206206994597C13D831ec7', usdtDec: 6 },
    BSC: { url: 'https://bsc-rpc.publicnode.com', usdt: '0x55d398326f99059fF775485246999027B3197955', usdtDec: 18 }
  };
  const SOL_URL = 'https://solana-rpc.publicnode.com', SOL_USDT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
  /* id: BTC, LTC, DOGE, ETH, ETH_USDT, BNB, BSC_USDT, SOL, SOL_USDT; результат в минимальных единицах (BigInt) */
  async function balance(id, addrs) {
    switch (id) {
      case 'BTC': return ESPLORA('https://mempool.space', addrs.BTC);
      case 'LTC': return ESPLORA('https://litecoinspace.org', addrs.LTC);
      case 'DOGE': { const j = await getJson('https://api.blockcypher.com/v1/doge/main/addrs/' + addrs.DOGE + '/balance'); return BigInt(j.final_balance || 0); }
      case 'ETH': return BigInt(await rpc(EVM.ETH.url, 'eth_getBalance', [addrs.EVM, 'latest']));
      case 'ETH_USDT': return evmCall(EVM.ETH.url, EVM.ETH.usdt, addrs.EVM);
      case 'BNB': return BigInt(await rpc(EVM.BSC.url, 'eth_getBalance', [addrs.EVM, 'latest']));
      case 'BSC_USDT': return evmCall(EVM.BSC.url, EVM.BSC.usdt, addrs.EVM);
      case 'SOL': return BigInt((await rpc(SOL_URL, 'getBalance', [addrs.SOL])).value);
      case 'SOL_USDT': {
        const r = await rpc(SOL_URL, 'getTokenAccountsByOwner', [addrs.SOL, { mint: SOL_USDT }, { encoding: 'jsonParsed' }]);
        return r.value.reduce((s, a) => s + BigInt(a.account.data.parsed.info.tokenAmount.amount), 0n);
      }
      default: throw new Error('unknown coin');
    }
  }
  const DEC = { BTC: 8, LTC: 8, DOGE: 8, ETH: 18, ETH_USDT: 6, BNB: 18, BSC_USDT: 18, SOL: 9, SOL_USDT: 6 };
  window.CHN = { addresses, balance, DEC, _t: { ripemd160, bech32, eip55, bip32, slip10, hash160 } };
})();
