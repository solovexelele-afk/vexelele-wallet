/* Starlify Wallet: отправка в BTC, LTC, DOGE, ETH, BNB (и USDT на них), SOL.
   Транзакция собирается и подписывается в браузере, ключ берётся из фразы на время подписи и сразу стирается.
   Узлы только публичные: mempool.space, litecoinspace.org, blockcypher, publicnode. */
(() => {
  'use strict';
  const T = TRX._t, C = CHN._t, enc = new TextEncoder();
  const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const sha = T.sha256, dsha = async b => sha(await sha(b));
  const hex = T.hex, unhex = T.unhex;
  const le = (n, len) => { const o = new Uint8Array(len); n = BigInt(n); for (let i = 0; i < len; i++) { o[i] = Number(n & 255n); n >>= 8n; } return o; };
  const vi = n => n < 253 ? Uint8Array.of(n) : n < 65536 ? cat(Uint8Array.of(253), le(n, 2)) : cat(Uint8Array.of(254), le(n, 4));
  const push = b => b.length < 76 ? cat(Uint8Array.of(b.length), b) : cat(Uint8Array.of(0x4c, b.length), b);
  const getJson = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  const rpc = async (url, method, params) => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); if (j.error) throw new Error(j.error.message || 'rpc');
    return j.result;
  };

  /* ---------- адреса ---------- */
  const CS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  function bech32Decode(s, hrp) {
    s = s.toLowerCase();
    const p = s.lastIndexOf('1'); if (p < 1 || s.slice(0, p) !== hrp || s.length - p < 7) throw new Error('addr');
    const d = [...s.slice(p + 1)].map(c => { const i = CS.indexOf(c); if (i < 0) throw new Error('addr'); return i; });
    const G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]; let chk = 1;
    for (const v of [...[...hrp].map(c => c.charCodeAt(0) >> 5), 0, ...[...hrp].map(c => c.charCodeAt(0) & 31), ...d]) {
      const b = chk >>> 25; chk = (((chk & 0x1ffffff) << 5) ^ v) >>> 0;
      for (let i = 0; i < 5; i++) if ((b >> i) & 1) chk = (chk ^ G[i]) >>> 0;
    }
    const m = chk === 1 ? 'bech32' : chk === 0x2bc830a3 ? 'bech32m' : null; if (!m) throw new Error('addr');
    const ver = d[0]; let acc = 0, bits = 0; const prog = [];
    for (const v of d.slice(1, -6)) { acc = (acc << 5) | v; bits += 5; if (bits >= 8) { bits -= 8; prog.push((acc >> bits) & 255); acc &= (1 << bits) - 1; } }
    if (bits >= 5 || (acc << (8 - bits)) & 255) throw new Error('addr');
    if (ver === 0 && m !== 'bech32' || ver > 0 && m !== 'bech32m' || ver > 16 || prog.length < 2 || prog.length > 40) throw new Error('addr');
    if (ver === 0 && prog.length !== 20 && prog.length !== 32) throw new Error('addr');
    if (ver === 1 && prog.length !== 32) throw new Error('addr');
    return cat(Uint8Array.of(ver ? 0x50 + ver : 0, prog.length), Uint8Array.from(prog));
  }
  async function b58Decode(s) {
    const raw = T.b58dec(s); if (raw.length < 5) throw new Error('addr');
    const body = raw.slice(0, -4), ck = (await dsha(body)).slice(0, 4);
    if (hex(ck) !== hex(raw.slice(-4))) throw new Error('addr');
    return body;
  }
  const UTXO = {
    BTC: { hrp: 'bc', p2pkh: [0x00], p2sh: [0x05], base: 'https://mempool.space', dust: 546n },
    LTC: { hrp: 'ltc', p2pkh: [0x30], p2sh: [0x32, 0x05], base: 'https://litecoinspace.org', dust: 546n },
    DOGE: { hrp: null, p2pkh: [0x1e], p2sh: [0x16], dust: 1000000n }
  };
  async function outScript(id, s) {
    const u = UTXO[id]; s = String(s).trim();
    if (u.hrp && s.toLowerCase().startsWith(u.hrp + '1')) return bech32Decode(s, u.hrp);
    const b = await b58Decode(s); if (b.length !== 21) throw new Error('addr');
    if (u.p2pkh.includes(b[0])) return cat(Uint8Array.of(0x76, 0xa9, 0x14), b.slice(1), Uint8Array.of(0x88, 0xac));
    if (u.p2sh.includes(b[0])) return cat(Uint8Array.of(0xa9, 0x14), b.slice(1), Uint8Array.of(0x87));
    throw new Error('addr');
  }
  const EVMCFG = { ETH: { chain: 1, url: 'https://ethereum-rpc.publicnode.com', native: 'ETH', token: '0xdAC17F958D2ee523a2206206994597C13D831ec7' },
    BSC: { chain: 56, url: 'https://bsc-rpc.publicnode.com', native: 'BNB', token: '0x55d398326f99059fF775485246999027B3197955' } };
  const COIN = { BTC: { k: 'utxo' }, LTC: { k: 'utxo' }, DOGE: { k: 'utxo' }, ETH: { k: 'evm', n: 'ETH' }, ETH_USDT: { k: 'evm', n: 'ETH', token: true }, BNB: { k: 'evm', n: 'BSC' }, BSC_USDT: { k: 'evm', n: 'BSC', token: true }, SOL: { k: 'sol' }, SOL_USDT: { k: 'spl' } };
  const NATIVE = { ETH_USDT: 'ETH', BSC_USDT: 'BNB' };
  const can = id => !!COIN[id];

  function validAddress(id, s) {
    s = String(s || '').trim(); const c = COIN[id];
    if (!c) return Promise.resolve(false);
    if (c.k === 'utxo') return outScript(id, s).then(() => true, () => false);
    if (c.k === 'evm') {
      if (!/^0x[0-9a-fA-F]{40}$/.test(s)) return Promise.resolve(false);
      const body = s.slice(2); if (body === body.toLowerCase() || body === body.toUpperCase()) return Promise.resolve(true);
      return Promise.resolve(C.eip55(unhex(body.toLowerCase())) === s);
    }
    try { return Promise.resolve(T.b58dec(s).length === 32 && s.length >= 32 && s.length <= 44); } catch (e) { return Promise.resolve(false); }
  }

  /* ---------- UTXO: BTC, LTC (segwit P2WPKH, BIP143) и DOGE (P2PKH) ---------- */
  async function utxos(id, addr) {
    if (id === 'DOGE') {
      const j = await getJson('https://api.blockcypher.com/v1/doge/main/addrs/' + addr + '?unspentOnly=true&limit=200');
      return [...(j.txrefs || []), ...(j.unconfirmed_txrefs || [])].map(x => ({ txid: x.tx_hash, vout: x.tx_output_n, value: BigInt(x.value) }));
    }
    return (await getJson(UTXO[id].base + '/api/address/' + addr + '/utxo')).map(x => ({ txid: x.txid, vout: x.vout, value: BigInt(x.value) }));
  }
  /* скорость: эконом / обычно / быстро — множитель к рекомендованной комиссии сети */
  const SPEED = { slow: 70n, mid: 100n, fast: 160n };
  const mulSpeed = x => { const r = x * SPEED[SPD.speed || 'mid'] / 100n; return r < 1n ? 1n : r; };
  const SPD = { speed: 'mid' };
  async function feeRate(id) { return mulSpeed(await feeRate0(id)); }
  async function feeRate0(id) {
    if (id === 'DOGE') return 1500n;                      // сатоши на байт (≈0,015 DOGE за КБ, с запасом над минимумом сети)
    try { const f = await getJson(UTXO[id].base + '/api/v1/fees/recommended'); const v = Math.ceil(f.halfHourFee || f.fastestFee || 0); if (v >= 1) return BigInt(Math.min(v, 500)); } catch (e) { /* ниже запасной вариант */ }
    return id === 'BTC' ? 12n : 5n;
  }
  const vsize = (id, nin, nout) => BigInt(id === 'DOGE' ? 10 + 148 * nin + 34 * nout : Math.ceil(11 + 68 * nin + 43 * nout));
  async function planUtxo(id, addrs, to, amount) {
    const mine = addrs[id], script = await outScript(id, to), rate = await feeRate(id), dust = UTXO[id].dust;
    const list = (await utxos(id, mine)).sort((a, b) => (a.value < b.value) - (a.value > b.value));
    const total = list.reduce((s, x) => s + x.value, 0n);
    if (!list.length) throw new Error('На адресе нет монет');
    let pick, fee, amt, change = 0n;
    if (amount === null) {                                  // максимум: все входы, без сдачи
      pick = list; fee = vsize(id, pick.length, 1) * rate; amt = total - fee;
      if (amt < dust) throw new Error('Сумма меньше комиссии');
    } else {
      amt = amount; if (amt < dust) throw new Error('Слишком маленькая сумма');
      pick = []; let sum = 0n;
      for (const u of list) { pick.push(u); sum += u.value; if (sum >= amt + vsize(id, pick.length, 2) * rate) break; }
      const fee2 = vsize(id, pick.length, 2) * rate, fee1 = vsize(id, pick.length, 1) * rate;
      if (sum < amt + fee1) throw new Error('Не хватает средств с учётом комиссии');
      if (sum - amt - fee2 >= dust) { change = sum - amt - fee2; fee = fee2; } else fee = sum - amt;   // мелкую сдачу отдаём в комиссию
    }
    return { id, kind: 'utxo', to, amount: amt, fee, feeId: id, max: amount === null, pick, script, change, mine, rate };
  }
  const der = (r, s) => {
    const i = b => { let a = Array.from(b); while (a.length > 1 && a[0] === 0 && !(a[1] & 0x80)) a.shift(); if (a[0] & 0x80) a.unshift(0); return a; };
    const R = i(r), S = i(s); return Uint8Array.from([0x30, R.length + S.length + 4, 0x02, R.length, ...R, 0x02, S.length, ...S]);
  };
  async function signUtxo(p, words) {
    const path = { BTC: "m/84'/0'/0'/0/0", LTC: "m/84'/2'/0'/0/0", DOGE: "m/44'/3'/0'/0/0" }[p.id];
    let d = await C.bip32(words, path);
    try {
      const pt = T.pmul(d), pub = cat(Uint8Array.of(pt[1] & 1n ? 3 : 2), T.i2b(pt[0])), h160 = await C.hash160(pub);
      const myScript = p.id === 'DOGE' ? cat(Uint8Array.of(0x76, 0xa9, 0x14), h160, Uint8Array.of(0x88, 0xac)) : cat(Uint8Array.of(0, 0x14), h160);
      const chk = await outScript(p.id, p.mine); if (hex(chk) !== hex(myScript)) throw new Error('Ключ не совпадает с адресом');
      const outs = [{ v: p.amount, s: p.script }]; if (p.change > 0n) outs.push({ v: p.change, s: myScript });
      const outBytes = cat(vi(outs.length), ...outs.map(o => cat(le(o.v, 8), vi(o.s.length), o.s)));
      const ins = p.pick.map(u => ({ txid: unhex(u.txid).reverse(), vout: u.vout, value: u.value }));
      const seq = le(0xffffffff, 4), ver = le(1, 4), lock = le(0, 4);
      const sign = async hash => { const sg = await T.signHash(d, hash); return cat(der(sg.slice(0, 32), sg.slice(32, 64)), Uint8Array.of(1)); };
      if (p.id === 'DOGE') {
        const sc = [];
        for (let i = 0; i < ins.length; i++) {
          const body = cat(ver, vi(ins.length), ...ins.map((x, j) => cat(x.txid, le(x.vout, 4), j === i ? cat(vi(myScript.length), myScript) : Uint8Array.of(0), seq)), outBytes, lock, le(1, 4));
          const sig = await sign(await dsha(body)); sc.push(cat(push(sig), push(pub)));
        }
        const raw = cat(ver, vi(ins.length), ...ins.map((x, j) => cat(x.txid, le(x.vout, 4), vi(sc[j].length), sc[j], seq)), outBytes, lock);
        return hex(raw);
      }
      const hashPrev = await dsha(cat(...ins.map(x => cat(x.txid, le(x.vout, 4))))), hashSeq = await dsha(cat(...ins.map(() => seq))), hashOut = await dsha(outBytes);
      const scriptCode = cat(Uint8Array.of(0x19, 0x76, 0xa9, 0x14), h160, Uint8Array.of(0x88, 0xac));
      const wit = [];
      for (const x of ins) {
        const pre = cat(ver, hashPrev, hashSeq, x.txid, le(x.vout, 4), scriptCode, le(x.value, 8), seq, hashOut, lock, le(1, 4));
        const sig = await sign(await dsha(pre));
        wit.push(cat(Uint8Array.of(2), vi(sig.length), sig, vi(pub.length), pub));
      }
      return hex(cat(ver, Uint8Array.of(0, 1), vi(ins.length), ...ins.map(x => cat(x.txid, le(x.vout, 4), Uint8Array.of(0), seq)), outBytes, ...wit, lock));
    } finally { d = 0n; }
  }
  async function broadcastUtxo(id, raw) {
    if (id === 'DOGE') {
      const j = await getJson('https://api.blockcypher.com/v1/doge/main/txs/push', { method: 'POST', body: JSON.stringify({ tx: raw }) });
      return j.tx.hash;
    }
    const r = await fetch(UTXO[id].base + '/api/tx', { method: 'POST', body: raw });
    const t = (await r.text()).trim(); if (!r.ok) throw new Error(t.slice(0, 140) || 'HTTP ' + r.status);
    return t;
  }

  /* ---------- EVM: ETH, BNB и USDT на них (обычная транзакция EIP-155) ---------- */
  const rlpInt = n => { n = BigInt(n); if (n === 0n) return new Uint8Array(0); let h = n.toString(16); if (h.length % 2) h = '0' + h; return unhex(h); };
  function rlp(x) {
    if (Array.isArray(x)) { const b = cat(...x.map(rlp)); return cat(lenPre(b.length, 0xc0), b); }
    if (x.length === 1 && x[0] < 0x80) return x;
    return cat(lenPre(x.length, 0x80), x);
  }
  function lenPre(n, off) { if (n < 56) return Uint8Array.of(off + n); const l = rlpInt(n); return cat(Uint8Array.of(off + 55 + l.length), l); }
  const HEXQ = n => '0x' + BigInt(n).toString(16);
  async function planEvm(id, addrs, to, amount) {
    const c = COIN[id], cfg = EVMCFG[c.n], me = addrs.EVM, tok = !!c.token;
    const [nonceH, gpH] = await Promise.all([rpc(cfg.url, 'eth_getTransactionCount', [me, 'pending']), rpc(cfg.url, 'eth_gasPrice', [])]);
    let gp = BigInt(gpH); gp = c.n === 'ETH' ? gp * 13n / 10n : gp * 11n / 10n; if (c.n === 'BSC' && gp < 1000000000n) gp = 1000000000n; gp = mulSpeed(gp);
    const nbal = BigInt(await rpc(cfg.url, 'eth_getBalance', [me, 'latest']));
    let tbal = 0n; if (tok) tbal = BigInt(await rpc(cfg.url, 'eth_call', [{ to: cfg.token, data: '0x70a08231' + '0'.repeat(24) + me.slice(2).toLowerCase() }, 'latest']));
    const bal = tok ? tbal : nbal;
    let amt = amount === null ? (tok ? bal : null) : amount;
    const mkData = a => tok ? '0xa9059cbb' + '0'.repeat(24) + to.slice(2).toLowerCase() + a.toString(16).padStart(64, '0') : '0x';
    const target = tok ? cfg.token : to;
    let gas;
    try { const g = BigInt(await rpc(cfg.url, 'eth_estimateGas', [{ from: me, to: target, value: '0x0', data: mkData(amt === null ? 1n : (amt || 1n)) }])); gas = tok ? g * 13n / 10n : g * 12n / 10n; } catch (e) { gas = tok ? 100000n : 21000n; }
    if (gas < 21000n) gas = 21000n;
    const fee = gas * gp;
    if (!tok && amount === null) { amt = nbal - fee; }
    if (amt === null || amt <= 0n) throw new Error('Сумма меньше комиссии');
    if (amt > bal) throw new Error('Не хватает средств');
    if (nbal < fee + (tok ? 0n : amt)) throw new Error(tok ? `Нужно ${c.n === 'ETH' ? 'ETH' : 'BNB'} на комиссию` : 'Не хватает средств с учётом комиссии');
    return { id, kind: 'evm', to, amount: amt, fee, feeId: NATIVE[id] || id, max: amount === null, cfg, nonce: BigInt(nonceH), gp, gas, tok, mine: me };
  }
  async function signEvm(p, words) {
    let d = await C.bip32(words, "m/44'/60'/0'/0/0");
    try {
      const pt = T.pmul(d), addr = C.eip55(T.keccak256(cat(T.i2b(pt[0]), T.i2b(pt[1]))).slice(12));
      if (addr !== p.mine) throw new Error('Ключ не совпадает с адресом');
      const toB = unhex((p.tok ? p.cfg.token : p.to).slice(2).toLowerCase());
      const data = p.tok ? unhex('a9059cbb' + '0'.repeat(24) + p.to.slice(2).toLowerCase() + p.amount.toString(16).padStart(64, '0')) : new Uint8Array(0);
      const fields = [rlpInt(p.nonce), rlpInt(p.gp), rlpInt(p.gas), toB, rlpInt(p.tok ? 0n : p.amount), data];
      const sg = await T.signHash(d, T.keccak256(rlp([...fields, rlpInt(p.cfg.chain), new Uint8Array(0), new Uint8Array(0)])));
      const v = BigInt(sg[64]) + 35n + 2n * BigInt(p.cfg.chain);
      const raw = rlp([...fields, rlpInt(v), rlpInt(T.b2i(sg.slice(0, 32))), rlpInt(T.b2i(sg.slice(32, 64)))]);
      return '0x' + hex(raw);
    } finally { d = 0n; }
  }

  /* ---------- Solana: перевод SOL ---------- */
  const b64 = u => btoa(String.fromCharCode(...u));
  const SOL_URL = 'https://solana-rpc.publicnode.com', SOL_FEE = 5000n, SOL_RENT = 890880n;
  async function planSol(id, addrs, to, amount) {
    const bal = BigInt((await rpc(SOL_URL, 'getBalance', [addrs.SOL])).value), toBal = BigInt((await rpc(SOL_URL, 'getBalance', [to])).value);
    const amt = amount === null ? bal - SOL_FEE : amount;
    if (amt <= 0n) throw new Error('Сумма меньше комиссии');
    if (amt + SOL_FEE > bal) throw new Error('Не хватает средств с учётом комиссии');
    if (toBal === 0n && amt < SOL_RENT) throw new Error('Новый адрес Solana принимает не меньше 0,00089 SOL');
    const left = bal - amt - SOL_FEE; if (left > 0n && left < SOL_RENT) throw new Error('На адресе должно остаться 0 или не меньше 0,00089 SOL. Отправь максимум или меньшую сумму');
    return { id, kind: 'sol', to, amount: amt, fee: SOL_FEE, feeId: 'SOL', max: amount === null, mine: addrs.SOL };
  }
  async function signSol(p, words) {
    const seed = await C.slip10(words, "m/44'/501'/0'/0'"), kp = window.TonWeb.utils.nacl.sign.keyPair.fromSeed(seed); seed.fill(0);
    try {
      if (T.b58enc(kp.publicKey) !== p.mine) throw new Error('Ключ не совпадает с адресом');
      const bh = (await rpc(SOL_URL, 'getLatestBlockhash', [{ commitment: 'finalized' }])).value.blockhash;
      const msg = cat(Uint8Array.of(1, 0, 1, 3), kp.publicKey, T.b58dec(p.to), new Uint8Array(32), T.b58dec(bh), Uint8Array.of(1, 2, 2, 0, 1, 12), le(2, 4), le(p.amount, 8));
      const sig = window.TonWeb.utils.nacl.sign.detached(msg, kp.secretKey);
      return b64(cat(Uint8Array.of(1), sig, msg));
    } finally { kp.secretKey.fill(0); }
  }

  /* ---------- Solana: USDT (SPL, 6 знаков) ---------- */
  const SPL_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', TOKEN_PROG = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', ATA_PROG = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', SYS_PROG = '11111111111111111111111111111111', ATA_RENT = 2039280n;
  const P25519 = (1n << 255n) - 19n, D25519 = ((P25519 - 121665n * modInv(121666n, P25519)) % P25519 + P25519) % P25519;
  function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
  function modInv(a, m) { return modPow(((a % m) + m) % m, m - 2n, m); }
  function onCurve(bytes) {
    let y = 0n; for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? bytes[i] & 127 : bytes[i]);
    if (y >= P25519) return false;
    const y2 = y * y % P25519, u = (y2 - 1n + P25519) % P25519, v = (D25519 * y2 + 1n) % P25519, x2 = u * modInv(v, P25519) % P25519;
    return x2 === 0n || modPow(x2, (P25519 - 1n) / 2n, P25519) === 1n;
  }
  async function findAta(owner58) {
    const seeds = cat(T.b58dec(owner58), T.b58dec(TOKEN_PROG), T.b58dec(SPL_MINT)), prog = T.b58dec(ATA_PROG), tail = enc.encode('ProgramDerivedAddress');
    for (let bump = 255; bump >= 0; bump--) {
      const h = await sha(cat(seeds, Uint8Array.of(bump), prog, tail));
      if (!onCurve(h)) return T.b58enc(h);
    }
    throw new Error('Не удалось вычислить токен-аккаунт');
  }
  async function planSpl(id, addrs, to, amount) {
    const r = await rpc(SOL_URL, 'getTokenAccountsByOwner', [addrs.SOL, { mint: SPL_MINT }, { encoding: 'jsonParsed' }]);
    const accs = r.value.map(a => ({ pk: a.pubkey, v: BigInt(a.account.data.parsed.info.tokenAmount.amount) })).sort((a, b) => (b.v > a.v ? 1 : b.v < a.v ? -1 : 0));
    if (!accs.length || accs[0].v === 0n) throw new Error('На адресе нет USDT');
    const bal = accs[0].v, amt = amount === null ? bal : amount;
    if (amt <= 0n) throw new Error('Введи сумму');
    if (amt > bal) throw new Error('Не хватает USDT');
    const destAta = await findAta(to), info = await rpc(SOL_URL, 'getAccountInfo', [destAta, { encoding: 'base64' }]), needCreate = !info.value;
    const fee = SOL_FEE + (needCreate ? ATA_RENT : 0n), sol = BigInt((await rpc(SOL_URL, 'getBalance', [addrs.SOL])).value);
    if (sol < fee) throw new Error(`Нужно ${needCreate ? '0,00204' : '0,000005'} SOL на комиссию${needCreate ? ' (у получателя ещё нет USDT-счёта)' : ''}`);
    return { id, kind: 'spl', to, amount: amt, fee, feeId: 'SOL', max: amount === null, mine: addrs.SOL, srcAta: accs[0].pk, destAta, needCreate };
  }
  function buildSplMsg(p, ownerPub, bh) {
    const keys = [ownerPub, T.b58dec(p.srcAta), T.b58dec(p.destAta), T.b58dec(p.to), T.b58dec(SPL_MINT), T.b58dec(SYS_PROG), T.b58dec(TOKEN_PROG), T.b58dec(ATA_PROG)];
    const ins = [];
    if (p.needCreate) ins.push(cat(Uint8Array.of(7, 6, 0, 2, 3, 4, 5, 6, 1, 1)));
    ins.push(cat(Uint8Array.of(6, 4, 1, 4, 2, 0, 10, 12), le(p.amount, 8), Uint8Array.of(6)));
    return cat(Uint8Array.of(1, 0, 5, 8), ...keys, T.b58dec(bh), Uint8Array.of(ins.length), ...ins);
  }
  async function signSpl(p, words) {
    const seed = await C.slip10(words, "m/44'/501'/0'/0'"), kp = window.TonWeb.utils.nacl.sign.keyPair.fromSeed(seed); seed.fill(0);
    try {
      if (T.b58enc(kp.publicKey) !== p.mine) throw new Error('Ключ не совпадает с адресом');
      const bh = (await rpc(SOL_URL, 'getLatestBlockhash', [{ commitment: 'finalized' }])).value.blockhash;
      const msg = buildSplMsg(p, kp.publicKey, bh), sig = window.TonWeb.utils.nacl.sign.detached(msg, kp.secretKey);
      return b64(cat(Uint8Array.of(1), sig, msg));
    } finally { kp.secretKey.fill(0); }
  }

  /* ---------- общий вход ---------- */
  async function prepare(id, addrs, to, amount) {
    const c = COIN[id]; if (!c) throw new Error('Эта монета не поддерживается');
    to = String(to).trim();
    if (!(await validAddress(id, to))) throw new Error('Неверный адрес');
    if (c.k === 'utxo') return planUtxo(id, addrs, to, amount);
    if (c.k === 'evm') { if (to.toLowerCase() === addrs.EVM.toLowerCase()) throw new Error('Нельзя отправить самому себе'); return planEvm(id, addrs, to, amount); }
    if (to === addrs.SOL) throw new Error('Нельзя отправить самому себе');
    if (c.k === 'spl') return planSpl(id, addrs, to, amount);
    return planSol(id, addrs, to, amount);
  }
  async function send(p, words) {
    if (p.kind === 'utxo') return broadcastUtxo(p.id, await signUtxo(p, words));
    if (p.kind === 'evm') return rpc(p.cfg.url, 'eth_sendRawTransaction', [await signEvm(p, words)]);
    if (p.kind === 'spl') return rpc(SOL_URL, 'sendTransaction', [await signSpl(p, words), { encoding: 'base64', preflightCommitment: 'confirmed' }]);
    return rpc(SOL_URL, 'sendTransaction', [await signSol(p, words), { encoding: 'base64', preflightCommitment: 'confirmed' }]);
  }

  /* ---------- история операций: [{dir:'in'|'out', amt:'0.1', time:ms, hash, other}] ---------- */
  const jget = async u => { const r = await fetch(u); if (!r.ok) throw new Error('http ' + r.status); return r.json(); };
  const fmtU = (v, d) => { v = BigInt(v); const s = v.toString().padStart(d + 1, '0'); const i = s.slice(0, -d || undefined), f = d ? s.slice(-d).replace(/0+$/, '') : ''; return f ? i + '.' + f : i; };
  async function utxoHist(base, addr, d) {
    const txs = await jget(base + '/address/' + addr + '/txs');
    return txs.slice(0, 20).map(t => {
      let net = 0;
      for (const o of t.vout) if (o.scriptpubkey_address === addr) net += o.value;
      for (const i of t.vin) if (i.prevout && i.prevout.scriptpubkey_address === addr) net -= i.prevout.value;
      const other = net >= 0 ? (t.vin[0]?.prevout?.scriptpubkey_address || '') : (t.vout.find(o => o.scriptpubkey_address !== addr)?.scriptpubkey_address || '');
      return { dir: net >= 0 ? 'in' : 'out', amt: fmtU(Math.abs(net), d), time: (t.status.block_time || Date.now() / 1000) * 1000, hash: t.txid, other };
    });
  }
  async function dogeHist(addr) {
    const j = await jget('https://api.blockcypher.com/v1/doge/main/addrs/' + addr + '/full?limit=15');
    return (j.txs || []).map(t => {
      let net = 0;
      for (const o of t.outputs) if ((o.addresses || []).includes(addr)) net += o.value;
      for (const i of t.inputs) if ((i.addresses || []).includes(addr)) net -= i.output_value;
      const other = net >= 0 ? (t.inputs[0]?.addresses || [''])[0] : (t.outputs.find(o => !(o.addresses || []).includes(addr))?.addresses || [''])[0];
      return { dir: net >= 0 ? 'in' : 'out', amt: fmtU(Math.abs(net), 8), time: new Date(t.confirmed || t.received).getTime(), hash: t.hash, other };
    });
  }
  async function ethHist(addr, token) {
    const lc = addr.toLowerCase();
    if (!token) {
      const j = await jget('https://eth.blockscout.com/api/v2/addresses/' + addr + '/transactions');
      return (j.items || []).filter(t => t.value && t.value !== '0').slice(0, 20).map(t => {
        const inn = (t.to?.hash || '').toLowerCase() === lc;
        return { dir: inn ? 'in' : 'out', amt: fmtU(t.value, 18), time: new Date(t.timestamp).getTime(), hash: t.hash, other: inn ? t.from?.hash : t.to?.hash };
      });
    }
    const j = await jget('https://eth.blockscout.com/api/v2/addresses/' + addr + '/token-transfers?type=ERC-20');
    return (j.items || []).filter(t => (t.token?.address_hash || t.token?.address || '').toLowerCase() === token.toLowerCase()).slice(0, 20).map(t => {
      const inn = (t.to?.hash || '').toLowerCase() === lc;
      return { dir: inn ? 'in' : 'out', amt: fmtU(t.total?.value || '0', +(t.total?.decimals || 6)), time: new Date(t.timestamp).getTime(), hash: t.transaction_hash || t.tx_hash, other: inn ? t.from?.hash : t.to?.hash };
    });
  }
  async function solHist(addr) {
    const sigs = await rpc(SOL_URL, 'getSignaturesForAddress', [addr, { limit: 10 }]);
    const out = await Promise.all(sigs.filter(s => !s.err).map(async s => {
      try {
        const t = await rpc(SOL_URL, 'getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);
        const keys = t.transaction.message.accountKeys.map(k => k.pubkey || k), i = keys.indexOf(addr);
        const net = BigInt(t.meta.postBalances[i]) - BigInt(t.meta.preBalances[i]);
        return { dir: net >= 0n ? 'in' : 'out', amt: fmtU(net < 0n ? -net : net, 9), time: (s.blockTime || Date.now() / 1000) * 1000, hash: s.signature, other: keys.find(k => k !== addr) || '' };
      } catch (e) { return null; }
    }));
    return out.filter(Boolean);
  }
  const history = (id, addr) => {
    if (id === 'BTC') return utxoHist('https://mempool.space/api', addr, 8);
    if (id === 'LTC') return utxoHist('https://litecoinspace.org/api', addr, 8);
    if (id === 'DOGE') return dogeHist(addr);
    if (id === 'ETH') return ethHist(addr, '');
    if (id === 'ETH_USDT') return ethHist(addr, '0xdAC17F958D2ee523a2206206994597C13D831ec7');
    if (id === 'SOL') return solHist(addr);
    return Promise.resolve(null);
  };
  /* ---------- обмен между сетями через LI.FI (ETH, BNB, SOL и USDT на них): маршрут берём у LI.FI, подписываем у себя ---------- */
  const LIFI = 'https://li.quest/v1', SOL_CHAIN = 1151111081099710, ZERO = '0x0000000000000000000000000000000000000000';
  const XC = { ETH: { chain: 1, token: ZERO, net: 'ETH' }, ETH_USDT: { chain: 1, token: EVMCFG.ETH.token, net: 'ETH', erc: true }, BNB: { chain: 56, token: ZERO, net: 'BSC' }, BSC_USDT: { chain: 56, token: EVMCFG.BSC.token, net: 'BSC', erc: true },
    SOL: { chain: SOL_CHAIN, token: '11111111111111111111111111111111', sol: true }, SOL_USDT: { chain: SOL_CHAIN, token: SPL_MINT, sol: true, erc: true } };
  const canSwap = id => !!XC[id];
  async function xquote(from, to, amount, addrs, slip) {
    const a = XC[from], b = XC[to]; if (!a || !b || from === to) throw new Error('Эта пара не поддерживается');
    if (!(amount > 0n)) throw new Error('Введи сумму');
    const me = a.sol ? addrs.SOL : addrs.EVM, dest = b.sol ? addrs.SOL : addrs.EVM;
    const q = new URLSearchParams({ fromChain: a.chain, toChain: b.chain, fromToken: a.token, toToken: b.token, fromAmount: amount.toString(), fromAddress: me, toAddress: dest, slippage: String(slip || 0.005), integrator: 'starlify-wallet', order: 'CHEAPEST' });
    const r = await fetch(LIFI + '/quote?' + q);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(String(j.message || 'Маршрут не найден').slice(0, 140));
    const tr = j.transactionRequest, est = j.estimate || {};
    if (!tr || !est.toAmount) throw new Error('Маршрут не найден');
    if (String(j.action?.fromAmount) !== amount.toString() || +j.action?.fromChainId !== a.chain) throw new Error('Маршрут не совпал с запросом');
    if (!a.sol) {
      if (String(tr.from || '').toLowerCase() !== me.toLowerCase() || +tr.chainId !== a.chain) throw new Error('Маршрут не совпал с запросом');
      const val = BigInt(tr.value || '0'); if (a.erc ? val !== 0n : val !== amount) throw new Error('Маршрут не совпал с запросом');
    }
    const fees = (est.feeCosts || []).concat(est.gasCosts || []).reduce((s, x) => s + (+x.amountUSD || 0), 0);
    return { from, to, amount, me, tr, spender: est.approvalAddress || '', out: BigInt(est.toAmount), min: BigInt(est.toAmountMin || est.toAmount), usd: +est.toAmountUSD || 0, fees, secs: +est.executionDuration || 0, tool: j.toolDetails?.name || j.tool || '' };
  }
  async function signEvmTx(p, words) {
    let d = await C.bip32(words, "m/44'/60'/0'/0/0");
    try {
      const pt = T.pmul(d), addr = C.eip55(T.keccak256(cat(T.i2b(pt[0]), T.i2b(pt[1]))).slice(12));
      if (addr !== p.mine) throw new Error('Ключ не совпадает с адресом');
      const fields = [rlpInt(p.nonce), rlpInt(p.gp), rlpInt(p.gas), unhex(p.to.slice(2).toLowerCase()), rlpInt(p.value), unhex(p.data.slice(2))];
      const sg = await T.signHash(d, T.keccak256(rlp([...fields, rlpInt(p.chain), new Uint8Array(0), new Uint8Array(0)])));
      const v = BigInt(sg[64]) + 35n + 2n * BigInt(p.chain);
      return '0x' + hex(rlp([...fields, rlpInt(v), rlpInt(T.b2i(sg.slice(0, 32))), rlpInt(T.b2i(sg.slice(32, 64)))]));
    } finally { d = 0n; }
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function evmSendTx(cfg, me, tx, words) {
    const [nonceH, gpH] = await Promise.all([rpc(cfg.url, 'eth_getTransactionCount', [me, 'pending']), rpc(cfg.url, 'eth_gasPrice', [])]);
    let gp = BigInt(gpH); gp = cfg.chain === 1 ? gp * 13n / 10n : gp * 11n / 10n; if (cfg.chain === 56 && gp < 1000000000n) gp = 1000000000n; gp = mulSpeed(gp);
    let gas; try { gas = BigInt(await rpc(cfg.url, 'eth_estimateGas', [{ from: me, to: tx.to, value: HEXQ(tx.value), data: tx.data }])) * 13n / 10n; } catch (e) { gas = tx.gas || 300000n; }
    if (tx.gas && gas < tx.gas) gas = tx.gas;
    const nbal = BigInt(await rpc(cfg.url, 'eth_getBalance', [me, 'latest']));
    if (nbal < gas * gp + tx.value) throw new Error(`Нужно ${cfg.native} на комиссию сети`);
    const raw = await signEvmTx({ ...tx, nonce: BigInt(nonceH), gp, gas, chain: cfg.chain, mine: me }, words);
    return rpc(cfg.url, 'eth_sendRawTransaction', [raw]);
  }
  async function waitReceipt(cfg, hash) {
    for (let i = 0; i < 45; i++) { const r = await rpc(cfg.url, 'eth_getTransactionReceipt', [hash]).catch(() => null); if (r) { if (r.status === '0x0') throw new Error('Разрешение на токен не прошло'); return; } await sleep(2500); }
    throw new Error('Разрешение на токен ещё не подтвердилось, попробуй через минуту');
  }
  async function xsend(x, words) {
    const a = XC[x.from];
    if (a.sol) {
      const seed = await C.slip10(words, "m/44'/501'/0'/0'"), kp = window.TonWeb.utils.nacl.sign.keyPair.fromSeed(seed); seed.fill(0);
      try {
        if (T.b58enc(kp.publicKey) !== x.me) throw new Error('Ключ не совпадает с адресом');
        const raw = Uint8Array.from(atob(x.tr.data), c => c.charCodeAt(0)), n = raw[0];
        if (n < 1 || n > 8) throw new Error('Неожиданный формат маршрута');
        const msg = raw.slice(1 + 64 * n), off = msg[0] & 0x80 ? 1 : 0, first = msg.slice(off + 4, off + 36);
        if (hex(first) !== hex(kp.publicKey)) throw new Error('Маршрут составлен не на твой адрес');
        raw.set(window.TonWeb.utils.nacl.sign.detached(msg, kp.secretKey), 1);
        return rpc(SOL_URL, 'sendTransaction', [b64(raw), { encoding: 'base64', preflightCommitment: 'confirmed' }]);
      } finally { kp.secretKey.fill(0); }
    }
    const cfg = EVMCFG[a.net], me = x.me;
    if (a.erc) {
      const al = BigInt(await rpc(cfg.url, 'eth_call', [{ to: a.token, data: '0xdd62ed3e' + '0'.repeat(24) + me.slice(2).toLowerCase() + '0'.repeat(24) + x.spender.slice(2).toLowerCase() }, 'latest']));
      if (al < x.amount) {
        if (!/^0x[0-9a-fA-F]{40}$/.test(x.spender)) throw new Error('Маршрут без адреса разрешения');
        const sp = '0'.repeat(24) + x.spender.slice(2).toLowerCase();
        if (al > 0n) { const h0 = await evmSendTx(cfg, me, { to: a.token, value: 0n, data: '0x095ea7b3' + sp + '0'.repeat(64), gas: 80000n }, words); await waitReceipt(cfg, h0); }   // USDT в Ethereum не даёт менять ненулевое разрешение
        const h = await evmSendTx(cfg, me, { to: a.token, value: 0n, data: '0x095ea7b3' + '0'.repeat(24) + x.spender.slice(2).toLowerCase() + x.amount.toString(16).padStart(64, '0'), gas: 80000n }, words);
        await waitReceipt(cfg, h);
      }
    }
    return evmSendTx(cfg, me, { to: x.tr.to, value: BigInt(x.tr.value || '0'), data: x.tr.data, gas: x.tr.gasLimit ? BigInt(x.tr.gasLimit) : 0n }, words);
  }

  window.CSEND = { get speed() { return SPD.speed; }, set speed(v) { if (SPEED[v]) SPD.speed = v; }, can, prepare, send, validAddress, history, canSwap, xquote, xsend, _t: { rlp, rlpInt, der, outScript, bech32Decode, signUtxo, signEvm, signSol, planUtxo, onCurve, findAta, buildSplMsg, planSpl } };
})();
