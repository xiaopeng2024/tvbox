// 苹果影视 (aptv8.com) CatVod JS 源
// 加载结构与 qist/tvbox 已验证源一致：import dual from ../lib/dual.js
// （dual 内 import "catvod" + ./catvod.js 垫片，兼容新旧两代壳）。
// 不要把 catvod 改成单文件静态导入：旧壳解析不了裸模块名会整源加载失败。
// home 静态返回（零请求）：旧壳 req 同步，动态拉 8 大类板块要 20 秒+，
// 壳等不及就回退豆瓣主页、分类不显示。板块/筛选字典静态嵌入（2026-12-29
// 实测），分类/搜索/详情/播放才发请求，全部串行 + try/catch 容错。
// 站点是 Nuxt SPA，数据走加密 JSON API：POST {host}/api/web/v1/tv/call，
// AES-256-CBC + HMAC-SHA256，密钥取自站点自身前端 JS（公开下发）。
// 播放需游客身份：运行时领 token，不写死凭据。
// 封面只有加密 .tvi（TVIMAGE1 信封，AES-256-GCM，密钥由文件头字段
// XOR 掩码解包，无需站点密钥）：vod_pic 指向壳本地代理，proxy() 拉
// .tvi 解密后返回图片（旧壳同步返回 base64 数组，新壳返回字节数组）。
// 封面解密走 T 表 AES-CTR 且跳过 GHASH 校验（魔数兜底），纯 JS 耗时
// 约为旧实现的 1/27。壳内 JS 单线程、proxy 串行排队，源里开不了
// 多线程；靠壳异步 http()（OkHttp 线程池）并行预取本页+下一页封面
// 入缓存，proxy 命中缓存直接返回（见 prefetchCovers）。
// POST 请求体必须用 body 字段（壳契约）；接口失败时列表返回诊断条目带错误信息。
import {dual, http, isLegacy} from "../lib/dual.js";

