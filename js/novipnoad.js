// NO视频 novipnoad TVBox JS 源
// 仅依赖 lib/dual.js 既有的 {dual, http, httpFull}，不修改 dual.js。
// 分类对齐站点导航：剧集（地区/排序筛选）/电影/动画/综艺/音乐/短片/其他
// 镜像：uk/cc/net/us/xyz/com/ca 自动切换，内置极速无 with() 的 JS 挑战沙箱
// 播放：详情页 window.playInfo + data-vid 拼 player.*/v1/?url=...&pkey=...&ref=/movie/xxx.html 交壳 WebView 嗅探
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

const UA_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const UA_AND = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PROFILES = [
    {
        "User-Agent": UA_IOS,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9,en;q=0.8"
    },
    {
        "User-Agent": UA_AND,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Upgrade-Insecure-Requests": "1"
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
function applyCookieLine(jar, line) {
    const raw = String(line || "");
    const parts = raw.split(";");
    const kv = parts[0].trim();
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
        if (!hdrs || typeof hdrs !== "object") return out;
        let sc = null;
        const keys = Object.keys(hdrs);
        for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === "set-cookie") { sc = hdrs[keys[i]]; break; }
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

/* ---------------- 极速 JS 反爬挑战沙箱（优先直参注入，零 with() 性能开销） ---------------- */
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
        userAgent: ua || UA_IOS,
        language: "zh-CN",
        languages: ["zh-CN", "zh", "en"],
        platform: "Win32",
        webdriver: false,
        cookieEnabled: true,
        hardwareConcurrency: 8
    };
    const screenObj = {width: 1920, height: 1080, availWidth: 1920, availHeight: 1040, colorDepth: 24, pixelDepth: 24};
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
        innerWidth: 1920,
        innerHeight: 1040,
        outerWidth: 1920,
        outerHeight: 1080,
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

    const paramNames = [
        "window", "self", "top", "parent", "document", "location", "navigator", "screen",
        "history", "localStorage", "sessionStorage", "URL", "URLSearchParams",
        "TextDecoder", "TextEncoder", "atob", "btoa", "crypto", "performance",
        "setTimeout", "setInterval", "clearTimeout", "clearInterval", "requestAnimationFrame",
        "console", "alert"
    ];
    const paramVals = [
        winObj, winObj, winObj, winObj, docObj, locObj, navObj, screenObj,
        histObj, lsObj, ssObj, FakeURL, FakeURLSearchParams,
        fakeTextDecoder, fakeTextEncoder, b64DecodeStr, b64EncodeStr, cryptoObj, perfObj,
        setTimeoutFn, noop, noop, noop, setTimeoutFn,
        consObj, noop
    ];

    function checkWinLoc() {
        if (typeof winObj.location === "string") {
            const u = resolveUrl(winObj.location, host, curUrl);
            if (u) { if (u === curUrl) needReload = true; else redirect = u; }
        }
    }

    // 极速通道：直接形参注入（无 with()，QuickJS 走局部槽位，比 with() 快 20 倍以上）
    function execDirect(code) {
        const clean = code.replace(/^\s*["']use strict["'];?/, "");
        const fn = new Function.apply(null, paramNames.concat([clean + "\n;return typeof location==='string'?location:'';"]));
        const locRet = fn.apply(winObj, paramVals);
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
        // 仅当缺自定义 window 属性（ReferenceError）且未产出结果时，才降级用 with(winObj) 跑一次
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

    if (written && written.length > 200) return {html: written};
    if (formReq) return {form: formReq};
    if (redirect) return {redirect: redirect};
    if (cookieChanged || needReload) return {reload: true};
    return {err: lastErr || "no-effect"};
}

/* ---------------- 页面拉取（严格总时长预算 + 失效 Cookie 自动重置） ---------------- */
async function requestWithChallenge(host, path, prof, deadline, validator) {
    let url = host + path;
    let method = "get";
    let body = "";
    let r = null;
    let html = "";
    let solveNote = "";
    let solvedOnce = false;

    for (let hop = 0; hop < 3; hop++) {
        const rem = deadline - Date.now();
        if (hop > 0 && rem <= 800) break;
        const timeoutMs = Math.min(4000, Math.max(1500, rem));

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

        // 只在尚未通过验证且未超时的情况下解包一次挑战页，避免死循环
        if (!solvedOnce && r.code < 400 && html.length >= 80 && !isChallenge(html) && (!validator || !validator(html))) {
            solvedOnce = true;
            // 若携带旧 Cookie 依然收到挑战页，说明旧 Cookie 已失效：先清空旧 Cookie，仅保留本次响应下发的 Cookie 再解包
            if (ck) {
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
    const deadline = Date.now() + 9000;

    for (let hi = 0; hi < hosts.length; hi++) {
        const left = deadline - Date.now();
        if (hi > 0 && left <= 1200) {
            errs.push("剩余" + (hosts.length - hi) + "镜像跳过");
            break;
        }
        const host = hosts[hi];
        const tag = shortHost(host);
        const profOrder = (host === goodHost)
            ? [goodProfile]
            : (hi === 0 ? [0, 1] : [0]);

        let lastHostErr = "";
        for (let oi = 0; oi < profOrder.length; oi++) {
            const pi = profOrder[oi];
            if (oi > 0 && deadline - Date.now() <= 1800) break;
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
                // 已锁定镜像若是首次遇到非 404/网络错，清 Cookie 后仅切回下一镜像前不盲目多轮试 UA
                if (host === goodHost) {
                    goodHost = "";
                    delete cookieJar[host];
                }
                if (!/HTTP403|CF盾/i.test(m)) break;
            }
        }
        if (lastHostErr) errs.push(lastHostErr);
    }
    throw new Error(errs.join("\n"));
}

/* ---------------- 列表、封面与分页解析（O(N) 零重复扫描） ---------------- */
function isValidListHtml(html) {
    if (!html || html.length < 500) return false;
    if (html.indexOf("video-item") >= 0) return true;
    return /\/(?:movie|tv|anime|shows|music|short|other)\/(?:[a-z0-9_-]+\/)?\d+\.html/i.test(html);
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
    const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_IOS;
    let out = u + "@Referer=" + host + "/@User-Agent=" + ua;
    // 仅当图片与主站同域时附带 Cookie，避免给 img.* 图床带无效 Cookie
    const hostDomain = host.replace(/^https?:\/\//i, "");
    if (u.indexOf("://" + hostDomain + "/") > 0) {
        const ck = cookieHeader(host);
        if (ck && ck.indexOf("@") < 0) out += "@Cookie=" + ck;
    }
    return out;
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
        const a = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>/i.exec(b);
        if (!a) continue;
        const href = decode(a[1] || a[2] || a[3] || "");
        const idm = /(\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)?\d+\.html)/i.exec(href);
        if (!idm || seen[idm[1]]) continue;
        const pic = pickImg(b, host);
        let title = attr(a[0], "title");
        if (!title) {
            const h3 = /<h[234][^>]*>([\s\S]*?)<\/h[234]>/i.exec(b);
            if (h3) title = decode(h3[1].replace(/<[^>]+>/g, ""));
        }
        if (!title) continue;
        seen[idm[1]] = 1;
        const remarkM = /【([^】]*(?:集全|完结|更新|1080P|中字|HD)[^】]*)】\s*$/.exec(title);
        out.push({
            vod_id: idm[1],
            vod_name: title,
            vod_pic: pic,
            vod_remarks: remarkM ? remarkM[1] : ""
        });
    }
    if (!out.length && isValidListHtml(raw)) {
        const re = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
        let m;
        while ((m = re.exec(raw))) {
            const href = decode(m[1] || m[2] || m[3] || "");
            const idm = /(\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)?\d+\.html)/i.exec(href);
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
    const m1 = /<a\b[^>]*class\s*=\s*["'][^"']*(?:nextpostslink|\bnext\b)[^"']*["'][^>]*>/i.exec(raw)
        || /<link\b[^>]*rel\s*=\s*["']?next["']?[^>]*>/i.exec(raw);
    if (m1) {
        const p = toRelPath(attr(m1[0], "href"));
        if (p) return {hasNext: true, nextPath: p};
    }
    const re2 = new RegExp("<a\\b[^>]*href\\s*=\\s*[\"']([^\"']*/page/" + (pg + 1) + "/?(?:\\?[^\"']*)?)[\"']", "i");
    const m2 = re2.exec(raw);
    if (m2) return {hasNext: true, nextPath: toRelPath(m2[1])};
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

/* ---------------- 零回溯详情页选集提取 ---------------- */
function extractEpisodes(html, pkey, vid, detailId, host) {
    const eps = [];
    const seen = {};

    // 1. 按 data-vid= 切分（O(N) 零正则回溯，彻底避免卡死 QuickJS）
    const chunks = html.split(/data-vid\s*=\s*/i);
    for (let i = 1; i < chunks.length; i++) {
        const seg = chunks[i].slice(0, 400);
        const vm = /^(?:"([^"]+)"|'([^']+)'|([^\s>]+))/.exec(seg);
        if (!vm) continue;
        const v = decode(vm[1] || vm[2] || vm[3] || "").trim();
        if (!v || seen[v]) continue;
        const gt = seg.indexOf(">");
        let name = "";
        if (gt >= 0) {
            const closeIdx = seg.indexOf("</", gt + 1);
            const inner = closeIdx > gt ? seg.slice(gt + 1, closeIdx) : "";
            name = decode(inner.replace(/<[^>]+>/g, ""));
        }
        if (!name) name = "第" + (eps.length + 1) + "集";
        seen[v] = 1;
        eps.push(name.replace(/[$#]/g, " ") + "$" + v + "|" + pkey + "|" + detailId + "|" + host);
    }

    // 2. 兜底单集 window.playInfo.vid
    if (!eps.length && vid) {
        eps.push("在线播放$" + vid + "|" + pkey + "|" + detailId + "|" + host);
    }

    // 3. 兜底页面直出 player.novipnoad iframe
    if (!eps.length) {
        const ifm = /<iframe\b[^>]*src\s*=\s*["']([^"']*player\.[^"']+)["']/i.exec(html);
        if (ifm) {
            const src = decode(ifm[1]);
            eps.push("在线播放$__IFRAME__|" + src + "|" + detailId + "|" + host);
        }
    }

    // 4. 最终兜底：若是正常详情页但选集由前端 JS 动态生成，直接交 WebView 嗅探详情页
    if (!eps.length && /<h1\b/i.test(html)) {
        eps.push("嗅探播放$__DIRECT__||" + detailId + "|" + host);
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
        let path = (page > 1 && nextPageCache[cacheKey + ":" + page])
            ? nextPageCache[cacheKey + ":" + page]
            : ("/" + cat + "/" + (page > 1 ? ("page/" + page + "/") : "") +
                (orderby && orderby !== "date" ? ("?orderby=" + encodeURIComponent(orderby)) : ""));

        try {
            const r = await fetchPage(path, isValidListHtml);
            const list = parseList(r.html, r.host);
            if (!list.length) throw new Error("列表为空 " + preview(r.html));

            const sig = listSig(list);
            if (page === 1) {
                firstSigCache[cacheKey] = sig;
            } else if (firstSigCache[cacheKey] && sig === firstSigCache[cacheKey]) {
                return pageResult([], page, false);
            }

            const paging = extractNextPage(r.html, page);
            if (paging.nextPath) nextPageCache[cacheKey + ":" + (page + 1)] = paging.nextPath;
            return pageResult(list, page, paging.hasNext);
        } catch (e) {
            if (page > 1 && /HTTP404/.test(String(e && e.message || e))) {
                return pageResult([], page, false);
            }
            return pageResult([diagItem("分类", e, page)], page, false);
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
                const piSlice = html.slice(piIdx, piIdx + 1200);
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
                const pm = /["']?pkey["']?\s*[:=]\s*["']([^"']+)["']/i.exec(html);
                if (pm) pkey = pm[1];
            }

            const eps = extractEpisodes(html, pkey, vid, id, r.host);
            if (!eps.length) throw new Error("详情页无播放入口 " + preview(html));

            return {
                list: [{
                    vod_id: id,
                    vod_name: title,
                    vod_pic: pic,
                    vod_content: desc,
                    vod_play_from: "NO视频",
                    vod_play_url: eps.join("#")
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
        const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_PC;
        const refPath = detail.indexOf("/") === 0 ? detail : ("/" + detail);

        if (vid === "__IFRAME__" && pkey) {
            return {
                parse: 1,
                jx: 0,
                url: pkey,
                header: {"User-Agent": ua, "Referer": host + refPath}
            };
        }
        if (vid === "__DIRECT__" || !vid) {
            return {
                parse: 1,
                jx: 0,
                url: host + refPath,
                header: {"User-Agent": ua, "Referer": host + "/"}
            };
        }

        const playerHost = host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
        const url = playerHost + "/v1/?url=" + encodeURIComponent(vid) +
            "&pkey=" + encodeURIComponent(pkey) + "&ref=" + encodeURIComponent(refPath);
        return {
            parse: 1,
            jx: 0,
            url: url,
            header: {
                "User-Agent": ua,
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
