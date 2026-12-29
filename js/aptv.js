// 苹果影视 (aptv8.com) CatVod JS 源
// 站点是 Nuxt SPA，影视数据走加密 JSON API：POST {host}/api/web/v1/tv/call
// 请求体 = AES-256-CBC(JSON + 设备字段) 的 base64，头 X-Post-Signature =
// HMAC-SHA256(密文)；响应同法加密。密钥取自站点自身前端 JS（公开下发）。
// 播放需游客身份：运行时调 /web/user/register/temp 领 token，不写死任何凭据。
// 封面是 AES-GCM 加密的 .tvi 文件，TVBox 无法直接显示，故 vod_pic 留空。
// 自包含：dual 适配层内联，不再 import ../lib/dual.js（部分壳解析不了
// 相对导入会整源加载失败）。唯一导入是引擎提供的 "catvod"：FongMi 等
// 新壳内置该模块（必须继承其 Spider）；没有内置模块的旧壳会把 "catvod"
// 解析成空模块，这里回退到内联垫片 + 全局 req/__JS_SPIDER__。
import * as BUILTIN from "catvod";

class ShimSpider {}
const shimNet = {
    async req(url, options) {
        const opts = Object.assign({async: true}, options || {});
        if (typeof http === "function") { // 壳提供的全局 http，非本文件 httpReq
            return await http(url, opts);
        }
        if (typeof _http === "function") {
            return await new Promise(resolve => _http(url, Object.assign({complete: resolve}, opts)));
        }
        throw new Error("net.req unavailable");
    }
};
const Spider = (BUILTIN && typeof BUILTIN.Spider === "function") ? BUILTIN.Spider : ShimSpider;
const net = (BUILTIN && BUILTIN.net && typeof BUILTIN.net.req === "function") ? BUILTIN.net : shimNet;
const LEGACY = typeof req === "function";
const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

// Returns response body as string. options: {method, headers, data, timeout}
async function httpReq(url, options) {
    const opts = Object.assign({}, options || {});
    opts.headers = Object.assign({"User-Agent": DEFAULT_UA}, opts.headers || {});
    if (opts.data != null && opts.body == null) opts.body = opts.data;
    if (LEGACY) {
        const res = req(url, opts);
        return res && res.content != null ? String(res.content) : "";
    }
    const res = await net.req(url, opts);
    if (res && res.error) throw new Error(String(res.error));
    return res && res.content != null ? String(res.content) : "";
}