/* ---------------- 纯 JS 加密（壳内无 CryptoJS 保证） ---------------- */
function hexBytes(h) {
    const b = [];
    for (let i = 0; i < h.length; i += 2) b.push(parseInt(h.substr(i, 2), 16));
    return b;
}
function utf8Encode(s) {
    const b = [];
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c < 0x80) b.push(c);
        else if (c < 0x800) b.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
            const c2 = s.charCodeAt(++i);
            c = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
            b.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        } else b.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return b;
}
function utf8Decode(b) {
    let s = "";
    for (let i = 0; i < b.length;) {
        const c = b[i++];
        if (c < 0x80) s += String.fromCharCode(c);
        else if (c < 0xe0) s += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
        else if (c < 0xf0) s += String.fromCharCode(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
        else {
            const cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
            const v = cp - 0x10000;
            s += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
        }
    }
    return s;
}
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_REV = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) B64_REV[B64.charCodeAt(i)] = i;
const B64_PAIR = new Array(4096);
for (let i = 0; i < 4096; i++) B64_PAIR[i] = B64[i >> 6] + B64[i & 63];
function b64Encode(b) {
    const n = b.length;
    const parts = [];
    let chunk = "";
    let i = 0;
    for (; i + 3 <= n; i += 3) {
        const v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
        chunk += B64_PAIR[v >> 12] + B64_PAIR[v & 4095];
        if (chunk.length >= 8192) { parts.push(chunk); chunk = ""; }
    }
    if (i < n) {
        const a = b[i], c = i + 1 < n ? b[i + 1] : 0;
        chunk += B64[a >> 2] + B64[((a & 3) << 4) | (c >> 4)];
        chunk += i + 1 < n ? B64[((c & 15) << 2)] + "=" : "==";
    }
    parts.push(chunk);
    return parts.join("");
}
function b64Decode(s) {
    s = String(s || "");
    const out = new Uint8Array((s.length * 3) >> 2);
    let o = 0, acc = 0, bits = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c === 61) break;
        if (c >= 128) continue;
        const v = B64_REV[c];
        if (v < 0) continue;
        acc = (acc << 6) | v;
        bits += 6;
        if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
    }
    return o === out.length ? out : out.subarray(0, o);
}
function b64UrlDecode(s) {
    return b64Decode(String(s || "").replace(/-/g, "+").replace(/_/g, "/"));
}
function sha256(bytes) {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    let h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const msg = Array.prototype.slice.call(bytes);
    const bitLen = bytes.length * 8;
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    for (let i = 7; i >= 0; i--) msg.push(Math.floor(bitLen / Math.pow(2, i * 8)) & 255);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < msg.length; off += 64) {
        const w = new Array(64);
        for (let i = 0; i < 16; i++)
            w[i] = (msg[off + i * 4] << 24) | (msg[off + i * 4 + 1] << 16) | (msg[off + i * 4 + 2] << 8) | msg[off + i * 4 + 3];
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
            const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        let [a, b, c, d, e, f, g, hh] = h;
        for (let i = 0; i < 64; i++) {
            const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            const ch = (e & f) ^ (~e & g);
            const t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
            const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const t2 = (S0 + maj) | 0;
            hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        h = h.map((v, i) => (v + [a, b, c, d, e, f, g, hh][i]) | 0);
    }
    const out = [];
    for (const v of h) out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
    return out;
}
function hmacSha256(key, bytes) {
    let k = Array.prototype.slice.call(key);
    if (k.length > 64) k = sha256(k);
    while (k.length < 64) k.push(0);
    const ipad = k.map(x => x ^ 0x36), opad = k.map(x => x ^ 0x5c);
    return sha256(opad.concat(sha256(ipad.concat(bytes))));
}
// AES-256，S 盒由 GF(2^8) 求逆 + 仿射变换生成，避免手写表出错
const SBOX = [], INV_SBOX = [];
(function buildSbox() {
    const p = new Array(256), q = new Array(256);
    let x = 1, y = 1;
    do {
        x = x ^ ((x << 1) & 255) ^ (x & 0x80 ? 0x1b : 0);
        y ^= (y << 1) & 255; y ^= (y << 2) & 255; y ^= (y << 4) & 255;
        y &= 255; if (y & 0x80) y ^= 0x09; y &= 255;
        p[x] = y; q[y] = x;
    } while (x !== 1);
    p[0] = 0; q[0] = 0;
    for (let i = 0; i < 256; i++) {
        let s = q[i];
        s ^= ((q[i] << 1) | (q[i] >> 7)) & 255;
        s ^= ((q[i] << 2) | (q[i] >> 6)) & 255;
        s ^= ((q[i] << 3) | (q[i] >> 5)) & 255;
        s ^= ((q[i] << 4) | (q[i] >> 4)) & 255;
        s = (s ^ 0x63) & 255;
        SBOX[i] = s; INV_SBOX[s] = i;
    }
})();
function aesRoundKeys(key) {
    const Nk = key.length / 4, Nr = Nk + 6;
    const w = key.slice();
    const rcon = [1,2,4,8,16,32,64,128,27,54,108,216,171,77];
    for (let i = Nk; i < 4 * (Nr + 1); i++) {
        let t = w.slice((i - 1) * 4, i * 4);
        if (i % Nk === 0) t = [SBOX[t[1]] ^ rcon[i / Nk - 1], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
        else if (Nk > 6 && i % Nk === 4) t = t.map(v => SBOX[v]);
        for (let j = 0; j < 4; j++) w.push(w[(i - Nk) * 4 + j] ^ t[j]);
    }
    return {w, Nr};
}
function xtime(a) { return ((a << 1) & 255) ^ (a & 0x80 ? 0x1b : 0); }
function gmul(a, b) {
    let r = 0;
    while (b) { if (b & 1) r ^= a; a = xtime(a); b >>= 1; }
    return r;
}
function aesBlock(block, rk, decrypt) {
    const {w, Nr} = rk;
    let s = block.slice();
    const addKey = round => { for (let i = 0; i < 16; i++) s[i] ^= w[round * 16 + i]; };
    const sub = box => { s = s.map(v => box[v]); };
    const shift = inv => {
        const t = s.slice();
        for (let r = 0; r < 4; r++)
            for (let c = 0; c < 4; c++)
                s[c * 4 + r] = t[((c + (inv ? 4 - r : r)) % 4) * 4 + r];
    };
    const mix = inv => {
        for (let c = 0; c < 4; c++) {
            const a = s.slice(c * 4, c * 4 + 4);
            if (!inv) {
                s[c*4]   = gmul(a[0],2) ^ gmul(a[1],3) ^ a[2] ^ a[3];
                s[c*4+1] = a[0] ^ gmul(a[1],2) ^ gmul(a[2],3) ^ a[3];
                s[c*4+2] = a[0] ^ a[1] ^ gmul(a[2],2) ^ gmul(a[3],3);
                s[c*4+3] = gmul(a[0],3) ^ a[1] ^ a[2] ^ gmul(a[3],2);
            } else {
                s[c*4]   = gmul(a[0],14) ^ gmul(a[1],11) ^ gmul(a[2],13) ^ gmul(a[3],9);
                s[c*4+1] = gmul(a[0],9) ^ gmul(a[1],14) ^ gmul(a[2],11) ^ gmul(a[3],13);
                s[c*4+2] = gmul(a[0],13) ^ gmul(a[1],9) ^ gmul(a[2],14) ^ gmul(a[3],11);
                s[c*4+3] = gmul(a[0],11) ^ gmul(a[1],13) ^ gmul(a[2],9) ^ gmul(a[3],14);
            }
        }
    };
    if (!decrypt) {
        addKey(0);
        for (let r = 1; r < Nr; r++) { sub(SBOX); shift(false); mix(false); addKey(r); }
        sub(SBOX); shift(false); addKey(Nr);
    } else {
        addKey(Nr);
        for (let r = Nr - 1; r >= 1; r--) { shift(true); sub(INV_SBOX); addKey(r); mix(true); }
        shift(true); sub(INV_SBOX); addKey(0);
    }
    return s;
}
const AES_KEY = hexBytes("11059a4c989dd9d4837778b013d164baa0ad4d7b0076e722369f6f085814293f");
const AES_IV = hexBytes("dd3ea319024c649d2ebcd1bda551a307");
const HMAC_KEY = hexBytes("51c5b55800a7efd1");
const RK = aesRoundKeys(AES_KEY);
function aesCbcEncrypt(plainBytes) {
    const pad = 16 - (plainBytes.length % 16);
    const data = plainBytes.concat(new Array(pad).fill(pad));
    let prev = AES_IV.slice();
    const out = [];
    for (let i = 0; i < data.length; i += 16) {
        const block = data.slice(i, i + 16).map((v, j) => v ^ prev[j]);
        prev = aesBlock(block, RK, false);
        out.push(...prev);
    }
    return out;
}
function aesCbcDecrypt(cipherBytes) {
    let prev = AES_IV.slice();
    const out = [];
    for (let i = 0; i + 16 <= cipherBytes.length; i += 16) {
        const block = cipherBytes.slice(i, i + 16);
        const dec = aesBlock(block, RK, true);
        out.push(...dec.map((v, j) => v ^ prev[j]));
        prev = block;
    }
    const pad = out[out.length - 1];
    if (pad >= 1 && pad <= 16) out.length -= pad;
    return out;
}

/* ---------------- 封面 .tvi 解密（AES-256-GCM） ---------------- */
// .tvi = "TVIMAGE1" + uint32BE 头长 + JSON 头 + GCM 密文(含 16 字节 tag)。
// 内容密钥 = wrapped_key XOR SHA256("tv.image-envelope/v3/wrapped-key\0"
//   || nonce || plaintext_sha256 || 0x00 || asset_id || 0x00 || role)，
// AAD 为头 JSON 原始字节（站点前端 JS 同法，2026-12-29 实测解密出 JPEG）。
// 快速 AES 加密（T 表）：封面是 AES-GCM 的 CTR 模式，只需加密方向。
// 跳过 GHASH tag 校验——海报显示不需要完整性校验，旧实现每张封面
// 在纯 JS 里跑 128 位 GHASH 乘法是最大开销（QuickJS 上数百 ms/张，
// 30 张串行排队导致图片加载超时出占位图）；解密后以图片魔数兜底校验。
const TE0 = new Uint32Array(256), TE1 = new Uint32Array(256),
      TE2 = new Uint32Array(256), TE3 = new Uint32Array(256);
(function buildTe() {
    for (let i = 0; i < 256; i++) {
        const x = SBOX[i], x2 = xtime(x), x3 = x2 ^ x;
        TE0[i] = (x2 << 24) | (x << 16) | (x << 8) | x3;
        TE1[i] = (x3 << 24) | (x2 << 16) | (x << 8) | x;
        TE2[i] = (x << 24) | (x3 << 16) | (x2 << 8) | x;
        TE3[i] = (x << 24) | (x << 16) | (x3 << 8) | x2;
    }
})();
function aesCtrDecrypt(key, nonce, bytes, off, len) {
    const rk = aesRoundKeys(key);
    const w = rk.w, Nr = rk.Nr;
    const rkw = new Uint32Array(4 * (Nr + 1));
    for (let i = 0; i < rkw.length; i++)
        rkw[i] = (w[i * 4] << 24) | (w[i * 4 + 1] << 16) | (w[i * 4 + 2] << 8) | w[i * 4 + 3];
    let c0 = (nonce[0] << 24) | (nonce[1] << 16) | (nonce[2] << 8) | nonce[3];
    let c1 = (nonce[4] << 24) | (nonce[5] << 16) | (nonce[6] << 8) | nonce[7];
    let c2 = (nonce[8] << 24) | (nonce[9] << 16) | (nonce[10] << 8) | nonce[11];
    let c3 = 2; // GCM 计数器从 J0+1 = nonce||2 开始
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 16) {
        let t0 = c0 ^ rkw[0], t1 = c1 ^ rkw[1], t2 = c2 ^ rkw[2], t3 = c3 ^ rkw[3];
        for (let r = 1; r < Nr; r++) {
            const k = r * 4;
            const u0 = TE0[t0 >>> 24] ^ TE1[(t1 >>> 16) & 255] ^ TE2[(t2 >>> 8) & 255] ^ TE3[t3 & 255] ^ rkw[k];
            const u1 = TE0[t1 >>> 24] ^ TE1[(t2 >>> 16) & 255] ^ TE2[(t3 >>> 8) & 255] ^ TE3[t0 & 255] ^ rkw[k + 1];
            const u2 = TE0[t2 >>> 24] ^ TE1[(t3 >>> 16) & 255] ^ TE2[(t0 >>> 8) & 255] ^ TE3[t1 & 255] ^ rkw[k + 2];
            const u3 = TE0[t3 >>> 24] ^ TE1[(t0 >>> 16) & 255] ^ TE2[(t1 >>> 8) & 255] ^ TE3[t2 & 255] ^ rkw[k + 3];
            t0 = u0; t1 = u1; t2 = u2; t3 = u3;
        }
        const k = Nr * 4;
        const s0 = ((SBOX[t0 >>> 24] << 24) | (SBOX[(t1 >>> 16) & 255] << 16) |
                    (SBOX[(t2 >>> 8) & 255] << 8) | SBOX[t3 & 255]) ^ rkw[k];
        const s1 = ((SBOX[t1 >>> 24] << 24) | (SBOX[(t2 >>> 16) & 255] << 16) |
                    (SBOX[(t3 >>> 8) & 255] << 8) | SBOX[t0 & 255]) ^ rkw[k + 1];
        const s2 = ((SBOX[t2 >>> 24] << 24) | (SBOX[(t3 >>> 16) & 255] << 16) |
                    (SBOX[(t0 >>> 8) & 255] << 8) | SBOX[t1 & 255]) ^ rkw[k + 2];
        const s3 = ((SBOX[t3 >>> 24] << 24) | (SBOX[(t0 >>> 16) & 255] << 16) |
                    (SBOX[(t1 >>> 8) & 255] << 8) | SBOX[t2 & 255]) ^ rkw[k + 3];
        const n = Math.min(16, len - i);
        const stream = [s0, s1, s2, s3];
        for (let j = 0; j < n; j++)
            out[i + j] = bytes[off + i + j] ^ (stream[j >> 2] >>> (24 - (j & 3) * 8));
        c3 = (c3 + 1) >>> 0;
    }
    return out;
}

