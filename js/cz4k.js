// 厂长资源 (cz4k.com) CatVod JS 源
// 仅依赖 dual.js 既有的 {dual, http, httpFull}，不修改 dual.js。
import {dual, http, httpFull} from "../lib/dual.js";

const HOSTS = ["https://www.4kcz.com", "https://www.cz4k.com", "https://czzy.top"];
let goodHost = "", goodProfile = -1, lastDiag = "";
const cookieJar = {};
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PROFILES = [
    host => ({
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Referer": host + "/",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "same-origin"
    }),
    host => ({
        "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Referer": host + "/"
    }),
    host => ({
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Referer": host + "/"
    })
];

/* ---------------- 分类/筛选字典 ---------------- */
const CLASSES = [
    ["movie_bt", "全部"], ["zhanchangtuijian", "站长推荐"],
    ["dyy", "电影"], ["dianshiju", "电视剧"], ["dohua", "动画"],
    ["guochanju", "国产剧"], ["mj", "美剧"], ["hj", "韩剧"], ["rj", "日剧"],
    ["hwj", "海外剧（其他）"], ["huayudianying", "华语电影"],
    ["meiguodianying", "欧美电影"], ["ribendianying", "日本电影"],
    ["hanguodianying", "韩国电影"], ["yingguodianying", "英国电影"],
    ["faguodianying", "法国电影"], ["yindudianying", "印度电影"],
    ["eluosidianying", "俄罗斯电影"], ["jianadadianying", "加拿大电影"],
    ["huiyuanzhuanqu", "会员专区"]
];
const TAGS = [
    ["", "全部"], ["chuanji", "传记"], ["etet", "儿童"], ["maoxian", "冒险"],
    ["juqing", "剧情"], ["dozuo", "动作"], ["doman", "动漫"], ["dhh", "动画"],
    ["lishi", "历史"], ["guzhuang", "古装"], ["tongxing", "同性"],
    ["xiju", "喜剧"], ["qihuan", "奇幻"], ["jiating", "家庭"],
    ["kubu", "恐怖"], ["xuanyi", "悬疑"], ["qingse", "情色"],
    ["kingsong", "惊悚"], ["zhanzhen", "战争"], ["gw", "歌舞"],
    ["wuxia", "武侠"], ["zainan", "灾难"], ["aiqing", "爱情"],
    ["fanzui", "犯罪"], ["dp", "短片"], ["kh", "科幻"], ["jlpp", "纪录片"],
    ["xb", "西部"], ["yd", "运动"], ["yy", "音乐"]
];
function filters() {
    const tag = {
        key: "tag", name: "类型", init: "",
        value: TAGS.map(t => ({n: t[1], v: t[0]}))
    };
    const out = {};
    CLASSES.forEach(c => { out[c[0]] = [tag]; });
    return out;
}

/* ---------------- 工具 ---------------- */
function errText(e, maxLen) {
    const lim = maxLen || 240;
    const s = e && e.message ? String(e.message) : String(e || "未知错误");
    return s.length > lim ? s.slice(0, lim) : s;
}
function diagItem(stage, e) {
    const full = errText(e, 1000);
    lastDiag = stage + "失败\n" + full;
    let name = "⚠ 厂长加载失败·点开看";
    if (/403|468|WAF|验证/.test(full)) name = "⚠ 厂长WAF拦截·点开看";
    else if (/timeout|超时|timed/i.test(full)) name = "⚠ 厂长超时·网络慢";
    else if (/为空|无结果|无效/.test(full)) name = "⚠ 厂长无数据·点开看";
    return {
        vod_id: "cz4k-diag", vod_name: name,
        vod_pic: "", vod_remarks: "点开看完整诊断"
    };
}
function diagPage(stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 20, total: 1};
}
function stripTags(s) {
    return String(s || "").replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'")
        .replace(/\s+/g, " ").trim();
}
function attr(tag, name) {
    const m = String(tag || "").match(new RegExp(name + "\\s*=\\s*[\"']([^\"']*)[\"']", "i"));
    return m ? m[1] : "";
}
function absUrl(url, host) {
    const u = String(url || "").trim();
    if (!u || /^data:/i.test(u)) return "";
    if (u.indexOf("//") === 0) return "https:" + u;
    if (u.indexOf("/") === 0) return host + u;
    return u;
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") {
        try { return JSON.parse(extend) || {}; } catch (e) { return {}; }
    }
    return extend;
}
function pagePreview(html, code) {
    const raw = String(html || "");
    const titleM = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleM ? stripTags(titleM[1]).slice(0, 40) : "";
    const srcs = [];
    const sr = /<script[^>]+src=["']([^"']+)["']/gi;
    let sm;
    while ((sm = sr.exec(raw)) !== null && srcs.length < 3) srcs.push(sm[1]);
    const snip = raw.replace(/\s+/g, " ").slice(0, 220);
    return "[code=" + code + " len=" + raw.length +
        (title ? " title=" + title : "") +
        (srcs.length ? " js=" + srcs.join(",") : "") +
        "] " + snip;
}

