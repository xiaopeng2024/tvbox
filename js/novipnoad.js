// NO视频 novipnoad TVBox JS 源
// 仅依赖 lib/dual.js 既有的 {dual, http, httpFull}，不修改 dual.js。
// 分类对齐站点导航：剧集（港/台/欧美/日/韩/泰/土耳其剧筛选）/电影/动画/综艺/音乐/短片/其他
// 镜像：uk/cc/net/us/xyz/com/ca 自动切换（uk 优先），内置 JS 挑战沙箱自动解包 Cookie/跳转/重写页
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
function saveCookies(host, hdrs) {
    try {
        if (!hdrs || typeof hdrs !== "object") return;
        let sc = null;
        const keys = Object.keys(hdrs);
        for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === "set-cookie") { sc = hdrs[keys[i]]; break; }
        }
        if (!sc) return;
        const arr = Array.isArray(sc) ? sc : String(sc).split(/,\s*(?=[^;,\s]+=)/);
        const jar = cookieJar[host] || (cookieJar[host] = {});
        for (let i = 0; i < arr.length; i++) {
            const m = /^\s*([^=;]+)=([^;]*)/.exec(String(arr[i]));
            if (m) jar[m[1].trim()] = m[2].trim();
        }
    } catch (e) {}
}
function setCookieLine(host, line) {
    const kv = String(line || "").split(";")[0].trim();
    const eq = kv.indexOf("=");
    if (eq > 0) {
        const jar = cookieJar[host] || (cookieJar[host] = {});
        jar[kv.slice(0, eq).trim()] = kv.slice(eq + 1).trim();
        return true;
    }
    return false;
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
    return String(s || "").replace(/\s+/g, " ").replace(/</g, "[").replace(/>/g, "]").slice(0, maxLen || 180);
}
function preview(html, extra) {
    const raw = String(html || "");
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
    const title = decode(t ? t[1].replace(/<[^>]+>/g, "") : "").slice(0, 32);
    let out = "L" + raw.length + (title ? " T:" + title : "");
    if (extra) out += " " + extra;
    out += " @" + safeSnip(raw, 180);
    return out;
}