function decryptTvi(bytes) {
    if (!bytes || bytes.length < 28 ||
        bytes[0] !== 0x54 || bytes[1] !== 0x56 || bytes[2] !== 0x49 || bytes[3] !== 0x4d)
        throw new Error("not TVIMAGE1");
    const hlen = (bytes[8] << 24) | (bytes[9] << 16) | (bytes[10] << 8) | bytes[11];
    if (!(hlen > 0) || 12 + hlen + 16 > bytes.length)
        throw new Error("cover header truncated");
    const header = bytes.subarray ? bytes.subarray(12, 12 + hlen) : bytes.slice(12, 12 + hlen);
    const meta = JSON.parse(utf8Decode(header));
    if (!meta || typeof meta !== "object") throw new Error("cover meta invalid");
    const nonce = b64UrlDecode(meta.nonce);
    const wrapped = b64UrlDecode(meta.wrapped_key);
    if (nonce.length !== 12 || wrapped.length < 32 ||
        !/^[0-9a-fA-F]{64}$/.test(String(meta.plaintext_sha256 || "")))
        throw new Error("cover meta fields invalid");
    const mask = sha256(utf8Encode("tv.image-envelope/v3/wrapped-key")
        .concat([0], Array.prototype.slice.call(nonce), hexBytes(meta.plaintext_sha256), [0],
            utf8Encode(String(meta.asset_id || "")), [0],
            utf8Encode(String(meta.role || ""))));
    const key = new Array(32);
    for (let i = 0; i < 32; i++) key[i] = wrapped[i] ^ mask[i];
    const cipherOff = 12 + hlen;
    const cipherLen = bytes.length - cipherOff - 16; // 末尾 16 字节 GCM tag 不参与 CTR
    if (cipherLen < 0) throw new Error("cover truncated");
    const plain = aesCtrDecrypt(key, nonce, bytes, cipherOff, cipherLen);
    if (meta.plaintext_bytes && plain.length !== meta.plaintext_bytes)
        throw new Error("cover length mismatch");
    let mime = "";
    if (plain[0] === 0xff && plain[1] === 0xd8) mime = "image/jpeg";
    else if (plain[0] === 0x89 && plain[1] === 0x50) mime = "image/png";
    else if (plain[0] === 0x47 && plain[1] === 0x49) mime = "image/gif";
    else if (plain[0] === 0x52 && plain[1] === 0x49 &&
             plain[8] === 0x57 && plain[9] === 0x45) mime = "image/webp";
    if (!mime) throw new Error("cover magic unknown");
    return {mime: mime, bytes: plain, b64: b64Encode(plain)};
}
const coverCache = {};
const coverCacheKeys = [];
const coverInflight = {};
function cachePut(url, img) {
    if (!coverCache[url]) coverCacheKeys.push(url);
    // 只存 base64 一份（旧壳 proxy 本来就要 base64；新壳需要字节时
    // 现场解码），不重复占一份字节数组内存，缓存可多放一倍。
    coverCache[url] = {mime: img.mime, b64: img.b64};
    while (coverCacheKeys.length > 300) delete coverCache[coverCacheKeys.shift()];
}
const COVER_HEADERS = {
    "Referer": "https://aptv8.com/",
    "Connection": "keep-alive",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0 Safari/537.36"
};
// 封面并行预取（2026-12-29 真机反馈封面慢后加）：jun 壳每个 JS 源
// 只有一个 QuickJS 上下文 + 单线程 executor，proxy 调用全部串行排队，
// 同步 req 拉图时整条队列堵住，源代码里开不了多线程。但壳的全局
// http()（net.js）带 complete 回调时走 OkHttp enqueue 异步请求，
// 网络拉取在 OkHttp 线程池并行（同域名默认 5 并发）；回调再回
// executor 解密入缓存。所以分类/搜索返回列表前先把本页+下一页封面
// 全部异步预取，图片加载器随后调 proxy 时大多命中缓存直接返回，
// 刷下一页时封面也已提前备好。预取失败不影响列表，proxy 仍可同步拉。
function prefetchCovers(urls) {
    try {
        let fired = 0;
        for (let i = 0; i < urls.length && fired < 60; i++) {
            const url = urls[i];
            if (!url || coverCache[url] || coverInflight[url]) continue;
            if (!/^https:\/\//.test(url) || url.indexOf(".tvi") < 0) continue;
            coverInflight[url] = 1;
            fired++;
            const done = function (content) {
                delete coverInflight[url];
                try {
                    if (content) cachePut(url, decryptTvi(b64Decode(String(content))));
                } catch (e) {}
            };
            try {
                if (isLegacy()) {
                    const g = globalThis.http;
                    if (typeof g !== "function") { delete coverInflight[url]; continue; }
                    const p = g(url, {headers: COVER_HEADERS, buffer: 2, timeout: 8000});
                    if (!p || typeof p.then !== "function") { delete coverInflight[url]; continue; }
                    p.then(function (res) {
                        done(typeof res === "string" ? res
                            : (res && res.content != null ? res.content
                                : (res && res.body != null ? res.body : "")));
                    }, function () { delete coverInflight[url]; });
                } else {
                    http(url, {headers: COVER_HEADERS, buffer: 2, timeout: 8000})
                        .then(done, function () { delete coverInflight[url]; });
                }
            } catch (e) { delete coverInflight[url]; }
        }
    } catch (e) {}
}
function coverUrlsOfList(list) {
    const urls = [];
    for (let i = 0; i < (list || []).length; i++) {
        const pic = list[i] && list[i].vod_pic || "";
        const m = pic.match(/[?&]url=([^&]+)/);
        if (m) { try { urls.push(decodeURIComponent(m[1])); } catch (e) {} }
    }
    return urls;
}
let proxyUrlFn = null;
function coverUrlOf(w) {
    if (!w) return "";
    const plainFields = ["poster", "thumb", "thumbnail", "image", "pic",
        "cover_url", "image_url", "thumbnail_url"];
    for (let i = 0; i < plainFields.length; i++) {
        const v = w[plainFields[i]];
        if (typeof v === "string" && /^https?:\/\//.test(v) && v.indexOf(".tvi") < 0)
            return v;
    }
    const scaled = w.covers && w.covers.scaled;
    const original = w.covers && w.covers.original;
    const cands = [scaled, w.cover, original];
    for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        if (c && typeof c.ciphertext_url === "string" && c.ciphertext_url)
            return c.ciphertext_url;
        if (c && typeof c.url === "string" && /^https?:\/\//.test(c.url))
            return c.url;
    }
    return "";
}
function picOf(w) {
    const u = coverUrlOf(w);
    if (!u) return "";
    if (u.indexOf(".tvi") < 0) return u;
    if (proxyUrlFn) {
        try {
            const r = proxyUrlFn({type: "img", url: u});
            if (typeof r === "string" && r) return r;
        } catch (e) {}
    }
    let base = "";
    try { if (typeof getProxy === "function") base = getProxy(true); } catch (e) {}
    if (typeof base !== "string" || !base) base = "http://127.0.0.1:9978/proxy?do=js";
    return base + "&type=img&url=" + encodeURIComponent(u);
}
// proxy 失败兜底图：1x1 透明 PNG。proxy 绝不能抛错、绝不能返回
// null/短数组/非 200 状态——jun 壳（TVBoxOSC fork）NanoHTTPD 处理
// [404/502, "text/plain", ""] 这类三元素错误数组时状态映射为 null，
// sendResponse 直接 FATAL 崩掉整个 app（2026-12-29 真机刷热门推荐
// 第 2 页，30 张封面并发只要一张失败走 502 分支就闪退）。
// 一律 200 + 占位图，图片加载器只会显示空白，不崩。
const PLACEHOLDER_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
function placeholderImg() {
    return {mime: "image/png", b64: PLACEHOLDER_B64, placeholder: 1};
}
function proxyResult(img) {
    // 形状校验：img 不完整（缓存损坏/解密半成品）一律换占位图，
    // 保证状态恒为整数 200、mime 恒为字符串、正文恒非空。
    if (!img || typeof img.mime !== "string" || !img.mime ||
        typeof img.b64 !== "string" || !img.b64)
        img = placeholderImg();
    // 真图长缓存（封面 URL 内容不变），回访直接走图片缓存不进 proxy；
    // 占位图绝不能缓存，否则一次拉取失败会被图片加载器记成这张图
    // 长期显示空白。
    const headers = img.placeholder
        ? {"Cache-Control": "no-store"}
        : {"Cache-Control": "public, max-age=604800, immutable"};
    // 旧壳 proxy 同步取数组并 JSON 化，正文只能是 base64 字符串 + 第五位 1；
    // 带 Spider.proxyUrl 的新壳正文给字节数组；其余壳按 FongMi/drpy
    // 已验证的 [code, mime, base64, headers, 1] 形状返回。
    if (isLegacy() || !proxyUrlFn) return [200, img.mime, img.b64, headers, 1];
    const bytes = img.bytes && img.bytes.length ? img.bytes : b64Decode(img.b64);
    return [200, img.mime, Array.prototype.slice.call(bytes), headers];
}
function placeholderResult() {
    try { return proxyResult(placeholderImg()); }
    catch (e) {
        return [200, "image/png", PLACEHOLDER_B64,
            {"Cache-Control": "no-store"}, 1];
    }
}
function proxyUrlParam(params) {
    // params 形状容错：对象 / JSON 字符串 / query 字符串，url 可能是数组，
    // 可能被壳多重 encodeURIComponent。任何异常都返回空串走占位图。
    try {
        let p = params;
        if (typeof p === "string") {
            const s = p.trim();
            if (s.charAt(0) === "{") { try { p = JSON.parse(s); } catch (e) { p = null; } }
            if (!p || typeof p !== "object") {
                p = {};
                s.split("&").forEach(function (pair) {
                    const i = pair.indexOf("=");
                    if (i > 0) p[pair.slice(0, i)] = pair.slice(i + 1);
                });
            }
        }
        let url = p && p.url != null ? p.url : "";
        if (Array.isArray(url)) url = url.length ? url[0] : "";
        url = String(url || "");
        for (let i = 0; i < 3 && url && !/^https?:\/\//.test(url) &&
             url.indexOf("%") >= 0; i++) {
            try { url = decodeURIComponent(url); } catch (e) { break; }
        }
        return url;
    } catch (e) { return ""; }
}
function coverProxy(params) {
    // 全程 try/catch：proxy 永不抛错、永不返回 null/undefined/非 200。
    try {
        const url = proxyUrlParam(params);
        if (!/^https:\/\//.test(url) || url.indexOf(".tvi") < 0)
            return placeholderResult();
        const hit = coverCache[url];
        if (hit) return proxyResult(hit);
        const headers = COVER_HEADERS;
        if (isLegacy()) {
            // 旧壳 req 同步，buffer:2 返回 base64 正文；proxy 必须同步返回数组。
            try {
                const res = req(url, {headers: headers, buffer: 2, timeout: 8000});
                if (res && typeof res === "object" && res.code != null &&
                    Number(res.code) >= 400)
                    throw new Error("HTTP " + res.code);
                const content = typeof res === "string" ? res
                    : (res && res.content != null ? String(res.content)
                        : (res && res.body != null ? String(res.body) : ""));
                if (!content) throw new Error("empty cover response");
                const img = decryptTvi(b64Decode(content));
                try { cachePut(url, img); } catch (e) {}
                return proxyResult(img);
            } catch (e) {
                return placeholderResult();
            }
        }
        // 新壳异步：http 同步抛错、Promise reject、解密失败全走占位图，
        // Promise 恒 resolve 成合法形状，绝不 reject 给壳。
        let pending;
        try { pending = http(url, {headers: headers, buffer: 2, timeout: 8000}); }
        catch (e) { return Promise.resolve(placeholderResult()); }
        return Promise.resolve(pending).then(function (content) {
            try {
                if (!content) throw new Error("empty cover response");
                const img = decryptTvi(b64Decode(String(content)));
                try { cachePut(url, img); } catch (e) {}
                return proxyResult(img);
            } catch (e) { return placeholderResult(); }
        }).catch(function () { return placeholderResult(); });
    } catch (e) {
        return placeholderResult();
    }
}

/* ---------------- API ---------------- */
const HOSTS = ["https://aptv8.com", "https://aptv.tv"]; // aptv.tv 为站方公布的永久域名
let hostIdx = 0;
let guestToken = "";
let deviceId = "";
function uuid() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        return (c === "x" ? r : (r & 3) | 8).toString(16);
    });
}
// 诊断条目：接口失败时不再静默返回空列表，而是在列表里放一条带失败
// 阶段+错误信息的条目，用户截图即可定位（成功路径不受影响）。
function errText(e) {
    const s = e && e.message ? String(e.message) : String(e || "未知错误");
    return s.length > 140 ? s.slice(0, 140) : s;
}
function diagItem(stage, e) {
    return {
        vod_id: "aptv-diag",
        vod_name: "⚠ 苹果影视请求失败（截图发我）",
        vod_pic: "",
        vod_remarks: stage + ": " + errText(e)
    };
}
function diagPage(pg, stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 30, total: 1};
}
async function apiPost(path, data, token, deadline) {
    if (!deviceId) deviceId = uuid();
    const body = Object.assign({}, data, {
        device_id: deviceId, brand: "BROWSER", model: "UNKNOWN",
        appVer: "-1", osVer: "1", timestamp: Math.floor(Date.now() / 1000)
    });
    const enc = b64Encode(aesCbcEncrypt(utf8Encode(JSON.stringify(body))));
    const sig = b64Encode(hmacSha256(HMAC_KEY, utf8Encode(enc)));
    // 壳 req 的 POST 请求体字段是 body（qist 已验证源一致），写 data 会被壳
    // 忽略、发出空 body，接口必失败且被容错吞成空列表——2026-12-29 真机实证。
    // 备用域名自动测速: aptv8/aptv.tv 新壳并行竞速硬截止取最快胜出并记住
    // (hostIdx), 旧壳串行短超时。两域发同一 enc 体, playback.session 的
    // idempotency_key 在体内故竞速重复提交幂等。
    const remain0 = deadline ? deadline - Date.now() : 8000;
    if (deadline && remain0 < 800) throw new Error("10s预算耗尽");
    const budget = deadline ? Math.max(800, Math.min(4000, remain0)) : 8000;
    const dl = Date.now() + budget;
    const hosts = [HOSTS[hostIdx]].concat(HOSTS.filter(function (h) { return h !== HOSTS[hostIdx]; }));
    async function attempt(host, ms) {
        const headers = {
            "Content-Type": "text/plain",
            "X-Post-Signature": sig,
            "Accept-Encoding": "identity",
            "Referer": host + "/cinema"
        };
        if (token) headers["Authorization"] = "Bearer " + token;
        try {
            const text = await http(host + "/api" + path, {
                method: "POST", headers: headers, body: enc, timeout: ms
            });
            if (!text || !text.trim()) throw new Error("响应为空");
            let json = null;
            try {
                json = JSON.parse(utf8Decode(aesCbcDecrypt(b64Decode(text.trim()))));
            } catch (e) {
                throw new Error("解密/解析失败，响应前40字: " +
                    text.trim().slice(0, 40).replace(/\s+/g, " "));
            }
            if (json && typeof json.code === "number") return {host: host, json: json};
            throw new Error("响应格式异常");
        } catch (e) {
            throw new Error(host.replace("https://", "") + ": " + errText(e));
        }
    }
    if (!isLegacy()) {
        const attempts = hosts.slice(0, 3).map(function (h) { return attempt(h, budget); });
        const winner = await new Promise(function (resolve) {
            let settled = 0, lastErr = null, done = false;
            const timer = setTimeout(function () { if (!done) { done = true; resolve({err: lastErr || new Error("竞速超时")}); } }, budget);
            attempts.forEach(function (p) {
                p.then(function (r) { if (!done) { done = true; clearTimeout(timer); resolve(r); } },
                    function (e) { lastErr = e; settled++; if (settled >= attempts.length && !done) { done = true; clearTimeout(timer); resolve({err: lastErr}); } });
            });
        });
        if (winner && winner.json) { hostIdx = HOSTS.indexOf(winner.host); return winner.json; }
        throw (winner && winner.err) || new Error("请求失败");
    }
    const errs = [];
    for (let i = 0; i < hosts.length; i++) {
        const remain = dl - Date.now();
        if (remain < 700) break;
        try {
            const r = await attempt(hosts[i], Math.max(700, i === 0 ? remain : Math.min(remain, 3500)));
            hostIdx = HOSTS.indexOf(r.host);
            return r.json;
        } catch (e) { errs.push(errText(e)); }
    }
    throw new Error(errs.join("; ") || "请求失败");
}
async function tv(operation, params, query, payload, token, deadline) {
    const data = {operation, params: params || {}, query: query || {}};
    if (payload) data.payload = payload;
    if (operation === "playback.session") data.idempotency_key = uuid();
    const res = await apiPost("/web/v1/tv/call", data, token, deadline);
    if (res.code !== 200) {
        const err = new Error(operation + " code=" + res.code + " " + (res.message || ""));
        err.code = res.code;
        throw err;
    }
    return res.data;
}
async function ensureGuest(deadline) {
    if (guestToken) return guestToken;
    const res = await apiPost("/web/user/register/temp", {content: ""}, null, deadline);
    if (res.code === 200 && res.data && res.data.tokens && res.data.tokens.accessToken) {
        guestToken = res.data.tokens.accessToken;
        return guestToken;
    }
    throw new Error("guest register failed");
}
async function tvAuth(operation, params, query, payload, deadline) {
    try {
        return await tv(operation, params, query, payload, await ensureGuest(deadline), deadline);
    } catch (e) {
        if (e.code === 401 && (!deadline || deadline - Date.now() > 2500)) { // token 失效，预算内重新领游客身份再试一次
            guestToken = "";
            return await tv(operation, params, query, payload, await ensureGuest(deadline), deadline);
        }
        throw e;
    }
}


