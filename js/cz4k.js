// 厂长资源 (4kcz.com / czzy.site / cz4k.com / czzy.top) CatVod JS 源
// 仅依赖 lib/dual.js 既有的 {dual, http, httpFull}，不修改 dual.js / aptv.js。
import {dual, http, httpFull} from "../lib/dual.js";

const HOSTS = [
    "https://www.4kcz.com",
    "https://www.czzy.site",
    "https://www.cz4k.com",
    "https://czzy.top"
];
let goodHost = "", goodProfile = -1, lastDiag = "";
const cookieJar = {};
const nextPageCache = {};
const firstSigCache = {};
const UA_PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const UA_AND = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

const PROFILES = [
    host => ({
        "User-Agent": UA_PC,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Referer": host + "/",
        "Upgrade-Insecure-Requests": "1"
    }),
    host => ({
        "User-Agent": UA_AND,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Referer": host + "/",
        "Cookie": "esc_search_captcha=1"
    })
];

/* ---------------- 分类/筛选字典 ---------------- */
const CLASSES = [
    ["movie_bt", "全部"],
    ["zuixindianying", "最新电影"],
    ["dbtop250", "豆瓣Top250"],
    ["gaofenyingshi", "高分影视"],
    ["gcj", "国产剧"],
    ["meijutt", "美剧"],
    ["hanjutv", "韩剧"],
    ["riju", "日剧"],
    ["haiwaijuqita", "海外剧"],
    ["fanju", "番剧"],
    ["dongmanjuchangban", "剧场版"],
    ["huayudianying", "华语电影"],
    ["oumeidianying", "欧美电影"],
    ["hanguodianying", "韩国电影"],
    ["ribendianying", "日本电影"],
    ["yindudianying", "印度电影"],
    ["eluosidianying", "俄罗斯电影"],
    ["jianadadianying", "加拿大电影"]
];
const SERIES_FALLBACK = {
    gcj: "guochanju",
    meijutt: "mj",
    hanjutv: "hj",
    riju: "rj",
    haiwaijuqita: "hwj",
    fanju: "dohua",
    oumeidianying: "meiguodianying"
};
const TAGS = [
    ["", "全部"], ["juqing", "剧情"], ["xiju", "喜剧"], ["dozuo", "动作"],
    ["aiqing", "爱情"], ["kh", "科幻"], ["dhh", "动画"], ["xuanyi", "悬疑"],
    ["kingsong", "惊悚"], ["kubu", "恐怖"], ["fanzui", "犯罪"], ["qihuan", "奇幻"],
    ["maoxian", "冒险"], ["zhanzhen", "战争"], ["lishi", "历史"], ["guzhuang", "古装"],
    ["wuxia", "武侠"], ["jiating", "家庭"], ["chuanji", "传记"], ["jlpp", "纪录片"],
    ["doman", "动漫"], ["zainan", "灾难"], ["yy", "音乐"], ["gw", "歌舞"],
    ["yd", "运动"], ["xb", "西部"], ["etet", "儿童"], ["dp", "短片"],
    ["tongxing", "同性"], ["qingse", "情色"]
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
    const lim = maxLen || 280;
    const s = e && e.message ? String(e.message) : String(e || "未知错误");
    return s.length > lim ? s.slice(0, lim) : s;
}
function diagItem(stage, e, suffix) {
    const full = errText(e, 1600);
    lastDiag = stage + "失败 " + full;
    let name = "⚠ 厂长加载失败·点开看";
    if (/解包失败/.test(full)) name = "⚠ 厂长加密解包失败·点开看";
    else if (/403|468|WAF|验证/.test(full)) name = "⚠ 厂长WAF拦截·点开看";
    else if (/timeout|超时|timed/i.test(full)) name = "⚠ 厂长超时·网络慢";
    else if (/404|为空|无结果|无效/.test(full)) name = "⚠ 厂长无数据·点开看";
    return {
        vod_id: suffix ? ("cz4k-diag-" + suffix) : "cz4k-diag",
        vod_name: name,
        vod_pic: "",
        vod_remarks: "点开看完整诊断"
    };
}
function diagPage(stage, e, pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {
        list: [diagItem(stage, e, page > 1 ? ("p" + page) : "")],
        page: page, pagecount: page, limit: 20, total: page * 20
    };
}
function decodeEntities(s) {
    return String(s || "")
        .replace(/&amp;/gi, "&")
        .replace(/&#0*38;/g, "&")
        .replace(/&#x0*26;/gi, "&")
        .replace(/&quot;/gi, "\"")
        .replace(/&#0*39;/g, "'")
        .replace(/&#x0*27;/gi, "'")
        .replace(/&nbsp;/gi, " ");
}
function stripTags(s) {
    return decodeEntities(
        String(s || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ")
    ).replace(/\s+/g, " ").trim();
}
function attr(tag, name) {
    const str = String(tag || "");
    const re = new RegExp("(?:^|[\\s<])" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+))", "i");
    const m = str.match(re);
    if (!m) return "";
    return decodeEntities(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || "")));
}
function encodeUnsafeUrlChars(u) {
    return String(u || "").replace(/[\r\n\t]/g, "").trim()
        .replace(/[\s\u0080-\uffff]/g, ch => encodeURIComponent(ch));
}
function isPlaceholderImg(u) {
    return !u || /^data:/i.test(u) ||
        /(?:blank|loading|grey|gray|lazy|spacer|pixel|placeholder|default[-_]?cover)\.(?:gif|png|jpe?g|webp)(?:\?|$)/i.test(u);
}
function absUrl(url, host) {
    const u = encodeUnsafeUrlChars(decodeEntities(url));
    if (!u || /^data:/i.test(u) || /^javascript:/i.test(u)) return "";
    if (u.indexOf("//") === 0) return "https:" + u;
    if (u.indexOf("/") === 0) return host + u;
    if (!/^https?:\/\//i.test(u) && /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(u)) return "https://" + u;
    return u;
}
// 封面图防盗链与协议统一：升级 HTTPS、老厂长图床走百度图床、防盗链图床补 TVBox 请求头
function normalizePicUrl(rawUrl, host) {
    let u = absUrl(rawUrl, host);
    if (isPlaceholderImg(u)) return "";
    if (/^http:\/\//i.test(u)) u = "https://" + u.slice(7);

    // 未包百度代理的厂长自建/历史图床，自动套官方同款 gimg1.baidu.com 代理
    const czImg = u.match(/^https?:\/\/(img\.czzy\d*\.com|img\.czspp\.com|img\.cz01\.org|img\.cz233\.com)\/(.+)$/i);
    if (czImg) {
        return "https://gimg1.baidu.com/gimg/app=2001&n=0&g=0n&fmt=jpeg&src=img.czzy66.com/" + czImg[2];
    }
    // 已经是百度图床反代：确保内部 src 不带多余 http(s):// 导致反代 403/失败
    if (/^https:\/\/gimg\d*\.baidu\.com\/gimg\//i.test(u)) {
        return u.replace(/([?&]src=)https?:\/\//i, "$1");
    }
    // 豆瓣图床必须带豆瓣 Referer + 浏览器 UA
    if (/\.doubanio\.com\//i.test(u)) {
        return u + "@Referer=https://movie.douban.com/@User-Agent=" + UA_PC;
    }
    // 新浪微博图床必须带微博 Referer + 浏览器 UA
    if (/\.sinaimg\.cn\//i.test(u)) {
        return u + "@Referer=https://weibo.com/@User-Agent=" + UA_PC;
    }
    // 企微 / 微信图床：补浏览器 UA（不带站外 Referer）
    if (/\.qpic\.cn\//i.test(u)) {
        return u + "@User-Agent=" + UA_PC;
    }
    // 站内自托管图片（如 /wp-content/uploads/）：带站内 Referer + UA + Cookie
    const hostDomain = String(host || "").replace(/^https?:\/\//i, "");
    if (hostDomain && u.indexOf("://" + hostDomain + "/") > 0) {
        let out = u + "@Referer=" + host + "/@User-Agent=" + UA_PC;
        const ck = buildCookie(host);
        if (ck && ck.indexOf("@") < 0) out += "@Cookie=" + ck;
        return out;
    }
    return u;
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") {
        try { return JSON.parse(extend) || {}; } catch (e) { return {}; }
    }
    return extend;
}
function shortTag(html, code) {
    const raw = String(html || "");
    const tm = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = tm ? stripTags(tm[1]).slice(0, 24) : "";
    let hint = "";
    const mi = raw.indexOf("/movie/");
    if (mi >= 0) {
        hint = " @" + raw.slice(Math.max(0, mi - 50), mi + 90).replace(/\s+/g, " ").replace(/</g, "[").replace(/>/g, "]");
    }
    return "c" + code + "/L" + raw.length + (title ? "/T:" + title : "") + hint;
}

/* ---------------- 纯 JS AES（AES-128/192/256 CBC/CTR/GCM） ---------------- */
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
    const chunks = [];
    let codes = [];
    for (let i = 0; i < b.length;) {
        const c = b[i++];
        if (c < 128) codes.push(c);
        else if (c >= 240 && i + 2 < b.length) {
            const cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
            const v = cp - 0x10000;
            codes.push(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
        } else if (c >= 224 && i + 1 < b.length) {
            codes.push(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
        } else if (i < b.length) {
            codes.push(((c & 31) << 6) | (b[i++] & 63));
        }
        if (codes.length >= 4096) {
            chunks.push(String.fromCharCode.apply(null, codes));
            codes = [];
        }
    }
    if (codes.length) chunks.push(String.fromCharCode.apply(null, codes));
    return chunks.join("");
}
function binStrToBytes(s) {
    const str = String(s || ""), out = new Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 255;
    return out;
}
function bytesToBinStr(b) {
    const parts = [];
    for (let i = 0; i < b.length; i += 4096) {
        const end = Math.min(b.length, i + 4096);
        const seg = new Array(end - i);
        for (let j = i; j < end; j++) seg[j - i] = b[j] & 255;
        parts.push(String.fromCharCode.apply(null, seg));
    }
    return parts.join("");
}
function hexToBytes(hex) {
    const clean = String(hex || "").replace(/[^0-9a-fA-F]/g, "");
    const out = [];
    for (let i = 0; i + 1 < clean.length; i += 2) out.push(parseInt(clean.substr(i, 2), 16));
    return out;
}
function bytesToHex(b) {
    const parts = new Array(b.length);
    for (let i = 0; i < b.length; i++) {
        const v = b[i] & 255;
        parts[i] = (v < 16 ? "0" : "") + v.toString(16);
    }
    return parts.join("");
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
    const out = [];
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i] & 255;
        const b = i + 1 < bytes.length ? (bytes[i + 1] & 255) : 0;
        const c = i + 2 < bytes.length ? (bytes[i + 2] & 255) : 0;
        out.push(
            chars[a >> 2],
            chars[((a & 3) << 4) | (b >> 4)],
            i + 1 < bytes.length ? chars[((b & 15) << 2) | (c >> 6)] : "=",
            i + 2 < bytes.length ? chars[c & 63] : "="
        );
    }
    return out.join("");
}
function toBytes(input, encoding) {
    if (input == null) return [];
    if (input._bytes) return input._bytes.slice(input._read || 0);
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
    if (typeof input === "object" && typeof input.bytes === "function") {
        return binStrToBytes(input.bytes());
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
function makeForgeBuffer(data, enc) {
    const b = Array.isArray(data) ? data.slice() : toBytes(data, enc || "raw");
    return {
        _bytes: b,
        _read: 0,
        get read() { return this._read; },
        set read(v) { this._read = v; },
        get data() { return bytesToBinStr(this._bytes); },
        set data(v) { this._bytes = binStrToBytes(v); this._read = 0; },
        length: function () { return Math.max(0, this._bytes.length - this._read); },
        isEmpty: function () { return this.length() <= 0; },
        at: function (i) { return this._bytes[this._read + i]; },
        getByte: function () { return this._bytes[this._read++]; },
        bytes: function (count) {
            if (count == null) return bytesToBinStr(this._bytes.slice(this._read));
            return bytesToBinStr(this._bytes.slice(this._read, this._read + count));
        },
        getBytes: function (count) {
            if (count == null) {
                const s = bytesToBinStr(this._bytes.slice(this._read));
                this._bytes = [];
                this._read = 0;
                return s;
            }
            const end = Math.min(this._bytes.length, this._read + count);
            const s = bytesToBinStr(this._bytes.slice(this._read, end));
            this._read = end;
            return s;
        },
        putBytes: function (s) {
            const add = toBytes(s);
            for (let i = 0; i < add.length; i++) this._bytes.push(add[i]);
            return this;
        },
        putBuffer: function (buf) { return this.putBytes(buf); },
        truncate: function (n) {
            this._bytes = this._bytes.slice(this._read, Math.max(this._read, this._bytes.length - n));
            this._read = 0;
            return this;
        },
        copy: function () { return makeForgeBuffer(this._bytes.slice(this._read)); },
        clear: function () { this._bytes = []; this._read = 0; return this; },
        toHex: function () { return bytesToHex(this._bytes.slice(this._read)); },
        toUtf8: function () { return utf8Decode(this._bytes.slice(this._read)); },
        toString: function () { return utf8Decode(this._bytes.slice(this._read)); }
    };
}
function forgeShim() {
    function ByteBuf(data, enc) { return makeForgeBuffer(data, enc); }
    function createDecipher(algo, key) {
        const mode = String(algo || "AES-GCM").toUpperCase();
        const keyBytes = toBytes(key);
        let ivBytes = [];
        let cipherBytes = [];
        const inst = {
            output: makeForgeBuffer([]),
            start: function (opts) {
                ivBytes = opts && opts.iv ? toBytes(opts.iv) : (opts && !opts.iv ? toBytes(opts) : []);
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
    return {
        util: {
            ByteBuffer: ByteBuf,
            ByteStringBuffer: ByteBuf,
            createBuffer: (data, enc) => makeForgeBuffer(data, enc || "raw"),
            decode64: s => bytesToBinStr(b64Decode(s)),
            encode64: s => b64Encode(toBytes(s)),
            hexToBytes: s => bytesToBinStr(hexToBytes(s)),
            bytesToHex: s => bytesToHex(toBytes(s)),
            decodeUtf8: s => utf8Decode(toBytes(s)),
            encodeUtf8: s => bytesToBinStr(utf8Bytes(String(s || "")))
        },
        cipher: {createDecipher: createDecipher},
        aes: {
            createDecryptionCipher: (key, mode) => createDecipher("AES-" + (mode || "CBC"), key),
            startDecrypting: (key, iv, out, mode) => {
                const d = createDecipher("AES-" + (mode || "CBC"), key);
                d.start({iv: iv});
                return d;
            }
        }
    };
}

/* ---------------- Cookie、跳转与雷池动态加密页解包 ---------------- */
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
    const merged = Object.assign({}, cookieJar[host] || {});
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
function isSafeLineDynamic(html) {
    return /raw_key\s*=\s*\[/i.test(html) && /encrypted\s*=\s*new\s+Uint8Array/i.test(html);
}
function stripInlineForge(body) {
    if (body.indexOf("typeof exports") >= 0 && body.indexOf(".forge=") >= 0) {
        const marker = "}])}));";
        const idx = body.lastIndexOf(marker);
        if (idx > 0) return body.slice(idx + marker.length).trim();
    }
    return body;
}

async function runDynamicSandbox(scripts, html, host, curUrl, useSubtle) {
    let written = "";
    let redirect = "";
    let cookieUpdated = false;
    let needReload = false;
    let lastExecErr = "";
    const pendingPromises = [];
    const loadHandlers = [];
    let timerCount = 0;
    const noop = () => {};

    function captureHtml(v) {
        const s = String(v == null ? "" : v);
        if (s.length > written.length) written = s;
    }
    function makeElem(tagHtml) {
        const inner = String(tagHtml || "").replace(/^<[^>]+>/, "").replace(/<\/[^>]+>$/, "");
        return {
            _inner: inner,
            get innerHTML() { return this._inner; },
            set innerHTML(v) { this._inner = String(v || ""); if (this._inner.length > 500) captureHtml(this._inner); },
            innerText: stripTags(inner),
            textContent: stripTags(inner),
            value: attr(tagHtml, "value"),
            content: attr(tagHtml, "content"),
            href: attr(tagHtml, "href"),
            src: attr(tagHtml, "src"),
            style: {},
            getAttribute: name => attr(tagHtml, name),
            setAttribute: noop,
            appendChild: noop,
            removeChild: noop,
            insertBefore: noop,
            replaceWith: el => { if (el && el.innerHTML && el.innerHTML.length > 500) captureHtml(el.innerHTML); },
            remove: noop,
            addEventListener: noop
        };
    }
    function findById(id) {
        const esc = String(id || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const m = html.match(new RegExp("<([a-z0-9]+)[^>]+id=[\"']" + esc + "[\"'][^>]*>[\\s\\S]*?<\\/\\1>", "i"))
            || html.match(new RegExp("<[a-z0-9]+[^>]+id=[\"']" + esc + "[\"'][^>]*>", "i"));
        return makeElem(m ? m[0] : "");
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

    const docHead = {innerHTML: "", appendChild: noop, removeChild: noop, insertBefore: noop};
    const docBody = {
        _html: "", style: {},
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = String(v || ""); captureHtml(this._html); },
        appendChild: noop, removeChild: noop, insertBefore: noop
    };
    const docEl = {
        _html: "",
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = String(v || ""); captureHtml(this._html); },
        get outerHTML() { return this._html; },
        set outerHTML(v) { this._html = String(v || ""); captureHtml(this._html); },
        replaceWith: el => { if (el) captureHtml(el.outerHTML || el.innerHTML || ""); }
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
        close: noop,
        replaceChild: el => { if (el) captureHtml(el.outerHTML || el.innerHTML || ""); },
        getElementById: findById,
        querySelector: sel => {
            const s = String(sel || "").trim();
            if (s.charAt(0) === "#") return findById(s.slice(1));
            return makeElem("");
        },
        querySelectorAll: () => [],
        getElementsByTagName: () => [],
        createElement: () => makeElem(""),
        addEventListener: (ev, fn) => { if (typeof fn === "function") loadHandlers.push(fn); }
    };

    function FakeURLSearchParams(q) {
        const map = {};
        String(q || "").replace(/^\?/, "").split("&").forEach(pair => {
            if (!pair) return;
            const eq = pair.indexOf("=");
            const k = decodeURIComponent(eq >= 0 ? pair.slice(0, eq) : pair);
            const v = decodeURIComponent(eq >= 0 ? pair.slice(eq + 1) : "");
            if (!map[k]) map[k] = [];
            map[k].push(v);
        });
        this.has = k => Object.prototype.hasOwnProperty.call(map, k);
        this.get = k => this.has(k) ? map[k][0] : null;
        this.getAll = k => this.has(k) ? map[k].slice() : [];
    }
    function FakeURL(u) {
        const s = String(u || curUrl);
        const qi = s.indexOf("?");
        this.href = s;
        this.search = qi >= 0 ? s.slice(qi) : "";
        this.searchParams = new FakeURLSearchParams(this.search);
    }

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
    const fakeDOMParser = function () {};
    fakeDOMParser.prototype.parseFromString = function (str) {
        const s = String(str == null ? "" : str);
        if (s.length > 200) captureHtml(s);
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

    const setTimeoutFn = fn => {
        if (typeof fn === "function" && timerCount < 20) {
            timerCount++;
            try {
                const r = fn();
                if (r && typeof r.then === "function") pendingPromises.push(r);
            } catch (e) { lastExecErr = errText(e, 120); }
        }
        return timerCount;
    };

    const winObj = {
        document: docObj,
        location: locObj,
        navigator: {userAgent: UA_PC, language: "zh-CN", languages: ["zh-CN", "zh"]},
        forge: forgeShim(),
        CryptoJS: cryptoShim(),
        crypto: useSubtle ? {subtle: subtle} : undefined,
        DOMParser: fakeDOMParser,
        TextDecoder: fakeTextDecoder,
        TextEncoder: fakeTextEncoder,
        URL: FakeURL,
        URLSearchParams: FakeURLSearchParams,
        atob: s => bytesToBinStr(b64Decode(s)),
        btoa: s => b64Encode(toBytes(s)),
        setTimeout: setTimeoutFn,
        setInterval: noop,
        clearTimeout: noop,
        clearInterval: noop,
        requestAnimationFrame: setTimeoutFn,
        console: {log: noop, warn: noop, error: noop, info: noop, debug: noop},
        addEventListener: (ev, fn) => { if (typeof fn === "function") loadHandlers.push(fn); },
        onShowContainer: noop,
        onPass: noop,
        onFail: () => { lastExecErr = lastExecErr || "onFail触发"; },
        init_body_style: makeElem(""),
        product_data: {}
    };
    winObj.window = winObj;
    winObj.self = winObj;
    winObj.top = winObj;
    winObj.parent = winObj;

    for (let i = 0; i < scripts.length; i++) {
        const clean = scripts[i].replace(/^\s*["']use strict["'];?/, "");
        try {
            const runner = new Function("winObj", "with (winObj) {\n" + clean + "\n}");
            runner(winObj);
        } catch (e) {
            lastExecErr = errText(e, 120);
        }
        if (typeof winObj.location === "string") {
            const u = resolveTargetUrl(winObj.location, host, curUrl);
            if (u) redirect = u;
        }
    }

    if (typeof winObj.onload === "function") {
        try { winObj.onload(); } catch (e) { lastExecErr = errText(e, 120); }
    }
    for (let i = 0; i < loadHandlers.length; i++) {
        try { loadHandlers[i](); } catch (e) {}
    }
    for (let round = 0; round < 10; round++) {
        if (pendingPromises.length) {
            const batch = pendingPromises.splice(0, pendingPromises.length);
            try { await Promise.all(batch.map(p => Promise.resolve(p).catch(() => {}))); } catch (e) {}
        }
        await Promise.resolve();
    }

    if (written && written.length > 100) return {html: written};
    if (redirect) return {redirect: redirect};
    if (cookieUpdated || needReload) return {reload: true};
    const tail = scripts.length ? scripts[scripts.length - 1].slice(-120).replace(/\s+/g, " ") : "";
    return {html: html, err: (lastExecErr || "无输出") + (tail ? " tail=" + tail : "")};
}

async function tryUnwrapHtml(html, host, curUrl) {
    if (!html || /\/v_play\/[^"']+?\.html/i.test(html)) return {html: html};
    if (!isSafeLineDynamic(html) && parseList(html, host).length > 0) return {html: html};

    const scripts = [];
    const sRe = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
    let sm;
    while ((sm = sRe.exec(html)) !== null) {
        const tagAttrs = sm[1] || "";
        if (/\bsrc\s*=/i.test(tagAttrs)) continue;
        const type = attr(tagAttrs, "type");
        if (type && !/javascript|ecmascript/i.test(type)) continue;
        let body = sm[2].replace(/^\s*<!--/, "").replace(/-->\s*$/, "").trim();
        if (!body) continue;
        if (/window\.onShowContainer\s*=/.test(body) && !/raw_key|encrypted|cookie|location/.test(body)) continue;
        body = stripInlineForge(body);
        if (body) scripts.push(body);
    }
    if (!scripts.length) return {html: html};

    const r1 = await runDynamicSandbox(scripts, html, host, curUrl, false);
    if ((r1.html && r1.html !== html) || r1.redirect || r1.reload) return r1;
    const r2 = await runDynamicSandbox(scripts, html, host, curUrl, true);
    if ((r2.html && r2.html !== html) || r2.redirect || r2.reload) return r2;
    return {html: html, err: r1.err || r2.err};
}

const WAF_RE = /safeline|slg-title|人机验证|正在进行人机识别|访问已被拦截|Just a moment|cf-browser-verification|Attention Required/i;

/* ---------------- 封面与列表解析 ---------------- */
function extractImgPic(block, host) {
    const imgRe = /<img[^>]*>/gi;
    let im;
    let fallbackPic = "";
    while ((im = imgRe.exec(block)) !== null) {
        const tag = im[0];
        const cls = attr(tag, "class");
        const preferred = /thumb|lazy|poster|pic/i.test(cls) || /data-(?:original|src)/i.test(tag);
        const candidates = [
            attr(tag, "data-original"),
            attr(tag, "data-src"),
            attr(tag, "data-lazy-src"),
            attr(tag, "data-lazyload"),
            attr(tag, "data-url"),
            attr(tag, "data-echo"),
            attr(tag, "src")
        ];
        for (let i = 0; i < candidates.length; i++) {
            const pic = normalizePicUrl(candidates[i], host);
            if (!pic) continue;
            if (preferred) return pic;
            if (!fallbackPic) fallbackPic = pic;
            break;
        }
    }
    if (fallbackPic) return fallbackPic;
    const bg = String(block || "").match(/background(?:-image)?\s*:\s*url\(\s*["']?([^"')]+)["']?\s*\)/i);
    if (bg) return normalizePicUrl(bg[1], host);
    return "";
}
function extractBlockName(block, aTag, aInner) {
    const img = block.match(/<img[^>]*>/i);
    let name = img ? (attr(img[0], "alt") || attr(img[0], "title")) : "";
    if (!name) {
        const h = block.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i) ||
                  block.match(/class=["'][^"']*(?:dytit|title|name)[^"']*["'][^>]*>([\s\S]*?)<\/(?:h\d|div|p|a|span)>/i);
        name = h ? stripTags(h[1]) : "";
    }
    if (!name && aTag) name = attr(aTag, "title");
    if (!name && aInner) name = stripTags(aInner);
    return stripTags(name);
}
function extractBlockRemarks(block) {
    const m = block.match(/<div[^>]+class=["'][^"']*(?:jidi|hdinfo|rating|dbscore)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
              block.match(/class=["'][^"']*(?:jidi|hdinfo|pic-text|note)[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|span|p)>/i);
    return m ? stripTags(m[1]) : "";
}

function parseList(html, host) {
    const raw = String(html || "");
    const list = [];
    const byId = {};

    function upsert(id, name, pic, remarks) {
        if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return;
        const cleanName = stripTags(name);
        if (byId[id]) {
            const item = byId[id];
            if (!item.vod_name && cleanName) item.vod_name = cleanName;
            if (!item.vod_pic && pic) item.vod_pic = pic;
            if (!item.vod_remarks && remarks) item.vod_remarks = remarks;
            return;
        }
        if (!cleanName && !pic) return;
        const obj = {
            vod_id: id,
            vod_name: cleanName,
            vod_pic: pic || "",
            vod_remarks: remarks || ""
        };
        byId[id] = obj;
        list.push(obj);
    }

    // 通道1：按 <li 切块扫描
    const parts = raw.split(/<li(?:\s[^>]*)?>/i);
    for (let i = 1; i < parts.length; i++) {
        let seg = parts[i];
        const endIdx = seg.search(/<\/li>/i);
        if (endIdx >= 0) seg = seg.slice(0, endIdx);
        else if (seg.length > 2500) seg = seg.slice(0, 2500);

        const am = seg.match(/<a\b[^>]*href\s*=\s*["']?([^"'\s>#]*\/movie\/([^"'\s>/?#]+?)\.html)(?:["'\s>]|$)/i);
        if (!am) continue;
        if (/#(?:respond|comments)/i.test(seg.slice(0, seg.indexOf(am[0]) + am[0].length + 20))) continue;

        const id = am[2];
        const aFull = seg.match(/<a\b[^>]*href\s*=\s*["']?[^"'\s>#]*\/movie\/[^"'\s>/?#]+?\.html[^>]*>([\s\S]*?)<\/a>/i);
        const name = extractBlockName(seg, am[0], aFull ? aFull[1] : "");
        const pic = extractImgPic(seg, host);
        const remarks = extractBlockRemarks(seg);
        if (name) upsert(id, name, pic, remarks);
    }

    if (list.length) return list;

    // 通道2：全局 <a> 扫描聚合
    const aRe = /<a\b([^>]*href\s*=\s*["']?([^"'\s>]*\/movie\/([^"'\s>/?#]+?)\.html[^"'\s>]*)["']?[^>]*)>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = aRe.exec(raw)) !== null) {
        const href = m[2] || "";
        if (/#(?:respond|comments)/i.test(href)) continue;
        const id = m[3];
        const aTag = "<a " + m[1] + ">";
        const aInner = m[4] || "";
        const win = raw.slice(Math.max(0, m.index - 220), Math.min(raw.length, m.index + m[0].length + 320));
        const pic = extractImgPic(aInner, host) || extractImgPic(win, host);
        const name = extractBlockName(aInner, aTag, aInner) || extractBlockName(win, aTag, aInner);
        const remarks = extractBlockRemarks(aInner) || extractBlockRemarks(win);
        upsert(id, name, pic, remarks);
    }

    return list.filter(it => it.vod_name);
}

/* ---------------- 分页解析（真实下一页链接提取 + 最大页码识别） ---------------- */
function toRelativePath(href, host) {
    const u = decodeEntities(String(href || "")).trim().split("#")[0];
    if (!u || /^javascript:/i.test(u)) return "";
    if (/^https?:\/\//i.test(u)) {
        const m = u.match(/^https?:\/\/[^/]+(\/.*)?$/i);
        return m ? (m[1] || "/") : "";
    }
    if (u.indexOf("//") === 0) {
        const m = u.match(/^\/\/[^/]+(\/.*)?$/);
        return m ? (m[1] || "/") : "";
    }
    if (u.indexOf("/") === 0) return u;
    if (u.indexOf("?") === 0) return "/" + u;
    return "/" + u;
}

function extractPaging(html, pg, host) {
    const raw = String(html || "");
    let nextPath = "";
    let maxPage = pg;

    // 1. <link rel="next" href="...">
    const linkNext = raw.match(/<link[^>]+rel\s*=\s*["']?next["']?[^>]*>/i);
    if (linkNext) {
        const h = attr(linkNext[0], "href");
        if (h && !/comment-page/i.test(h)) nextPath = toRelativePath(h, host);
    }

    // 2. 定位分页栏容器（mibt 主题常用 pagenavi_txt / pagenavi / pagination / nav-links）
    const navMatch = raw.match(/<div[^>]+class\s*=\s*["'][^"']*(?:pagenavi_txt|pagenavi|pagination|nav-links|page-nav)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)
        || raw.match(/<nav[^>]+class\s*=\s*["'][^"']*(?:pagination|navigation)[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i);
    const scope = navMatch ? navMatch[1] : raw;

    const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = aRe.exec(scope)) !== null) {
        const aTag = "<a " + m[1] + ">";
        const href = attr(aTag, "href");
        if (!href || /comment-page|#comments|#respond|^javascript:/i.test(href)) continue;

        const cls = attr(aTag, "class");
        const rel = attr(aTag, "rel");
        const txt = stripTags(m[2]).trim();
        const isNum = /^\d+$/.test(txt);
        const num = isNum ? parseInt(txt, 10) : 0;

        // 过滤无关链接（若处于全页扫描兜底，只接受明显分页链接）
        const isPageHref = /\/page\/\d+(?:[/?#]|$)|[?&](?:page|paged)=\d+/i.test(href);
        if (!navMatch && !isPageHref && !/\bnext\b/i.test(cls) && !/\bnext\b/i.test(rel) && !/^(?:下一页|下页|next|›|»|>)$/i.test(txt)) {
            continue;
        }

        if (num > maxPage && num < 5000) maxPage = num;
        const pm = href.match(/\/page\/(\d+)(?:[/?#]|$)/i) || href.match(/[?&](?:page|paged)=(\d+)/i);
        if (pm) {
            const pNum = parseInt(pm[1], 10);
            if (pNum > maxPage && pNum < 5000) maxPage = pNum;
            if (pNum === pg + 1 && !nextPath) nextPath = toRelativePath(href, host);
        }

        if (!nextPath && (
            /\bnext\b/i.test(cls) ||
            /\bnext\b/i.test(rel) ||
            /^(?:下一页|下页|next|›|»|>)$/i.test(txt) ||
            num === pg + 1
        )) {
            nextPath = toRelativePath(href, host);
        }
    }

    // 额外扫描分页栏纯文本里的最大页码（如“共 10 页”）
    if (navMatch) {
        const tm = stripTags(navMatch[1]).match(/(?:共|\/)\s*(\d+)\s*页?/);
        if (tm) {
            const tNum = parseInt(tm[1], 10);
            if (tNum > maxPage && tNum < 5000) maxPage = tNum;
        }
    }

    const hasMore = Boolean(nextPath) || maxPage > pg;
    return {
        hasMore: hasMore,
        nextPath: nextPath,
        pagecount: hasMore ? Math.max(maxPage, pg + 1) : pg
    };
}

function listSig(list) {
    return list.slice(0, 3).map(it => it.vod_id).join(",");
}

function pageResult(list, pg, paging) {
    const pc = paging && paging.hasMore ? Math.max(paging.pagecount || (pg + 1), pg + 1) : pg;
    const lim = Math.max(list.length, 1);
    return {
        list: list,
        page: pg,
        pagecount: pc,
        limit: lim,
        total: pc > pg ? pc * lim : (pg - 1) * lim + list.length
    };
}

async function fetchPage(path, validator, deadline) {
    if (!deadline) deadline = Date.now() + 12000;
    const hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS;
    const order = goodProfile >= 0
        ? [goodProfile].concat(PROFILES.map((_, i) => i).filter(i => i !== goodProfile))
        : PROFILES.map((_, i) => i);
    const errs = [];

    for (let hi = 0; hi < hosts.length; hi++) {
        if (deadline - Date.now() < 800) { errs.push("预算耗尽"); break; }
        const host = hosts[hi];
        const shortHost = host.replace(/^https?:\/\/(?:www\.)?/, "");
        let lastHostErr = "";
        for (let oi = 0; oi < order.length; oi++) {
            if (deadline - Date.now() < 800) break;
            const pi = order[oi];
            try {
                let url = host + path;
                let res = null;
                let html = "";
                let unwrapErr = "";
                for (let hop = 0; hop < 4; hop++) {
                    const hdrs = Object.assign({}, PROFILES[pi](host));
                    const ck = buildCookie(host, hdrs["Cookie"]);
                    if (ck) hdrs["Cookie"] = ck;
                    else delete hdrs["Cookie"];

                    res = await httpFull(url, {headers: hdrs, timeout: Math.max(800, Math.min(4000, deadline - Date.now()))});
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
                    const dyn = isSafeLineDynamic(html);
                    if (res.code < 400 && html.length >= 50 && (dyn || (!WAF_RE.test(html) && (!validator || !validator(html, host))))) {
                        const unwrapped = await tryUnwrapHtml(html, host, url);
                        if (unwrapped.err) unwrapErr = unwrapped.err;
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
                    throw new Error((WAF_RE.test(html) ? "WAF" : "HTTP") + "(" + shortTag(html, code) + ")");
                }
                if (!html || html.length < 50) throw new Error("空(" + shortTag(html, code) + ")");
                if (isSafeLineDynamic(html)) {
                    throw new Error("解包失败(" + shortTag(html, code) + ":" + unwrapErr + ")");
                }
                if (WAF_RE.test(html)) throw new Error("WAF(" + shortTag(html, code) + ")");
                if (validator && !validator(html, host)) {
                    throw new Error("无片单(" + shortTag(html, code) + ")");
                }

                goodHost = host;
                goodProfile = pi;
                return {host: host, html: html};
            } catch (e) {
                const em = errText(e, 240);
                if (host === goodHost && pi === goodProfile) {
                    goodHost = "";
                    goodProfile = -1;
                }
                lastHostErr = shortHost + ":" + em;
                if (!/403|405|468|503|WAF|空/i.test(em)) break;
            }
        }
        if (lastHostErr) errs.push(lastHostErr);
    }
    throw new Error("[" + path + "] " + errs.join(" | "));
}

/* ---------------- 业务 ---------------- */
const hasValidList = (html, host) => parseList(html, host || HOSTS[0]).length > 0;

function buildCategoryPaths(tid, page, tag, cacheKey) {
    const out = [];
    const add = p => { if (p && out.indexOf(p) < 0) out.push(p); };

    // 1. 翻页时最高优先级：直接用上一页分页栏抓到的真实下一页链接
    if (page > 1 && nextPageCache[cacheKey + ":" + page]) {
        add(nextPageCache[cacheKey + ":" + page]);
    }

    const pgSuf = page > 1 ? "/page/" + page : "";
    const pgSufSlash = page > 1 ? "/page/" + page + "/" : "";

    if (tag) {
        add("/movie_bt_tags/" + encodeURIComponent(tag) + pgSuf);
        if (page > 1) add("/movie_bt_tags/" + encodeURIComponent(tag) + pgSufSlash);
        add("/movie_bt/movie_bt_tags/" + encodeURIComponent(tag) +
            (tid && tid !== "movie_bt" ? "/movie_bt_series/" + encodeURIComponent(SERIES_FALLBACK[tid] || tid) : "") +
            pgSuf);
        if (page > 1) add("/movie_bt_tags/" + encodeURIComponent(tag) + "?paged=" + page);
        return out;
    }
    if (!tid || tid === "movie_bt") {
        add(page > 1 ? ("/movie_bt/page/" + page) : "/movie_bt/");
        if (page > 1) add("/movie_bt/page/" + page + "/");
        if (page > 1) add("/movie_bt/?paged=" + page);
        if (page === 1) add("/");
        return out;
    }

    const encTid = encodeURIComponent(tid);
    add("/" + encTid + pgSuf);
    if (page > 1) {
        add("/" + encTid + pgSufSlash);
        add("/" + encTid + "?paged=" + page);
    }
    if (SERIES_FALLBACK[tid]) {
        const s = encodeURIComponent(SERIES_FALLBACK[tid]);
        add("/movie_bt/movie_bt_series/" + s + pgSuf);
        if (page > 1) add("/movie_bt/movie_bt_series/" + s + pgSufSlash);
    }
    return out;
}

const logic = {
    async homeContent() {
        return {
            class: CLASSES.map(c => ({type_id: c[0], type_name: c[1]})),
            filters: filters()
        };
    },
    async homeVideoContent() {
        const paths = ["/", "/movie_bt/", "/zuixindianying"];
        const errs = [];
        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i], hasValidList);
                const list = parseList(r.html, r.host);
                if (list.length) return {list: list};
                errs.push("[" + paths[i] + "] 空列表(" + shortTag(r.html, 200) + ")");
            } catch (e) { errs.push(errText(e, 340)); }
        }
        return {list: [diagItem("首页", new Error(errs.join("\n")))]};
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const tag = ext.tag || "";
        const cacheKey = "cat:" + (tid || "movie_bt") + ":" + tag;
        const paths = buildCategoryPaths(tid, page, tag, cacheKey);
        const errs = [];
        const p1Sig = page > 1 ? (firstSigCache[cacheKey] || "") : "";

        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i], hasValidList);
                const list = parseList(r.html, r.host);
                if (!list.length) {
                    errs.push("[" + paths[i] + "] 列表为空");
                    continue;
                }
                const sig = listSig(list);
                // 若第 2 页及以后返回与第 1 页完全重复的片单，说明该翻页路径无效，继续尝试下一候选路径
                if (page > 1 && p1Sig && sig === p1Sig) {
                    errs.push("[" + paths[i] + "] 与第1页重复");
                    continue;
                }
                if (page === 1) firstSigCache[cacheKey] = sig;

                const paging = extractPaging(r.html, page, r.host);
                if (paging.nextPath) {
                    nextPageCache[cacheKey + ":" + (page + 1)] = paging.nextPath;
                }
                return pageResult(list, page, paging);
            } catch (e) { errs.push(errText(e, 340)); }
        }

        // 翻页全部命中 404/重复时视为已到末页，避免阻塞列表
        if (page > 1 && errs.every(s => /404|重复|空/.test(s))) {
            return {list: [], page: page, pagecount: page, limit: 20, total: (page - 1) * 20};
        }
        return diagPage("分类", new Error(errs.join("\n")), page);
    },
    async detailContent(ids) {
        const id = String((Array.isArray(ids) ? ids[0] : ids) || "");
        if (id.indexOf("cz4k-diag") === 0) {
            return {
                list: [{
                    vod_id: id, vod_name: "⚠ 厂长资源诊断",
                    vod_pic: "", vod_remarks: "点绿色简介按钮看全文",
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
            const pic = dyimg ? extractImgPic(dyimg[0], r.host) : "";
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
                    else if (/豆瓣/.test(kv[1])) vod.vod_remarks = "豆瓣 " + kv[2];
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
                    const epId = decodeEntities(am[1]).replace(/.*?\/v_play\//, "").replace(/\.html.*$/, "");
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
                    const epId = decodeEntities(am[1]).replace(/.*?\/v_play\//, "").replace(/\.html.*$/, "");
                    if (!epId || seenEp[epId]) continue;
                    seenEp[epId] = 1;
                    const epName = stripTags(am[2]) || ("第" + (fallbackEps.length + 1) + "集");
                    fallbackEps.push(epName.replace(/[$#]/g, " ") + "$" + epId);
                }
                if (fallbackEps.length) groups.push(fallbackEps);
            }

            if (!groups.length) throw new Error("详情无播放列表（可能需登录/会员）");
            vod.vod_play_from = groups.map((g, i) =>
                (tabNames[i] || ("线路" + (i + 1))).replace(/[$#]/g, " ")).join("$$$") + "$$$备用嗅探";
            vod.vod_play_url = groups.map(g => g.join("#")).join("$$$") + "$$$" + groups[0].join("#");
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
        const rawWd = String(wd || "").trim();
        const kw = encodeURIComponent(rawWd);
        const cacheKey = "search:" + rawWd;
        const paths = [];
        const add = p => { if (p && paths.indexOf(p) < 0) paths.push(p); };

        if (page > 1 && nextPageCache[cacheKey + ":" + page]) {
            add(nextPageCache[cacheKey + ":" + page]);
        }
        add("/nimasile?q=" + kw + (page > 1 ? "&page=" + page : ""));
        add((page > 1 ? "/page/" + page : "/") + "?s=" + kw);
        add("/xssearch?q=" + kw + (page > 1 ? "&page=" + page : ""));

        const errs = [];
        const p1Sig = page > 1 ? (firstSigCache[cacheKey] || "") : "";
        // 切源 quickSearch: 三条搜索路径共享5s总预算(WAF挂时不再3x12s),
        // 失败回空列表让切源面板打开; 普通搜索同预算回诊断
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        const searchDeadline = Date.now() + 4800;
        for (let i = 0; i < paths.length; i++) {
            if (searchDeadline - Date.now() < 800) { errs.push("搜索5s预算耗尽"); break; }
            try {
                const r = await fetchPage(paths[i], null, searchDeadline);
                const list = parseList(r.html, r.host);
                if (!list.length) {
                    errs.push("[" + paths[i] + "] 无结果");
                    continue;
                }
                const sig = listSig(list);
                if (page > 1 && p1Sig && sig === p1Sig) continue;
                if (page === 1) firstSigCache[cacheKey] = sig;

                const paging = extractPaging(r.html, page, r.host);
                if (paging.nextPath) nextPageCache[cacheKey + ":" + (page + 1)] = paging.nextPath;
                return pageResult(list, page, paging);
            } catch (e) { errs.push(errText(e, 260)); }
        }
        if (page > 1 || isQuick) return {list: [], page: page, pagecount: page, limit: 20, total: (page - 1) * 20};
        return diagPage("搜索", new Error(errs.join("\n")), page);
    },
    async playerContent(flag, id) {
        const epId = String(id || "");
        if (/^https?:\/\//.test(epId) && /\.(m3u8|mp4)(\?|$)/i.test(epId))
            return {parse: 0, url: epId, header: {"User-Agent": UA_PC}};

        const safeEp = /^[A-Za-z0-9_=+-]+$/.test(epId) ? epId : encodeURIComponent(epId);
        if (String(flag || "").indexOf("备用") >= 0)
            return {parse: 1, jx: 0, url: (goodHost || HOSTS[0]) + "/v_play/" + safeEp + ".html", header: {"User-Agent": UA_PC, "Referer": (goodHost || HOSTS[0]) + "/"}};
        const playPath = "/v_play/" + safeEp + ".html";
        const playDeadline = Date.now() + 9500; // 播放总预算10s
        let r;
        try { r = await fetchPage(playPath, null, Date.now() + 6000); }
        catch (e) { return {parse: 0, jx: 0, url: "", msg: "厂长播放失败(10s内): " + errText(e, 120) + "，请切备用嗅探线路/换源"}; }
        const html = r.html;
        const playPage = r.host + playPath;

        const iframeUrls = [];
        const addIframe = raw => {
            const u = absUrl(raw, r.host);
            if (u && !/^about:/i.test(u) && iframeUrls.indexOf(u) < 0) iframeUrls.push(u);
        };
        const vIfm = html.match(/<iframe[^>]+class=["'][^"']*viframe[^"']*["'][^>]*>/i);
        if (vIfm) addIframe(attr(vIfm[0], "src"));
        const iframeRe = /<iframe[^>]+src=["']([^"']+)["']/gi;
        let ifm;
        while ((ifm = iframeRe.exec(html)) !== null) addIframe(ifm[1]);

        for (let idx = 0; idx < iframeUrls.length && idx < 3; idx++) {
            if (playDeadline - Date.now() < 1000) break;
            const src = iframeUrls[idx];
            try {
                const ck = buildCookie(r.host);
                const hdrs = {"User-Agent": UA_PC, "Referer": playPage};
                if (ck) hdrs["Cookie"] = ck;
                const ih = await http(src, {headers: hdrs, timeout: Math.max(800, Math.min(3000, playDeadline - Date.now()))});
                const um = ih.match(/var\s+url\s*=\s*['"]([^'"]+)['"]/);
                if (um) {
                    const u = um[1].replace(/\\\//g, "/");
                    if (/^https?:\/\//i.test(u)) {
                        return {parse: 0, url: u, header: {"User-Agent": UA_PC, "Referer": src}};
                    }
                    if (/^[0-9a-fA-F]{16,}$/.test(u)) {
                        const code = u.split("").reverse().join("");
                        let temp = "";
                        for (let i = 0; i + 1 < code.length; i += 2)
                            temp += String.fromCharCode(parseInt(code.substr(i, 2), 16));
                        const mid = Math.floor((temp.length - 7) / 2);
                        const url = temp.substring(0, mid) + temp.substring(mid + 7);
                        if (/^https?:\/\//i.test(url))
                            return {parse: 0, url: url, header: {"User-Agent": UA_PC, "Referer": src}};
                    }
                }
                const pm = ih.match(/var\s+player\s*=\s*["']([^"']+)["']/);
                const rm = ih.match(/var\s+rand\s*=\s*["']([^"']+)["']/);
                if (pm && rm) {
                    const content = JSON.parse(aesCbcDecryptB64(pm[1], "VFBTzdujpR9FWBhe", rm[1]));
                    if (content && content.url)
                        return {parse: 0, url: content.url, header: {"User-Agent": UA_PC, "Referer": src}};
                }
                const direct = ih.match(/["']?(?:url|src)["']?\s*[:=]\s*['"](https?:\\?\/\\?\/[^'"]+(?:\.(?:m3u8|mp4|flv|mkv)|ctyunxs\.cn)[^'"]*)['"]/i);
                if (direct) {
                    return {
                        parse: 0,
                        url: direct[1].replace(/\\\//g, "/"),
                        header: {"User-Agent": UA_PC, "Referer": src}
                    };
                }
            } catch (e) {}
        }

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
                    return {parse: 0, url: um[1], header: {"User-Agent": UA_PC, "Referer": playPage}};
                }
            } catch (e) {}
        }

        const direct = html.match(/['"](https?:\\?\/\\?\/[^'"]+(?:\.(?:m3u8|mp4|flv|mkv)|ctyunxs\.cn)[^'"]*)['"]/i);
        if (direct) {
            return {
                parse: 0,
                url: direct[1].replace(/\\\//g, "/"),
                header: {"User-Agent": UA_PC, "Referer": playPage}
            };
        }

        if (iframeUrls.length) {
            return {parse: 1, jx: 0, url: iframeUrls[0], header: {"User-Agent": UA_PC, "Referer": playPage}};
        }
        return {parse: 1, jx: 0, url: playPage, header: {"User-Agent": UA_PC, "Referer": r.host + "/"}};
    }
};

export default dual(logic);