/* ---------------- 编码与纯 JS AES（CBC / CTR / GCM） ---------------- */
const SBOX = new Array(256), INV_SBOX = new Array(256);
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
    return {w: w, Nr: Nr};
}
function xtime(a) { return ((a << 1) & 255) ^ (a & 0x80 ? 0x1b : 0); }
function gmul(a, b) {
    let r = 0;
    while (b) { if (b & 1) r ^= a; a = xtime(a); b >>= 1; }
    return r;
}
function aesEncryptBlock(block, rk) {
    const w = rk.w, Nr = rk.Nr;
    let s = block.slice();
    const addKey = round => { for (let i = 0; i < 16; i++) s[i] ^= w[round * 16 + i]; };
    const shift = () => {
        const t = s.slice();
        for (let r = 0; r < 4; r++)
            for (let c = 0; c < 4; c++)
                s[c * 4 + r] = t[((c + r) % 4) * 4 + r];
    };
    const mix = () => {
        for (let c = 0; c < 4; c++) {
            const a = s.slice(c * 4, c * 4 + 4);
            s[c*4]   = gmul(a[0],2) ^ gmul(a[1],3) ^ a[2] ^ a[3];
            s[c*4+1] = a[0] ^ gmul(a[1],2) ^ gmul(a[2],3) ^ a[3];
            s[c*4+2] = a[0] ^ a[1] ^ gmul(a[2],2) ^ gmul(a[3],3);
            s[c*4+3] = gmul(a[0],3) ^ a[1] ^ a[2] ^ gmul(a[3],2);
        }
    };
    addKey(0);
    for (let r = 1; r < Nr; r++) {
        s = s.map(v => SBOX[v]); shift(); mix(); addKey(r);
    }
    s = s.map(v => SBOX[v]); shift(); addKey(Nr);
    return s;
}
function aesDecryptBlock(block, rk) {
    const w = rk.w, Nr = rk.Nr;
    let s = block.slice();
    const addKey = round => { for (let i = 0; i < 16; i++) s[i] ^= w[round * 16 + i]; };
    const shift = () => {
        const t = s.slice();
        for (let r = 0; r < 4; r++)
            for (let c = 0; c < 4; c++)
                s[c * 4 + r] = t[((c + 4 - r) % 4) * 4 + r];
    };
    const mix = () => {
        for (let c = 0; c < 4; c++) {
            const a = s.slice(c * 4, c * 4 + 4);
            s[c*4]   = gmul(a[0],14) ^ gmul(a[1],11) ^ gmul(a[2],13) ^ gmul(a[3],9);
            s[c*4+1] = gmul(a[0],9) ^ gmul(a[1],14) ^ gmul(a[2],11) ^ gmul(a[3],13);
            s[c*4+2] = gmul(a[0],13) ^ gmul(a[1],9) ^ gmul(a[2],14) ^ gmul(a[3],11);
            s[c*4+3] = gmul(a[0],11) ^ gmul(a[1],13) ^ gmul(a[2],9) ^ gmul(a[3],14);
        }
    };
    addKey(Nr);
    for (let r = Nr - 1; r >= 1; r--) {
        shift(); s = s.map(v => INV_SBOX[v]); addKey(r); mix();
    }
    shift(); s = s.map(v => INV_SBOX[v]); addKey(0);
    return s;
}
function utf8Bytes(s) {
    const b = [];
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c < 128) b.push(c);
        else if (c < 2048) { b.push(192 | (c >> 6), 128 | (c & 63)); }
        else {
            if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
                const c2 = s.charCodeAt(++i);
                c = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
                b.push(240 | (c >> 18), 128 | ((c >> 12) & 63), 128 | ((c >> 6) & 63), 128 | (c & 63));
            } else b.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
        }
    }
    return b;
}
function utf8Decode(b) {
    let s = "";
    for (let i = 0; i < b.length;) {
        const c = b[i++];
        if (c < 128) s += String.fromCharCode(c);
        else if (c >= 240 && i + 2 < b.length) {
            const cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
            const v = cp - 0x10000;
            s += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
        } else if (c >= 224 && i + 1 < b.length) {
            s += String.fromCharCode(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
        } else if (i < b.length) {
            s += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
        }
    }
    return s;
}
function binStrToBytes(s) {
    const str = String(s || ""), out = new Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255;
    return out;
}
function bytesToBinStr(b) {
    let s = "";
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i] & 255);
    return s;
}
function hexToBytes(hex) {
    const clean = String(hex || "").replace(/[^0-9a-fA-F]/g, "");
    const out = [];
    for (let i = 0; i + 1 < clean.length; i += 2) out.push(parseInt(clean.substr(i, 2), 16));
    return out;
}
function bytesToHex(b) {
    let s = "";
    for (let i = 0; i < b.length; i++) s += (b[i] < 16 ? "0" : "") + (b[i] & 255).toString(16);
    return s;
}
function b64Decode(s) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const clean = String(s || "").replace(/[^A-Za-z0-9+/=]/g, "");
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
        const a = chars.indexOf(clean[i]), b = chars.indexOf(clean[i + 1]);
        const c = clean[i + 2] === "=" ? -1 : chars.indexOf(clean[i + 2]);
        const d = clean[i + 3] === "=" ? -1 : chars.indexOf(clean[i + 3]);
        if (a < 0 || b < 0) break;
        out.push((a << 2) | (b >> 4));
        if (c >= 0) out.push(((b & 15) << 4) | (c >> 2));
        if (d >= 0) out.push(((c & 3) << 6) | d);
    }
    return out;
}
function b64Encode(bytes) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i] & 255;
        const b = i + 1 < bytes.length ? (bytes[i + 1] & 255) : 0;
        const c = i + 2 < bytes.length ? (bytes[i + 2] & 255) : 0;
        out += chars[a >> 2] + chars[((a & 3) << 4) | (b >> 4)] +
            (i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : "=") +
            (i + 2 < bytes.length ? chars[c & 63] : "=");
    }
    return out;
}
function toBytes(input, encoding) {
    if (input == null) return [];
    if (input._bytes) return input._bytes.slice();
    if (Array.isArray(input)) return input.slice();
    if (typeof ArrayBuffer !== "undefined") {
        if (input instanceof ArrayBuffer) return Array.from(new Uint8Array(input));
        if (ArrayBuffer.isView(input)) return Array.from(new Uint8Array(input.buffer, input.byteOffset, input.byteLength));
    }
    if (typeof input === "string") {
        if (encoding === "utf8") return utf8Bytes(input);
        if (encoding === "hex") return hexToBytes(input);
        if (encoding === "base64") return b64Decode(input);
        return binStrToBytes(input);
    }
    return [];
}
function ghashMul(X, Y) {
    const Z = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
    const V = Y.slice();
    for (let i = 0; i < 128; i++) {
        if ((X[i >> 3] >> (7 - (i & 7))) & 1) {
            for (let j = 0; j < 16; j++) Z[j] ^= V[j];
        }
        const lsb = V[15] & 1;
        for (let j = 15; j > 0; j--) V[j] = (V[j] >> 1) | ((V[j - 1] & 1) << 7);
        V[0] >>= 1;
        if (lsb) V[0] ^= 0xe1;
    }
    return Z;
}
function inc32(ctr) {
    for (let i = 15; i >= 12; i--) {
        ctr[i] = (ctr[i] + 1) & 255;
        if (ctr[i] !== 0) break;
    }
}
function aesGcmDecryptBytes(cipher, keyBytes, ivBytes) {
    const rk = aesRoundKeys(keyBytes);
    let J0;
    if (ivBytes.length === 12) {
        J0 = ivBytes.concat([0, 0, 0, 1]);
    } else {
        const H = aesEncryptBlock([0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0], rk);
        const padded = ivBytes.slice();
        while (padded.length % 16 !== 0) padded.push(0);
        const bitLen = ivBytes.length * 8;
        const lenBlock = [0,0,0,0,0,0,0,0, 0,0,0,0,
            (bitLen >>> 24) & 255, (bitLen >>> 16) & 255, (bitLen >>> 8) & 255, bitLen & 255];
        const all = padded.concat(lenBlock);
        J0 = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
        for (let i = 0; i < all.length; i += 16) {
            for (let j = 0; j < 16; j++) J0[j] ^= all[i + j];
            J0 = ghashMul(J0, H);
        }
    }
    const ctr = J0.slice();
    const out = new Array(cipher.length);
    for (let i = 0; i < cipher.length; i += 16) {
        inc32(ctr);
        const ks = aesEncryptBlock(ctr, rk);
        const n = Math.min(16, cipher.length - i);
        for (let j = 0; j < n; j++) out[i + j] = cipher[i + j] ^ ks[j];
    }
    return out;
}
function aesCtrDecryptBytes(cipher, keyBytes, ivBytes) {
    const rk = aesRoundKeys(keyBytes);
    const ctr = ivBytes.slice();
    while (ctr.length < 16) ctr.push(0);
    ctr.length = 16;
    const out = new Array(cipher.length);
    for (let i = 0; i < cipher.length; i += 16) {
        const ks = aesEncryptBlock(ctr, rk);
        const n = Math.min(16, cipher.length - i);
        for (let j = 0; j < n; j++) out[i + j] = cipher[i + j] ^ ks[j];
        inc32(ctr);
    }
    return out;
}
function aesCbcDecryptBytes(cipher, keyBytes, ivBytes) {
    const rk = aesRoundKeys(keyBytes);
    let prev = ivBytes.slice();
    while (prev.length < 16) prev.push(0);
    prev = prev.slice(0, 16);
    const out = [];
    for (let i = 0; i + 16 <= cipher.length; i += 16) {
        const block = cipher.slice(i, i + 16);
        const dec = aesDecryptBlock(block, rk);
        for (let j = 0; j < 16; j++) out.push(dec[j] ^ prev[j]);
        prev = block;
    }
    const pad = out.length ? out[out.length - 1] : 0;
    if (pad >= 1 && pad <= 16 && out.length >= pad) {
        let validPad = true;
        for (let k = 1; k <= pad; k++) {
            if (out[out.length - k] !== pad) { validPad = false; break; }
        }
        if (validPad) out.length -= pad;
    }
    return out;
}
function aesCbcDecryptB64(b64, keyStr, ivStr) {
    const cipher = b64Decode(b64);
    const keyBytes = Array.isArray(keyStr) ? keyStr.slice() : utf8Bytes(String(keyStr || ""));
    const ivBytes = Array.isArray(ivStr) ? ivStr.slice() : utf8Bytes(String(ivStr || ""));
    return utf8Decode(aesCbcDecryptBytes(cipher, keyBytes, ivBytes));
}
function cryptoShim() {
    return {
        enc: {
            Utf8: {parse: s => utf8Bytes(String(s)), stringify: b => utf8Decode(toBytes(b))},
            Base64: {parse: s => b64Decode(String(s)), stringify: b => b64Encode(toBytes(b))},
            Hex: {parse: s => hexToBytes(String(s)), stringify: b => bytesToHex(toBytes(b))}
        },
        mode: {CBC: {}, CTR: {}, GCM: {}},
        pad: {Pkcs7: {}},
        AES: {
            decrypt: function (cipher, key, opts) {
                const rawCipher = (cipher && typeof cipher === "object" && cipher.ciphertext)
                    ? cipher.ciphertext : cipher;
                const iv = opts && opts.iv ? opts.iv : "";
                const text = aesCbcDecryptB64(String(rawCipher), key, iv);
                return {toString: () => text};
            }
        }
    };
}
function makeForgeBuffer(bytes) {
    const b = Array.isArray(bytes) ? bytes.slice() : toBytes(bytes);
    let readPos = 0;
    return {
        _bytes: b,
        get data() { return bytesToBinStr(this._bytes); },
        set data(v) { this._bytes = binStrToBytes(v); readPos = 0; },
        length: function () { return Math.max(0, this._bytes.length - readPos); },
        getBytes: function (count) {
            if (count == null) {
                const s = bytesToBinStr(this._bytes.slice(readPos));
                readPos = this._bytes.length;
                return s;
            }
            const end = Math.min(this._bytes.length, readPos + count);
            const s = bytesToBinStr(this._bytes.slice(readPos, end));
            readPos = end;
            return s;
        },
        putBytes: function (s) {
            const add = toBytes(s);
            for (let i = 0; i < add.length; i++) this._bytes.push(add[i]);
            return this;
        },
        toHex: function () { return bytesToHex(this._bytes.slice(readPos)); },
        toUtf8: function () { return utf8Decode(this._bytes.slice(readPos)); },
        toString: function () { return utf8Decode(this._bytes.slice(readPos)); }
    };
}
function forgeShim() {
    return {
        util: {
            createBuffer: (data, enc) => makeForgeBuffer(toBytes(data, enc || "raw")),
            decode64: s => bytesToBinStr(b64Decode(s)),
            encode64: s => b64Encode(toBytes(s)),
            hexToBytes: s => bytesToBinStr(hexToBytes(s)),
            bytesToHex: s => bytesToHex(toBytes(s)),
            decodeUtf8: s => utf8Decode(toBytes(s)),
            encodeUtf8: s => bytesToBinStr(utf8Bytes(String(s || "")))
        },
        cipher: {
            createDecipher: function (algo, key) {
                const mode = String(algo || "AES-GCM").toUpperCase();
                const keyBytes = toBytes(key);
                let ivBytes = [];
                let cipherBytes = [];
                const inst = {
                    output: makeForgeBuffer([]),
                    start: function (opts) {
                        ivBytes = opts && opts.iv ? toBytes(opts.iv) : [];
                        cipherBytes = [];
                    },
                    update: function (buf) {
                        const add = toBytes(buf);
                        for (let i = 0; i < add.length; i++) cipherBytes.push(add[i]);
                    },
                    finish: function () {
                        let plain;
                        if (mode.indexOf("GCM") >= 0) plain = aesGcmDecryptBytes(cipherBytes, keyBytes, ivBytes);
                        else if (mode.indexOf("CTR") >= 0) plain = aesCtrDecryptBytes(cipherBytes, keyBytes, ivBytes);
                        else plain = aesCbcDecryptBytes(cipherBytes, keyBytes, ivBytes);
                        inst.output = makeForgeBuffer(plain);
                        return true;
                    }
                };
                return inst;
            }
        }
    };
}