/* ---------------- 分类 / 筛选（静态） ---------------- */
const CLASSES = [{"type_id": "c4043cd6-bd6d-75d9-9824-379a13c86184", "type_name": "热门"}, {"type_id": "e3926604-6c12-75ac-b2d9-02dedb609c30", "type_name": "电影"}, {"type_id": "1af1562a-1a10-7b2e-9bff-4ace2a25c066", "type_name": "电视剧"}, {"type_id": "5ed77bfc-54d5-7177-8ca8-18ebb87fcff9", "type_name": "动漫"}, {"type_id": "a9fe432d-b2bc-7963-99eb-233830eb553a", "type_name": "短剧"}, {"type_id": "975c2bc6-b4d0-7b9a-92af-880b6669b042", "type_name": "综艺"}, {"type_id": "900df5be-f9ca-7623-aa0d-54f58cf792f7", "type_name": "漫剧"}, {"type_id": "d30327bc-a0bf-7a71-9e1e-cf0a6442d3c5", "type_name": "海外剧"}];
const SHARED_FILTERS = [{"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "大陆"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "英国", "v": "英国"}, {"n": "欧美", "v": "欧美"}, {"n": "香港", "v": "香港"}, {"n": "法国", "v": "法国"}, {"n": "泰国", "v": "泰国"}, {"n": "印度", "v": "印度"}, {"n": "台湾", "v": "台湾"}, {"n": "德国", "v": "德国"}, {"n": "西班牙", "v": "西班牙"}, {"n": "加拿大", "v": "加拿大"}, {"n": "意大利", "v": "意大利"}, {"n": "其他", "v": "其他"}, {"n": "俄罗斯", "v": "俄罗斯"}, {"n": "马来西亚", "v": "马来西亚"}, {"n": "新加坡", "v": "新加坡"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "内地", "v": "内地"}, {"n": "土耳其", "v": "土耳其"}, {"n": "日韩", "v": "日韩"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}]}, {"key": "tag", "name": "标签", "value": [{"n": "全部", "v": ""}, {"n": "剧情", "v": "ae9c2e9dfe6606efc94984da0420fa34d4daee6aedec29080b3df6282320204d"}, {"n": "动作片", "v": "9f99ab6a640308df9fd45abcdf30ea2651ae0d1c56b856d2ac5c490a611f7aad"}, {"n": "喜剧片", "v": "e5c4f68f5e93d4f18fe8641cdb8b83cb150e537d6ce91d631d5ee16232634b47"}, {"n": "欧美剧", "v": "f8f62810074b834acc0adc4074fbb5c15856ceb542488d79544c83825ed314eb"}, {"n": "动画", "v": "b15435ced2c912ca903518c01bed2c6a4abb33ee93099059d8b4b5c939fd2644"}, {"n": "国产剧", "v": "93327b07f8559829b1303c159c4f0822497b613fcfe28dbd8c4c3e806dcd44c0"}, {"n": "喜剧", "v": "ada3e1532fce874a8265308b9639e8f5f831bbc5dd6ad794545cffbf6d6b9775"}, {"n": "爱情", "v": "6fc05aeb5bb5688ebb58dc59527da0c8371e5246d05fe372fec4fe9f4f045ee2"}, {"n": "惊悚", "v": "f1f038591481b0f93831492446b3504f33082b91d468fe74d21251349b55ec07"}, {"n": "大陆综艺", "v": "42dc01a94e6d00566d23e001536ee260fd56bdb5488e71d4ee4cd4ae88e3eade"}, {"n": "动作", "v": "be37d84119d6b71f344e66ee7a428c73883a0a35ab656d0dcccbf2630b66ef40"}, {"n": "中国动漫", "v": "be76c2d53ad32e5436a898f30560e7208e2ab1ec80c31dcd6953765c29b80cb2"}, {"n": "恐怖片", "v": "efba11d94ba90f61acbf6467fb7f840d447f6026ffc2ef760c5ede8f6c0ffe87"}, {"n": "爱情片", "v": "cdbdf25ab37dce62c0938061631293919702523062326027ded67d753a75aeac"}, {"n": "犯罪", "v": "bf575eb6b97b34abd4894e9beeaab56f94de3bdb0548aaf3edc9d4cee8bf213c"}, {"n": "悬疑", "v": "caeec43f50a5e879ccb72bc6cd89841c75bae5d6b92710b3fbac1bf8d3ab1726"}, {"n": "恐怖", "v": "7a0a8357e7d7862466dd475541e19b41101a28d8d05086d44c1f1705b72e117a"}, {"n": "电影解说", "v": "8aeaf3882f2a3c2937f1e1d8863874075004929c10b993d43998bb67b6792ed3"}, {"n": "日韩综艺", "v": "d1d363d659fd96e3b6dbb490ec00447c06342962c626ddc386a208af047fcf7f"}, {"n": "纪录片", "v": "1688e428859df8b8b34840bead18c12b61a4a3be9fe9dd95d923001559edb54c"}, {"n": "真人秀", "v": "b211719f8b6771120c424ea3d84c881ff6b01158c4916f809f42180e9935eef2"}, {"n": "日本剧", "v": "07989567c458217fe0dd1c77c1724fe2cf98813ccfcc8340884142d78eecd2ef"}, {"n": "韩国剧", "v": "fd2822f4f812bfd797d4e33d487c4012ce9a01573d9d911d972aff0b43fcf31e"}, {"n": "奇幻", "v": "843164916b5d2a6d3f1c14be6439f502a23627f3430576a28ea9c4020944d406"}, {"n": "日本动漫", "v": "ed8c8d1f8dae6c9f5a837132396b2cf6288274c1a742a4ce777b2c2b9bb2692e"}, {"n": "科幻片", "v": "8b325fb9dac91f615cc5766b29797e564691a5f097d04c4e3ab162ffe209efba"}, {"n": "冒险", "v": "c79e8435b942cd5f0458ba78f4ede83f64770b285e5c960d3754a659b2c30b9b"}, {"n": "科幻", "v": "c1613bc333ed5654b1e19b16fa65cee7f2bfad1cfb7c3bbafb99b5f10c2cb6a4"}, {"n": "古装", "v": "85b0be06f6e4694e722a3ce256366d3853a1a8ebf03e60f22ecb818be7127463"}, {"n": "泰国剧", "v": "f37f9073c8d95b60351fbb426282b60f545a647692fad32ebfdb6e5baf2abe0a"}]}, {"key": "serial_state", "name": "更新状态", "value": [{"n": "全部", "v": ""}, {"n": "连载中", "v": "ongoing"}, {"n": "已完结", "v": "completed"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最近更新", "v": "updated_desc"}, {"n": "最新发布", "v": "published_desc"}, {"n": "热度排序", "v": "popularity_desc"}]}];
const SECTIONS = {"c4043cd6-bd6d-75d9-9824-379a13c86184": [{"n": "全部", "v": ""}, {"n": "🏮热门推荐🏮", "v": "c0ca077d-d880-7307-8139-a759822c596e"}, {"n": "Netflix新片推荐", "v": "5a49992a-fb7c-7845-822f-b2c8d07b5a14"}, {"n": "热度口碑双爆🔥剧王推荐", "v": "1797c84f-1ae3-7337-9f15-e2b509a40626"}, {"n": "动漫变真人：你最pick哪一部", "v": "e4b36559-c69c-7745-b93e-fe6f059e82bd"}, {"n": "2026日漫新番", "v": "9ad9c780-3e26-7bb7-8f06-75c1a2634694"}, {"n": "即将上线", "v": "45fdd515-6b04-76ef-b5d7-305771b3d2e2"}, {"n": "殿堂级恐怖片系列", "v": "6aca7e1d-a0fb-7ea2-8fd8-26b8ea7b93d2"}, {"n": "大尺度限制🚫级影片", "v": "39abb8b9-d213-76cb-a2ce-3ace32a1fef9"}, {"n": "港台电影排行榜", "v": "c4d49671-b4e4-7361-b736-5c17af3e78a8"}, {"n": "苹果影视：求片上新", "v": "05c98000-1e65-7b9a-80f3-65635ccf05ba"}, {"n": "🏆第98届奥斯卡获奖影片🏆", "v": "7b05b31d-1b7f-77dc-b55b-52f196fb7b7f"}, {"n": "未删减影视", "v": "1d35a7cb-a3df-7e58-963d-8e26ecb02999"}, {"n": "下架影视", "v": "102d7a76-aae9-790f-98b3-e94eb4ceb140"}, {"n": "禁播影视", "v": "04b4b5ae-472f-7dde-aca0-cfdf14ab7451"}, {"n": "🔥2026金球奖获奖影片", "v": "8d5dcf5f-059e-7d82-bc6b-52ceb5d5f2d4"}], "e3926604-6c12-75ac-b2d9-02dedb609c30": [{"n": "全部", "v": ""}, {"n": "重磅热播", "v": "1554c76d-47f9-7c2f-b972-24a747988f49"}, {"n": "🔥最新热播电影", "v": "4e5e91b9-c1ad-7af0-ac28-811a32d712bb"}, {"n": "TC抢先看（请勿相信视频内广告/网址/二维码）", "v": "40674907-c5b4-7d18-9ce3-846af6fc2d3a"}, {"n": "本周必看：全球新片首映", "v": "5f1de76c-16d4-7429-9750-0ec3b611e2a7"}, {"n": "惊悚恐怖，深夜慎入", "v": "532b3a9f-3b61-7cad-b7a4-43b41eae6c5e"}, {"n": "科幻魔幻片", "v": "5330556c-ddf3-7f0e-acdd-16645e975a3c"}, {"n": "喜剧片", "v": "2d865063-c13f-7ca2-8b84-9ac1b50dc304"}, {"n": "动作片", "v": "7b9953d1-d9e2-7f52-a27b-fda4a328b59b"}, {"n": "悬疑犯罪片", "v": "a51e8fff-9cc5-79b4-9c02-7092325a4117"}, {"n": "印度高分电影", "v": "3e8cbb2b-0136-7146-bac9-569ef6090abc"}, {"n": "致命邂逅：情感与人性博弈", "v": "3221b355-685d-7214-9987-8493fe8b83f0"}, {"n": "高分金融大片", "v": "b1e20eab-3e20-7d47-8fff-f86e7a2982a0"}, {"n": "2026青龙奖获奖影片🏆", "v": "f793512a-db6a-7ac3-8925-fa512ba31240"}, {"n": "经典电影系列", "v": "f616d8cf-442d-7792-a1ad-765132ede24c"}, {"n": "历届奥斯卡最佳影片", "v": "3034ae53-5819-71ae-a0a6-6ba78b2c1003"}, {"n": "历届韩国电影青龙奖", "v": "605c91e9-c883-78f6-a66a-bfd20b43eb40"}, {"n": "哈利·波特魔法全系列", "v": "df0a59a1-6422-7010-8494-15466b7b5ce3"}, {"n": "硬汉杰森，燃爆你的荷尔蒙", "v": "7b6f849e-5533-760d-9669-24bb647e6c16"}, {"n": "巨石强森的史诗之旅", "v": "0965c5c3-35d4-700d-8377-5c0783e9944e"}, {"n": "第61届韩国百想大赏获奖电影", "v": "1a409cbe-8635-72b4-9573-a4fdea2d8cbd"}, {"n": "战争片", "v": "5fec3ac9-ab65-7f31-8956-7b0bb7d15456"}, {"n": "豆瓣电影TOP250", "v": "e11cac25-af9f-7bf9-924d-21d00236af40"}, {"n": "入围奥斯卡的LGBT电影经典", "v": "44967d56-a3d8-7f23-9319-71620df11294"}, {"n": "冷门悬疑佳片Top20", "v": "72e8eb33-33b7-753b-b560-1a77fcc21b65"}, {"n": "历届金马奖最佳影片", "v": "e016816a-2155-7bc2-8e0f-21f8b03a1459"}, {"n": "历届金像奖最佳影片", "v": "96bb244c-9b11-7b2f-9987-25faba4d57c7"}], "1af1562a-1a10-7b2e-9bff-4ace2a25c066": [{"n": "全部", "v": ""}, {"n": "正在热播", "v": "e590eab4-44a0-7272-8edd-fc6df1937371"}, {"n": "🌟12月重磅新剧", "v": "a6a9d470-a59e-7097-b1d4-49128802fc12"}, {"n": "港台剧", "v": "8e33af88-cc91-7591-9e22-f0feb0ae4563"}, {"n": "🔥 人性迷局，全球华语悬疑犯罪巅峰", "v": "f57a0ff7-9974-7c18-99ef-4ba22af537b1"}, {"n": "爱奇艺剧场", "v": "e79a06fa-2e2a-74c7-8271-eeb8ffdf2e03"}, {"n": "优酷剧场", "v": "ed7bc5a1-c171-7528-bb79-d7627b6d0549"}, {"n": "腾讯剧场", "v": "399f1051-468e-72a7-b494-b3d3968b81b3"}, {"n": "芒果剧场", "v": "511a8c83-04d0-70b4-bc46-1f7008c53f7c"}, {"n": "破次元：高燃漫改与硬核神作", "v": "4c7a14a5-63e1-73cb-bcb3-a8ed969be075"}, {"n": "电影质感，沉浸式感受华语史诗", "v": "3a8d69b1-66ae-7d9e-b558-c518e7cd5de9"}, {"n": "重生穿越佳作", "v": "9f253132-487d-7ce0-9be2-607a88e3013c"}, {"n": "爆款年代热剧", "v": "8d39df14-c246-7c53-9a9f-c2bcc9346b14"}, {"n": "耽美剧场", "v": "f54276cc-9239-7fe4-83bd-9c8ae74e3992"}, {"n": "封神华语剧，回看仍上头", "v": "105de88e-0c9a-77c2-bfb5-d1d38a5877d9"}, {"n": "港台经典：那些年刷了无数遍的神剧", "v": "0ca452a4-6cd2-7921-8d2a-426f0ede351a"}, {"n": "经典宫斗剧", "v": "ab55d6ce-a23c-77d3-b128-d6e4cfb63292"}], "5ed77bfc-54d5-7177-8ca8-18ebb87fcff9": [{"n": "全部", "v": ""}, {"n": "热播新番", "v": "347546b2-a946-7177-9e78-57e8b4aec086"}, {"n": "今日更新 · 追番日历", "v": "8e2b280f-3e1d-7baa-84da-1aa585bd8480"}, {"n": "本季霸权🔥全网高燃推荐", "v": "476d6475-6be8-7250-9f75-1b4d166092c1"}, {"n": "打斗最燃💥拳拳到肉看个爽", "v": "c0449070-f5f6-70b4-8268-02a956788c9a"}, {"n": "暗黑怪谈❗胆小慎入", "v": "4762e676-5db7-77fa-a665-195f599d85b2"}, {"n": "国产动漫", "v": "19164351-59c0-75cc-b6c3-ccac033fb90f"}, {"n": "日本动漫", "v": "4de70eb0-ccbc-7d88-9c54-8cfa9cc4de84"}, {"n": "欧美动漫", "v": "8b353042-71f7-731b-8345-510e5e297bd2"}, {"n": "动漫电影", "v": "cdc4d72f-de6c-788f-825d-c4f4f5f04ef1"}, {"n": "入站必追✦累计2亿追番", "v": "f95cf466-1ab9-78cb-8276-c76f9c113116"}, {"n": "热血番剧榜", "v": "cc298f8c-24b4-7daf-8bef-c5df20867610"}, {"n": "励志番剧榜", "v": "4de23b83-f1d2-7621-ad72-b1bf32bd2efe"}, {"n": "奇幻番剧榜", "v": "b1807faa-c374-7ad4-a40c-d13775b926b7"}, {"n": "小说改番剧榜", "v": "f399402d-0905-7d3b-923e-f8be51d72ef3"}, {"n": "漫画改番剧榜", "v": "ecc5f286-d6a7-7641-bde0-dd751db5adf0"}, {"n": "狂暴美学", "v": "c95ff735-1e37-700e-a217-bcdddc285c4d"}, {"n": "纯爱溢出", "v": "91b4a5f8-2b17-789b-9c8d-2e28ba0474ca"}, {"n": "少儿益智系列动画", "v": "6f95d052-5f1b-7f92-8db2-95ba8f6d9a95"}, {"n": "《恶搞之家》系列", "v": "5ab6e670-69c8-7c72-9570-428970a70844"}, {"n": "球类运动系列", "v": "e186f1b5-1102-7433-912c-6841926662e6"}, {"n": "火影忍者剧场版系列", "v": "e7c698a3-00ad-7de6-8f53-a73d9c1be86a"}, {"n": "《龙王子系列》", "v": "3155729c-5385-7c1e-9375-b1a3cf0d4d9b"}, {"n": "《间谍亚契》系列", "v": "9fea931b-08b5-7a5b-8766-03677643a5af"}], "a9fe432d-b2bc-7963-99eb-233830eb553a": [{"n": "全部", "v": ""}, {"n": "热门短剧", "v": "8607ebab-863d-7299-8220-45d5f2a17f25"}, {"n": "大厂VIP短剧专区", "v": "287cdd78-a32b-7811-9a44-acedc4ea770f"}, {"n": "2026年爆火短剧", "v": "40df983f-4c37-738e-98bf-c418f800e691"}, {"n": "全网下架短剧", "v": "a94bc240-e279-73f9-8f44-6048be58d761"}, {"n": "H5短剧", "v": "d9b28b83-e166-74b6-9a64-50144033aabc"}, {"n": "霸道总裁", "v": "881b7ae1-0c29-7c00-a534-00084496b884"}, {"n": "逆袭复仇", "v": "90fc951c-fc5a-753c-8122-d7df3a9530da"}, {"n": "重生系列", "v": "2902d11a-f0d8-7b24-9cd7-e09ce3507a8c"}, {"n": "穿越短剧", "v": "b5e97c0a-1d82-7c22-bf47-31fcf4e89ee5"}, {"n": "美女总裁", "v": "1d41af73-5a45-7534-a33c-3baa333a0495"}, {"n": "娇妻系列", "v": "2520cad6-fb67-7b64-9da8-668d9bdd6f2d"}, {"n": "都市言情", "v": "98ae4111-030f-7a7a-87d3-61d164a934f7"}, {"n": "古装仙侠", "v": "917201d2-ee48-7cd5-87f3-d9b1b0f372ee"}, {"n": "甜宠系列", "v": "87e5b996-f211-750e-b077-949f22dc3958"}, {"n": "白方文与余茵", "v": "0801e57b-0028-7022-9ae7-e9ce1e19d866"}, {"n": "孙樾与徐艺真系列", "v": "3e9579b0-cd85-7829-8dd6-3c54c28f4c6c"}, {"n": "王格格与申浩男", "v": "36c2171d-c1be-7b72-9ccc-21d3fa50ee66"}, {"n": "姜十七与王道铁", "v": "eb1a8da2-5347-7adb-9a08-6145eb7bdb97"}, {"n": "增辉与韩雨彤", "v": "28776c50-7824-7e21-a14b-9e1e154bec77"}, {"n": "甄子琦与贾翼瑄", "v": "219d5f2a-75f4-7571-b2d2-7f2456fa9aa4"}, {"n": "马秋元与张集骏", "v": "f6331e2c-ebae-7991-813e-c99a7d95d860"}, {"n": "于龙与杨咩咩", "v": "2df4b61f-d495-7855-a8f3-d322c634632e"}, {"n": "舒童与钟熙", "v": "0c6202fe-c041-7acc-b99c-d2871574911e"}, {"n": "朱一未与白昕怡", "v": "6c692984-4da9-7d15-8a55-605812f0f5e0"}], "975c2bc6-b4d0-7b9a-92af-880b6669b042": [{"n": "全部", "v": ""}, {"n": "热播综艺", "v": "09839711-d9db-728a-91b7-d6f692438f63"}, {"n": "近期热门综艺", "v": "9065855b-8258-7a8e-bfcd-99311e046bcf"}, {"n": "欧美最新综艺", "v": "3b2ac162-a485-768d-9855-1e3a2a52c0a0"}, {"n": "日韩泰最新综艺", "v": "4a4af344-f08a-7915-ba33-c3f93240f716"}, {"n": "港台最新综艺", "v": "1ba3da82-7b58-7b9b-a8f4-8f1a45d32993"}, {"n": "推理逻辑整蛊", "v": "1ecc7dee-70bd-7e5d-9c43-8a13d2878cd2"}, {"n": "恋爱甜综", "v": "483c144a-413d-7e7e-8d2c-d46d02968edf"}, {"n": "音乐有嘻哈", "v": "32a9ee85-c5d1-7bb8-b2e6-016d683b8bc8"}, {"n": "萌娃亲子综艺", "v": "9bd11fc5-a2e7-75ff-82b7-72b83d114a6e"}, {"n": "旅行综艺", "v": "c1bd10db-03f0-7067-a72b-2ab93a4d463c"}, {"n": "生活职场", "v": "aaae4329-1294-7599-ba88-1ef073192d65"}, {"n": "美食综艺", "v": "7158c97d-2a48-78b3-ae9a-6d93c17f6b32"}, {"n": "爆笑语言综艺", "v": "b8fc2e48-8d62-73a4-8a6a-d16c4f26b4dc"}, {"n": "明星大集合", "v": "9438fb3d-e9c7-7809-835d-d0ea769016a1"}, {"n": "文化综艺：人间一席闲谈", "v": "8e3c705f-fc38-72fc-8bf9-4c70131fbbcf"}, {"n": "德运社节目", "v": "47131504-cdc8-7a9e-88aa-c729dcb3b3d6"}, {"n": "卫视热播综艺", "v": "3fbf1f30-04f5-7d9b-9921-51f10efceddb"}, {"n": "🏮各大卫视春晚合集🏮", "v": "056ad43a-0a49-72d1-85f5-062fbdb1d4e9"}, {"n": "🏮2025元宵晚会系列🏮", "v": "93d42cc4-da27-795f-b7b9-e4b9394f170e"}], "900df5be-f9ca-7623-aa0d-54f58cf792f7": [{"n": "全部", "v": ""}, {"n": "神魔禁区 · 全球觉醒", "v": "e32a929f-2086-7221-8975-212c415f804f"}, {"n": "脑洞大开 · 系统带飞", "v": "8234ed21-8727-7b18-a076-ab6821df08df"}, {"n": "停不下来· 沙雕动画", "v": "4c75e18f-1d37-7408-bfed-b5721df1754e"}, {"n": "重生归来 · 逆袭人生", "v": "c48dca18-da47-7614-939f-3a6edfaad5cf"}, {"n": "一路开挂 · 穿越升级", "v": "387f98eb-9286-7235-9a6e-f03ffd1ce2e9"}, {"n": "一眼入坑·玄幻开挂", "v": "4fb133a0-9959-77d8-89c4-7bc614a21349"}, {"n": "禁欲系 · 霸总甜宠", "v": "a4b50972-fbf2-7be0-8a2c-3f88f104829e"}, {"n": "暗黑诡谲 · 惊悚解谜", "v": "b3ec0ec0-330c-7e51-94b7-5b345a497fa0"}], "d30327bc-a0bf-7a71-9e1e-cf0a6442d3c5": [{"n": "全部", "v": ""}, {"n": "精选热播", "v": "02ddc8da-7715-7e24-93ef-472a862b82e4"}, {"n": "人性禁区：全球顶级暗黑漫改神作", "v": "45cce22a-43bd-7b89-af85-fba247ec169a"}, {"n": "12月海外新剧井喷！你追的那部更新了", "v": "ea86ba34-249f-7a19-9910-c0071ea09d3c"}, {"n": "最新热播美剧", "v": "83fcfc52-2c67-7e9a-ada8-c19556ccae73"}, {"n": "最新热播韩剧", "v": "eec8c7ee-4dad-711e-8c99-29af98c375ca"}, {"n": "最新热播英剧", "v": "ea2ddfac-8155-7165-bd81-6b9a8c0b87fb"}, {"n": "最新热播日剧", "v": "c72a1e5c-a0ff-7621-9671-caa683a20e95"}, {"n": "最新热播泰剧", "v": "12dbadfe-466a-730c-8e4f-4381b3e254a7"}, {"n": "海外小众剧集", "v": "790121d5-a759-7ab7-b318-57c39633dcba"}, {"n": "黑帮犯罪剧", "v": "5475f5c0-e79f-7a0b-ab17-69a4503e2eeb"}, {"n": "欧美情景喜剧", "v": "2ac46897-c3c8-7662-b202-cd940cd0baca"}, {"n": "豆瓣高分英剧", "v": "c6357e0c-3746-7c7e-b664-2660a32d9490"}, {"n": "💝经典神作|老友记系列", "v": "d69fc975-34ad-7cf6-a2f2-cbe4ce0bb515"}, {"n": "恐怖丧尸剧", "v": "7c7c9f7d-b70d-76b8-9810-5c47eac28281"}, {"n": "青春校园韩剧", "v": "8574f3b3-3197-7753-a74d-6ffd090b4152"}, {"n": "第62届韩国百想大赏获奖电视剧", "v": "0d7b27e1-3291-7a72-b94c-38b71220d2ec"}, {"n": "HBO高分剧集", "v": "d816a6a9-56a1-7478-9ca1-3969dcf494dd"}, {"n": "高分悬疑犯罪剧", "v": "1a096910-9d90-7cbd-884a-9f2088b651da"}, {"n": "悬疑推理", "v": "c678091e-8ff4-7fdd-a094-3e8ccb5b14fd"}, {"n": "烧脑科幻剧", "v": "48d2aa31-be68-74c8-b569-ebba2c666cad"}, {"n": "奇幻魔法剧", "v": "543f69fe-edc7-7796-aeeb-0afa836eed34"}, {"n": "特工间谍局", "v": "a0b02482-5a1c-7ef3-9219-af4afde62812"}, {"n": "都市浪漫剧", "v": "d5058077-b288-76cc-8d9d-b8847afecf5c"}, {"n": "超级英雄系列剧", "v": "8e926bc8-cf9f-7201-853c-ed8a42ef4afd"}, {"n": "《风骚律师》全系列", "v": "e5a7401c-f7ff-7099-a3eb-3e00ec8222cd"}, {"n": "《无耻之徒》全系列", "v": "ec54e682-a97a-7fed-a667-b5ac29d40ec0"}, {"n": "《9号秘事》系列", "v": "369ab9d0-2ba8-7e62-bf64-de47bac47e7d"}, {"n": "《绝命毒师》系列", "v": "cd783380-47d9-780c-ac09-943b50733378"}, {"n": "《唐顿庄园》系列", "v": "8c8c5198-626e-770a-adbd-1e94d8a7fe13"}]};
const KIND_BY_ID = {"c4043cd6-bd6d-75d9-9824-379a13c86184": "", "e3926604-6c12-75ac-b2d9-02dedb609c30": "movie", "1af1562a-1a10-7b2e-9bff-4ace2a25c066": "series", "5ed77bfc-54d5-7177-8ca8-18ebb87fcff9": "anime", "a9fe432d-b2bc-7963-99eb-233830eb553a": "short", "975c2bc6-b4d0-7b9a-92af-880b6669b042": "variety", "900df5be-f9ca-7623-aa0d-54f58cf792f7": "", "d30327bc-a0bf-7a71-9e1e-cf0a6442d3c5": ""};