function dual(logic) {
    if (LEGACY) {
        globalThis["__JS" + "_SPIDER__"] = {
            init(ext) { return logic.init ? logic.init(ext) : undefined; },
            async home(filter) { return JSON.stringify(await logic.homeContent(filter)); },
            async homeVod() {
                const data = logic.homeVideoContent ? await logic.homeVideoContent() : {list: []};
                return JSON.stringify(data);
            },
            async category(tid, pg, filter, extend) {
                return JSON.stringify(await logic.categoryContent(tid, pg, filter, extend));
            },
            async detail(id) { return JSON.stringify(await logic.detailContent([id])); },
            async search(wd, quick, pg) {
                return JSON.stringify(await logic.searchContent(wd, quick, pg || "1"));
            },
            async play(flag, id, flags) {
                return JSON.stringify(await logic.playerContent(flag, id, flags));
            }
        };
    }
    class App extends Spider {
        init(ext) { return logic.init ? logic.init(ext) : undefined; }
        homeContent(filter) { return logic.homeContent(filter); }
        homeVideoContent() { return logic.homeVideoContent ? logic.homeVideoContent() : {list: []}; }
        categoryContent(tid, pg, filter, extend) { return logic.categoryContent(tid, pg, filter, extend); }
        detailContent(ids) { return logic.detailContent(ids); }
        searchContent(wd, quick, pg) { return logic.searchContent(wd, quick, pg); }
        playerContent(flag, id, vipFlags) { return logic.playerContent(flag, id, vipFlags); }
    }
    return App;
}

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
function b64Encode(b) {
    let s = "";
    for (let i = 0; i < b.length; i += 3) {
        const a = b[i], c = i + 1 < b.length ? b[i + 1] : 0, d = i + 2 < b.length ? b[i + 2] : 0;
        s += B64[a >> 2] + B64[((a & 3) << 4) | (c >> 4)];
        s += i + 1 < b.length ? B64[((c & 15) << 2) | (d >> 6)] : "=";
        s += i + 2 < b.length ? B64[d & 63] : "=";
    }
    return s;
}
function b64Decode(s) {
    const rev = {};
    for (let i = 0; i < 64; i++) rev[B64[i]] = i;
    const b = [];
    let acc = 0, bits = 0;
    for (const ch of s) {
        if (ch === "=") break;
        if (!(ch in rev)) continue;
        acc = (acc << 6) | rev[ch];
        bits += 6;
        if (bits >= 8) { bits -= 8; b.push((acc >> bits) & 255); }
    }
    return b;
}
function sha256(bytes) {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    let h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const msg = bytes.slice();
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
    let k = key.slice();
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

/* ---------------- API ---------------- */
const HOSTS = ["https://aptv8.com", "https://aptv.tv"]; // aptv.tv 为站方公布的永久域名
const TIMEOUT = 12000;
let hostIdx = 0;
let guestToken = "";
let deviceId = "";
function uuid() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        return (c === "x" ? r : (r & 3) | 8).toString(16);
    });
}
async function apiPost(path, data, token) {
    if (!deviceId) deviceId = uuid();
    const body = Object.assign({}, data, {
        device_id: deviceId, brand: "BROWSER", model: "UNKNOWN",
        appVer: "-1", osVer: "1", timestamp: Math.floor(Date.now() / 1000)
    });
    const enc = b64Encode(aesCbcEncrypt(utf8Encode(JSON.stringify(body))));
    const sig = b64Encode(hmacSha256(HMAC_KEY, utf8Encode(enc)));
    const headers = {
        "Content-Type": "text/plain",
        "X-Post-Signature": sig,
        "Referer": HOSTS[hostIdx] + "/cinema"
    };
    if (token) headers["Authorization"] = "Bearer " + token;
    let lastErr = null;
    for (let attempt = 0; attempt < HOSTS.length + 1; attempt++) {
        try {
            const text = await httpReq(HOSTS[hostIdx] + "/api" + path, {
                method: "POST", headers, data: enc, timeout: TIMEOUT
            });
            const json = JSON.parse(utf8Decode(aesCbcDecrypt(b64Decode(text.trim()))));
            if (json && typeof json.code === "number") return json;
            throw new Error("bad response");
        } catch (e) {
            lastErr = e;
            hostIdx = (hostIdx + 1) % HOSTS.length; // 失败切备用域名重试一次
        }
    }
    throw lastErr || new Error("request failed");
}
async function tv(operation, params, query, payload, token) {
    const data = {operation, params: params || {}, query: query || {}};
    if (payload) data.payload = payload;
    if (operation === "playback.session") data.idempotency_key = uuid();
    const res = await apiPost("/web/v1/tv/call", data, token);
    if (res.code !== 200) {
        const err = new Error(res.message || ("code " + res.code));
        err.code = res.code;
        throw err;
    }
    return res.data;
}
async function ensureGuest() {
    if (guestToken) return guestToken;
    const res = await apiPost("/web/user/register/temp", {content: ""});
    if (res.code === 200 && res.data && res.data.tokens && res.data.tokens.accessToken) {
        guestToken = res.data.tokens.accessToken;
        return guestToken;
    }
    throw new Error("guest register failed");
}
async function tvAuth(operation, params, query, payload) {
    try {
        return await tv(operation, params, query, payload, await ensureGuest());
    } catch (e) {
        if (e.code === 401) { // token 失效，重新领游客身份再试一次
            guestToken = "";
            return await tv(operation, params, query, payload, await ensureGuest());
        }
        throw e;
    }
}

/* ---------------- 分类 / 筛选 ---------------- */
// 大类（站点顶部 8 个）到筛选接口 kind 的映射；热门/漫剧/海外剧无对应 kind
const KIND_BY_TITLE = {"电影": "movie", "电视剧": "series", "动漫": "anime", "短剧": "short", "综艺": "variety"};
let homeCache = null;      // {classes, filters, sectionsByClass, kindByClass}
const cursorCache = {};    // key -> {page: cursor}
const lineIdByName = {};   // 线路名 -> line id