/* ---------------- 纯 JS Base64 / UTF-8（不依赖宿主 atob/btoa） ---------------- */
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64DecodeStr(s) {
    const clean = String(s || "").replace(/[^A-Za-z0-9+/=]/g, "");
    let out = "";
    for (let i = 0; i < clean.length; i += 4) {
        const a = B64_CHARS.indexOf(clean[i]), b = B64_CHARS.indexOf(clean[i + 1]);
        const c = clean[i + 2] === "=" ? -1 : B64_CHARS.indexOf(clean[i + 2]);
        const d = clean[i + 3] === "=" ? -1 : B64_CHARS.indexOf(clean[i + 3]);
        if (a < 0 || b < 0) break;
        out += String.fromCharCode((a << 2) | (b >> 4));
        if (c >= 0) out += String.fromCharCode(((b & 15) << 4) | (c >> 2));
        if (d >= 0) out += String.fromCharCode(((c & 3) << 6) | d);
    }
    return out;
}
function b64EncodeStr(s) {
    const str = String(s || "");
    let out = "";
    for (let i = 0; i < str.length; i += 3) {
        const a = str.charCodeAt(i) & 255;
        const b = i + 1 < str.length ? (str.charCodeAt(i + 1) & 255) : 0;
        const c = i + 2 < str.length ? (str.charCodeAt(i + 2) & 255) : 0;
        out += B64_CHARS[a >> 2] + B64_CHARS[((a & 3) << 4) | (b >> 4)] +
            (i + 1 < str.length ? B64_CHARS[((b & 15) << 2) | (c >> 6)] : "=") +
            (i + 2 < str.length ? B64_CHARS[c & 63] : "=");
    }
    return out;
}
function utf8DecodeBytes(arr) {
    let s = "";
    for (let i = 0; i < arr.length;) {
        const c = arr[i++];
        if (c < 128) s += String.fromCharCode(c);
        else if (c >= 240 && i + 2 < arr.length) {
            const cp = ((c & 7) << 18) | ((arr[i++] & 63) << 12) | ((arr[i++] & 63) << 6) | (arr[i++] & 63);
            const v = cp - 0x10000;
            s += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
        } else if (c >= 224 && i + 1 < arr.length) {
            s += String.fromCharCode(((c & 15) << 12) | ((arr[i++] & 63) << 6) | (arr[i++] & 63));
        } else if (i < arr.length) {
            s += String.fromCharCode(((c & 31) << 6) | (arr[i++] & 63));
        }
    }
    return s;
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

/* ---------------- 通用 JS 反爬/Cookie 挑战解包沙箱 ---------------- */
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
        if (body) scripts.push(body);
    }
    if (!scripts.length) return {err: "no-inline-script"};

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
        const fObj = {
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
        };
        formsList.push(fObj);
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

    const setTimeoutFn = fn => {
        if (timerCount >= 20) return 0;
        timerCount++;
        try {
            if (typeof fn === "function") fn();
            else if (typeof fn === "string" && fn.trim()) {
                new Function("winObj", "with (winObj) {\n" + fn + "\n}")(winObj);
            }
        } catch (e) { lastErr = String(e && e.message || e).slice(0, 80); }
        return timerCount;
    };

    const winObj = {
        document: docObj,
        location: locObj,
        navigator: {
            userAgent: ua || UA_IOS,
            language: "zh-CN",
            languages: ["zh-CN", "zh", "en"],
            platform: "Win32",
            webdriver: false,
            cookieEnabled: true,
            hardwareConcurrency: 8
        },
        screen: {width: 1920, height: 1080, availWidth: 1920, availHeight: 1040, colorDepth: 24, pixelDepth: 24},
        innerWidth: 1920,
        innerHeight: 1040,
        outerWidth: 1920,
        outerHeight: 1080,
        devicePixelRatio: 2,
        history: {length: 2, back: noop, go: noop, pushState: noop, replaceState: noop},
        localStorage: storageStub(),
        sessionStorage: storageStub(),
        URL: FakeURL,
        URLSearchParams: FakeURLSearchParams,
        TextDecoder: fakeTextDecoder,
        TextEncoder: fakeTextEncoder,
        atob: b64DecodeStr,
        btoa: b64EncodeStr,
        crypto: {
            getRandomValues: arr => {
                for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
                return arr;
            }
        },
        performance: {now: () => Date.now()},
        setTimeout: setTimeoutFn,
        setInterval: noop,
        clearTimeout: noop,
        clearInterval: noop,
        requestAnimationFrame: setTimeoutFn,
        console: {log: noop, warn: noop, error: noop, info: noop, debug: noop},
        alert: noop,
        addEventListener: (ev, fn) => { if (typeof fn === "function") loadHandlers.push(fn); }
    };
    winObj.window = winObj;
    winObj.self = winObj;
    winObj.top = winObj;
    winObj.parent = winObj;

    const execBlock = code => {
        const clean = code.replace(/^\s*["']use strict["'];?/, "");
        const fn = new Function("winObj", "with (winObj) {\n" + clean + "\n}");
        fn(winObj);
        if (typeof winObj.location === "string") {
            const u = resolveUrl(winObj.location, host, curUrl);
            if (u) { if (u === curUrl) needReload = true; else redirect = u; }
        }
    };

    try {
        execBlock(scripts.join(";\n"));
    } catch (e) {
        lastErr = String(e && e.message || e).slice(0, 80);
        for (let i = 0; i < scripts.length; i++) {
            try { execBlock(scripts[i]); } catch (e2) { lastErr = String(e2 && e2.message || e2).slice(0, 80); }
        }
    }

    if (typeof winObj.onload === "function") {
        try { winObj.onload(); } catch (e) { lastErr = String(e && e.message || e).slice(0, 80); }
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

/* ---------------- 页面拉取（带 JS 挑战自动跟进 + 12 秒总预算防壳超时） ---------------- */
async function requestWithChallenge(host, path, prof, timeoutMs, validator) {
    let url = host + path;
    let method = "get";
    let body = "";
    let r = null;
    let html = "";
    let solveNote = "";

    for (let hop = 0; hop < 4; hop++) {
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
        saveCookies(host, r.headers);
        html = r.content || "";
        method = "get";
        body = "";

        if (r.code >= 300 && r.code < 400) {
            const loc = getHeader(r.headers, "location").trim();
            const nextU = resolveUrl(loc, host, url);
            if (nextU) { url = nextU; continue; }
        }

        if (r.code < 400 && html.length >= 80 && !isChallenge(html) && (!validator || !validator(html, host))) {
            const solved = await trySolveChallenge(html, host, url, prof["User-Agent"]);
            if (solved.html && solved.html !== html) {
                html = solved.html;
                if (!validator || validator(html, host)) break;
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
    const deadline = Date.now() + 12000;

    for (let hi = 0; hi < hosts.length; hi++) {
        const left = deadline - Date.now();
        if (hi > 0 && left <= 1500) {
            errs.push("剩余" + (hosts.length - hi) + "镜像跳过");
            break;
        }
        const host = hosts[hi];
        const tag = shortHost(host);
        const profOrder = (host === goodHost)
            ? [goodProfile]
            : (hi === 0 ? [0, 1, 2] : [0]);

        let lastHostErr = "";
        for (let oi = 0; oi < profOrder.length; oi++) {
            const pi = profOrder[oi];
            const rem = deadline - Date.now();
            if (oi > 0 && rem <= 2000) break;
            const perTimeout = (host === goodHost)
                ? Math.min(6000, Math.max(2500, rem))
                : Math.min(3500, Math.max(1800, rem));
            try {
                const res = await requestWithChallenge(host, path, PROFILES[pi], perTimeout, validator);
                const code = res.r.code;
                const html = res.html;
                if (code >= 400) {
                    throw new Error(tag + " HTTP" + code + (isChallenge(html) ? " CF盾 " : " ") + preview(html));
                }
                if (!html || html.length < 80) throw new Error(tag + " 空响应 " + preview(html));
                if (isChallenge(html)) throw new Error(tag + " CF盾 " + preview(html));
                if (validator && !validator(html, host)) {
                    throw new Error(tag + " 无列表 " + preview(html, res.solveNote));
                }
                goodHost = host;
                goodProfile = pi;
                return {host: host, html: html};
            } catch (e) {
                if (host === goodHost) goodHost = "";
                const m = String(e && e.message || e);
                lastHostErr = m.indexOf(tag) === 0 ? m : (tag + " " + m);
                // 同页非 403/CF 时换 UA 意义不大，直接切下一个镜像
                if (!/HTTP403|CF盾/i.test(m)) break;
            }
        }
        if (lastHostErr) errs.push(lastHostErr);
    }
    throw new Error(errs.join("\n"));
}

/* ---------------- 列表、封面与分页解析 ---------------- */
function picUrl(raw, host) {
    if (!raw) return "";
    const s = decode(raw).trim();
    if (!s || /^data:/i.test(s) || /blank\.gif|loading\.gif|pixel\.gif/i.test(s)) return "";
    let u = s.replace(/^http:\/\//i, "https://");
    if (u.indexOf("//") === 0) u = "https:" + u;
    if (u.indexOf("/") === 0) u = host + u;
    u = u.replace(/[\s\u0080-\uffff]/g, ch => encodeURIComponent(ch));
    const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_IOS;
    let out = u + "@Referer=" + host + "/@User-Agent=" + ua;
    const ck = cookieHeader(host);
    if (ck && ck.indexOf("@") < 0) out += "@Cookie=" + ck;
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
        const b = blocks[i].slice(0, 4000);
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
    if (!out.length) {
        const re = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
        let m;
        while ((m = re.exec(raw))) {
            const href = decode(m[1] || m[2] || m[3] || "");
            const idm = /(\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)?\d+\.html)/i.exec(href);
            if (!idm || seen[idm[1]]) continue;
            const win = raw.slice(Math.max(0, m.index - 500), m.index + 1500);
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

function hasNextPage(html, pg) {
    if (/nextpostslink|rel=["']?next["']?|class=["'][^"']*\bnext\b[^"']*["']/i.test(html || "")) return true;
    return new RegExp("/page/" + (pg + 1) + "(?:/|\\?|$)").test(html || "");
}

function diagItem(where, e, pg) {
    const rawMsg = String(e && e.message || e).replace(/</g, "[").replace(/>/g, "]").slice(0, 1500);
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

        let path = "/" + cat + "/";
        if (page > 1) path += "page/" + page + "/";
        if (orderby && orderby !== "date") path += "?orderby=" + encodeURIComponent(orderby);

        try {
            const r = await fetchPage(path, (h, host) => parseList(h, host).length > 0);
            const list = parseList(r.html, r.host);
            return pageResult(list, page, hasNextPage(r.html, page));
        } catch (e) {
            if (page > 1 && /HTTP404/.test(String(e && e.message || e))) {
                return pageResult([], page, false);
            }
            return pageResult([diagItem("分类", e, page)], page, false);
        }
    },
    async searchContent(wd, quick, pg) {
        const page = Math.max(1, parseInt(pg) || 1);
        const path = (page > 1 ? "/page/" + page + "/" : "/") + "?s=" + encodeURIComponent(String(wd || "").trim());
        try {
            const r = await fetchPage(path, (h, host) => parseList(h, host).length > 0);
            return pageResult(parseList(r.html, r.host), page, hasNextPage(r.html, page));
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
            const r = await fetchPage(id, h => /playInfo|data-vid|video-item/i.test(h));
            const html = r.html;
            const titleM = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
            const title = titleM ? decode(titleM[1].replace(/<[^>]+>/g, "")) : id;
            const og = /<meta[^>]+property\s*=\s*["']og:image["'][^>]*>/i.exec(html);
            const pic = og ? picUrl(attr(og[0], "content"), r.host) : "";
            const descM = /item-content[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i.exec(html);
            const desc = descM ? decode(descM[1].replace(/<[^>]+>/g, "")) : "";

            let pkey = "", vid = "";
            const piM = /window\.playInfo\s*=\s*(\{[\s\S]*?\})\s*;?/.exec(html);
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
            if (!pkey) {
                const pm = /["']?pkey["']?\s*[:=]\s*["']([^"']+)["']/i.exec(html);
                if (pm) pkey = pm[1];
            }

            const eps = [];
            const seenVid = {};
            const btnRe = /<(?:a|button|span|li)\b([^>]*data-vid\s*=\s*[^>]+)>([\s\S]*?)<\/(?:a|button|span|li)>/gi;
            let bm;
            while ((bm = btnRe.exec(html))) {
                const tag = "<a " + bm[1] + ">";
                const v = attr(tag, "data-vid");
                if (!v || seenVid[v]) continue;
                seenVid[v] = 1;
                const name = decode(bm[2].replace(/<[^>]+>/g, "")) || ("第" + (eps.length + 1) + "集");
                eps.push(name.replace(/[$#]/g, " ") + "$" + v + "|" + pkey + "|" + id + "|" + r.host);
            }
            if (!eps.length && vid) eps.push("播放$" + vid + "|" + pkey + "|" + id + "|" + r.host);
            if (!eps.length) throw new Error("详情页无 playInfo/选集 " + preview(html));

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
        const playerHost = host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
        const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_PC;
        // 对齐实测抓包：ref 传相对路径 /movie/155049.html，Referer 传详情页完整地址
        const refPath = detail.indexOf("/") === 0 ? detail : ("/" + detail);
        const url = playerHost + "/v1/?url=" + encodeURIComponent(vid) +
            "&pkey=" + encodeURIComponent(pkey) + "&ref=" + encodeURIComponent(refPath);
        return {
            parse: 1,
            jx: 0,
            url: url,
            header: {
                "User-Agent": ua,
                "Referer": host + refPath,
                "Origin": host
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