const lineIdByName = {};
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: 30, total: 0};
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") {
        try { return JSON.parse(extend) || {}; } catch (e) { return {}; }
    }
    return extend;
}
function vodOf(w) {
    const remarks = [w.continuation || w.subtitle || "",
        w.score ? String(w.score) : "", w.release_year ? String(w.release_year) : ""]
        .filter(Boolean).join(" ");
    return {vod_id: String(w.id || ""), vod_name: w.title || "", vod_pic: picOf(w), vod_remarks: remarks};
}
// 无状态分页：不依赖模块内存游标缓存（壳可能每页重建 JS 上下文，
// 且旧实现第 N 页要串行走 N 次接口，真机叠加封面代理解密容易超时、
// 刷不出下一页）。接口支持大 limit，一次拉 90 条（3 页）再切片，
// 第 1~3 页都只需 1 次请求，更深页按 90 条一跳走游标。
const PAGE_SIZE = 30;
const CHUNK = 90;
async function paged(key, pg, fetchChunk) {
    const page = Math.max(1, parseInt(pg) || 1);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE;
    let cursor = "";
    let start = 0; // 当前分片在全量列表中的起始下标
    for (let hop = 0; hop < 50; hop++) {
        const res = await fetchChunk(cursor, CHUNK);
        const items = res.list || [];
        if (to <= start + items.length || !res.has_more || !res.next_cursor) {
            const slice = items.slice(Math.max(0, from - start), to - start);
            // 本页+下一页封面并行预取入缓存（不阻塞列表返回），
            // 刷下一页时封面已备好；失败由 proxy 同步拉取兜底。
            setTimeout(function(){prefetchCovers(coverUrlsOfList(
                items.slice(Math.max(0, from - start), to - start)));},600);
            const hasMore = start + items.length > to || !!res.has_more;
            return {
                list: slice, page: page,
                // pagecount/total 给足：部分壳按 page>=pagecount 或
                // total<=page*limit 判断末页，给 page+1 曾在真机刷不出下一页
                pagecount: hasMore ? 999 : page,
                limit: PAGE_SIZE,
                total: hasMore ? 999 * PAGE_SIZE : start + items.length
            };
        }
        cursor = res.next_cursor;
        start += items.length;
        if (!items.length) break;
    }
    return emptyPage(page);
}
async function worksPage(tid, pg, ext) {
    const query = {sort: ext.sort || "updated_desc"};
    const kind = KIND_BY_ID[tid];
    if (kind) query.kind = kind;
    const keys = ["area", "year", "tag", "serial_state"];
    for (let i = 0; i < keys.length; i++) if (ext[keys[i]]) query[keys[i]] = ext[keys[i]];
    return paged("works:" + tid + ":" + JSON.stringify(query), pg, async function (cursor, limit) {
        const q = Object.assign({limit: String(limit)}, query);
        if (cursor) q.cursor = cursor;
        const data = await tv("catalog.works", {}, q);
        return {list: (data.items || []).map(vodOf), has_more: !!data.has_more, next_cursor: data.next_cursor || ""};
    });
}
const logic = {
    setProxyUrl(fn) { proxyUrlFn = fn; },
    proxy(params) { return coverProxy(params); },
    async homeContent() {
        const filters = {};
        for (let i = 0; i < CLASSES.length; i++) {
            const c = CLASSES[i];
            const groups = [];
            if (SECTIONS[c.type_id] && SECTIONS[c.type_id].length > 1)
                groups.push({key: "section", name: "板块", value: SECTIONS[c.type_id]});
            filters[c.type_id] = groups.concat(SHARED_FILTERS);
        }
        return {class: CLASSES, filters: filters};
    },
    async homeVideoContent() {
        try {
            const res = await worksPage(CLASSES[0].type_id, "1", {});
            return {list: res.list || []};
        } catch (e) { return {list: [diagItem("主页", e)]}; }
    },
    async categoryContent(tid, pg, filter, extend) {
        tid = String(tid || CLASSES[0].type_id);
        const ext = parseExtend(extend);
        try {
            if (ext.section) {
                try {
                    return await paged("col:" + ext.section, pg, async function (cursor, limit) {
                        const q = {limit: String(limit)};
                        if (cursor) q.cursor = cursor;
                        const data = await tv("catalog.collection_items", {id: ext.section}, q);
                        return {
                            list: (data.items || []).filter(function (it) { return it.work; })
                                .map(function (it) { return vodOf(it.work); }),
                            has_more: !!data.has_more, next_cursor: data.next_cursor || ""
                        };
                    });
                } catch (e) { /* 板块失效则回退筛选列表 */ }
            }
            return await worksPage(tid, pg, ext);
        } catch (e) { return diagPage(pg, "分类", e); }
    },
    async detailContent(ids) {
        const id = String(Array.isArray(ids) ? ids[0] : ids);
        try {
            const work = await tv("catalog.work", {id: id});
            const episodes = [];
            let cursor = "";
            for (let i = 0; i < 20; i++) {
                const q = {limit: "100"};
                if (cursor) q.cursor = cursor;
                const data = await tv("catalog.episodes", {id: id}, q);
                const items = data.items || [];
                for (let j = 0; j < items.length; j++) episodes.push(items[j]);
                if (!data.has_more || !data.next_cursor) break;
                cursor = data.next_cursor;
            }
            const eps = episodes.filter(function (e) { return e && e.id; })
                .sort(function (a, b) {
                    return (a.sort_order || a.episode_number || 0) - (b.sort_order || b.episode_number || 0);
                });
            let lines = [{name: "线路2", id: ""}];
            if (eps.length) {
                try {
                    const data = await tvAuth("playback.lines", {}, {episode_id: eps[0].id});
                    // 线路可用性按站点前端同法判定（2026-12-29 实测）：catalog
                    // 是全部线路目录（含 VIP1，is_vip/requires_vip=true），items
                    // 是当前身份真正能播的线路；游客身份 items 只有线路2，
                    // 强行对 VIP1 调 playback.session 返回 503
                    // tv_facade_unavailable，前端点 VIP 也是直接跳 /vip 开通页、
                    // 不发播放请求。所以只放 items 里能播的线路（不再按 is_vip
                    // 一刀切过滤：服务端若给游客开放 VIP 试用、VIP 线路进了
                    // items，这里会自动带上并能播），不放播不了的死线路。
                    const seen = {};
                    const usable = [];
                    (data.items || []).forEach(function (l) {
                        if (!l || !l.id || seen[l.id]) return;
                        seen[l.id] = 1;
                        usable.push({name: l.name || "线路", id: l.id});
                    });
                    // catalog 里 requires_vip=false 但 items 未列的普通线路也可用
                    (data.catalog || []).forEach(function (l) {
                        if (!l || !l.id || seen[l.id] || l.requires_vip) return;
                        seen[l.id] = 1;
                        usable.push({name: l.name || "线路", id: l.id});
                    });
                    if (usable.length) lines = usable;
                } catch (e) {}
            }
            // 线路名重名时加后缀，避免 lineIdByName 覆盖、选错线路
            const nameSeen = {};
            lines.forEach(function (l) {
                if (nameSeen[l.name]) l.name = l.name + "(" + (++nameSeen[l.name]) + ")";
                else nameSeen[l.name] = 1;
            });
            for (let i = 0; i < lines.length; i++) if (lines[i].id) lineIdByName[lines[i].name] = lines[i].id;
            const epNames = eps.map(function (e, i) {
                const name = eps.length === 1 ? "正片"
                    : String(e.title || e.episode_number || (i + 1)).replace(/[$#]/g, " ");
                return name + "$" + e.id;
            });
            const people = work.people || [];
            return {list: [{
                vod_id: id, vod_name: work.title || "", vod_pic: picOf(work),
                type_name: (work.tags || []).join(","),
                vod_year: work.release_year ? String(work.release_year) : "",
                vod_area: work.area || "",
                vod_director: people.filter(function (p) { return p.credit_type === "director"; })
                    .map(function (p) { return p.name; }).join(","),
                vod_actor: people.filter(function (p) { return p.credit_type === "actor"; })
                    .map(function (p) { return p.name; }).join(","),
                vod_content: work.description || "",
                vod_remarks: work.continuation || work.subtitle || "",
                // 线路顺序/名称照站 playback.lines 原样, 不加备用线
                vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
                vod_play_url: lines.map(function () { return epNames.join("#"); }).join("$$$")
            }]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$aptv-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        if (!keyword) return emptyPage(1);
        // 切源 quickSearch 总预算5s(双域名竞速/旧壳串行封顶), 失败回空让面板打开
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        const deadline = Date.now() + 4800;
        try {
            return await paged("search:" + keyword, pg || "1", async function (cursor, limit) {
                const q = {q: keyword, limit: String(limit)};
                if (cursor) q.cursor = cursor;
                const data = await tv("search.works", {}, q, null, null, deadline);
                return {
                    list: (data.items || []).filter(function (w) { return w.is_playable !== false; }).map(vodOf),
                    has_more: !!data.has_more, next_cursor: data.next_cursor || ""
                };
            });
        } catch (e) { return isQuick ? emptyPage(pg) : diagPage(pg, "搜索", e); }
    },
    async playerContent(flag, id) {
        try {
            const payload = {episode_id: String(id), platform: "web", app_version: "1.0.0"};
            const lineId = lineIdByName[flag];
            if (lineId) { payload.preferred_line_id = lineId; payload.manual_line_selection = true; }
            const data = await tvAuth("playback.session", {}, {}, payload, Date.now() + 9500); // 播放总预算10s
            return {parse: 0, url: data.manifest_url || "",
                header: {"User-Agent": "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36"}};
        } catch (e) { return {parse: 0, jx: 0, url: "", msg: "苹果影视播放失败(10s内): " + errText(e) + "，请重试/换源"}; }
    }
};

export default dual(logic);
