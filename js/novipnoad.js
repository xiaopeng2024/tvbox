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

// 显式请求 Accept-Encoding: identity，禁止 Cloudflare 下发壳无法解压的 br/zstd 压缩流
const PROFILES = [
    {
        "User-Agent": UA_VIA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
        "Accept-Encoding": "identity",
        "Upgrade-Insecure-Requests": "1"
    },
    {
        "User-Agent": UA_IOS,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9,en;q=0.8",
        "Accept-Encoding": "identity"
    },
    {
        "User-Agent": UA_PC,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip",
        "Upgrade-Insecure-Requests": "1"
    }
];

let goodHost = "";
let goodProfile = 0;
let lastDiag = "";
let proxyUrlBuilder = null;
let playSeq = 0;
const cookieJar = {};
const nextPageCache = {};
const firstSigCache = {};
const playHtmlCache = {};
const playCacheKeys = [];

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
function saveCookies(host, hdrs) {
    try {
        const map = normalizeHeaders(hdrs);
        let sc = null;
        const keys = Object.keys(map);
        for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === "set-cookie") { sc = map[keys[i]]; break; }
        }
        if (!sc) return;
        const arr = Array.isArray(sc) ? sc : String(sc).split(/,\s*(?=[^;,\s]+=)/);
        const jar = cookieJar[host] || (cookieJar[host] = {});
        for (let i = 0; i < arr.length; i++) applyCookieLine(jar, arr[i]);
    } catch (e) {}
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
function isGarbled(html) {
    const head = String(html || "").slice(0, 300);
    if (!head) return false;
    let bad = 0;
    for (let i = 0; i < head.length; i++) {
        const c = head.charCodeAt(i);
        if (c === 0xFFFD || (c < 9) || (c > 13 && c < 32)) bad++;
    }
    return bad >= 3;
}
function shortHost(host) {
    return String(host || "").replace(/^https?:\/\/(?:www\.)?/i, "");
}
function safeSnip(s, maxLen) {
    return String(s || "").replace(/\s+/g, " ").replace(/</g, "[").replace(/>/g, "]").slice(0, maxLen || 120);
}
function preview(html, hdrs, extra) {
    const raw = String(html || "");
    const ce = getHeader(hdrs, "content-encoding");
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
    const title = decode(t ? t[1].replace(/<[^>]+>/g, "") : "").slice(0, 32);
    let out = "L" + raw.length + (ce ? " ce=" + ce : "") + (title ? " T:" + title : "");
    if (extra) out += " " + extra;
    out += " @" + safeSnip(raw, 100);
    return out;
}

/* ---------------- UTF-8 -> Base64（旧壳同步 proxy 返回 HTML 用） ---------------- */
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function utf8ToB64(str) {
    const s = String(str || "");
    const bytes = [];
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c < 128) bytes.push(c);
        else if (c < 2048) bytes.push(192 | (c >> 6), 128 | (c & 63));
        else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
            const c2 = s.charCodeAt(++i);
            const cp = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
            bytes.push(240 | (cp >> 18), 128 | ((cp >> 12) & 63), 128 | ((cp >> 6) & 63), 128 | (cp & 63));
        } else {
            bytes.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
        }
    }
    const out = [];
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i];
        const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
        const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        out.push(
            B64_CHARS[a >> 2],
            B64_CHARS[((a & 3) << 4) | (b >> 4)],
            i + 1 < bytes.length ? B64_CHARS[((b & 15) << 2) | (c >> 6)] : "=",
            i + 2 < bytes.length ? B64_CHARS[c & 63] : "="
        );
    }
    return out.join("");
}

function putPlayHtml(html) {
    const key = "p" + (++playSeq) + "_" + (Date.now() % 100000);
    playHtmlCache[key] = html;
    playCacheKeys.push(key);
    while (playCacheKeys.length > 10) {
        const old = playCacheKeys.shift();
        delete playHtmlCache[old];
    }
    return key;
}