function trimOptions(options, max, dropKindLabels) {
    return (options || [])
        .filter(o => o && o.label && o.value != null && String(o.value) !== "0")
        .filter(o => !dropKindLabels || !dropKindLabels.includes(o.label))
        .sort((a, b) => (b.count || 0) - (a.count || 0))
        .slice(0, max)
        .map(o => ({n: String(o.label), v: String(o.value)}));
}
async function loadHome() {
    if (homeCache) return homeCache;
    const pages = await tv("pages.list");
    const home = (pages.pages || []).find(p => p.key === "home") || (pages.pages || [])[0];
    const tabs = (home.tabs || []).filter(t => t.content_type === "category" && t.id && t.title);
    const [filterData, ...tabData] = await Promise.all([
        tv("catalog.work_filters").catch(() => ({filters: []})),
        ...tabs.map(t => tv("pages.tab", {id: t.id}, {platform: "web", app_version: "1.0.0"})
            .catch(() => ({modules: []})))
    ]);
    const dict = {};
    for (const f of filterData.filters || []) dict[f.key] = f;
    const areaOpts = trimOptions(dict.area && dict.area.options, 24);
    const yearOpts = (dict.year ? dict.year.options : [])
        .filter(o => Number(o.value) >= 2015 && Number(o.value) <= 2027)
        .sort((a, b) => Number(b.value) - Number(a.value))
        .map(o => ({n: String(o.label), v: String(o.value)}));
    const tagOpts = trimOptions(dict.tag && dict.tag.options, 30,
        ["电影", "连续剧", "综艺", "动漫", "短剧", "剧情片"]);
    const serialOpts = (dict.serial_state ? dict.serial_state.options : [])
        .map(o => ({n: String(o.label), v: String(o.value)}));
    const sortOpts = (dict.sort ? dict.sort.options : [])
        .map(o => ({n: String(o.label), v: String(o.value)}));

    const classes = [], filters = {}, sectionsByClass = {}, kindByClass = {};
    tabs.forEach((t, i) => {
        classes.push({type_id: t.id, type_name: t.title});
        kindByClass[t.id] = KIND_BY_TITLE[t.title] || "";
        const sections = (tabData[i].modules || [])
            .filter(m => m.kind === "content_grid" && m.collection_id && m.title)
            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
        sectionsByClass[t.id] = sections;
        const groups = [];
        if (sections.length) groups.push({
            key: "section", name: "板块",
            value: [{n: "全部", v: ""}].concat(sections.map(m => ({n: m.title, v: m.collection_id})))
        });
        if (areaOpts.length) groups.push({key: "area", name: "地区", value: [{n: "全部", v: ""}].concat(areaOpts)});
        if (yearOpts.length) groups.push({key: "year", name: "年份", value: [{n: "全部", v: ""}].concat(yearOpts)});
        if (tagOpts.length) groups.push({key: "tag", name: "标签", value: [{n: "全部", v: ""}].concat(tagOpts)});
        if (serialOpts.length) groups.push({key: "serial_state", name: "更新状态", value: [{n: "全部", v: ""}].concat(serialOpts)});
        if (sortOpts.length) groups.push({key: "sort", name: "排序", value: sortOpts});
        filters[t.id] = groups;
    });
    homeCache = {classes, filters, sectionsByClass, kindByClass};
    return homeCache;
}
function vodOf(w) {
    const remarks = [w.continuation || w.subtitle || "",
        w.score ? String(w.score) : "", w.release_year ? String(w.release_year) : ""]
        .filter(Boolean).join(" ");
    return {
        vod_id: w.id,
        vod_name: w.title || "",
        vod_pic: "", // 封面为加密 .tvi，壳无法显示
        vod_remarks: remarks
    };
}
// 游标分页适配 TVBox 页码：缓存每页游标，缺失时从第一页顺序补齐
async function paged(key, pg, fetchPage) {
    const page = Math.max(1, parseInt(pg) || 1);
    if (page === 1) cursorCache[key] = {};
    const cache = cursorCache[key] || (cursorCache[key] = {});
    let data = null;
    for (let p = 1; p <= page; p++) {
        const cursor = p === 1 ? "" : cache[p];
        if (p > 1 && !cursor) return {list: [], page, pagecount: page, limit: 30, total: 0};
        if (p === page) data = await fetchPage(cursor);
        else {
            const prev = await fetchPage(cursor);
            if (prev.next_cursor) cache[p + 1] = prev.next_cursor;
            else return {list: [], page, pagecount: p, limit: 30, total: 0};
        }
    }
    if (data.next_cursor) cache[page + 1] = data.next_cursor;
    return {
        list: data.list,
        page,
        pagecount: data.has_more ? page + 1 : page,
        limit: 30,
        total: data.has_more ? (page + 1) * 30 : page * 30
    };
}