/* ---------------- Cookie、重定向与前端动态加密页解包 ---------------- */
function saveCookies(host, hdrs) {
    if (!hdrs || typeof hdrs !== "object") return;
    let raw = null;
    const keys = Object.keys(hdrs);
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === "set-cookie") { raw = hdrs[keys[i]]; break; }
    }
    if (!raw) return;
    const arr = Array.isArray(raw) ? raw : String(raw).split(/,\s*(?=[^;,\s]+=)/);
    if (!cookieJar[host]) cookieJar[host] = {};
    for (let i = 0; i < arr.length; i++) {
        const kv = String(arr[i]).split(";")[0].trim();
        const eq = kv.indexOf("=");
        if (eq > 0) cookieJar[host][kv.slice(0, eq).trim()] = kv.slice(eq + 1).trim();
    }
}
function setCookieStr(host, cookieLine) {
    if (!cookieJar[host]) cookieJar[host] = {};
    const kv = String(cookieLine || "").split(";")[0].trim();
    const eq = kv.indexOf("=");
    if (eq > 0) {
        cookieJar[host][kv.slice(0, eq).trim()] = kv.slice(eq + 1).trim();
        return true;
    }
    return false;
}
function buildCookie(host, extra) {
    const merged = Object.assign({esc_search_captcha: "1"}, cookieJar[host] || {});
    if (extra) {
        String(extra).split(";").forEach(pair => {
            const p = pair.trim();
            const eq = p.indexOf("=");
            if (eq > 0) merged[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
        });
    }
    return Object.keys(merged).map(k => k + "=" + merged[k]).join("; ");
}
function getHeader(hdrs, name) {
    if (!hdrs || typeof hdrs !== "object") return "";
    const low = name.toLowerCase();
    const keys = Object.keys(hdrs);
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === low) {
            const v = hdrs[keys[i]];
            return Array.isArray(v) ? String(v[0] || "") : String(v || "");
        }
    }
    return "";
}
function resolveTargetUrl(target, host, curUrl) {
    const t = String(target || "").trim();
    if (!t || t === curUrl) return "";
    if (/^https?:\/\//i.test(t)) return t;
    if (t.indexOf("//") === 0) return "https:" + t;
    if (t.indexOf("/") === 0) return host + t;
    if (t.indexOf("?") === 0) return curUrl.split("?")[0] + t;
    return host + "/" + t;
}
function extractRedirect(html, host, curUrl) {
    if (!html || html.length > 5000) return "";
    const m = html.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i)
        || html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+url=([^"'\s>]+)/i);
    return m ? resolveTargetUrl(m[1], host, curUrl) : "";
}

// 解包 4kcz.com 等站点的前端动态加密（forge AES-GCM / crypto.subtle / document.write / JS cookie）
async function tryUnwrapHtml(html, host, curUrl) {
    if (!html || /\/movie\/[^"']+?\.html/i.test(html) || /\/v_play\/[^"']+?\.html/i.test(html)) {
        return {html: html};
    }
    const scripts = [];
    const sRe = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
    let sm;
    while ((sm = sRe.exec(html)) !== null) {
        const tagAttrs = sm[1] || "";
        if (/\bsrc\s*=/i.test(tagAttrs)) continue;
        const type = attr(tagAttrs, "type");
        if (type && !/javascript|ecmascript/i.test(type)) continue;
        const body = sm[2].replace(/^\s*<!--/, "").replace(/-->\s*$/, "").trim();
        if (body) scripts.push(body);
    }
    if (!scripts.length) return {html: html};

    let written = "";
    let redirect = "";
    let cookieUpdated = false;
    let needReload = false;
    const pendingPromises = [];
    const loadHandlers = [];
    let timerCount = 0;

    function makeElem(tagHtml) {
        const inner = String(tagHtml || "").replace(/^<[^>]+>/, "").replace(/<\/[^>]+>$/, "");
        return {
            innerHTML: inner,
            innerText: stripTags(inner),
            textContent: stripTags(inner),
            value: attr(tagHtml, "value"),
            content: attr(tagHtml, "content"),
            getAttribute: name => attr(tagHtml, name),
            setAttribute: () => {},
            appendChild: () => {},
            remove: () => {},
            style: {}
        };
    }
    function findById(id) {
        const esc = String(id || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const m = html.match(new RegExp("<([a-z0-9]+)[^>]+id=[\"']" + esc + "[\"'][^>]*>[\\s\\S]*?<\\/\\1>", "i"))
            || html.match(new RegExp("<[a-z0-9]+[^>]+id=[\"']" + esc + "[\"'][^>]*>", "i"));
        return m ? makeElem(m[0]) : null;
    }

    const locObj = {
        _href: curUrl,
        get href() { return this._href; },
        set href(v) {
            const u = resolveTargetUrl(v, host, curUrl);
            if (u) redirect = u;
        },
        pathname: curUrl.replace(/^https?:\/\/[^/]+/, "").split("?")[0] || "/",
        search: curUrl.indexOf("?") >= 0 ? curUrl.slice(curUrl.indexOf("?")) : "",
        origin: host,
        hostname: host.replace(/^https?:\/\//, ""),
        host: host.replace(/^https?:\/\//, ""),
        protocol: "https:",
        replace: v => { const u = resolveTargetUrl(v, host, curUrl); if (u) redirect = u; },
        assign: v => { const u = resolveTargetUrl(v, host, curUrl); if (u) redirect = u; },
        reload: () => { needReload = true; }
    };

    const docHead = {innerHTML: "", appendChild: () => {}};
    const docBody = {
        _html: "",
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = String(v || ""); if (this._html.length > written.length) written = this._html; },
        appendChild: () => {}
    };
    const docEl = {
        _html: "",
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = String(v || ""); if (this._html.length > written.length) written = this._html; },
        get outerHTML() { return this._html; },
        set outerHTML(v) { this._html = String(v || ""); if (this._html.length > written.length) written = this._html; }
    };

    const docObj = {
        head: docHead,
        body: docBody,
        documentElement: docEl,
        readyState: "complete",
        location: locObj,
        get cookie() { return buildCookie(host); },
        set cookie(v) { if (setCookieStr(host, v)) cookieUpdated = true; },
        open: () => { written = ""; },
        write: s => { written += String(s == null ? "" : s); },
        writeln: s => { written += String(s == null ? "" : s) + "\n"; },
        close: () => {},
        getElementById: findById,
        querySelector: sel => {
            const s = String(sel || "").trim();
            if (s.charAt(0) === "#") return findById(s.slice(1));
            return null;
        },
        querySelectorAll: () => [],
        getElementsByTagName: () => [],
        createElement: () => makeElem(""),
        addEventListener: (ev, fn) => { if (typeof fn === "function") loadHandlers.push(fn); }
    };

    const forge = forgeShim();
    const CryptoJS = cryptoShim();
    const subtle = {
        importKey: (fmt, keyData) => {
            const p = Promise.resolve({_bytes: toBytes(keyData)});
            pendingPromises.push(p);
            return p;
        },
        decrypt: (algo, keyObj, data) => {
            const p = Promise.resolve().then(() => {
                const name = String((typeof algo === "string" ? algo : algo.name) || "AES-GCM").toUpperCase();
                const kb = toBytes(keyObj);
                const iv = algo && algo.iv ? toBytes(algo.iv) : [];
                let cb = toBytes(data);
                let out;
                if (name.indexOf("GCM") >= 0) {
                    const tagBytes = ((algo && algo.tagLength) ? algo.tagLength : 128) / 8;
                    if (cb.length > tagBytes) cb = cb.slice(0, cb.length - tagBytes);
                    out = aesGcmDecryptBytes(cb, kb, iv);
                } else if (name.indexOf("CTR") >= 0) {
                    out = aesCtrDecryptBytes(cb, kb, iv);
                } else {
                    out = aesCbcDecryptBytes(cb, kb, iv);
                }
                return new Uint8Array(out).buffer;
            });
            pendingPromises.push(p);
            return p;
        }
    };
    const fakeCrypto = {subtle: subtle};
    const fakeDOMParser = function () {};
    fakeDOMParser.prototype.parseFromString = function (str) {
        const s = String(str == null ? "" : str);
        const hm = s.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
        const bm = s.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
        return {
            head: {innerHTML: hm ? hm[1] : ""},
            body: {innerHTML: bm ? bm[1] : s},
            documentElement: {innerHTML: s, outerHTML: s}
        };
    };
    const fakeTextDecoder = function () {};
    fakeTextDecoder.prototype.decode = function (buf) { return utf8Decode(toBytes(buf)); };
    const fakeTextEncoder = function () {};
    fakeTextEncoder.prototype.encode = function (s) { return new Uint8Array(utf8Bytes(String(s || ""))); };

    const atobFn = s => bytesToBinStr(b64Decode(s));
    const btoaFn = s => b64Encode(toBytes(s));
    const setTimeoutFn = fn => {
        if (typeof fn === "function" && timerCount < 10) {
            timerCount++;
            try {
                const r = fn();
                if (r && typeof r.then === "function") pendingPromises.push(r);
            } catch (e) {}
        }
        return timerCount;
    };
    const noop = () => {};

    const winObj = {
        document: docObj,
        location: locObj,
        navigator: {userAgent: UA, language: "zh-CN", languages: ["zh-CN", "zh"]},
        forge: forge,
        CryptoJS: CryptoJS,
        crypto: fakeCrypto,
        DOMParser: fakeDOMParser,
        TextDecoder: fakeTextDecoder,
        TextEncoder: fakeTextEncoder,
        atob: atobFn,
        btoa: btoaFn,
        setTimeout: setTimeoutFn,
        setInterval: noop,
        clearTimeout: noop,
        clearInterval: noop,
        console: {log: noop, warn: noop, error: noop, info: noop},
        addEventListener: (ev, fn) => { if (typeof fn === "function") loadHandlers.push(fn); }
    };
    winObj.window = winObj;
    winObj.self = winObj;
    winObj.top = winObj;
    winObj.parent = winObj;

    const runCode = code => {
        const runner = new Function(
            "window", "self", "top", "parent", "document", "location", "navigator",
            "forge", "CryptoJS", "crypto", "DOMParser", "TextDecoder", "TextEncoder",
            "atob", "btoa", "setTimeout", "setInterval", "clearTimeout", "clearInterval", "console",
            code + "\n;return typeof location === 'string' ? location : '';"
        );
        const locRet = runner(
            winObj, winObj, winObj, winObj, docObj, locObj, winObj.navigator,
            forge, CryptoJS, fakeCrypto, fakeDOMParser, fakeTextDecoder, fakeTextEncoder,
            atobFn, btoaFn, setTimeoutFn, noop, noop, noop, winObj.console
        );
        if (locRet) {
            const u = resolveTargetUrl(locRet, host, curUrl);
            if (u) redirect = u;
        }
        if (typeof winObj.location === "string") {
            const u = resolveTargetUrl(winObj.location, host, curUrl);
            if (u) redirect = u;
        }
    };

    try {
        runCode(scripts.join(";\n"));
    } catch (e) {
        // 合并执行失败时逐段容错执行
        for (let i = 0; i < scripts.length; i++) {
            try { runCode(scripts[i]); } catch (e2) {}
        }
    }

    if (typeof winObj.onload === "function") {
        try { winObj.onload(); } catch (e) {}
    }
    for (let i = 0; i < loadHandlers.length; i++) {
        try { loadHandlers[i](); } catch (e) {}
    }
    // 等待 crypto.subtle 等异步 Promise 链收尾
    for (let round = 0; round < 3 && pendingPromises.length; round++) {
        const batch = pendingPromises.splice(0, pendingPromises.length);
        try { await Promise.all(batch.map(p => Promise.resolve(p).catch(() => {}))); } catch (e) {}
        await Promise.resolve();
    }

    if (written && written.length > 100) return {html: written};
    if (redirect) return {redirect: redirect};
    if (cookieUpdated || needReload) return {reload: true};
    return {html: html};
}

const WAF_RE = /safeline|slg-title|人机验证|正在进行人机识别|访问已被拦截|Just a moment|cf-browser-verification|Attention Required/i;

// 带域名/画像兜底、Cookie 持久化、跳转跟踪与动态加密页解包的页面拉取
async function fetchPage(path, validator) {
    const hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS;
    const order = goodProfile >= 0
        ? [goodProfile].concat(PROFILES.map((_, i) => i).filter(i => i !== goodProfile))
        : PROFILES.map((_, i) => i);
    const errs = [];

    for (let hi = 0; hi < hosts.length; hi++) {
        const host = hosts[hi];
        const shortHost = host.replace("https://", "");
        let lastHostErr = "";
        for (let oi = 0; oi < order.length; oi++) {
            const pi = order[oi];
            try {
                let url = host + path;
                let res = null;
                let html = "";
                for (let hop = 0; hop < 4; hop++) {
                    const hdrs = Object.assign({}, PROFILES[pi](host));
                    hdrs["Cookie"] = buildCookie(host, hdrs["Cookie"]);
                    res = await httpFull(url, {headers: hdrs});
                    saveCookies(host, res.headers);

                    if (res.code >= 300 && res.code < 400) {
                        const loc = getHeader(res.headers, "location");
                        if (loc) {
                            url = absUrl(loc, host) || url;
                            continue;
                        }
                    }
                    html = res.content || "";
                    const nextUrl = extractRedirect(html, host, url);
                    if (nextUrl) {
                        url = nextUrl;
                        continue;
                    }
                    // 对 200 非直接目标页尝试前端动态解密/JS Cookie 解包
                    if (res.code < 400 && html.length >= 50 && !WAF_RE.test(html) && (!validator || !validator(html))) {
                        const unwrapped = await tryUnwrapHtml(html, host, url);
                        if (unwrapped.redirect) {
                            url = unwrapped.redirect;
                            continue;
                        }
                        if (unwrapped.reload) {
                            continue;
                        }
                        if (unwrapped.html && unwrapped.html !== html) {
                            html = unwrapped.html;
                            const nextUrl2 = extractRedirect(html, host, url);
                            if (nextUrl2) { url = nextUrl2; continue; }
                        }
                    }
                    break;
                }

                const code = res ? res.code : 0;
                if (code >= 400) {
                    const wafTag = WAF_RE.test(html) ? " WAF拦截" : "";
                    throw new Error("HTTP " + code + wafTag + " " + pagePreview(html, code));
                }
                if (!html || html.length < 50) throw new Error("响应为空(code=" + code + ")");
                if (WAF_RE.test(html)) throw new Error("WAF拦截 " + pagePreview(html, code));
                if (validator && !validator(html)) {
                    throw new Error("页面无效 " + pagePreview(html, code));
                }

                goodHost = host;
                goodProfile = pi;
                return {host: host, html: html};
            } catch (e) {
                const em = errText(e, 320);
                if (host === goodHost && pi === goodProfile) {
                    goodHost = "";
                    goodProfile = -1;
                }
                lastHostErr = shortHost + ": " + em;
                // 仅在 403/WAF/空响应时换请求头画像；动态页无效或网络超时直接切下一个域名
                if (!/403|405|468|503|WAF|为空/i.test(em)) break;
            }
        }
        if (lastHostErr) errs.push(lastHostErr);
    }
    throw new Error(errs.join("\n---\n"));
}

/* ---------------- 列表解析 ---------------- */
function parseList(html, host) {
    const list = [];
    const seen = {};
    const liRe = /<li(?:\s[^>]*)?>(?:(?!<li\b)[\s\S])*?<\/li>/gi;
    let m;
    while ((m = liRe.exec(html)) !== null) {
        const li = m[0];
        const a = li.match(/<a[^>]+href=["']([^"']*\/movie\/[^"']+?\.html)["'][^>]*>/i);
        if (!a) continue;
        const id = a[1].replace(/.*?\/movie\//, "").replace(/\.html.*$/, "");
        if (!id || seen[id]) continue;

        const img = li.match(/<img[^>]*>/i);
        let name = img ? attr(img[0], "alt") : "";
        if (!name) {
            const h = li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i) ||
                      li.match(/class=["'][^"']*dytit[^"']*["'][^>]*>([\s\S]*?)<\/(?:h\d|div|p|a)>/i);
            name = h ? stripTags(h[1]) : "";
        }
        if (!name) continue;
        seen[id] = 1;

        let pic = "";
        if (img) {
            const candidates = [
                attr(img[0], "data-original"),
                attr(img[0], "data-src"),
                attr(img[0], "data-lazy-src"),
                attr(img[0], "src")
            ];
            for (let i = 0; i < candidates.length; i++) {
                pic = absUrl(candidates[i], host);
                if (pic) break;
            }
        }

        const jidi = li.match(/<div[^>]+class=["'][^"']*jidi[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
                     li.match(/class=["'][^"']*jidi[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|span)>/i);
        const hd = li.match(/<div[^>]+class=["'][^"']*hdinfo[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
                   li.match(/class=["'][^"']*hdinfo[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|span)>/i);
        list.push({
            vod_id: id,
            vod_name: stripTags(name),
            vod_pic: pic,
            vod_remarks: stripTags(jidi ? jidi[1] : (hd ? hd[1] : ""))
        });
    }
    return list;
}
function hasNext(html, pg) {
    if (/class=["'][^"']*pagenavi[^"']*["'][\s\S]*?(?:下一页|next)/i.test(html)) return true;
    return new RegExp("/page/" + (pg + 1) + "(?:[\"'/]|$)").test(html);
}
function pageResult(list, pg, more) {
    return {
        list: list, page: pg, pagecount: more ? 999 : pg,
        limit: Math.max(list.length, 1),
        total: more ? 999 * 20 : (pg - 1) * 20 + list.length
    };
}

/* ---------------- 业务 ---------------- */
const hasMovies = html => /\/movie\/[^"']+?\.html/i.test(html);

const logic = {
    async homeContent() {
        return {
            class: CLASSES.map(c => ({type_id: c[0], type_name: c[1]})),
            filters: filters()
        };
    },
    async homeVideoContent() {
        const paths = ["/movie_bt", "/"];
        let lastErr = null;
        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i], hasMovies);
                const list = parseList(r.html, r.host);
                if (list.length) return {list: list};
            } catch (e) { lastErr = e; }
        }
        return {list: [diagItem("首页", lastErr || new Error("首页无数据"))]};
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const tag = ext.tag || "";

        let mainPath = "/movie_bt";
        if (tag) mainPath += "/movie_bt_tags/" + encodeURIComponent(tag);
        if (tid && tid !== "movie_bt")
            mainPath += "/movie_bt_series/" + encodeURIComponent(tid);
        if (page > 1) mainPath += "/page/" + page;

        const paths = [mainPath];
        if (tid && tid !== "movie_bt" && !tag) {
            paths.push("/" + encodeURIComponent(tid) + (page > 1 ? "/page/" + page : ""));
        }

        let lastErr = null;
        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i], hasMovies);
                const list = parseList(r.html, r.host);
                if (list.length) return pageResult(list, page, hasNext(r.html, page));
                lastErr = new Error("列表为空 " + pagePreview(r.html, 200));
            } catch (e) { lastErr = e; }
        }
        return diagPage("分类", lastErr);
    },
    async detailContent(ids) {
        const id = String((Array.isArray(ids) ? ids[0] : ids) || "");
        if (id === "cz4k-diag") {
            return {
                list: [{
                    vod_id: id, vod_name: "⚠ 厂长资源诊断",
                    vod_pic: "", vod_remarks: "请查看下方完整详情",
                    vod_content: lastDiag || "暂无错误详情，重新进分类再点开本条。",
                    vod_play_from: "诊断", vod_play_url: "无播放$cz4k-diag"
                }]
            };
        }
        try {
            const r = await fetchPage(
                "/movie/" + encodeURIComponent(id) + ".html",
                html => /\/v_play\/|moviedteail|<h1/i.test(html)
            );
            const html = r.html;
            const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
            const dyimg = html.match(/class=["'][^"']*dyimg[^"']*["'][\s\S]*?<img[^>]*>/i);
            let pic = "";
            if (dyimg) {
                pic = absUrl(attr(dyimg[0], "data-original") || attr(dyimg[0], "data-src") || attr(dyimg[0], "src"), r.host);
            }
            const vod = {
                vod_id: id, vod_name: h1 ? stripTags(h1[1]) : id,
                vod_pic: pic, vod_remarks: "", vod_content: ""
            };
            const ctx = html.match(/class=["'][^"']*yp_context[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
            if (ctx) vod.vod_content = stripTags(ctx[1]);

            const infoBlock = html.match(/class=["'][^"']*moviedteail_list[^"']*["'][\s\S]*?<\/ul>/i);
            if (infoBlock) {
                const infoRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
                let m;
                while ((m = infoRe.exec(infoBlock[0])) !== null) {
                    const t = stripTags(m[1]);
                    const kv = t.match(/^([^：:]{2,6})[：:]\s*(.*)$/);
                    if (!kv) continue;
                    if (/地区/.test(kv[1])) vod.vod_area = kv[2];
                    else if (/年份/.test(kv[1])) vod.vod_year = kv[2];
                    else if (/导演/.test(kv[1])) vod.vod_director = kv[2];
                    else if (/主演/.test(kv[1])) vod.vod_actor = kv[2];
                    else if (/语言/.test(kv[1])) vod.vod_lang = kv[2];
                    else if (/类型/.test(kv[1])) vod.type_name = kv[2];
                    else if (/豆瓣/.test(kv[1])) vod.vod_remarks = kv[2];
                    else if (/剧情|简介/.test(kv[1]) && !vod.vod_content) vod.vod_content = kv[2];
                }
            }

            const tabNames = [];
            const boxRe = /class=["'][^"']*mi_paly_box[^"']*["'][\s\S]*?(?=class=["'][^"']*paly_list_btn)/gi;
            let bm;
            while ((bm = boxRe.exec(html)) !== null) {
                const spanRe = /<span[^>]*>([\s\S]*?)<\/span>/gi;
                let sm;
                while ((sm = spanRe.exec(bm[0])) !== null) {
                    const n = stripTags(sm[1]);
                    if (n) tabNames.push(n);
                }
            }

            const groups = [];
            const groupRe = /class=["'][^"']*paly_list_btn[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
            let gm;
            while ((gm = groupRe.exec(html)) !== null) {
                const eps = [];
                const aRe = /<a[^>]+href=["']([^"']*\/v_play\/[^"']+?\.html)["'][^>]*>([\s\S]*?)<\/a>/gi;
                let am;
                while ((am = aRe.exec(gm[1])) !== null) {
                    const epId = am[1].replace(/.*?\/v_play\//, "").replace(/\.html.*$/, "");
                    const epName = stripTags(am[2]) || ("第" + (eps.length + 1) + "集");
                    eps.push(epName.replace(/[$#]/g, " ") + "$" + epId);
                }
                if (eps.length) groups.push(eps);
            }

            if (!groups.length) {
                const fallbackEps = [];
                const seenEp = {};
                const aRe = /<a[^>]+href=["']([^"']*\/v_play\/[^"']+?\.html)["'][^>]*>([\s\S]*?)<\/a>/gi;
                let am;
                while ((am = aRe.exec(html)) !== null) {
                    const epId = am[1].replace(/.*?\/v_play\//, "").replace(/\.html.*$/, "");
                    if (!epId || seenEp[epId]) continue;
                    seenEp[epId] = 1;
                    const epName = stripTags(am[2]) || ("第" + (fallbackEps.length + 1) + "集");
                    fallbackEps.push(epName.replace(/[$#]/g, " ") + "$" + epId);
                }
                if (fallbackEps.length) groups.push(fallbackEps);
            }

            if (!groups.length) throw new Error("详情无播放列表（可能需登录/会员）");
            vod.vod_play_from = groups.map((g, i) =>
                (tabNames[i] || ("线路" + (i + 1))).replace(/[$#]/g, " ")).join("$$$");
            vod.vod_play_url = groups.map(g => g.join("#")).join("$$$");
            return {list: [vod]};
        } catch (e) {
            const d = diagItem("详情", e);
            return {
                list: [{
                    vod_id: id, vod_name: d.vod_name,
                    vod_pic: "", vod_remarks: d.vod_remarks, vod_content: lastDiag,
                    vod_play_from: "诊断", vod_play_url: "失败$cz4k-diag"
                }]
            };
        }
    },
    async searchContent(wd, quick, pg) {
        const page = Math.max(1, parseInt(pg) || 1);
        const kw = encodeURIComponent(String(wd || "").trim());
        const paths = [
            (page > 1 ? "/page/" + page : "/") + "?s=" + kw,
            "/xssearch?q=" + kw + (page > 1 ? "&page=" + page : ""),
            "/nimasile/?q=" + kw + (page > 1 ? "&page=" + page : "")
        ];
        let lastErr = null;
        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i]);
                const list = parseList(r.html, r.host);
                if (list.length) return pageResult(list, page, hasNext(r.html, page));
                lastErr = new Error("搜索无结果");
            } catch (e) { lastErr = e; }
        }
        if (page > 1) return {list: [], page: page, pagecount: page, limit: 20, total: 0};
        return diagPage("搜索", lastErr);
    },
    async playerContent(flag, id) {
        const epId = String(id || "");
        if (/^https?:\/\//.test(epId) && /\.(m3u8|mp4)(\?|$)/i.test(epId))
            return {parse: 0, url: epId, header: {"User-Agent": UA}};

        const r = await fetchPage("/v_play/" + encodeURIComponent(epId) + ".html");
        const html = r.html;
        const playPage = r.host + "/v_play/" + encodeURIComponent(epId) + ".html";

        // 1. 遍历所有 iframe
        const iframeRe = /<iframe[^>]+src=["']([^"']+)["']/gi;
        let ifm;
        while ((ifm = iframeRe.exec(html)) !== null) {
            const src = absUrl(ifm[1], r.host);
            if (!src || /^about:/i.test(src)) continue;
            try {
                const ih = await http(src, {
                    headers: {"User-Agent": UA, "Referer": playPage, "Cookie": buildCookie(r.host)}
                });
                const um = ih.match(/var\s+url\s*=\s*['"]([^'"]+)['"]/);
                if (um) {
                    if (/^https?:\/\//i.test(um[1])) {
                        return {parse: 0, url: um[1], header: {"User-Agent": UA, "Referer": src}};
                    }
                    if (/^[0-9a-fA-F]{16,}$/.test(um[1])) {
                        const code = um[1].split("").reverse().join("");
                        let temp = "";
                        for (let i = 0; i + 1 < code.length; i += 2)
                            temp += String.fromCharCode(parseInt(code.substr(i, 2), 16));
                        const mid = Math.floor((temp.length - 7) / 2);
                        const url = temp.substring(0, mid) + temp.substring(mid + 7);
                        if (/^https?:\/\//i.test(url))
                            return {parse: 0, url: url, header: {"User-Agent": UA, "Referer": src}};
                    }
                }
                const pm = ih.match(/var\s+player\s*=\s*["']([^"']+)["']/);
                const rm = ih.match(/var\s+rand\s*=\s*["']([^"']+)["']/);
                if (pm && rm) {
                    const content = JSON.parse(aesCbcDecryptB64(pm[1], "VFBTzdujpR9FWBhe", rm[1]));
                    if (content && content.url)
                        return {parse: 0, url: content.url, header: {"User-Agent": UA, "Referer": src}};
                }
                const direct = ih.match(/url\s*[:=]\s*['"](https?:[^'"]+\.(?:m3u8|mp4)[^'"]*)['"]/i);
                if (direct) return {parse: 0, url: direct[1], header: {"User-Agent": UA, "Referer": src}};
            } catch (e) {}
        }

        // 2. wp_nonce 混淆脚本
        const script = html.match(/<script[^>]*>([\s\S]*?window\.wp_nonce[\s\S]*?)<\/script>/i);
        if (script) {
            try {
                let captured = "";
                const fakeWin = {};
                const shim = cryptoShim();
                const safeCode = script[1].replace(/\beval\s*\(/g, "__captureEval(");
                const runner = new Function("window", "self", "md5", "CryptoJS", "__captureEval", safeCode);
                runner(fakeWin, fakeWin, shim, shim, s => { captured = String(s); return captured; });
                const um = captured.match(/["']?url["']?\s*[:=]\s*['"]([^'"]+)['"]/i);
                if (um && /^https?:\/\//i.test(um[1])) {
                    return {parse: 0, url: um[1], header: {"User-Agent": UA, "Referer": playPage}};
                }
            } catch (e) {}
        }

        // 3. 页面直出 m3u8/mp4
        const direct = html.match(/['"](https?:[^'"]+\.(?:m3u8|mp4)[^'"]*)['"]/i);
        if (direct) return {parse: 0, url: direct[1], header: {"User-Agent": UA, "Referer": playPage}};

        // 4. 兜底交给壳 WebView 嗅探
        return {parse: 1, jx: 0, url: playPage, header: {"User-Agent": UA, "Referer": r.host + "/"}};
    }
};

export default dual(logic);
