// NO视频 novipnoad TVBox JS 源
// 仅依赖 lib/dual.js 既有的 {dual, http, httpFull, isLegacy}，不修改 dual.js / aptv.js。
import {dual, http, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = [
    "https://www.novipnoad.cc",
    "https://www.novipnoad.uk",
    "https://www.novipnoad.net",
    "https://www.novipnoad.us",
    "https://www.novipnoad.xyz",
    "https://www.novipnoad.com",
    "https://www.novipnoad.ca"
];

const UA_VIA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const UA_PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PROFILES = [
    {
        "User-Agent": UA_VIA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
        "Upgrade-Insecure-Requests": "1"
    },
    {
        "User-Agent": UA_IOS,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9,en;q=0.8"
    },
    {
        "User-Agent": UA_PC,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Upgrade-Insecure-Requests": "1"
    }
];

let goodHost = "";
let goodProfile = 0;
let lastDiag = "";
let proxyUrlBuilder = null;
const cookieJar = {};
const nextPageCache = {};
const firstSigCache = {};

const CLASSES = [
    {type_id: "tv", type_name: "剧集"},
    {type_id: "movie", type_name: "电影"},
    {type_id: "anime", type_name: "动画"},
    {type_id: "shows", type_name: "综艺"},
    {type_id: "music", type_name: "音乐"},
    {type_id: "short", type_name: "短片"},
    {type_id: "other", type_name: "其他"}
];
const ORDER_FILTER = {
    key: "orderby",
    name: "排序",
    value: [
        {n: "时间", v: "date"},
        {n: "标题", v: "title"},
        {n: "浏览量", v: "view"},
        {n: "点赞", v: "like"},
        {n: "评论", v: "comment"}
    ]
};
const FILTERS = {
    tv: [
        {
            key: "sub",
            name: "地区",
            value: [
                {n: "全部", v: ""},
                {n: "港剧", v: "hongkong"},
                {n: "台剧", v: "taiwan"},
                {n: "欧美剧", v: "western"},
                {n: "日剧", v: "japan"},
                {n: "韩剧", v: "korea"},
                {n: "泰剧", v: "thailand"},
                {n: "土耳其剧", v: "turkey"}
            ]
        },
        ORDER_FILTER
    ]
};
CLASSES.forEach(c => { if (!FILTERS[c.type_id]) FILTERS[c.type_id] = [ORDER_FILTER]; });

/* ---------------- 基础工具 ---------------- */
function decode(s) {
    return String(s || "")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
        .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/&quot;/g, "\"")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&nbsp;/g, " ")
        .trim();
}
function attr(tag, name) {
    const m = new RegExp("(?:^|[\\s<])" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+))", "i").exec(tag || "");
    return m ? decode(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || ""))) : "";
}
function normalizeHeaders(hdrs) {
    if (!hdrs) return {};
    if (typeof hdrs === "string") {
        try { const obj = JSON.parse(hdrs); if (obj && typeof obj === "object") return obj; } catch (e) {}
        return {};
    }
    return typeof hdrs === "object" ? hdrs : {};
}
function getHeader(hdrs, name) {
    const map = normalizeHeaders(hdrs);
    const low = name.toLowerCase();
    const keys = Object.keys(map);
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === low) {
            const v = map[keys[i]];
            return Array.isArray(v) ? String(v[0] || "") : String(v || "");
        }
    }
    return "";
}
function applyCookieLine(jar, line) {
    const raw = String(line || "");
    const kv = raw.split(";")[0].trim();
    const eq = kv.indexOf("=");
    if (eq <= 0) return false;
    const key = kv.slice(0, eq).trim();
    const val = kv.slice(eq + 1).trim();
    if (/^(?:expires|max-age|path|domain|samesite|secure|httponly)$/i.test(key)) return false;
    const expired = /;\s*(?:max-age\s*=\s*-?0+(?:\s*;|$)|expires\s*=\s*[^;]*(?:1970|1969))/i.test(raw);
    if (expired) {
        if (Object.prototype.hasOwnProperty.call(jar, key)) {
            delete jar[key];
            return true;
        }
        return false;
    }
    const changed = jar[key] !== val;
    jar[key] = val;
    return changed;
}
function parseResponseCookies(hdrs) {
    const out = {};
    try {
        const map = normalizeHeaders(hdrs);
        let sc = null;
        const keys = Object.keys(map);
        for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === "set-cookie") { sc = map[keys[i]]; break; }
        }
        if (!sc) return out;
        const arr = Array.isArray(sc) ? sc : String(sc).split(/,\s*(?=[^;,\s]+=)/);
        for (let i = 0; i < arr.length; i++) applyCookieLine(out, arr[i]);
    } catch (e) {}
    return out;
}
function saveCookies(host, hdrs) {
    const fresh = parseResponseCookies(hdrs);
    const keys = Object.keys(fresh);
    if (!keys.length) return fresh;
    const jar = cookieJar[host] || (cookieJar[host] = {});
    for (let i = 0; i < keys.length; i++) jar[keys[i]] = fresh[keys[i]];
    return fresh;
}
function setCookieLine(host, line) {
    const jar = cookieJar[host] || (cookieJar[host] = {});
    return applyCookieLine(jar, line);
}
function cookieHeader(host) {
    const jar = cookieJar[host] || {};
    return Object.keys(jar).map(k => k + "=" + jar[k]).join("; ");
}
function resolveUrl(target, host, curUrl) {
    const t = decode(String(target || "")).trim();
    if (!t || /^javascript:/i.test(t)) return "";
    if (/^https?:\/\//i.test(t)) return t;
    if (t.indexOf("//") === 0) return "https:" + t;
    if (t.indexOf("/") === 0) return host + t;
    if (t.indexOf("?") === 0) return curUrl.split("?")[0] + t;
    return host + "/" + t;
}
function isChallenge(html) {
    return /Just a moment|cf-mitigated|challenges\.cloudflare\.com|Attention Required|cf-browser-verification|_cf_chl_opt/i.test(html || "");
}
function shortHost(host) {
    return String(host || "").replace(/^https?:\/\/(?:www\.)?/i, "");
}
function safeSnip(s, maxLen) {
    return String(s || "").replace(/\s+/g, " ").replace(/</g, "[").replace(/>/g, "]").slice(0, maxLen || 140);
}
function preview(html, extra) {
    const raw = String(html || "");
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
    const title = decode(t ? t[1].replace(/<[^>]+>/g, "") : "").slice(0, 32);
    let out = "L" + raw.length + (title ? " T:" + title : "");
    if (extra) out += " " + extra;
    out += " @" + safeSnip(raw, 120);
    return out;
}

/* ---------------- 纯 JS Base64 / UTF-8（支持 URL-safe 编解码） ---------------- */
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64DecodeStr(s) {
    const clean = String(s || "").replace(/-/g, "+").replace(/_/g, "/").replace(/[^A-Za-z0-9+/=]/g, "");
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
        const a = B64_CHARS.indexOf(clean[i]), b = B64_CHARS.indexOf(clean[i + 1]);
        const c = clean[i + 2] === "=" || i + 2 >= clean.length ? -1 : B64_CHARS.indexOf(clean[i + 2]);
        const d = clean[i + 3] === "=" || i + 3 >= clean.length ? -1 : B64_CHARS.indexOf(clean[i + 3]);
        if (a < 0 || b < 0) break;
        out.push(String.fromCharCode((a << 2) | (b >> 4)));
        if (c >= 0) out.push(String.fromCharCode(((b & 15) << 4) | (c >> 2)));
        if (d >= 0) out.push(String.fromCharCode(((c & 3) << 6) | d));
    }
    return out.join("");
}
function b64EncodeStr(s) {
    const str = String(s || "");
    const out = [];
    for (let i = 0; i < str.length; i += 3) {
        const a = str.charCodeAt(i) & 255;
        const b = i + 1 < str.length ? (str.charCodeAt(i + 1) & 255) : 0;
        const c = i + 2 < str.length ? (str.charCodeAt(i + 2) & 255) : 0;
        out.push(
            B64_CHARS[a >> 2],
            B64_CHARS[((a & 3) << 4) | (b >> 4)],
            i + 1 < str.length ? B64_CHARS[((b & 15) << 2) | (c >> 6)] : "=",
            i + 2 < str.length ? B64_CHARS[c & 63] : "="
        );
    }
    return out.join("");
}
function utf8EncodeBytes(s) {
    const b = [];
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c < 128) b.push(c);
        else if (c < 2048) b.push(192 | (c >> 6), 128 | (c & 63));
        else b.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
    }
    return b;
}
function utf8DecodeBytes(arr) {
    const chunks = [];
    let codes = [];
    for (let i = 0; i < arr.length;) {
        const c = arr[i++];
        if (c < 128) codes.push(c);
        else if (c >= 240 && i + 2 < arr.length) {
            const cp = ((c & 7) << 18) | ((arr[i++] & 63) << 12) | ((arr[i++] & 63) << 6) | (arr[i++] & 63);
            const v = cp - 0x10000;
            codes.push(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
        } else if (c >= 224 && i + 1 < arr.length) {
            codes.push(((c & 15) << 12) | ((arr[i++] & 63) << 6) | (arr[i++] & 63));
        } else if (i < arr.length) {
            codes.push(((c & 31) << 6) | (arr[i++] & 63));
        }
        if (codes.length >= 4096) {
            chunks.push(String.fromCharCode.apply(null, codes));
            codes = [];
        }
    }
    if (codes.length) chunks.push(String.fromCharCode.apply(null, codes));
    return chunks.join("");
}
function utf8ToB64(str) {
    const bytes = utf8EncodeBytes(String(str || ""));
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return b64EncodeStr(bin);
}
function b64UrlEncodeUtf8(str) {
    return utf8ToB64(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64UrlDecodeUtf8(str) {
    const bin = b64DecodeStr(str);
    const bytes = new Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 255;
    return utf8DecodeBytes(bytes);
}

/* ---------------- JS 挑战解包沙箱 ---------------- */
function extractMetaRedirect(html, host, curUrl) {
    const m = /<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]+content\s*=\s*["'][^"']*url\s*=\s*([^"'\s;>]+)/i.exec(html || "");
    return m ? resolveUrl(m[1], host, curUrl) : "";
}

async function trySolveChallenge(html, host, curUrl, ua) {
    const raw = String(html || "");
    const metaNext = extractMetaRedirect(raw, host, curUrl);
    if (metaNext && metaNext !== curUrl) return {redirect: metaNext};

    const scripts = [];
    const sRe = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
    let sm;
    while ((sm = sRe.exec(raw))) {
        const a = sm[1] || "";
        if (/\bsrc\s*=/i.test(a)) continue;
        const type = attr(a, "type");
        if (type && !/javascript|ecmascript/i.test(type)) continue;
        const body = sm[2].replace(/^\s*<!--/, "").replace(/-->\s*$/, "").trim();
        if (body && !/googletagmanager|hm\.baidu|cnzz/i.test(body)) scripts.push(body);
    }
    if (!scripts.length) return {err: "no-script"};

    let written = "";
    let redirect = "";
    let cookieChanged = false;
    let needReload = false;
    let formReq = null;
    let lastErr = "";
    let timerCount = 0;
    const loadHandlers = [];
    const noop = () => {};

    const capture = v => {
        const s = String(v == null ? "" : v);
        if (s.length > written.length) written = s;
    };

    const formsList = [];
    const formRe = /<form([^>]*)>([\s\S]*?)<\/form>/gi;
    let fm;
    while ((fm = formRe.exec(raw))) {
        const fTag = "<form " + fm[1] + ">";
        const fAction = attr(fTag, "action") || curUrl;
        const fMethod = (attr(fTag, "method") || "get").toLowerCase();
        const inputs = [];
        const inRe = /<input([^>]*)>/gi;
        let im;
        while ((im = inRe.exec(fm[2]))) {
            const it = "<input " + im[1] + ">";
            inputs.push({
                id: attr(it, "id"),
                name: attr(it, "name"),
                value: attr(it, "value"),
                getAttribute: k => attr(it, k),
                setAttribute: function (k, v) { if (k === "value") this.value = String(v); }
            });
        }
        formsList.push({
            id: attr(fTag, "id"),
            action: fAction,
            method: fMethod,
            elements: inputs,
            submit: function () {
                const pairs = [];
                for (let i = 0; i < inputs.length; i++) {
                    if (inputs[i].name) {
                        pairs.push(encodeURIComponent(inputs[i].name) + "=" + encodeURIComponent(inputs[i].value || ""));
                    }
                }
                const target = resolveUrl(this.action || curUrl, host, curUrl) || curUrl;
                formReq = {method: this.method || "get", url: target, qs: pairs.join("&")};
            }
        });
    }

    function makeElem(tagHtml) {
        const inner = String(tagHtml || "").replace(/^<[^>]+>/, "").replace(/<\/[^>]+>$/, "");
        return {
            _inner: inner,
            get innerHTML() { return this._inner; },
            set innerHTML(v) { this._inner = String(v || ""); if (this._inner.length > 300) capture(this._inner); },
            innerText: decode(inner.replace(/<[^>]+>/g, " ")),
            textContent: decode(inner.replace(/<[^>]+>/g, " ")),
            value: attr(tagHtml, "value"),
            href: attr(tagHtml, "href"),
            src: attr(tagHtml, "src"),
            style: {},
            getAttribute: k => attr(tagHtml, k),
            setAttribute: noop,
            appendChild: noop,
            removeChild: noop,
            replaceWith: el => { if (el && el.innerHTML) capture(el.innerHTML); },
            remove: noop,
            submit: noop,
            addEventListener: noop
        };
    }
    function findById(id) {
        for (let i = 0; i < formsList.length; i++) {
            if (formsList[i].id === id) return formsList[i];
            for (let j = 0; j < formsList[i].elements.length; j++) {
                if (formsList[i].elements[j].id === id) return formsList[i].elements[j];
            }
        }
        const esc = String(id || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const m = new RegExp("<([a-z0-9]+)[^>]+id=[\"']?" + esc + "[\"']?[^>]*>[\\s\\S]*?<\\/\\1>", "i").exec(raw)
            || new RegExp("<[a-z0-9]+[^>]+id=[\"']?" + esc + "[\"']?[^>]*>", "i").exec(raw);
        return makeElem(m ? m[0] : "");
    }

    const qIdx = curUrl.indexOf("?");
    const locObj = {
        _href: curUrl,
        get href() { return this._href; },
        set href(v) {
            const u = resolveUrl(v, host, curUrl);
            if (u) { if (u === curUrl) needReload = true; else redirect = u; }
        },
        pathname: curUrl.replace(/^https?:\/\/[^/]+/, "").split("?")[0] || "/",
        search: qIdx >= 0 ? curUrl.slice(qIdx) : "",
        hash: "",
        origin: host,
        hostname: host.replace(/^https?:\/\//i, ""),
        host: host.replace(/^https?:\/\//i, ""),
        protocol: "https:",
        replace: v => {
            const u = resolveUrl(v, host, curUrl);
            if (u) { if (u === curUrl) needReload = true; else redirect = u; }
        },
        assign: v => {
            const u = resolveUrl(v, host, curUrl);
            if (u) { if (u === curUrl) needReload = true; else redirect = u; }
        },
        reload: () => { needReload = true; },
        toString: function () { return this._href; }
    };

    const docBody = {
        _html: "", style: {},
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = String(v || ""); capture(this._html); },
        appendChild: noop, removeChild: noop
    };
    const docEl = {
        _html: "",
        get innerHTML() { return this._html; },
        set innerHTML(v) { this._html = String(v || ""); capture(this._html); },
        get outerHTML() { return this._html; },
        set outerHTML(v) { this._html = String(v || ""); capture(this._html); }
    };
    const docObj = {
        head: {innerHTML: "", appendChild: noop, removeChild: noop},
        body: docBody,
        documentElement: docEl,
        forms: formsList,
        readyState: "complete",
        URL: curUrl,
        domain: host.replace(/^https?:\/\//i, ""),
        referrer: host + "/",
        location: locObj,
        get cookie() { return cookieHeader(host); },
        set cookie(v) { if (setCookieLine(host, v)) cookieChanged = true; },
        open: () => { written = ""; },
        write: s => { written += String(s == null ? "" : s); },
        writeln: s => { written += String(s == null ? "" : s) + "\n"; },
        close: noop,
        getElementById: findById,
        querySelector: sel => {
            const s = String(sel || "").trim();
            if (s.charAt(0) === "#") return findById(s.slice(1));
            if (s === "form" && formsList.length) return formsList[0];
            return makeElem("");
        },
        querySelectorAll: () => [],
        getElementsByTagName: tag => (String(tag || "").toLowerCase() === "form" ? formsList : []),
        createElement: tag => {
            const el = makeElem("");
            if (String(tag || "").toLowerCase() === "a") {
                Object.defineProperty(el, "href", {
                    get() { return this._h || ""; },
                    set(v) {
                        this._h = String(v || "");
                        const m = /^https?:\/\/([^/]+)(\/.*)?$/i.exec(this._h);
                        this.hostname = m ? m[1] : locObj.hostname;
                        this.host = this.hostname;
                        this.pathname = m ? (m[2] || "/").split("?")[0] : "/";
                    }
                });
            }
            return el;
        },
        addEventListener: (ev, fn) => { if (typeof fn === "function") loadHandlers.push(fn); }
    };

    const storageStub = () => {
        const m = {};
        return {
            getItem: k => Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null,
            setItem: (k, v) => { m[k] = String(v); },
            removeItem: k => { delete m[k]; },
            clear: () => { Object.keys(m).forEach(k => delete m[k]); }
        };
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
    const fakeTextDecoder = function () {};
    fakeTextDecoder.prototype.decode = function (buf) {
        if (typeof buf === "string") return buf;
        const arr = (typeof ArrayBuffer !== "undefined" && ArrayBuffer.isView(buf))
            ? new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
            : (buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf);
        return utf8DecodeBytes(arr || []);
    };
    const fakeTextEncoder = function () {};
    fakeTextEncoder.prototype.encode = function (s) { return new Uint8Array(utf8EncodeBytes(String(s || ""))); };

    const navObj = {
        userAgent: ua || UA_VIA,
        language: "zh-CN",
        languages: ["zh-CN", "zh", "en-US", "en"],
        platform: "Linux armv8l",
        webdriver: false,
        cookieEnabled: true,
        hardwareConcurrency: 8
    };
    const screenObj = {width: 412, height: 915, availWidth: 412, availHeight: 915, colorDepth: 24, pixelDepth: 24};
    const histObj = {length: 2, back: noop, go: noop, pushState: noop, replaceState: noop};
    const lsObj = storageStub();
    const ssObj = storageStub();
    const cryptoObj = {
        getRandomValues: arr => {
            for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
            return arr;
        }
    };
    const perfObj = {now: () => Date.now()};
    const consObj = {log: noop, warn: noop, error: noop, info: noop, debug: noop};

    const setTimeoutFn = fn => {
        if (timerCount >= 16) return 0;
        timerCount++;
        try {
            if (typeof fn === "function") fn();
            else if (typeof fn === "string" && fn.trim()) execDirect(fn);
        } catch (e) { lastErr = String(e && e.message || e).slice(0, 80); }
        return timerCount;
    };

    const winObj = {
        document: docObj,
        location: locObj,
        navigator: navObj,
        screen: screenObj,
        innerWidth: 412,
        innerHeight: 915,
        outerWidth: 412,
        outerHeight: 915,
        devicePixelRatio: 2.625,
        history: histObj,
        localStorage: lsObj,
        sessionStorage: ssObj,
        URL: FakeURL,
        URLSearchParams: FakeURLSearchParams,
        TextDecoder: fakeTextDecoder,
        TextEncoder: fakeTextEncoder,
        atob: b64DecodeStr,
        btoa: b64EncodeStr,
        crypto: cryptoObj,
        performance: perfObj,
        setTimeout: setTimeoutFn,
        setInterval: noop,
        clearTimeout: noop,
        clearInterval: noop,
        requestAnimationFrame: setTimeoutFn,
        console: consObj,
        alert: noop,
        addEventListener: (ev, fn) => { if (typeof fn === "function") loadHandlers.push(fn); }
    };
    winObj.window = winObj;
    winObj.self = winObj;
    winObj.top = winObj;
    winObj.parent = winObj;

    function checkWinLoc() {
        if (typeof winObj.location === "string") {
            const u = resolveUrl(winObj.location, host, curUrl);
            if (u) { if (u === curUrl) needReload = true; else redirect = u; }
        }
    }

    function execDirect(code) {
        const clean = code.replace(/^\s*["']use strict["'];?/, "");
        const fn = new Function(
            "window", "self", "top", "parent", "document", "location", "navigator", "screen",
            "history", "localStorage", "sessionStorage", "URL", "URLSearchParams",
            "TextDecoder", "TextEncoder", "atob", "btoa", "crypto", "performance",
            "setTimeout", "setInterval", "clearTimeout", "clearInterval", "requestAnimationFrame",
            "console", "alert",
            clean + "\n;return typeof location==='string'?location:'';"
        );
        const locRet = fn.call(
            winObj,
            winObj, winObj, winObj, winObj, docObj, locObj, navObj, screenObj,
            histObj, lsObj, ssObj, FakeURL, FakeURLSearchParams,
            fakeTextDecoder, fakeTextEncoder, b64DecodeStr, b64EncodeStr, cryptoObj, perfObj,
            setTimeoutFn, noop, noop, noop, setTimeoutFn,
            consObj, noop
        );
        if (locRet) {
            const u = resolveUrl(locRet, host, curUrl);
            if (u) { if (u === curUrl) needReload = true; else redirect = u; }
        }
        checkWinLoc();
    }

    const joined = scripts.join(";\n");
    try {
        execDirect(joined);
    } catch (e) {
        lastErr = String(e && e.message || e).slice(0, 80);
        if (!cookieChanged && !redirect && !needReload && !formReq && written.length <= 200) {
            try {
                const clean = joined.replace(/^\s*["']use strict["'];?/, "");
                new Function("winObj", "with (winObj) {\n" + clean + "\n}")(winObj);
                checkWinLoc();
            } catch (e2) { lastErr = String(e2 && e2.message || e2).slice(0, 80); }
        }
    }

    if (typeof winObj.onload === "function") {
        try { winObj.onload(); } catch (e) {}
    }
    for (let i = 0; i < loadHandlers.length; i++) {
        try { loadHandlers[i](); } catch (e) {}
    }
    await Promise.resolve();

    if (written && written.length > 200) return {html: written};
    if (formReq) return {form: formReq};
    if (redirect) return {redirect: redirect};
    if (cookieChanged || needReload) return {reload: true};
    return {err: lastErr || "no-effect"};
}

/* ---------------- 页面拉取（就地重解失效 Cookie + 12 秒总预算防壳掐断） ---------------- */
async function requestWithChallenge(host, path, prof, deadline, validator) {
    let url = host + path;
    let method = "get";
    let body = "";
    let r = null;
    let html = "";
    let solveNote = "";
    let solveAttempts = 0;

    for (let hop = 0; hop < 4; hop++) {
        const rem = deadline - Date.now();
        if (hop > 0 && rem <= 1000) break;
        const timeoutMs = Math.min(6000, Math.max(2500, rem));

        const headers = Object.assign({}, prof, {"Referer": host + "/"});
        const ck = cookieHeader(host);
        if (ck) headers["Cookie"] = ck;

        const opts = {headers: headers, timeout: timeoutMs};
        if (method === "post") {
            opts.method = "post";
            opts.body = body;
            headers["Content-Type"] = "application/x-www-form-urlencoded";
        }

        r = await httpFull(url, opts);
        const freshCookies = saveCookies(host, r.headers);
        html = r.content || "";
        method = "get";
        body = "";

        if (r.code >= 300 && r.code < 400) {
            const loc = getHeader(r.headers, "location").trim();
            const nextU = resolveUrl(loc, host, url);
            if (nextU && nextU !== url) { url = nextU; continue; }
        }

        if (solveAttempts < 2 && r.code < 400 && html.length >= 80 && !isChallenge(html) && (!validator || !validator(html))) {
            solveAttempts++;
            // 带旧 Cookie 依然收到挑战页时，先清旧 Cookie（保留本次刚下发的 Set-Cookie）再就地解包
            if (ck && solveAttempts === 1) {
                cookieJar[host] = Object.assign({}, freshCookies);
            }
            const solved = await trySolveChallenge(html, host, url, prof["User-Agent"]);
            if (solved.html && solved.html !== html) {
                html = solved.html;
                if (!validator || validator(html)) break;
            }
            if (solved.form) {
                if (solved.form.method === "post") {
                    url = solved.form.url;
                    method = "post";
                    body = solved.form.qs;
                } else {
                    const sep = solved.form.url.indexOf("?") >= 0 ? "&" : "?";
                    url = solved.form.qs ? (solved.form.url + sep + solved.form.qs) : solved.form.url;
                }
                continue;
            }
            if (solved.redirect) { url = solved.redirect; continue; }
            if (solved.reload) continue;
            if (solved.err) solveNote = "js:" + solved.err;
        }
        break;
    }
    return {r: r || {code: 0, headers: {}, content: ""}, html: html, solveNote: solveNote};
}

async function fetchPage(path, validator) {
    const hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS.slice();
    const errs = [];
    const deadline = Date.now() + 12000;

    for (let hi = 0; hi < hosts.length; hi++) {
        if (hi > 0 && Date.now() >= deadline - 1500) {
            errs.push("剩余" + (hosts.length - hi) + "镜像跳过");
            break;
        }
        const host = hosts[hi];
        const tag = shortHost(host);
        const profOrder = (host === goodHost) ? [goodProfile] : (hi === 0 ? [0, 1] : [0]);

        let lastHostErr = "";
        for (let oi = 0; oi < profOrder.length; oi++) {
            const pi = profOrder[oi];
            if (oi > 0 && Date.now() >= deadline - 2000) break;
            try {
                const res = await requestWithChallenge(host, path, PROFILES[pi], deadline, validator);
                const code = res.r.code;
                const html = res.html;
                if (code >= 400) {
                    throw new Error(tag + " HTTP" + code + (isChallenge(html) ? " CF盾 " : " ") + preview(html));
                }
                if (!html || html.length < 80) throw new Error(tag + " 空响应 " + preview(html));
                if (isChallenge(html)) throw new Error(tag + " CF盾 " + preview(html));
                if (validator && !validator(html)) {
                    throw new Error(tag + " 无有效内容 " + preview(html, res.solveNote));
                }
                goodHost = host;
                goodProfile = pi;
                return {host: host, html: html};
            } catch (e) {
                const m = String(e && e.message || e);
                lastHostErr = m.indexOf(tag) === 0 ? m : (tag + " " + m);
                if (host === goodHost && /HTTP403|CF盾|timeout|超时|timed/i.test(m)) {
                    goodHost = "";
                }
                if (!/HTTP403|CF盾/i.test(m)) break;
            }
        }
        if (lastHostErr) errs.push(lastHostErr);
    }
    throw new Error(errs.join("\n"));
}

/* ---------------- 精准列表、封面与分页解析（严格对齐站点无引号 HTML 结构） ---------------- */
const VIDEO_PATH_RE = /(\/(?:tv|movie|anime|shows|music|short|other)\/(?:[a-z0-9_-]+\/)?\d+\.html)/i;

function isValidListHtml(html) {
    if (!html || html.length < 500) return false;
    return html.indexOf("item-thumbnail") >= 0 || html.indexOf("video-item") >= 0 || VIDEO_PATH_RE.test(html);
}
function isValidDetailHtml(html) {
    if (!html || html.length < 500) return false;
    return html.indexOf("playInfo") >= 0 ||
        html.indexOf("data-vid") >= 0 ||
        html.indexOf("multilink-btn") >= 0 ||
        /<h1\b/i.test(html);
}

function picUrl(raw, host) {
    if (!raw) return "";
    const s = decode(raw).trim();
    if (!s || /^data:/i.test(s) || /blank\.gif|loading\.(?:gif|png)|pixel\.gif/i.test(s)) return "";
    let u = s.replace(/^http:\/\//i, "https://");
    if (u.indexOf("//") === 0) u = "https:" + u;
    if (u.indexOf("/") === 0) u = host + u;
    u = u.replace(/[\s\u0080-\uffff]/g, ch => encodeURIComponent(ch));
    const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_VIA;
    return u + "@Referer=" + host + "/@User-Agent=" + ua;
}

function pickImg(block, host) {
    const imgRe = /<img\s[^>]*>/gi;
    let im;
    while ((im = imgRe.exec(block))) {
        const tag = im[0];
        const cands = [
            attr(tag, "data-original"),
            attr(tag, "data-src"),
            attr(tag, "data-lazy-src"),
            attr(tag, "src")
        ];
        for (let i = 0; i < cands.length; i++) {
            const u = picUrl(cands[i], host);
            if (u) return u;
        }
    }
    return "";
}

function parseList(html, host) {
    const raw = String(html || "");
    const out = [];
    const seen = {};

    // 按真实卡片结构切分：避开 qv_tooltip title="..." 里的伪 <a>，直接从 item-thumbnail 和 item-head 提取
    const cards = raw.split(/class\s*=\s*["']?video-item\b/i);
    for (let i = 1; i < cards.length; i++) {
        const card = cards[i].slice(0, 4500);
        const thumbIdx = card.search(/class\s*=\s*["']?item-thumbnail\b/i);
        const body = thumbIdx >= 0 ? card.slice(thumbIdx) : card;

        const headIdx = body.search(/class\s*=\s*["']?item-head\b/i);
        const thumbPart = headIdx > 0 ? body.slice(0, headIdx) : body.slice(0, 1200);
        const headPart = headIdx >= 0 ? body.slice(headIdx, headIdx + 1200) : body;

        const aTagM = /<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/i.exec(headPart)
            || /<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>/i.exec(thumbPart);
        if (!aTagM) continue;
        const href = decode(aTagM[1] || aTagM[2] || aTagM[3] || "");
        const idm = VIDEO_PATH_RE.exec(href);
        if (!idm || seen[idm[1]]) continue;

        let title = attr(aTagM[0], "title") || decode((aTagM[4] || "").replace(/<[^>]+>/g, ""));
        if (!title) {
            const h3 = /<h[234][^>]*>([\s\S]*?)<\/h[234]>/i.exec(headPart);
            if (h3) title = decode(h3[1].replace(/<[^>]+>/g, ""));
        }
        if (!title) continue;

        const pic = pickImg(thumbPart, host) || pickImg(body, host);
        seen[idm[1]] = 1;

        const remarkM = /【([^】]*(?:集全|完结|更新|1080P|中字|字幕|追新番|HD)[^】]*)】\s*$/.exec(title);
        out.push({
            vod_id: idm[1],
            vod_name: title,
            vod_pic: pic,
            vod_remarks: remarkM ? remarkM[1] : ""
        });
    }

    if (out.length) return out;

    // 兜底全局扫描
    const re = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(raw))) {
        const href = decode(m[1] || m[2] || m[3] || "");
        const idm = VIDEO_PATH_RE.exec(href);
        if (!idm || seen[idm[1]]) continue;
        const win = raw.slice(Math.max(0, m.index - 400), m.index + 1200);
        const pic = pickImg(win, host);
        let title = attr(m[0], "title") || decode((m[4] || "").replace(/<[^>]+>/g, ""));
        if (!title || /^Watch Now$/i.test(title)) continue;
        seen[idm[1]] = 1;
        out.push({vod_id: idm[1], vod_name: title, vod_pic: pic, vod_remarks: ""});
    }
    return out;
}

function toRelPath(href) {
    const u = decode(String(href || "")).trim().split("#")[0];
    if (!u || /^javascript:/i.test(u)) return "";
    if (/^https?:\/\//i.test(u)) {
        const m = /^https?:\/\/[^/]+(\/.*)?$/i.exec(u);
        return m ? (m[1] || "/") : "";
    }
    if (u.indexOf("//") === 0) {
        const m = /^\/\/[^/]+(\/.*)?$/.exec(u);
        return m ? (m[1] || "/") : "";
    }
    return u.indexOf("/") === 0 ? u : ("/" + u);
}

// 精准解析无引号 <div class=wp-pagenavi> 分页栏（同时提取下一页 href 与真实最大页码）
function extractPaging(html, pg) {
    const raw = String(html || "");
    const navM = /<div\b[^>]*class\s*=\s*["']?wp-pagenavi\b[^>]*>([\s\S]*?)<\/div>/i.exec(raw);
    const scope = navM ? navM[1] : raw;

    let nextPath = "";
    let maxPage = pg;

    const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = aRe.exec(scope))) {
        const aTag = "<a " + m[1] + ">";
        const href = attr(aTag, "href");
        if (!href || /comment-page|#comments|#respond|^javascript:/i.test(href)) continue;

        const cls = attr(aTag, "class");
        const rel = attr(aTag, "rel");
        const txt = decode(m[2].replace(/<[^>]+>/g, "")).trim();
        const pm = /\/page\/(\d+)\/?/i.exec(href);

        if (!navM && !pm && !/nextpostslink/i.test(cls) && !/^next$/i.test(rel)) continue;

        if (pm) {
            const pNum = parseInt(pm[1], 10);
            if (pNum > maxPage && pNum < 10000) maxPage = pNum;
            if (pNum === pg + 1 && !nextPath) nextPath = toRelPath(href);
        }
        if (/^\d+$/.test(txt)) {
            const tNum = parseInt(txt, 10);
            if (tNum > maxPage && tNum < 10000) maxPage = tNum;
        }
        if (!nextPath && (
            /nextpostslink|\bnext\b/i.test(cls) ||
            /^next$/i.test(rel) ||
            /^(?:»|›|下一页|下页)$/i.test(txt)
        )) {
            nextPath = toRelPath(href);
        }
    }

    const hasNext = Boolean(nextPath) || maxPage > pg;
    return {
        hasNext: hasNext,
        nextPath: nextPath,
        pagecount: hasNext ? Math.max(maxPage, pg + 1) : pg
    };
}

function listSig(list) {
    return list.slice(0, 3).map(it => it.vod_id).join(",");
}

function diagItem(where, e, pg) {
    const rawMsg = String(e && e.message || e).replace(/</g, "[").replace(/>/g, "]").slice(0, 1400);
    const isCf = /HTTP403|CF盾|Just a moment|cf-mitigated/i.test(rawMsg);
    lastDiag = where + "失败\n" + rawMsg;
    return {
        vod_id: pg > 1 ? ("novipnoad-diag-p" + pg) : "novipnoad-diag",
        vod_name: isCf ? "⚠ NO视频CF拦截·点开看" : ("⚠ NO视频" + where + "失败·点开看"),
        vod_pic: "",
        vod_remarks: "点开再点简介看详情",
        vod_content: lastDiag
    };
}

function pageResult(list, pg, paging) {
    const hasNext = Boolean(paging && paging.hasNext);
    const pc = hasNext ? Math.max(paging.pagecount || (pg + 1), pg + 1) : pg;
    const lim = Math.max(list.length, 1);
    return {
        page: pg,
        pagecount: pc,
        limit: lim,
        total: hasNext ? pc * lim : (pg - 1) * lim + list.length,
        list: list
    };
}

function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") { try { return JSON.parse(extend) || {}; } catch (e) { return {}; } }
    return extend;
}

/* ---------------- 详情页全量选集提取 ---------------- */
function safeUnencode(s) {
    const raw = String(s || "");
    if (!/%[0-9a-fA-F]{2}/.test(raw)) return raw;
    try { return decodeURIComponent(raw); } catch (e) { return raw; }
}
function detectPlayerHost(html, host) {
    const m = /https?:\/\/player\.[a-z0-9.-]+/i.exec(html || "");
    if (m) return m[0];
    return host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
}

function extractEpisodes(html, pkey, vid, detailId, host, playerHost) {
    const eps = [];
    const seen = {};
    const cleanPkey = safeUnencode(pkey || "");

    function addEp(epName, epVid, epPkey) {
        const v = String(epVid || "").trim();
        if (!v || seen[v]) return;
        seen[v] = 1;
        const cleanName = String(epName || "").replace(/[$#]/g, " ").trim() || ("第" + (eps.length + 1) + "集");
        const pk = safeUnencode(epPkey || cleanPkey);
        eps.push(cleanName + "$" + v + "|" + pk + "|" + detailId + "|" + host + "|" + playerHost);
    }

    // 优先截取 tm-multilink 选集容器，精准匹配无引号 data-vid=ftn-xxx 与内部 <i> 标签
    const mlIdx = html.search(/class\s*=\s*["']?tm-multilink\b/i);
    const scope = mlIdx >= 0 ? html.slice(mlIdx, mlIdx + 30000) : html;

    const aRe = /<(a|button|li|span)\b([^>]*\b(?:data-vid|data-v)\s*=[^>]*)>([\s\S]*?)<\/\1>/gi;
    let bm;
    while ((bm = aRe.exec(scope))) {
        const tagStr = "<" + bm[1] + " " + bm[2] + ">";
        const v = attr(tagStr, "data-vid") || attr(tagStr, "data-v");
        if (!v) continue;
        const epPkey = attr(tagStr, "data-pkey") || cleanPkey;
        const name = decode(bm[3].replace(/<[^>]+>/g, "")) || attr(tagStr, "title");
        addEp(name, v, epPkey);
    }

    // 补齐 window.playInfo.vid（若存在单集或不在按钮里的首集）
    if (vid && !seen[vid]) {
        const firstLine = (eps.length ? "第1集" : "在线播放") + "$" + vid + "|" +
            cleanPkey + "|" + detailId + "|" + host + "|" + playerHost;
        eps.unshift(firstLine);
        seen[vid] = 1;
    }

    // 兜底：若选集放在全页其他位置
    if (!eps.length && scope !== html) {
        aRe.lastIndex = 0;
        while ((bm = aRe.exec(html))) {
            const tagStr = "<" + bm[1] + " " + bm[2] + ">";
            const v = attr(tagStr, "data-vid") || attr(tagStr, "data-v");
            if (!v) continue;
            const name = decode(bm[3].replace(/<[^>]+>/g, "")) || attr(tagStr, "title");
            addEp(name, v, cleanPkey);
        }
    }
    return eps;
}

/* ---------------- 本地 iframe 宿主代理 URL 构造（绕过 window.top !== window.self WASM 校验） ---------------- */
function makeProxyPlayUrl(playerUrl) {
    const encoded = b64UrlEncodeUtf8(playerUrl);
    if (typeof proxyUrlBuilder === "function") {
        try {
            const u = proxyUrlBuilder({u: encoded});
            if (u && /^https?:\/\//i.test(u)) return u;
        } catch (e) {}
    }
    if (typeof getProxy === "function") {
        try {
            const base = String(getProxy(true) || "");
            if (base) {
                const sep = base.indexOf("?") >= 0 ? "&" : "?";
                return base + sep + "u=" + encoded;
            }
        } catch (e) {}
    }
    return "";
}

/* ---------------- 业务逻辑 ---------------- */
const logic = {
    setProxyUrl(fn) {
        proxyUrlBuilder = fn;
    },
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        return {list: []};
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const orderby = ext.orderby || "date";
        let cat = String(tid || "tv");
        if (cat === "tv" && ext.sub) cat = "tv/" + ext.sub;

        const cacheKey = "cat:" + cat + ":" + orderby;
        // 对齐实测路径：第 1 页 /tv/，第 2 页 /tv/page/2/；仅非默认排序时带 ?orderby=
        let path;
        if (page > 1 && nextPageCache[cacheKey + ":" + page]) {
            path = nextPageCache[cacheKey + ":" + page];
        } else {
            path = "/" + cat + "/" + (page > 1 ? ("page/" + page + "/") : "");
            if (orderby && orderby !== "date") path += "?orderby=" + encodeURIComponent(orderby);
        }

        try {
            const r = await fetchPage(path, isValidListHtml);
            const list = parseList(r.html, r.host);
            if (!list.length) throw new Error("列表为空 " + preview(r.html));

            const sig = listSig(list);
            if (page === 1) {
                firstSigCache[cacheKey] = sig;
            } else if (firstSigCache[cacheKey] && sig === firstSigCache[cacheKey]) {
                return pageResult([], page, {hasNext: false, pagecount: page});
            }

            const paging = extractPaging(r.html, page);
            if (paging.nextPath) nextPageCache[cacheKey + ":" + (page + 1)] = paging.nextPath;
            return pageResult(list, page, paging);
        } catch (e) {
            if (page > 1 && /HTTP404/.test(String(e && e.message || e))) {
                return pageResult([], page, {hasNext: false, pagecount: page});
            }
            return pageResult([diagItem("分类", e, page)], page, {hasNext: false, pagecount: page});
        }
    },
    async searchContent(wd, quick, pg) {
        const page = Math.max(1, parseInt(pg) || 1);
        const kw = String(wd || "").trim();
        const cacheKey = "s:" + kw;
        const path = (page > 1 && nextPageCache[cacheKey + ":" + page])
            ? nextPageCache[cacheKey + ":" + page]
            : ((page > 1 ? "/page/" + page + "/" : "/") + "?s=" + encodeURIComponent(kw));
        try {
            const r = await fetchPage(path, isValidListHtml);
            const list = parseList(r.html, r.host);
            if (!list.length) return pageResult([], page, {hasNext: false, pagecount: page});
            const paging = extractPaging(r.html, page);
            if (paging.nextPath) nextPageCache[cacheKey + ":" + (page + 1)] = paging.nextPath;
            return pageResult(list, page, paging);
        } catch (e) {
            if (page > 1) return pageResult([], page, {hasNext: false, pagecount: page});
            return pageResult([diagItem("搜索", e, page)], page, {hasNext: false, pagecount: page});
        }
    },
    async detailContent(ids) {
        const id = String(Array.isArray(ids) ? ids[0] : ids);
        if (id.indexOf("novipnoad-diag") === 0) {
            return {
                list: [{
                    vod_id: id,
                    vod_name: "⚠ NO视频诊断",
                    vod_pic: "",
                    vod_remarks: "点绿色简介看全文",
                    vod_content: lastDiag || "暂无诊断记录，请重新进分类再点开本条。",
                    vod_play_from: "诊断",
                    vod_play_url: "无播放$diag"
                }]
            };
        }
        try {
            const r = await fetchPage(id, isValidDetailHtml);
            const html = r.html;
            const titleM = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
            const title = titleM ? decode(titleM[1].replace(/<[^>]+>/g, "")) : id;
            const og = /<meta[^>]+property\s*=\s*["']?og:image["']?[^>]*>/i.exec(html);
            const pic = og ? picUrl(attr(og[0], "content"), r.host) : "";
            const descM = /item-content[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i.exec(html);
            const desc = descM ? decode(descM[1].replace(/<[^>]+>/g, "")) : "";

            // 精准提取无引号键名的 window.playInfo={pkey:"...%3D"};
            let pkey = "", vid = "";
            const piM = /window\.playInfo\s*=\s*\{([\s\S]*?)\}/i.exec(html);
            if (piM) {
                const pm = /\bpkey\s*:\s*["']([^"']+)["']/i.exec(piM[1]);
                const vm = /\bvid\s*:\s*["']([^"']+)["']/i.exec(piM[1]);
                if (pm) pkey = pm[1];
                if (vm) vid = vm[1];
            }
            if (!pkey) {
                const pm = /\bpkey\s*[:=]\s*["']([^"']{8,})["']/i.exec(html);
                if (pm) pkey = pm[1];
            }

            const playerHost = detectPlayerHost(html, r.host);
            const eps = extractEpisodes(html, pkey, vid, id, r.host, playerHost);

            const playFroms = [];
            const playUrls = [];
            if (eps.length) {
                playFroms.push("NO视频");
                playUrls.push(eps.join("#"));
            }
            playFroms.push("原页嗅探");
            playUrls.push("打开原网页播放$__DIRECT__||" + id + "|" + r.host + "|" + playerHost);

            return {
                list: [{
                    vod_id: id,
                    vod_name: title,
                    vod_pic: pic,
                    vod_remarks: eps.length ? ("共" + eps.length + "集") : "",
                    vod_content: desc,
                    vod_play_from: playFroms.join("$$$"),
                    vod_play_url: playUrls.join("$$$")
                }]
            };
        } catch (e) {
            const d = diagItem("详情", e, 1);
            return {
                list: [{
                    vod_id: id,
                    vod_name: d.vod_name,
                    vod_pic: "",
                    vod_content: d.vod_content,
                    vod_play_from: "诊断",
                    vod_play_url: "无播放$diag"
                }]
            };
        }
    },
    async playerContent(flag, id, flags) {
        const parts = String(id || "").split("|");
        const vid = parts[0] || "";
        const pkey = parts[1] || "";
        const detail = parts[2] || "";
        const host = parts[3] || goodHost || HOSTS[0];
        const playerHost = parts[4] || host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
        const refPath = detail.indexOf("/") === 0 ? detail : ("/" + detail);

        if (vid === "__DIRECT__" || !vid || !pkey) {
            return {
                parse: 1,
                jx: 0,
                url: host + refPath,
                header: {"User-Agent": UA_VIA, "Referer": host + "/"}
            };
        }

        const playerUrl = playerHost + "/v1/?url=" + encodeURIComponent(vid) +
            "&pkey=" + encodeURIComponent(safeUnencode(pkey)) +
            "&ref=" + refPath;

        // 优先走本地 iframe 宿主页，使 player.novipnoad.*/v1/ 满足 window.top !== window.self，
        // 正常执行 WASM 写入 sessionStorage['vkey'] 并拉起 ftn_handler/.../hd.mp4 直链嗅探
        const wrappedUrl = makeProxyPlayUrl(playerUrl);
        if (wrappedUrl) {
            return {
                parse: 1,
                jx: 0,
                url: wrappedUrl,
                header: {"User-Agent": UA_VIA}
            };
        }

        return {
            parse: 1,
            jx: 0,
            url: playerUrl,
            header: {"User-Agent": UA_VIA, "Referer": host + refPath}
        };
    },
    // 本地代理：接收 u（URL-safe Base64 的 playerUrl），返回满屏 iframe 宿主 HTML；
    // 遵循 dual.js safeProxy 规范：旧壳返回 base64 + 标志位 1，新壳直接返回 HTML 字符串
    proxy(params) {
        try {
            const rawU = params && params.u ? String(params.u) : "";
            if (rawU) {
                const target = b64UrlDecodeUtf8(rawU);
                if (/^https:\/\/player\.[a-z0-9.-]+\/v1\/\?/i.test(target)) {
                    const safeSrc = target.replace(/"/g, "&quot;");
                    const html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\">" +
                        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
                        "<style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;border:0;background:#000;overflow:hidden}</style>" +
                        "</head><body><iframe src=\"" + safeSrc + "\" referrerpolicy=\"no-referrer\" allowfullscreen allow=\"autoplay; fullscreen\"></iframe></body></html>";
                    const hdrs = {"Cache-Control": "no-store"};
                    if (isLegacy()) {
                        return [200, "text/html; charset=utf-8", utf8ToB64(html), hdrs, 1];
                    }
                    return [200, "text/html; charset=utf-8", html, hdrs];
                }
            }
        } catch (e) {}
        return [
            200,
            "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"},
            1
        ];
    }
};

export default dual(logic);