const logic = {
    async homeContent() {
        const home = await loadHome();
        return {class: home.classes, filters: home.filters};
    },
    async homeVideoContent() {
        const home = await loadHome();
        const first = home.classes[0];
        if (!first) return {list: []};
        const res = await logic.categoryContent(first.type_id, "1", false, {});
        return {list: res.list || []};
    },
    async categoryContent(tid, pg, filter, extend) {
        const home = await loadHome();
        const ext = extend || {};
        const section = ext.section || "";
        const workKeys = ["area", "year", "tag", "serial_state"];
        const useWorks = !section && (workKeys.some(k => ext[k]) ||
            (ext.sort && ext.sort !== "updated_desc"));
        if (section || !useWorks) {
            const sections = home.sectionsByClass[tid] || [];
            const collectionId = section || (sections[0] && sections[0].collection_id);
            if (collectionId) {
                return paged("col:" + collectionId, pg, async cursor => {
                    const q = {limit: "30"};
                    if (cursor) q.cursor = cursor;
                    const data = await tv("catalog.collection_items", {id: collectionId}, q);
                    return {
                        list: (data.items || []).filter(it => it.work).map(it => vodOf(it.work)),
                        has_more: !!data.has_more, next_cursor: data.next_cursor || ""
                    };
                });
            }
        }
        const query = {limit: "30", sort: ext.sort || "updated_desc"};
        const kind = home.kindByClass[tid];
        if (kind) query.kind = kind;
        for (const k of workKeys) if (ext[k]) query[k] = ext[k];
        return paged("works:" + tid + ":" + JSON.stringify(query), pg, async cursor => {
            const q = Object.assign({}, query);
            if (cursor) q.cursor = cursor;
            const data = await tv("catalog.works", {}, q);
            return {
                list: (data.items || []).map(vodOf),
                has_more: !!data.has_more, next_cursor: data.next_cursor || ""
            };
        });
    },
    async detailContent(ids) {
        const id = String(Array.isArray(ids) ? ids[0] : ids);
        const [work, episodes] = await Promise.all([
            tv("catalog.work", {id}),
            (async () => {
                const all = [];
                let cursor = "";
                for (let i = 0; i < 20; i++) {
                    const q = {limit: "100"};
                    if (cursor) q.cursor = cursor;
                    const data = await tv("catalog.episodes", {id}, q);
                    all.push(...(data.items || []));
                    if (!data.has_more || !data.next_cursor) break;
                    cursor = data.next_cursor;
                }
                return all.filter(e => e && e.id)
                    .sort((a, b) => (a.sort_order || a.episode_number || 0) - (b.sort_order || b.episode_number || 0));
            })()
        ]);
        let lines = [{name: "线路2", id: ""}];
        if (episodes.length) {
            try {
                const data = await tvAuth("playback.lines", {}, {episode_id: episodes[0].id});
                const items = (data.items || []).filter(l => l && l.id && !l.is_vip);
                if (items.length) lines = items.map(l => ({name: l.name || "线路", id: l.id}));
            } catch (e) { /* 线路拿不到时播放时再解析 */ }
        }
        for (const l of lines) if (l.id) lineIdByName[l.name] = l.id;
        const epNames = episodes.map((e, i) => {
            const name = episodes.length === 1 ? "正片"
                : String(e.title || e.episode_number || (i + 1)).replace(/[$#]/g, " ");
            return name + "$" + e.id;
        });
        const people = work.people || [];
        return {
            list: [{
                vod_id: id,
                vod_name: work.title || "",
                vod_pic: "",
                type_name: (work.tags || []).join(","),
                vod_year: work.release_year ? String(work.release_year) : "",
                vod_area: work.area || "",
                vod_director: people.filter(p => p.credit_type === "director").map(p => p.name).join(","),
                vod_actor: people.filter(p => p.credit_type === "actor").map(p => p.name).join(","),
                vod_content: work.description || "",
                vod_remarks: work.continuation || work.subtitle || "",
                vod_play_from: lines.map(l => l.name).join("$$$"),
                vod_play_url: lines.map(() => epNames.join("#")).join("$$$")
            }]
        };
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        if (!keyword) return {list: [], page: 1, pagecount: 1, limit: 30, total: 0};
        return paged("search:" + keyword, pg || "1", async cursor => {
            const q = {q: keyword, limit: "30"};
            if (cursor) q.cursor = cursor;
            const data = await tv("search.works", {}, q);
            return {
                list: (data.items || []).filter(w => w.is_playable !== false).map(vodOf),
                has_more: !!data.has_more, next_cursor: data.next_cursor || ""
            };
        });
    },
    async playerContent(flag, id) {
        const payload = {episode_id: String(id), platform: "web", app_version: "1.0.0"};
        const lineId = lineIdByName[flag];
        if (lineId) {
            payload.preferred_line_id = lineId;
            payload.manual_line_selection = true;
        }
        const data = await tvAuth("playback.session", {}, {}, payload);
        return {
            parse: 0,
            url: data.manifest_url || "",
            header: {"User-Agent": "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36"}
        };
    }
};

export default dual(logic);