function buildProxyUrl(params) {
    if (typeof proxyUrlBuilder === "function") {
        try {
            const u = proxyUrlBuilder(params);
            if (u && /^https?:\/\//i.test(u)) return u;
        } catch (e) {}
    }
    let base = "";
    if (typeof getProxy === "function") {
        try { base = String(getProxy(true) || ""); } catch (e) {}
    }
    if (!base && typeof localProxy === "function") {
        try { base = String(localProxy() || ""); } catch (e) {}
    }
    if (!base) base = "http://127.0.0.1:9978/proxy?do=js";
    const qs = Object.keys(params).map(k => encodeURIComponent(k) + "=" + encodeURIComponent(params[k])).join("&");
    return base + (base.indexOf("?") >= 0 ? "&" : "?") + qs;
}

/* ---------------- 页面拉取 ---------------- */
async function requestOnce(host, path, prof, deadline) {
    let url = host + path;
    let r = null;
    let html = "";

    for (let hop = 0; hop < 3; hop++) {
        const rem = deadline - Date.now();
        if (hop > 0 && rem <= 800) break;
        const timeoutMs = Math.min(5000, Math.max(2000, rem));
        const headers = Object.assign({}, prof, {"Referer": host + "/"});
        const ck = cookieHeader(host);
        if (ck) headers["Cookie"] = ck;

        r = await httpFull(url, {headers: headers, timeout: timeoutMs});
        saveCookies(host, r.headers);
        html = r.content || "";

        if (r.code >= 300 && r.code < 400) {
            const loc = getHeader(r.headers, "location").trim();
            const nextU = resolveUrl(loc, host, url);
            if (nextU && nextU !== url) { url = nextU; continue; }
        }
        break;
    }
    return {r: r || {code: 0, headers: {}, content: ""}, html: html};
}

async function fetchPage(path, validator) {
    const hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS.slice();
    const errs = [];
    const deadline = Date.now() + 10000;

    for (let hi = 0; hi < hosts.length; hi++) {
        if (hi > 0 && Date.now() >= deadline - 1200) {
            errs.push("剩余" + (hosts.length - hi) + "镜像跳过");
            break;
        }
        const host = hosts[hi];
        const tag = shortHost(host);
        const profOrder = (host === goodHost)
            ? [goodProfile, (goodProfile + 1) % PROFILES.length]
            : (hi === 0 ? [0, 1, 2] : [0]);

        let lastHostErr = "";
        for (let oi = 0; oi < profOrder.length; oi++) {
            const pi = profOrder[oi];
            if (oi > 0 && Date.now() >= deadline - 1800) break;
            try {
                const res = await requestOnce(host, path, PROFILES[pi], deadline);
                const code = res.r.code;
                const html = res.html;
                if (code >= 400) {
                    throw new Error(tag + " HTTP" + code + (isChallenge(html) ? " CF盾 " : " ") + preview(html, res.r.headers));
                }
                if (!html || html.length < 80) {
                    throw new Error(tag + " 空响应 " + preview(html, res.r.headers));
                }
                if (isGarbled(html)) {
                    throw new Error(tag + " 压缩乱码 " + preview(html, res.r.headers));
                }
                if (isChallenge(html)) {
                    throw new Error(tag + " CF盾 " + preview(html, res.r.headers));
                }
                if (validator && !validator(html)) {
                    throw new Error(tag + " 无有效内容 " + preview(html, res.r.headers));
                }
                goodHost = host;
                goodProfile = pi;
                return {host: host, html: html};
            } catch (e) {
                const m = String(e && e.message || e);
                lastHostErr = m.indexOf(tag) === 0 ? m : (tag + " " + m);
                if (host === goodHost && oi === profOrder.length - 1) goodHost = "";
                if (!/HTTP403|CF盾|压缩乱码/i.test(m)) break;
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

/* ---------------- 详情页选集与简介清洗 ---------------- */
function safeUnencode(s) {
    const raw = String(s || "");
    if (!/%[0-9a-fA-F]{2}/.test(raw)) return raw;
    try { return decodeURIComponent(raw); } catch (e) { return raw; }
}
// 站点 data-vid / pkey 本身就是 URL 编码形态（vid 形如 lftn-<ts>|<token%2F...>，
// 截图里单集 Slftn / 多集 Mlftn 的 S/M 是本源的 mode 前缀，vid 本体都以 lftn 开头）。
// 维护插件 muedsa/novipnoad-plugin 把 vid/pkey 原样拼进 /v1/?url=...&pkey=...，
// 服务端 query 解码一次得到 token 里的真实 '/'。若对已含 %2F 的 vid 再
// encodeURIComponent 一次会变成 %252F，服务端解码后仍是 %2F，vid 对不上，
// v1/player.php 校验不过 -> 多集一直卡在嗅探（单集走详情页原页嗅探、不拼 vid 故正常）。
// 故拼 query 前先解一层再编码，保证只编码一次、服务端解码结果与插件原样拼接一致。
function encodeOnce(s) {
    return encodeURIComponent(safeUnencode(s));
}
function detectPlayerHost(html, host) {
    const m = /https?:\/\/player\.[a-z0-9.-]+/i.exec(html || "");
    if (m) return m[0];
    return host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
}

function cleanDescription(html) {
    let desc = "";
    const descM = /<div\b[^>]*class\s*=\s*["']?item-content\b[^>]*>([\s\S]*?)<\/div>/i.exec(html);
    if (descM) {
        const cleanBlock = descM[1]
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<div\b[^>]*class\s*=\s*["']?tm-multilink[\s\S]*/i, " ")
            .replace(/<p\b[^>]*id\s*=\s*["']?linkhead[\s\S]*/i, " ");
        desc = decode(cleanBlock.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
    }
    if (!desc) {
        const md = /<meta\b[^>]*name\s*=\s*["']?description["']?[^>]*>/i.exec(html);
        if (md) desc = attr(md[0], "content");
    }
    return desc;
}

function extractEpisodes(html, pkey, vid, detailId, host, playerHost) {
    const eps = [];
    const seen = {};
    const cleanPkey = safeUnencode(pkey || "");

    function addEp(epName, epVid, epPkey, isSingle) {
        const v = String(epVid || "").trim();
        if (!v || seen[v]) return;
        seen[v] = 1;
        const cleanName = String(epName || "").replace(/[$#]/g, " ").trim() || ("第" + (eps.length + 1) + "集");
        const pk = safeUnencode(epPkey || cleanPkey);
        const mode = isSingle ? "S" : "M";
        // vid/pkey 做 encodeURIComponent：pkey 若含 $ # | 会撑破 vod_play_url 的分隔符解析
        eps.push(cleanName + "$" + mode + "|" + encodeURIComponent(v) + "|" + encodeURIComponent(pk) + "|" + detailId + "|" + host + "|" + playerHost);
    }

    const mlIdx = html.search(/class\s*=\s*["']?tm-multilink\b/i);
    const scope = mlIdx >= 0 ? html.slice(mlIdx, mlIdx + 200000) : html;

    const aRe = /<(a|button|li|span)\b([^>]*\b(?:data-vid|data-v)\s*=[^>]*)>([\s\S]*?)<\/\1>/gi;
    let bm;
    while ((bm = aRe.exec(scope))) {
        const tagStr = "<" + bm[1] + " " + bm[2] + ">";
        const v = attr(tagStr, "data-vid") || attr(tagStr, "data-v");
        if (!v) continue;
        const epPkey = attr(tagStr, "data-pkey") || cleanPkey;
        const name = decode(bm[3].replace(/<[^>]+>/g, "")) || attr(tagStr, "title");
        addEp(name, v, epPkey, false);
    }

    // 单集电影（页面 playInfo 自带 vid 且无多集按钮）：标记 S 走已验证秒播的原页嗅探
    if (vid && !seen[vid]) {
        const isSingle = eps.length === 0;
        const line = (isSingle ? "在线播放" : "第1集") + "$" + (isSingle ? "S" : "M") + "|" +
            encodeURIComponent(vid) + "|" + encodeURIComponent(cleanPkey) + "|" + detailId + "|" + host + "|" + playerHost;
        eps.unshift(line);
        seen[vid] = 1;
    }

    if (!eps.length && scope !== html) {
        aRe.lastIndex = 0;
        while ((bm = aRe.exec(html))) {
            const tagStr = "<" + bm[1] + " " + bm[2] + ">";
            const v = attr(tagStr, "data-vid") || attr(tagStr, "data-v");
            if (!v) continue;
            const name = decode(bm[3].replace(/<[^>]+>/g, "")) || attr(tagStr, "title");
            addEp(name, v, cleanPkey, false);
        }
    }

    if (!eps.length) {
        eps.push("在线播放$S||" + encodeURIComponent(cleanPkey) + "|" + detailId + "|" + host + "|" + playerHost);
    }
    return eps;
}

/* ---------------- 多集播放：预拉取 v1 + player.php 并走同源本地 proxy 跑通 WASM ---------------- */
function injectBase(html, baseHref) {
    const baseTag = "<base href=\"" + baseHref + "\">";
    if (/<head\b[^>]*>/i.test(html)) {
        return html.replace(/<head\b[^>]*>/i, m => m + baseTag);
    }
    return baseTag + html;
}

function fixProtoRelative(html) {
    return String(html || "")
        .replace(/(["'])\/\/([a-z0-9.-]+\.[a-z]{2,}\/)/gi, "$1https://$2");
}

function buildPhpUrlFromV1(v1Html, playerHost, vid) {
    const pm = /(?:const|var|let)\s+player\s*=\s*['"]([^'"]+)['"]/.exec(v1Html);
    const basePath = pm ? pm[1] : "/v1/player.php";
    // 对齐维护插件 muedsa/novipnoad-plugin：player.php 只带 id + device。
    // 旧版把 params[...] 全部拼上，ref 等值含 & / 未编码字符时会撑破 query。
    const params = {};
    const kvRe = /params\[['"]([^'"]+)['"]\]\s*=\s*['"]([^'"]*)['"]/g;
    let m;
    while ((m = kvRe.exec(v1Html))) {
        if (m[2]) params[m[1]] = m[2];
    }
    const qs = [];
    const idVal = params.id || vid || "";
    if (idVal) qs.push("id=" + encodeOnce(idVal));
    if (params.device) qs.push("device=" + encodeURIComponent(params.device));
    if (!qs.length) {
        Object.keys(params).forEach(k => qs.push(k + "=" + encodeOnce(params[k])));
    }
    const rel = qs.length ? (basePath + "?" + qs.join("&")) : basePath;
    if (/^https?:\/\//i.test(rel)) return rel;
    if (rel.indexOf("//") === 0) return "https:" + rel;
    return playerHost + (rel.indexOf("/") === 0 ? rel : ("/" + rel));
}

async function prepareProxiedPlayer(vid, pkey, refPath, host, playerHost) {
    const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_VIA;
    // ref 对齐维护插件：传完整详情页 URL（旧版只传路径，vkey 派生/校验对不上）
    const playerV1Url = playerHost + "/v1/?url=" + encodeOnce(vid) +
        "&pkey=" + encodeOnce(pkey) +
        "&ref=" + encodeURIComponent(host + refPath);

    const ck1 = cookieHeader(playerHost);
    const r1 = await httpFull(playerV1Url, {
        headers: Object.assign({
            "User-Agent": ua,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
            "Accept-Encoding": "identity",
            "Referer": host + refPath
        }, ck1 ? {"Cookie": ck1} : {}),
        timeout: 6000
    });
    saveCookies(playerHost, r1.headers);
    if (r1.code >= 400 || !r1.content || r1.content.length < 300 || isGarbled(r1.content)) {
        throw new Error("v1加载失败 HTTP" + r1.code);
    }
    let v1Html = r1.content;

    const phpFullUrl = buildPhpUrlFromV1(v1Html, playerHost, vid);
    if (phpFullUrl.indexOf("player.php") < 0) {
        return {directUrl: phpFullUrl, referer: playerV1Url};
    }

    const ck2 = cookieHeader(playerHost);
    const r2 = await httpFull(phpFullUrl, {
        headers: Object.assign({
            "User-Agent": ua,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
            "Accept-Encoding": "identity",
            "Referer": playerV1Url
        }, ck2 ? {"Cookie": ck2} : {}),
        timeout: 6000
    });
    saveCookies(playerHost, r2.headers);
    if (r2.code >= 400 || !r2.content || r2.content.length < 300 || isGarbled(r2.content)) {
        throw new Error("player.php加载失败 HTTP" + r2.code);
    }

    const baseHref = playerHost + "/";
    // 1. 准备同源 player.php 页面
    const phpHtml = injectBase(fixProtoRelative(r2.content), baseHref);
    const phpKey = putPlayHtml(phpHtml);
    const phpProxyUrl = buildProxyUrl({k: phpKey, t: "player.php"});

    // 2. 准备同源 v1 页面：放行 top !== self 写入 sessionStorage['vkey']，并把 play_iframe 指向同源 phpProxyUrl
    v1Html = injectBase(fixProtoRelative(v1Html), baseHref);
    // 放行嵌入检查：覆盖 window.top!==window.self 与裸 top!==self 两种写法，
    // 以及 === 形式的反向判断（旧版只改了带前缀的 !==，裸写法漏改会不写 vkey）
    v1Html = v1Html
        .replace(/(\b[A-Za-z_$][\w$]*)\.top\s*!==?\s*\1\.self/g, "true")
        .replace(/(\b[A-Za-z_$][\w$]*)\.self\s*!==?\s*\1\.top/g, "true")
        .replace(/(\b[A-Za-z_$][\w$]*)\.top\s*===?\s*\1\.self/g, "false")
        .replace(/(\b[A-Za-z_$][\w$]*)\.self\s*===?\s*\1\.top/g, "false")
        .replace(/([^\w$.])top\s*!==?\s*self([^\w$])/g, "$1true$2")
        .replace(/([^\w$.])self\s*!==?\s*top([^\w$])/g, "$1true$2")
        .replace(/([^\w$.])top\s*===?\s*self([^\w$])/g, "$1false$2")
        .replace(/([^\w$.])self\s*===?\s*top([^\w$])/g, "$1false$2");

    const urlDeclRe = /(?:const|var|let)\s+url\s*=\s*player\s*\+\s*['"]\?['"]\s*\+\s*qs\.join\(['"]&['"]\)\s*;/;
    if (urlDeclRe.test(v1Html)) {
        v1Html = v1Html.replace(urlDeclRe, "const url = " + JSON.stringify(phpProxyUrl) + ";");
    } else if (/<iframe\b[^>]*id\s*=\s*["']play_iframe["']/i.test(v1Html)) {
        v1Html = v1Html.replace(/(<iframe\b[^>]*id\s*=\s*["']play_iframe["'][^>]*src\s*=\s*["'])[^"']*(["'])/i, "$1" + phpProxyUrl + "$2");
    } else {
        // v1 页里没有现成 iframe 时，JS 动态建 iframe 的 src 拼法也兜底改指向同源 php
        v1Html = v1Html.replace(/(['"])[^'"]*player\.php[^'"]*\1/g, JSON.stringify(phpProxyUrl));
    }

    const v1Key = putPlayHtml(v1Html);
    return {proxyUrl: buildProxyUrl({k: v1Key, t: "v1.html"})};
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
            if (!list.length) throw new Error("列表为空 " + preview(r.html, {}));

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
            const desc = cleanDescription(html);

            let pkey = "", vid = "";
            // playInfo 是 JSON：window.playInfo={"vid":"...","pkey":"..."}
            // 键名带引号，旧正则 \bpkey\s*: 匹配不到，pkey 恒空 ->
            // 多集每集都因 !pkey 掉进单集详情页嗅探分支，而多集详情页
            // 初始不加载任何一集，必然播不了（单集走该分支所以正常）。
            const piM = /window\.playInfo\s*=\s*\{([\s\S]*?)\}/i.exec(html);
            if (piM) {
                const pm = /["']?\bpkey["']?\s*:\s*["']([^"']+)["']/i.exec(piM[1]);
                const vm = /["']?\bvid["']?\s*:\s*["']([^"']+)["']/i.exec(piM[1]);
                if (pm) pkey = pm[1];
                if (vm) vid = vm[1];
            }
            if (!pkey) {
                const pm = /["']?\bpkey["']?\s*[:=]\s*["']([^"']{8,})["']/i.exec(html);
                if (pm) pkey = pm[1];
            }

            const playerHost = detectPlayerHost(html, r.host);
            const eps = extractEpisodes(html, pkey, vid, id, r.host, playerHost);
            return {
                list: [{
                    vod_id: id,
                    vod_name: title,
                    vod_pic: pic,
                    vod_remarks: eps.length > 1 ? ("共" + eps.length + "集") : "",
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
        const mode = parts[0] || "S";
        const vid = safeUnencode(parts[1] || "");
        const pkey = safeUnencode(parts[2] || "");
        const detail = parts[3] || "";
        const host = parts[4] || goodHost || HOSTS[0];
        const playerHost = parts[5] || host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
        const refPath = detail.indexOf("/") === 0 ? detail : ("/" + detail);

        // 单集电影：走已验证稳定起播的原页嗅探
        if (mode === "S" || !vid || !pkey) {
            return {
                parse: 1,
                jx: 0,
                url: host + refPath,
                header: {"User-Agent": UA_VIA, "Referer": host + "/"}
            };
        }

        // 多集剧集：预拉取 v1 + player.php 并走同源本地 proxy，WebView 原生跑完 WASM 嗅探出 mp4
        try {
            const prep = await prepareProxiedPlayer(vid, pkey, refPath, host, playerHost);
            if (prep.proxyUrl) {
                return {
                    parse: 1,
                    jx: 0,
                    url: prep.proxyUrl,
                    header: {"User-Agent": UA_VIA}
                };
            }
            if (prep.directUrl) {
                return {
                    parse: 1,
                    jx: 0,
                    url: prep.directUrl,
                    header: {"User-Agent": UA_VIA, "Referer": prep.referer}
                };
            }
        } catch (e) {}

        // 兜底：该集自己的 v1 播放页嗅探（ref 传完整详情 URL，对齐维护插件）。
        // 不能回详情页：多集详情页初始不加载任何一集（等点 multilink 按钮），
        // 嗅探详情页必然找不到视频，这正是旧版多集播不了的表现。
        return {
            parse: 1,
            jx: 0,
            url: playerHost + "/v1/?url=" + encodeOnce(vid) +
                "&pkey=" + encodeOnce(pkey) +
                "&ref=" + encodeURIComponent(host + refPath),
            header: {"User-Agent": UA_VIA, "Referer": host + refPath}
        };
    },
    // 同步本地代理：返回预拉取的同源 v1 / player.php HTML（严格遵守 dual.js safeProxy 规范）
    proxy(params) {
        try {
            // params 形状容错（与 aptv 封面 proxy 同款）：对象 / JSON 字符串 /
            // query 字符串 "k=p1&t=v1.html" / 值是数组 / 多重编码。
            // 旧版只认对象与 JSON，旧壳若传 query 字符串 key 取不到，
            // WebView 拿到的是占位 PNG，多集必然嗅不到视频。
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
            let key = p && p.k != null ? p.k : "";
            if (Array.isArray(key)) key = key.length ? key[0] : "";
            key = String(key || "");
            for (let i = 0; i < 3 && key && key.indexOf("%") >= 0; i++) {
                try { key = decodeURIComponent(key); } catch (e) { break; }
            }
            const html = key ? playHtmlCache[key] : "";
            if (html) {
                const hdrs = {"Cache-Control": "no-store"};
                if (isLegacy()) {
                    return [200, "text/html; charset=utf-8", utf8ToB64(html), hdrs, 1];
                }
                return [200, "text/html; charset=utf-8", html, hdrs];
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
