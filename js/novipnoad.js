// NO视频 novipnoad TVBox JS 源
// 仅依赖 lib/dual.js 既有的 {dual, http, httpFull}，不修改 dual.js / aptv.js。
// 分类对齐站点导航：剧集（地区/排序筛选）/电影/动画/综艺/音乐/短片/其他
// 镜像：uk/cc/net/us/xyz/com/ca 自动切换，内置极速 JS 挑战沙箱 + Cookie 持久化
// 播放：严格对齐实测链路 player.*/v1/?url={vid}&pkey={pkey}&ref={refPath} 交壳 WebView 嗅探
import {dual, http, httpFull} from "../lib/dual.js";

const HOSTS = [
    "https://www.novipnoad.uk",
    "https://www.novipnoad.cc",
    "https://www.novipnoad.net",
    "https://www.novipnoad.us",
    "https://www.novipnoad.xyz",
    "https://www.novipnoad.com",
    "https://www.novipnoad.ca"
];

const UA_AND = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const UA_PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PROFILES = [
    {
        "User-Agent": UA_AND,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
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

/* ---------------- 纯 JS Base64 / UTF-8 ---------------- */
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64DecodeStr(s) {
    const clean = String(s || "").replace(/[^A-Za-z0-9+/=]/g, "");
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
        const a = B64_CHARS.indexOf(clean[i]), b = B64_CHARS.indexOf(clean[i + 1]);
        const c = clean[i + 2] === "=" ? -1 : B64_CHARS.indexOf(clean[i + 2]);
        const d = clean[i + 3] === "=" ? -1 : B64_CHARS.indexOf(clean[i + 3]);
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

/* ---------------- 极速 JS 反爬挑战沙箱（修正 Function 构造，无 with() 卡顿） ---------------- */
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
        const m = new RegExp("<([a-z0-9]+)[^>]+id=[\"']" + esc + "[\"'][^>]*>[\\s\\S]*?<\\/\\1>", "i").exec(raw)
            || new RegExp("<[a-z0-9]+[^>]+id=[\"']" + esc + "[\"'][^>]*>", "i").exec(raw);
        return makeElem(m ? m[0] : "");
    }

    const qIdx = curUrl.indexOf("?");
    const locObj = {
        _href: curUrl,
        get href() { return this._href; },
        set href(v) {
            const u = resolveUrl(v, host, curUrl);
            if (u) {
                if (u === curUrl) needReload = true;
                else redirect = u;
            }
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
        userAgent: ua || UA_AND,
        language: "zh-CN",
        languages: ["zh-CN", "zh", "en"],
        platform: "Linux armv8l",
        webdriver: false,
        cookieEnabled: true,
        hardwareConcurrency: 8
    };
    const screenObj = {width: 1080, height: 2400, availWidth: 1080, availHeight: 2340, colorDepth: 24, pixelDepth: 24};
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
        innerWidth: 1080,
        innerHeight: 2340,
        outerWidth: 1080,
        outerHeight: 2400,
        devicePixelRatio: 2,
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

    // 修正：直接用 new Function(...) 传形参，不用错误的 new Function.apply，彻底杜绝 TypeError 和 with() 卡顿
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
            if (/ReferenceError|is not defined/i.test(lastErr)) {
                try {
                    const clean = joined.replace(/^\s*["']use strict["'];?/, "");
                    new Function("winObj", "with (winObj) {\n" + clean + "\n}")(winObj);
                    checkWinLoc();
                } catch (e2) { lastErr = String(e2 && e2.message || e2).slice(0, 80); }
            } else if (scripts.length > 1) {
                for (let i = 0; i < scripts.length; i++) {
                    try { execDirect(scripts[i]); } catch (e3) {}
                }
            }
        }
    }

    if (typeof winObj.onload === "function") {
        try { winObj.onload(); } catch (e) {}
    }
    for (let i = 0; i < loadHandlers.length; i++) {
        try { loadHandlers[i](); } catch (e) {}
    }
    await Promise.resolve();
    await Promise.resolve();

    if (written && written.length > 200) return {html: written};
    if (formReq) return {form: formReq};
    if (redirect) return {redirect: redirect};
    if (cookieChanged || needReload) return {reload: true};
    return {err: lastErr || "no-effect"};
}

/* ---------------- 页面拉取（不传 timeout 防秒/毫秒单位冲突 + 30x Cookie 捕获 + 锁定镜像优先重解） ---------------- */
async function requestWithChallenge(host, path, prof, validator) {
    let url = host + path;
    let method = "get";
    let body = "";
    let r = null;
    let html = "";
    let solveNote = "";
    let solveAttempts = 0;

    for (let hop = 0; hop < 5; hop++) {
        const headers = Object.assign({}, prof, {"Referer": host + "/"});
        const ck = cookieHeader(host);
        if (ck) headers["Cookie"] = ck;

        // 禁用自动重定向以便捕获 30x 响应上的 Set-Cookie（若壳忽略 redirect:0 也会正常走 200 路径）
        const opts = {headers: headers, redirect: 0};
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
            if (nextU) {
                url = nextU;
                continue;
            }
        }

        if (solveAttempts < 2 && r.code < 400 && html.length >= 80 && !isChallenge(html) && (!validator || !validator(html))) {
            solveAttempts++;
            // 若带旧 Cookie 仍返回挑战页，重置旧 Cookie（保留本次刚下发的 Set-Cookie）后再执行挑战脚本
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
            if (solved.redirect) {
                url = solved.redirect;
                continue;
            }
            if (solved.reload) {
                continue;
            }
            if (solved.err) solveNote = "js:" + solved.err;
        }
        break;
    }
    return {r: r || {code: 0, headers: {}, content: ""}, html: html, solveNote: solveNote};
}

async function fetchPage(path, validator) {
    const hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS.slice();
    const errs = [];
    const deadline = Date.now() + 10000;

    for (let hi = 0; hi < hosts.length; hi++) {
        if (hi > 0 && Date.now() > deadline) {
            errs.push("剩余" + (hosts.length - hi) + "镜像跳过");
            break;
        }
        const host = hosts[hi];
        const tag = shortHost(host);
        const profOrder = (host === goodHost) ? [goodProfile] : (hi === 0 ? [0, 1] : [0]);

        let lastHostErr = "";
        for (let oi = 0; oi < profOrder.length; oi++) {
            const pi = profOrder[oi];
            try {
                const res = await requestWithChallenge(host, path, PROFILES[pi], validator);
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
                if (!/HTTP403|CF盾/i.test(m)) break;
            }
        }
        if (lastHostErr) errs.push(lastHostErr);
    }
    throw new Error(errs.join("\n"));
}

/* ---------------- 列表、封面与分页解析 ---------------- */
const VIDEO_PATH_RE = /(\/(?:tv|movie|anime|shows|music|short|other)\/(?:[a-z0-9_-]+\/)?\d+\.html)/i;

function isValidListHtml(html) {
    if (!html || html.length < 500) return false;
    return html.indexOf("video-item") >= 0 || VIDEO_PATH_RE.test(html);
}
function isValidDetailHtml(html) {
    if (!html || html.length < 500) return false;
    return html.indexOf("playInfo") >= 0 ||
        html.indexOf("data-vid") >= 0 ||
        html.indexOf("multilink-btn") >= 0 ||
        /player\.novipnoad\./i.test(html) ||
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
    const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_AND;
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
    const blocks = raw.split(/video-item/);
    for (let i = 1; i < blocks.length; i++) {
        const b = blocks[i].slice(0, 3500);
        // 扫描当前卡片内所有 <a>，跳过分类角标链接，精准找到视频详情链接
        const aRe = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
        let am, vidPath = "", title = "";
        while ((am = aRe.exec(b))) {
            const href = decode(am[1] || am[2] || am[3] || "");
            const idm = VIDEO_PATH_RE.exec(href);
            if (!idm) continue;
            if (!vidPath) vidPath = idm[1];
            const t = attr(am[0], "title") || decode((am[4] || "").replace(/<[^>]+>/g, ""));
            if (t && t.length > title.length) title = t;
        }
        if (!vidPath || seen[vidPath]) continue;
        if (!title) {
            const h3 = /<h[234][^>]*>([\s\S]*?)<\/h[234]>/i.exec(b);
            if (h3) title = decode(h3[1].replace(/<[^>]+>/g, ""));
        }
        if (!title) continue;
        const pic = pickImg(b, host);
        seen[vidPath] = 1;
        const remarkM = /【([^】]*(?:集全|完结|更新|1080P|中字|HD|第\d+集)[^】]*)】\s*$/.exec(title);
        let remarks = remarkM ? remarkM[1] : "";
        if (!remarks) {
            const lbl = /class\s*=\s*["'][^"']*(?:item-note|remarks|badge|label)[^"']*["'][^>]*>([\s\S]*?)<\/(?:span|div)>/i.exec(b);
            if (lbl) remarks = decode(lbl[1].replace(/<[^>]+>/g, ""));
        }
        out.push({vod_id: vidPath, vod_name: title, vod_pic: pic, vod_remarks: remarks});
    }
    if (!out.length && isValidListHtml(raw)) {
        const re = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
        let m;
        while ((m = re.exec(raw))) {
            const href = decode(m[1] || m[2] || m[3] || "");
            const idm = VIDEO_PATH_RE.exec(href);
            if (!idm || seen[idm[1]]) continue;
            const win = raw.slice(Math.max(0, m.index - 400), m.index + 1200);
            const pic = pickImg(win, host);
            let title = attr(m[0], "title") || decode((m[4] || "").replace(/<[^>]+>/g, ""));
            if (!title) {
                const h3 = /<h[234][^>]*>([\s\S]*?)<\/h[234]>/i.exec(win);
                if (h3) title = decode(h3[1].replace(/<[^>]+>/g, ""));
            }
            if (!title) continue;
            seen[idm[1]] = 1;
            out.push({vod_id: idm[1], vod_name: title, vod_pic: pic, vod_remarks: ""});
        }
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

function extractNextPage(html, pg) {
    const raw = String(html || "");
    // 1. 优先找 wp-pagenavi / nextpostslink / rel="next"
    const m1 = /<a\b[^>]*class\s*=\s*["'][^"']*(?:nextpostslink|\bnext\b)[^"']*["'][^>]*>/i.exec(raw)
        || /<a\b[^>]*rel\s*=\s*["']?next["']?[^>]*>/i.exec(raw)
        || /<link\b[^>]*rel\s*=\s*["']?next["']?[^>]*>/i.exec(raw);
    if (m1) {
        const p = toRelPath(attr(m1[0], "href"));
        if (p && !/comment-page/i.test(p)) return {hasNext: true, nextPath: p};
    }
    // 2. 匹配 /page/{pg+1}/ 链接
    const re2 = new RegExp("<a\\b[^>]*href\\s*=\\s*[\"']([^\"']*/page/" + (pg + 1) + "/?(?:\\?[^\"']*)?)[\"']", "i");
    const m2 = re2.exec(raw);
    if (m2 && !/comment-page/i.test(m2[1])) return {hasNext: true, nextPath: toRelPath(m2[1])};
    // 3. 匹配文案为 下一页 / » 的分页链接
    const m3 = /<a\b([^>]*href\s*=\s*[^>]+)>\s*(?:下一页|下页|»|›)\s*<\/a>/i.exec(raw);
    if (m3) {
        const p = toRelPath(attr("<a " + m3[1] + ">", "href"));
        if (p && !/comment-page/i.test(p)) return {hasNext: true, nextPath: p};
    }
    return {hasNext: false, nextPath: ""};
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

function pageResult(list, pg, hasNext) {
    return {
        page: pg,
        pagecount: hasNext ? 999 : pg,
        limit: Math.max(list.length, 1),
        total: hasNext ? 99999 : (pg - 1) * 16 + list.length,
        list: list
    };
}

function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") { try { return JSON.parse(extend) || {}; } catch (e) { return {}; } }
    return extend;
}

/* ---------------- 详情页全量选集与播放器域名提取 ---------------- */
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

function extractTagText(html, tagEndIdx, tagName) {
    const closeRe = new RegExp("</" + tagName + "\\s*>", "i");
    const sub = html.slice(tagEndIdx, tagEndIdx + 300);
    const cm = closeRe.exec(sub);
    const inner = cm ? sub.slice(0, cm.index) : sub.split("<")[0];
    return decode(inner.replace(/<[^>]+>/g, ""));
}

function extractEpisodes(html, pkey, vid, detailId, host, playerHost) {
    const eps = [];
    const seen = {};

    function addEp(epName, epVid, epPkey) {
        const v = String(epVid || "").trim();
        if (!v || seen[v]) return;
        seen[v] = 1;
        const cleanName = String(epName || "").replace(/[$#]/g, " ").trim() || ("第" + (eps.length + 1) + "集");
        const pk = safeUnencode(epPkey || pkey || "");
        eps.push(cleanName + "$" + v + "|" + pk + "|" + detailId + "|" + host + "|" + playerHost);
    }

    // 1. 扫描全页带 data-vid / data-v / data-url 的选集按钮（保留标签内完整文本，不因 <i>/<span> 截断）
    const btnRe = /<(a|button|li|span)\b([^>]*\b(?:data-vid|data-v)\s*=[^>]*)>/gi;
    let bm;
    while ((bm = btnRe.exec(html))) {
        const tagName = bm[1];
        const tagStr = "<" + tagName + " " + bm[2] + ">";
        const v = attr(tagStr, "data-vid") || attr(tagStr, "data-v");
        if (!v) continue;
        const epPkey = attr(tagStr, "data-pkey") || pkey;
        const text = extractTagText(html, bm.index + bm[0].length, tagName) || attr(tagStr, "title");
        addEp(text, v, epPkey);
    }

    // 2. 扫描带 onclick="...('ftn-...' / 'hls-...' / ...)" 的选集按钮（补齐未用 data-vid 的剧集）
    const ocRe = /<(a|button|li|span)\b([^>]*\bonclick\s*=\s*["'][^"']*["'][^>]*)>/gi;
    let om;
    while ((om = ocRe.exec(html))) {
        const tagName = om[1];
        const tagStr = "<" + tagName + " " + om[2] + ">";
        const oc = attr(tagStr, "onclick");
        const vm = /['"]((?:ftn|hls|oss|vod|ali|tx|qcloud|bili|m3u8|mp4)[-_][A-Za-z0-9_=-]{4,})['"]/i.exec(oc)
            || /(?:videojs|playVideo|changeVideo|switchVideo|multilink|play)\s*\(\s*['"]([A-Za-z0-9_=-]{4,})['"]/i.exec(oc);
        if (!vm) continue;
        const text = extractTagText(html, om.index + om[0].length, tagName) || attr(tagStr, "title");
        addEp(text, vm[1], pkey);
    }

    // 3. 补齐 window.playInfo.vid（部分剧集当前正在播放的第 1 集不在按钮 data-vid 里）
    if (vid && !seen[vid]) {
        const cleanFirst = (eps.length ? "第1集" : "在线播放") + "$" + vid + "|" +
            safeUnencode(pkey) + "|" + detailId + "|" + host + "|" + playerHost;
        eps.unshift(cleanFirst);
        seen[vid] = 1;
    }

    // 4. 若仍无选集，扫描脚本里可能存在的 ftn-xxx 剧集数组或嵌入式 player iframe
    if (!eps.length) {
        const ftnRe = /['"]((?:ftn|hls|oss|vod)[-_][A-Za-z0-9_=-]{5,})['"]/g;
        let fm;
        while ((fm = ftnRe.exec(html))) {
            addEp("第" + (eps.length + 1) + "集", fm[1], pkey);
        }
    }
    if (!eps.length) {
        const ifm = /<iframe\b[^>]*src\s*=\s*["']([^"']*player\.[^"']+)["']/i.exec(html);
        if (ifm) {
            const src = decode(ifm[1]);
            eps.push("在线播放$__IFRAME__|" + src + "|" + detailId + "|" + host + "|" + playerHost);
        }
    }
    if (!eps.length && /<h1\b/i.test(html)) {
        eps.push("嗅探播放$__DIRECT__||" + detailId + "|" + host + "|" + playerHost);
    }
    return eps;
}

/* ---------------- 业务逻辑 ---------------- */
const logic = {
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
        // 关键修复：始终保留 ?orderby=date（/tv/ 不带 orderby 会退化为仅 6 条且无翻页的着陆页）
        const paths = [];
        const addP = p => { if (p && paths.indexOf(p) < 0) paths.push(p); };
        if (page > 1 && nextPageCache[cacheKey + ":" + page]) {
            addP(nextPageCache[cacheKey + ":" + page]);
        }
        if (page === 1) {
            addP("/" + cat + "/?orderby=" + encodeURIComponent(orderby));
            addP("/" + cat + "/page/1/?orderby=" + encodeURIComponent(orderby));
        } else {
            addP("/" + cat + "/page/" + page + "/?orderby=" + encodeURIComponent(orderby));
            addP("/" + cat + "/page/" + page + "/");
        }

        let lastErr = null;
        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i], isValidListHtml);
                const list = parseList(r.html, r.host);
                if (!list.length) {
                    lastErr = new Error("列表为空 " + preview(r.html));
                    continue;
                }
                const sig = listSig(list);
                if (page === 1) {
                    firstSigCache[cacheKey] = sig;
                } else if (firstSigCache[cacheKey] && sig === firstSigCache[cacheKey]) {
                    lastErr = new Error("第" + page + "页与第1页重复");
                    continue;
                }
                const paging = extractNextPage(r.html, page);
                if (paging.nextPath) nextPageCache[cacheKey + ":" + (page + 1)] = paging.nextPath;
                return pageResult(list, page, paging.hasNext);
            } catch (e) {
                lastErr = e;
            }
        }
        if (page > 1 && lastErr && /HTTP404|重复/.test(String(lastErr.message || lastErr))) {
            return pageResult([], page, false);
        }
        return pageResult([diagItem("分类", lastErr || new Error("加载失败"), page)], page, false);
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
            if (!list.length) return pageResult([], page, false);
            const paging = extractNextPage(r.html, page);
            if (paging.nextPath) nextPageCache[cacheKey + ":" + (page + 1)] = paging.nextPath;
            return pageResult(list, page, paging.hasNext);
        } catch (e) {
            if (page > 1) return pageResult([], page, false);
            return pageResult([diagItem("搜索", e, page)], page, false);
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
            const og = /<meta[^>]+property\s*=\s*["']og:image["'][^>]*>/i.exec(html);
            const pic = og ? picUrl(attr(og[0], "content"), r.host) : "";
            const descM = /item-content[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i.exec(html);
            const desc = descM ? decode(descM[1].replace(/<[^>]+>/g, "")) : "";

            let pkey = "", vid = "";
            const piIdx = html.indexOf("playInfo");
            if (piIdx >= 0) {
                const piSlice = html.slice(piIdx, piIdx + 1500);
                const piM = /playInfo\s*=\s*(\{[\s\S]*?\})\s*;?/.exec(piSlice);
                if (piM) {
                    try {
                        const pi = JSON.parse(piM[1]);
                        vid = pi.vid || "";
                        pkey = pi.pkey || "";
                    } catch (e) {
                        const vm = /["']?vid["']?\s*:\s*["']([^"']+)["']/i.exec(piM[1]);
                        const pm = /["']?pkey["']?\s*:\s*["']([^"']+)["']/i.exec(piM[1]);
                        if (vm) vid = vm[1];
                        if (pm) pkey = pm[1];
                    }
                }
            }
            if (!pkey) {
                const pm = /\bpkey\s*[:=]\s*["']([^"']{8,})["']/i.exec(html)
                    || /[?&]pkey=([^&"'#\s]+)/i.exec(html);
                if (pm) pkey = pm[1];
            }

            const playerHost = detectPlayerHost(html, r.host);
            const eps = extractEpisodes(html, pkey, vid, id, r.host, playerHost);
            if (!eps.length) throw new Error("详情页无播放入口 " + preview(html));

            // 单集影片或缺少 pkey 时附加“网页嗅探”备用线路
            const playFroms = ["NO视频"];
            const playUrls = [eps.join("#")];
            if (eps.length <= 1 || !pkey) {
                playFroms.push("网页嗅探");
                playUrls.push("打开原网页嗅探$__DIRECT__||" + id + "|" + r.host + "|" + playerHost);
            }

            return {
                list: [{
                    vod_id: id,
                    vod_name: title,
                    vod_pic: pic,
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

        if (vid === "__IFRAME__" && pkey) {
            return {
                parse: 1,
                jx: 0,
                url: pkey,
                header: {"User-Agent": UA_AND, "Referer": host + refPath}
            };
        }
        if (vid === "__DIRECT__" || !vid) {
            return {
                parse: 1,
                jx: 0,
                url: host + refPath,
                header: {"User-Agent": UA_AND, "Referer": host + "/"}
            };
        }

        // 严格对齐抓包格式：url 与 pkey 做单次 URL 编码，ref 保持相对路径 /movie/xxx.html，使用 Android Chrome UA
        const url = playerHost + "/v1/?url=" + encodeURIComponent(vid) +
            "&pkey=" + encodeURIComponent(safeUnencode(pkey)) +
            "&ref=" + refPath;
        return {
            parse: 1,
            jx: 0,
            url: url,
            header: {
                "User-Agent": UA_AND,
                "Referer": host + refPath
            }
        };
    },
    proxy(params) {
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
