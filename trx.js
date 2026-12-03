/* Starlify Wallet: сеть TRON (TRX и USDT TRC20).
   Без внешних библиотек: secp256k1, keccak256, base58 и разбор protobuf написаны здесь и сверены
   с независимыми реализациями (Python, pycryptodome). Ключ выводится из той же секретной фразы, что и TON,
   по стандарту BIP39/BIP32, путь m/44'/195'/0'/0/0. Транзакцию собираем сами, узлу доверяем только номер блока.
   Секретный ключ существует только внутри вызова подписи и нигде не хранится. */
// Флаг показа пункта «Сеть TRON»: читаем адрес страницы здесь, до того как приложение уберёт параметры из ссылки
try { if (/[?&]trx=1/.test(location.search)) localStorage.setItem('vxw-trx', '1'); if (/[?&]trx=0/.test(location.search)) localStorage.removeItem('vxw-trx'); } catch (e) {}
(() => {
  'use strict';
  const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
  const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const G = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];
  const enc = new TextEncoder();
  const mod = (a, m = P) => { const r = a % m; return r >= 0n ? r : r + m; };
  function inv(a, m) {
    a = mod(a, m);
    let r0 = m, r1 = a, t0 = 0n, t1 = 1n;
    while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [t0, t1] = [t1, t0 - q * t1]; }
    return mod(t0, m);
  }
  const padd = (A, B) => {
    if (!A) return B; if (!B) return A;
    const [x1, y1] = A, [x2, y2] = B;
    if (x1 === x2) {
      if (mod(y1 + y2) === 0n) return null;
      const l = mod(3n * x1 * x1 * inv(2n * y1, P));
      const x3 = mod(l * l - 2n * x1);
      return [x3, mod(l * (x1 - x3) - y1)];
    }
    const l = mod((y2 - y1) * inv(x2 - x1, P));
    const x3 = mod(l * l - x1 - x2);
    return [x3, mod(l * (x1 - x3) - y1)];
  };
  function pmul(k, pt = G) {
    let R = null, Q = pt;
    while (k > 0n) { if (k & 1n) R = padd(R, Q); Q = padd(Q, Q); k >>= 1n; }
    return R;
  }
  const i2b = (n, len = 32) => { const out = new Uint8Array(len); for (let i = len - 1; i >= 0; i--) { out[i] = Number(n & 255n); n >>= 8n; } return out; };
  const b2i = b => { let n = 0n; for (const x of b) n = (n << 8n) | BigInt(x); return n; };
  const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  const unhex = h => { if (h.length % 2 || /[^0-9a-f]/i.test(h)) throw new Error('bad hex'); return Uint8Array.from(h.match(/../g) || [], x => parseInt(x, 16)); };

  /* ---- хэши и HMAC через WebCrypto ---- */
  const sha256 = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  async function hmac(hash, key, data) {
    const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
  }

  /* ---- keccak-256 (оригинальный, как в Ethereum и TRON) ---- */
  const M64 = (1n << 64n) - 1n;
  const RC = [0x1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n];
  const ROT = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];
  const rotl = (v, s) => s ? ((v << BigInt(s)) | (v >> BigInt(64 - s))) & M64 : v;
  function keccakF(A) {
    for (let r = 0; r < 24; r++) {
      const C = [0, 1, 2, 3, 4].map(x => A[x][0] ^ A[x][1] ^ A[x][2] ^ A[x][3] ^ A[x][4]);
      const D = [0, 1, 2, 3, 4].map(x => C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1));
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) A[x][y] ^= D[x];
      const B = [0, 1, 2, 3, 4].map(() => [0n, 0n, 0n, 0n, 0n]);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y][(2 * x + 3 * y) % 5] = rotl(A[x][y], ROT[x][y]);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) A[x][y] = B[x][y] ^ ((~B[(x + 1) % 5][y] & M64) & B[(x + 2) % 5][y]);
      A[0][0] ^= RC[r];
    }
  }
  function keccak256(data) {
    const rate = 136, A = [0, 1, 2, 3, 4].map(() => [0n, 0n, 0n, 0n, 0n]);
    const padLen = rate - (data.length % rate);
    const m = new Uint8Array(data.length + padLen); m.set(data);
    m[data.length] ^= 0x01; m[m.length - 1] ^= 0x80;
    for (let off = 0; off < m.length; off += rate) {
      for (let i = 0; i < rate / 8; i++) {
        let lane = 0n; for (let j = 7; j >= 0; j--) lane = (lane << 8n) | BigInt(m[off + i * 8 + j]);
        A[i % 5][Math.floor(i / 5)] ^= lane;
      }
      keccakF(A);
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 4; i++) { let lane = A[i % 5][Math.floor(i / 5)]; for (let j = 0; j < 8; j++) { out[i * 8 + j] = Number(lane & 255n); lane >>= 8n; } }
    return out;
  }

  /* ---- base58 / base58check ---- */
  const ALPHA = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58enc(b) {
    let n = b2i(b), s = '';
    while (n > 0n) { s = ALPHA[Number(n % 58n)] + s; n /= 58n; }
    for (const x of b) { if (x === 0) s = '1' + s; else break; }
    return s;
  }
  function b58dec(s) {
    let n = 0n;
    for (const ch of s) { const i = ALPHA.indexOf(ch); if (i < 0) throw new Error('bad base58'); n = n * 58n + BigInt(i); }
    let hx = n.toString(16); if (hx.length % 2) hx = '0' + hx;
    const body = n ? unhex(hx) : new Uint8Array(0);
    let z = 0; for (const ch of s) { if (ch === '1') z++; else break; }
    return cat(new Uint8Array(z), body);
  }
  async function b58check(payload) { return b58enc(cat(payload, (await sha256(await sha256(payload))).slice(0, 4))); }
  async function addrToBytes(addr) {           // 'T…' → 21 байт (0x41 + 20)
    const raw = b58dec(addr);
    if (raw.length !== 25 || raw[0] !== 0x41) throw new Error('bad address');
    const body = raw.slice(0, 21), sum = raw.slice(21);
    const chk = (await sha256(await sha256(body))).slice(0, 4);
    if (hex(chk) !== hex(sum)) throw new Error('bad address checksum');
    return body;
  }
  async function validAddress(a) { try { await addrToBytes(String(a).trim()); return true; } catch (e) { return false; } }
  const bytesToAddr = b => b58check(b);

  /* ---- ключ из фразы: BIP39 seed → BIP32 → m/44'/195'/0'/0/0 ---- */
  async function seedFromWords(words) {
    const pw = enc.encode(words.join(' ').normalize('NFKD'));
    const key = await crypto.subtle.importKey('raw', pw, 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode('mnemonic'), iterations: 2048, hash: 'SHA-512' }, key, 512));
  }
  const compress = pt => cat(Uint8Array.of(pt[1] & 1n ? 3 : 2), i2b(pt[0]));
  async function derivePriv(words) {
    const seed = await seedFromWords(words);
    let I = await hmac('SHA-512', enc.encode('Bitcoin seed'), seed);
    let k = b2i(I.slice(0, 32)), c = I.slice(32);
    for (const idx of [0x8000002C, 0x800000C3, 0x80000000, 0, 0]) {
      const ser = Uint8Array.of(idx >>> 24, (idx >>> 16) & 255, (idx >>> 8) & 255, idx & 255);
      const data = idx >= 0x80000000 ? cat(Uint8Array.of(0), i2b(k), ser) : cat(compress(pmul(k)), ser);
      I = await hmac('SHA-512', c, data);
      const il = b2i(I.slice(0, 32));
      if (il >= N) throw new Error('bad derivation');
      k = mod(il + k, N); c = I.slice(32);
      if (k === 0n) throw new Error('bad derivation');
    }
    seed.fill(0);
    return k;
  }
  async function addressOf(priv) {
    const pt = pmul(priv);
    return bytesToAddr(cat(Uint8Array.of(0x41), keccak256(cat(i2b(pt[0]), i2b(pt[1]))).slice(12)));
  }
  async function addressFromWords(words) { const d = await derivePriv(words); const a = await addressOf(d); return a; }

  /* ---- подпись ECDSA (RFC 6979, SHA-256) ---- */
  async function rfc6979(d, h) {
    const x = i2b(d), h1 = i2b(mod(b2i(h), N));
    let V = new Uint8Array(32).fill(1), K = new Uint8Array(32);
    K = await hmac('SHA-256', K, cat(V, Uint8Array.of(0), x, h1)); V = await hmac('SHA-256', K, V);
    K = await hmac('SHA-256', K, cat(V, Uint8Array.of(1), x, h1)); V = await hmac('SHA-256', K, V);
    for (;;) {
      V = await hmac('SHA-256', K, V);
      const k = b2i(V);
      if (k >= 1n && k < N) return k;
      K = await hmac('SHA-256', K, cat(V, Uint8Array.of(0))); V = await hmac('SHA-256', K, V);
    }
  }
  async function signHash(d, h) {               // → 65 байт r||s||v, как в TRON
    if (h.length !== 32) throw new Error('hash must be 32 bytes');
    const z = b2i(h), k = await rfc6979(d, h), R = pmul(k);
    const r = mod(R[0], N);
    let s = mod(inv(k, N) * (z + r * d), N);
    let rec = Number(R[1] & 1n) | (R[0] >= N ? 2 : 0);
    if (r === 0n || s === 0n) throw new Error('bad signature');
    if (s > N / 2n) { s = N - s; rec ^= 1; }
    return cat(i2b(r), i2b(s), Uint8Array.of(rec));
  }
  function recoverAddr(h, sig) {                // для проверки в тестах
    const r = b2i(sig.slice(0, 32)), s = b2i(sig.slice(32, 64)), rec = sig[64], z = b2i(h);
    const x = r + (rec & 2 ? N : 0n);
    const ys = mod(x * x * x + 7n), y0 = (() => { let e = (P + 1n) / 4n, b = ys, res = 1n; while (e) { if (e & 1n) res = mod(res * b); b = mod(b * b); e >>= 1n; } return res; })();
    const y = (y0 & 1n) === BigInt(rec & 1) ? y0 : P - y0;
    const Rp = [x, y], rinv = inv(r, N);
    const Q = padd(pmul(mod(s * rinv, N), Rp), pmul(mod(-z * rinv, N), G));
    return bytesToAddr(cat(Uint8Array.of(0x41), keccak256(cat(i2b(Q[0]), i2b(Q[1]))).slice(12)));
  }

  /* ---- protobuf (только то, что нужно для перевода) ---- */
  const varint = n => { n = BigInt(n); const o = []; while (n > 127n) { o.push(Number(n & 127n) | 128); n >>= 7n; } o.push(Number(n)); return Uint8Array.from(o); };
  const fVar = (f, n) => cat(varint((f << 3) | 0), varint(n));
  const fLen = (f, b) => cat(varint((f << 3) | 2), varint(b.length), b);
  const TYPE_URL = { transfer: 'type.googleapis.com/protocol.TransferContract', trigger: 'type.googleapis.com/protocol.TriggerSmartContract' };
  function contractMsg(kind, value) {
    return fLen(11, cat(fVar(1, kind === 'transfer' ? 1 : 31), fLen(2, cat(fLen(1, enc.encode(TYPE_URL[kind])), fLen(2, value)))));
  }
  function rawData({ blockNumber, blockId, timestamp, expiration, contract, feeLimit }) {
    const nb = i2b(BigInt(blockNumber), 8);
    return cat(fLen(1, nb.slice(6, 8)), fLen(4, unhex(blockId).slice(8, 16)), fVar(8, expiration), contract, fVar(14, timestamp), feeLimit ? fVar(18, feeLimit) : new Uint8Array(0));
  }

  /* ---- сети и узел ---- */
  const NETS = {
    main: { api: 'https://api.trongrid.io', alt: 'https://api.tronstack.io', usdt: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', scan: 'https://tronscan.org/#/transaction/' },
    nile: { api: 'https://nile.trongrid.io', usdt: 'TXLAQ63Xg1NAzckPwKHvzw7CSEmLMEqcdj', scan: 'https://nile.tronscan.org/#/transaction/' }
  };
  async function call(net, path, body) {
    const bases = [NETS[net].api].concat(NETS[net].alt ? [NETS[net].alt] : []);
    let last = 'network';
    for (let i = 0; i < 4; i++) {
      for (const base of bases) {
        try {
          const r = await fetch(base + path, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
          if (r.ok) return await r.json();
          last = 'HTTP ' + r.status;
          if (r.status !== 429 && r.status < 500) throw new Error('TRON API ' + r.status);
        } catch (e) { if (/^TRON API/.test(e.message)) throw e; last = e.message || 'network'; }
      }
      await new Promise(res => setTimeout(res, 700 * (i + 1)));   // лимит бесплатного узла или обрыв связи
    }
    throw new Error('TRON API: ' + last);
  }
  /* Баланс через POST-методы узла: они отдают CORS-заголовки и у основного, и у запасного узла
     (у GET /v1/accounts при лимите запросов заголовков нет, и браузер видит просто «Failed to fetch»). */
  async function balances(net, addr) {
    const acc = await call(net, '/wallet/getaccount', { address: addr, visible: true });
    const exists = !!(acc && acc.address);
    const trx = BigInt((acc && acc.balance) || 0);
    let usdt = 0n;
    const r = await call(net, '/wallet/triggerconstantcontract', { owner_address: addr, contract_address: NETS[net].usdt, function_selector: 'balanceOf(address)', parameter: hex(cat(new Uint8Array(12), (await addrToBytes(addr)).slice(1))), visible: true });
    const hx = r && r.constant_result && r.constant_result[0];
    if (hx && /^[0-9a-f]+$/i.test(hx)) usdt = BigInt('0x' + hx);
    return { trx, usdt, exists };
  }
  async function history(net, addr, limit = 20) {
    const j = await call(net, '/v1/accounts/' + addr + '/transactions/trc20?limit=' + limit + '&contract_address=' + NETS[net].usdt);
    return (j.data || []).map(t => ({ id: t.transaction_id, from: t.from, to: t.to, value: BigInt(t.value), time: t.block_timestamp }));
  }
  const abiTransfer = async (to, amount) => cat(unhex('a9059cbb'), new Uint8Array(12), (await addrToBytes(to)).slice(1), i2b(BigInt(amount)));

  async function buildTransfer({ net, from, to, token, amount, feeLimit }) {   // amount в минимальных единицах (sun / 1e-6 USDT)
    amount = BigInt(amount);
    if (amount <= 0n) throw new Error('amount');
    if (from === to) throw new Error('same address');
    const blk = await call(net, '/wallet/getnowblock', {});
    const hdr = blk.block_header && blk.block_header.raw_data;
    if (!hdr || !blk.blockID) throw new Error('no block');
    const fromB = await addrToBytes(from), toB = await addrToBytes(to), now = Date.now();
    let contract, fee = 0;
    if (token === 'TRX') {
      contract = contractMsg('transfer', cat(fLen(1, fromB), fLen(2, toB), fVar(3, amount)));
    } else {
      const usdtB = await addrToBytes(NETS[net].usdt);
      contract = contractMsg('trigger', cat(fLen(1, fromB), fLen(2, usdtB), fLen(4, await abiTransfer(to, amount))));
      fee = feeLimit || 60000000;
    }
    const raw = rawData({ blockNumber: hdr.number, blockId: blk.blockID, timestamp: now, expiration: now + 5 * 60 * 1000, contract, feeLimit: fee });
    return { raw, txid: await sha256(raw) };
  }
  /* Комиссия за USDT в sun. Без своей застейканной энергии TRON сжигает TRX: перевод стоит ~65 000 энергии,
     а если у получателя ещё нет USDT, то ~130 000. Узел при расчёте для пустого адреса занижает цифру,
     поэтому берём большее из ответа узла и этих базовых значений. Если у отправителя есть энергия, спишется меньше. */
  async function estimateUsdtFee(net, from, to, amount) {
    const [cp, est, rcv] = await Promise.all([
      call(net, '/wallet/getchainparameters', {}),
      call(net, '/wallet/triggerconstantcontract', { owner_address: from, contract_address: NETS[net].usdt, function_selector: 'transfer(address,uint256)', parameter: hex((await abiTransfer(to, amount)).slice(4)), visible: true }).catch(() => ({})),
      balances(net, to).catch(() => ({ usdt: 0n }))
    ]);
    const price = BigInt((cp.chainParameter.find(p => p.key === 'getEnergyFee') || { value: 420 }).value);
    const base = rcv.usdt > 0n ? 65000n : 130000n;
    const used = BigInt(est.energy_used || 0);
    return (used > base ? used : base) * price + 400000n;
  }
  async function signAndSend(net, built, priv) {
    const sig = await signHash(priv, built.txid);
    const tx = cat(fLen(1, built.raw), fLen(2, sig));
    const res = await call(net, '/wallet/broadcasthex', { transaction: hex(tx) });
    if (!res.result) throw new Error(res.message ? new TextDecoder().decode(unhex(res.message)) || res.code : (res.code || 'broadcast failed'));
    return hex(built.txid);
  }
  const fmtUnits = (v, dec) => { const s = v.toString().padStart(dec + 1, '0'); return (s.slice(0, -dec) + '.' + s.slice(-dec)).replace(/0+$/, '').replace(/\.$/, ''); };
  function parseUnits(str, dec) {
    const m = String(str).trim().replace(',', '.').match(/^(\d+)(?:\.(\d*))?$/);
    if (!m) return null;
    const frac = (m[2] || '').slice(0, dec).padEnd(dec, '0');
    return BigInt(m[1]) * 10n ** BigInt(dec) + BigInt(frac || '0');
  }

  window.TRX = { NETS, derivePriv, addressOf, addressFromWords, validAddress, balances, history, buildTransfer, estimateUsdtFee, signAndSend, fmtUnits, parseUnits,
    _t: { keccak256, b58enc, b58dec, signHash, recoverAddr, pmul, hex, unhex, rawData, sha256, seedFromWords, i2b, b2i, addrToBytes } };
})();
