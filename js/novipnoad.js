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

// 核心修复：显式请求 Accept-Encoding: identity，禁止 Cloudflare 下发壳无法解压的 br/zstd 压缩流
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
// 检测未解压的 br/gzip/zstd 二进制流（含 UTF-8 替换字符 U+FFFD 或控制字符）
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

/* ---------------- Base64 / UTF-8 工具 ---------------- */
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

/* ---------------- 极速页面拉取（无多余沙箱阻塞，专注明文压缩控制与镜像容错） ---------------- */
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
                // 403 / CF / 压缩乱码时换下一套请求头重试；超时或 404 直接切换下一个镜像
                if (!/HTTP403|CF盾|压缩乱码/i.test(m)) break;
            }
        }
        if (lastHostErr) errs.push(lastHostErr);
    }
    throw new Error(errs.join("\n"));
}

/* ---------------- 精准列表、封面与分页解析 ---------------- */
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

/* ---------------- 详情页选集与代理播放器构造 ---------------- */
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

function extractEpisodes(html, pkey, vid, detailId, host, playerHost, mode) {
    const eps = [];
    const seen = {};
    const cleanPkey = safeUnencode(pkey || "");
    const prefix = mode === "raw" ? "RAW:" : "";

    function addEp(epName, epVid, epPkey) {
        const v = String(epVid || "").trim();
        if (!v || seen[v]) return;
        seen[v] = 1;
        const cleanName = String(epName || "").replace(/[$#]/g, " ").trim() || ("第" + (eps.length + 1) + "集");
        const pk = safeUnencode(epPkey || cleanPkey);
        eps.push(cleanName + "$" + prefix + v + "|" + pk + "|" + detailId + "|" + host + "|" + playerHost);
    }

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

    if (vid && !seen[vid]) {
        const firstLine = (eps.length ? "第1集" : "在线播放") + "$" + prefix + vid + "|" +
            cleanPkey + "|" + detailId + "|" + host + "|" + playerHost;
        eps.unshift(firstLine);
        seen[vid] = 1;
    }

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
    if (typeof localProxy === "function") {
        try {
            const base = String(localProxy() || "");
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
            const descM = /item-content[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i.exec(html);
            const desc = descM ? decode(descM[1].replace(/<[^>]+>/g, "")) : "";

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
            const epsProxy = extractEpisodes(html, pkey, vid, id, r.host, playerHost, "proxy");
            const epsRaw = extractEpisodes(html, pkey, vid, id, r.host, playerHost, "raw");

            const playFroms = [];
            const playUrls = [];
            if (epsProxy.length) {
                playFroms.push("NO视频");
                playUrls.push(epsProxy.join("#"));
                playFroms.push("直连嗅探");
                playUrls.push(epsRaw.join("#"));
            }
            playFroms.push("原页嗅探");
            playUrls.push("打开原网页播放$__DIRECT__||" + id + "|" + r.host + "|" + playerHost);

            return {
                list: [{
                    vod_id: id,
                    vod_name: title,
                    vod_pic: pic,
                    vod_remarks: epsProxy.length ? ("共" + epsProxy.length + "集") : "",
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
        let vid = parts[0] || "";
        const pkey = parts[1] || "";
        const detail = parts[2] || "";
        const host = parts[3] || goodHost || HOSTS[0];
        const playerHost = parts[4] || host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
        const refPath = detail.indexOf("/") === 0 ? detail : ("/" + detail);

        let forceRaw = false;
        if (vid.indexOf("RAW:") === 0) {
            forceRaw = true;
            vid = vid.slice(4);
        }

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

        if (!forceRaw) {
            const wrappedUrl = makeProxyPlayUrl(playerUrl);
            if (wrappedUrl) {
                return {
                    parse: 1,
                    jx: 0,
                    url: wrappedUrl,
                    header: {"User-Agent": UA_VIA}
                };
            }
        }

        return {
            parse: 1,
            jx: 0,
            url: playerUrl,
            header: {"User-Agent": UA_VIA, "Referer": host + refPath}
        };
    },
    proxy(params) {
        try {
            let p = params;
            if (typeof p === "string") {
                try { p = JSON.parse(p); } catch (e) { p = {}; }
            }
            const rawU = p && p.u ? String(p.u) : "";
            if (rawU) {
                const target = b64UrlDecodeUtf8(rawU);
                if (/^https:\/\/player\.[a-z0-9.-]+\/v1\/\?/i.test(target)) {
                    const safeSrc = target.replace(/"/g, "&quot;");
                    // 保证 iframe 有真实非零宽高，满足 WASM 布局校验（bu[0]/bu[1]）与 top !== self
                    const html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\">" +
                        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
                        "<style>html,body{margin:0;padding:0;width:100%;height:100%;min-width:640px;min-height:480px;background:#000;overflow:hidden}" +
                        "iframe{width:100%;height:100%;min-width:640px;min-height:480px;border:0;display:block}</style>" +
                        "</head><body><iframe src=\"" + safeSrc + "\" width=\"800\" height=\"600\" allowfullscreen allow=\"autoplay; fullscreen\"></iframe></body></html>";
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
