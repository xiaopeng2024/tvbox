// NO视频 novipnoad TVBox JS 源 v16(单线路在线播放,集名无后缀;直解自动重试8次:空/短v1立即同镜像重试再轮换镜像,每跳超时v1 6s/player.php/jsapi 5s,总预算~15s;直链内存缓存TTL 10分钟同集重播秒开;详情异步预取首集;诊断只在简介尾部)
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
const directLinkCache = {};   // vid -> {url,header,ts} 成功直链缓存
const directInflight = {};    // vid -> Promise 进行中直解（预取/去重）
const DIRECT_CACHE_TTL = 10 * 60 * 1000;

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

async function fetchPage(path, validator, preferCc) {
    let hosts;
    if (preferCc) {
        hosts = [HOSTS[0]];
        if (goodHost && goodHost !== HOSTS[0]) hosts.push(goodHost);
        HOSTS.forEach(h => { if (hosts.indexOf(h) < 0) hosts.push(h); });
    } else {
        hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS.slice();
    }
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
function encodeOnce(s) {
    return encodeURIComponent(safeUnencode(s));
}
function normalizeVid(v) {
    const raw = safeUnencode(String(v || "").trim());
    const m = /(?:^|[^a-z0-9])l?(ftn-\d+)/i.exec(raw);
    return m ? m[1].toLowerCase() : raw;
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
    vid = normalizeVid(vid);
    const eps = [];
    const seen = {};
    const cleanPkey = safeUnencode(pkey || "");

    function addEp(epName, epVid, epPkey, isSingle) {
        const v = normalizeVid(epVid);
        if (!v || seen[v]) return;
        seen[v] = 1;
        let cleanName = String(epName || "").replace(/[$#]/g, " ").trim()
            .replace(/·v\d+$/, "").trim() || ("第" + (eps.length + 1) + "集");
        const pk = safeUnencode(epPkey || cleanPkey);
        const mode = isSingle ? "S" : "M16";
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

    if (vid && !seen[vid]) {
        const isSingle = eps.length === 0;
        const line = (isSingle ? "在线播放" : "第1集") + "$" + (isSingle ? "S" : "M16") + "|" +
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

/* ---------------- 多集直解（维护插件 muedsa/novipnoad-plugin 路线） ----------------
 * 不再依赖 WebView 嗅探：拉 v1 页 -> 取浏览器完整性检查 JS（内嵌 wasm）
 * -> 纯 JS 迷你 wasm 解释器派生 ckey/vkey -> player.php 取 jsapi 地址
 * -> 带 ckey/ref/ip/time 请求 jsapi -> 取加密 videoUrl -> RC4 解密出直链。
 * 插件的 PLAY_URL 是 http://player.<域名>（不是 https），故直解先试 http
 * 播放域名、v1 拉取失败再试原 https；任一步失败都抛错，由 playerContent
 * 回退到原有的 proxy 嗅探 / v1 页嗅探，不死等。
 * wasm 解释器与指纹/解密算法按插件 Kotlin 实现等价移植（i32 子集），
 * QuickJS 兼容：不用 Node API、不用正则 lookbehind。
 */
function b64ToBytes(s) {
    const clean = String(s || "").replace(/[^A-Za-z0-9+/=]/g, "");
    const out = [];
    let buf = 0, bits = 0;
    for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        if (ch === "=") break;
        const v = B64_CHARS.indexOf(ch);
        if (v < 0) continue;
        buf = (buf << 6) | v;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            out.push((buf >> bits) & 0xff);
            buf &= (1 << bits) - 1;
        }
    }
    return out; // 普通数组，不依赖 Uint8Array（旧壳 QuickJS 兼容）
}
function utf8DecodeBytes(bytes) {
    let out = "";
    let i = 0;
    while (i < bytes.length) {
        const b = bytes[i];
        if (b < 0x80) { out += String.fromCharCode(b); i++; continue; }
        let cp = 0, extra = 0;
        if ((b & 0xe0) === 0xc0) { cp = b & 0x1f; extra = 1; }
        else if ((b & 0xf0) === 0xe0) { cp = b & 0x0f; extra = 2; }
        else if ((b & 0xf8) === 0xf0) { cp = b & 0x07; extra = 3; }
        else { out += "�"; i++; continue; }
        let ok = i + extra < bytes.length;
        for (let k = 1; ok && k <= extra; k++) {
            const cb = bytes[i + k];
            if ((cb & 0xc0) !== 0x80) ok = false;
            else cp = (cp << 6) | (cb & 0x3f);
        }
        if (!ok) { out += "�"; i++; continue; }
        i += extra + 1;
        if (cp > 0xffff) {
            cp -= 0x10000;
            out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
        } else {
            out += String.fromCharCode(cp);
        }
    }
    return out;
}
function latin1FromMemory(mem, ptr, len) {
    let out = "";
    for (let i = 0; i < len; i++) out += String.fromCharCode(mem[ptr + i] & 0xff);
    return out;
}

/* ---- wasm 二进制读取（LEB128） ---- */
function wasmReader(bytes, pos) {
    return {
        bytes: bytes,
        pos: pos || 0,
        u8: function () { return this.bytes[this.pos++] & 0xff; },
        u32: function () {
            let result = 0, shift = 0;
            while (true) {
                const b = this.u8();
                result |= (b & 0x7f) << shift;
                if ((b & 0x80) === 0) break;
                shift += 7;
            }
            return result;
        },
        s32: function () {
            let result = 0, shift = 0, b = 0;
            do {
                b = this.u8();
                result |= (b & 0x7f) << shift;
                shift += 7;
            } while ((b & 0x80) !== 0);
            if (shift < 32 && (b & 0x40) !== 0) result |= -1 << shift;
            return result | 0;
        },
        skip: function (n) { this.pos += n; },
        eof: function () { return this.pos >= this.bytes.length; }
    };
}

/* ---- wasm 模块解析（Type/Import/Function/Table/Export/Element/Code/Data） ---- */

/* v10 QuickJS 兼容:Math.imul 兜底 + i64 hi/lo 双字(不用 BigInt) */
function imul32(a,b){a=a|0;b=b|0;const ah=(a>>>16)&0xffff,al=a&0xffff,bh=(b>>>16)&0xffff,bl=b&0xffff;return ((al*bl)+(((ah*bl+al*bh)<<16)>>>0))|0;}
function I64(lo,hi){return {lo:lo|0,hi:hi|0};}
function i64FromI32(x){x=x|0;return I64(x,x<0?-1:0);}
function i64FromU32(x){return I64(x|0,0);}
function toI64v(x){if(x&&typeof x==="object")return I64(x.lo,x.hi);return i64FromI32(x|0);}
function i64Add(a,b){const lo=(a.lo>>>0)+(b.lo>>>0);const carry=lo>0xffffffff?1:0;return I64(lo|0,(a.hi+b.hi+carry)|0);}
function i64Neg(a){const lo=((~a.lo)+1)|0;return I64(lo,(~a.hi+(lo===0?1:0))|0);}
function i64Sub(a,b){return i64Add(a,i64Neg(b));}
function i64Mul(a,b){const a0=a.lo&0xffff,a1=(a.lo>>>16)&0xffff,a2=a.hi&0xffff,a3=(a.hi>>>16)&0xffff;const b0=b.lo&0xffff,b1=(b.lo>>>16)&0xffff,b2=b.hi&0xffff,b3=(b.hi>>>16)&0xffff;let r0=a0*b0;let r1=a0*b1+a1*b0+Math.floor(r0/65536);r0&=0xffff;let r2=a0*b2+a1*b1+a2*b0+Math.floor(r1/65536);r1&=0xffff;let r3=a0*b3+a1*b2+a2*b1+a3*b0+Math.floor(r2/65536);r2&=0xffff;r3&=0xffff;return I64((r0|(r1<<16))|0,(r2|(r3<<16))|0);}
function i64CmpU(a,b){const ah=a.hi>>>0,bh=b.hi>>>0;if(ah!==bh)return ah<bh?-1:1;const al=a.lo>>>0,bl=b.lo>>>0;return al===bl?0:(al<bl?-1:1);}
function i64DivModU(a,b){let q=I64(0,0),r=I64(0,0);for(let i=63;i>=0;i--){r=I64((r.lo<<1)|((r.hi>>>31)&1),(r.hi<<1)|0);const bit=i>=32?((a.hi>>>(i-32))&1):((a.lo>>>i)&1);r.lo=(r.lo|bit)|0;if(i64CmpU(r,b)>=0){r=i64Sub(r,b);if(i>=32)q.hi=(q.hi|(1<<(i-32)))|0;else q.lo=(q.lo|(1<<i))|0;}}return {q:q,r:r};}
function i64Shl(a,n){n&=63;if(n===0)return I64(a.lo,a.hi);if(n<32)return I64(a.lo<<n,(a.hi<<n)|(a.lo>>>(32-n)));return I64(0,a.lo<<(n-32));}
function i64ShrS(a,n){n&=63;if(n===0)return I64(a.lo,a.hi);if(n<32)return I64((a.lo>>>n)|(a.hi<<(32-n)),a.hi>>n);return I64(a.hi>>(n-32),a.hi<0?-1:0);}
function i64ShrU(a,n){n&=63;if(n===0)return I64(a.lo,a.hi);if(n<32)return I64((a.lo>>>n)|(a.hi<<(32-n)),(a.hi>>>n)|0);return I64((a.hi>>>(n-32))|0,0);}
function i64Rotl(a,n){n&=63;if(!n)return I64(a.lo,a.hi);const x=i64Shl(a,n),y=i64ShrU(a,64-n);return I64(x.lo|y.lo,x.hi|y.hi);}
function i64Rotr(a,n){n&=63;if(!n)return I64(a.lo,a.hi);const x=i64ShrU(a,n),y=i64Shl(a,64-n);return I64(x.lo|y.lo,x.hi|y.hi);}
function readI64Leb(r){let lo=0,hi=0,shift=0,bb;do{bb=r.u8();const v=bb&0x7f;if(shift<32){lo=(lo|(v<<shift))|0;if(shift>25)hi=(hi|(v>>>(32-shift)))|0;}else hi=(hi|(v<<(shift-32)))|0;shift+=7;}while(bb&0x80);if(shift<64&&(bb&0x40)){if(shift<32){lo=(lo|(-1<<shift))|0;hi=-1;}else hi=(hi|(-1<<(shift-32)))|0;}return I64(lo,hi);}
function parseWasmModule(input) {
    const mod = {
        memory: (function(){const a=[];for(let i=0;i<65536;i++)a.push(0);return a;})(),
        bodies: [],
        extraLocals: [],
        types: [],
        exports: {},
        funcTypeIdx: [],
        table: [],
        numImported: 0,
        imports: [],
        memoryExports: {},
        runIdx: -1,
        globals: [],
        startIdx: -1,
        started: false,
        decoded: []
    };
    const r = wasmReader(input, 0);
    if (!(r.u8() === 0x00 && r.u8() === 0x61 && r.u8() === 0x73 && r.u8() === 0x6d)) {
        throw new Error("wasm魔数非法");
    }
    r.skip(4); // version
    function readLimits() {
        const flags = r.u8();
        const min = r.u32();
        if (flags & 1) r.u32();
        return min;
    }
    function readTableType() {
        const elemType = r.u8();
        if (elemType !== 0x70) throw new Error("wasm表元素类型不支持");
        const min = readLimits();
        mod.table = [];
        for (let i = 0; i < min; i++) mod.table.push(-1);
    }
    function readOffsetExpr() {
        const op = r.u8();
        if (op !== 0x41) throw new Error("wasm偏移表达式不支持");
        const off = r.s32();
        if (r.u8() !== 0x0b) throw new Error("wasm偏移表达式缺end");
        return off;
    }
    while (!r.eof()) {
        const id = r.u8();
        const size = r.u32();
        const start = r.pos;
        if (id === 1) { // Type
            const n = r.u32();
            for (let i = 0; i < n; i++) {
                if (r.u8() !== 0x60) throw new Error("wasm类型定义不支持");
                const pc = r.u32(), params = [];
                for (let j = 0; j < pc; j++) params.push(r.u8());
                const rc = r.u32(), results = [];
                for (let j = 0; j < rc; j++) results.push(r.u8());
                mod.types.push({params: params, results: results});
            }
        } else if (id === 2) { // Import
            const n = r.u32();
            for (let i = 0; i < n; i++) {
                const mnl = r.u32(); let mname = "";
                for (let j = 0; j < mnl; j++) mname += String.fromCharCode(r.u8());
                const nnl = r.u32(); let iname = "";
                for (let j = 0; j < nnl; j++) iname += String.fromCharCode(r.u8());
                const kind = r.u8();
                if (kind === 0) { mod.funcTypeIdx.push(r.u32()); mod.numImported++; mod.imports.push({module: mname, name: iname}); }
                else if (kind === 1) readTableType();
                else if (kind === 2) readLimits();
                else if (kind === 3) { r.u8(); r.u8(); mod.globals.push(0); }
                else throw new Error("wasm导入种类不支持");
            }
        } else if (id === 3) { // Function
            const n = r.u32();
            for (let i = 0; i < n; i++) mod.funcTypeIdx.push(r.u32());
        } else if (id === 4) { // Table
            const n = r.u32();
            for (let i = 0; i < n; i++) readTableType();
        } else if (id === 6) { // Global
            const n = r.u32();
            for (let i = 0; i < n; i++) {
                r.u8(); r.u8(); // valtype, mutability
                let val = 0;
                while (true) {
                    const eop = r.u8();
                    if (eop === 0x0b) break;
                    else if (eop === 0x41) val = r.s32();
                    else if (eop === 0x42) val = readI64Leb(r);
                    else if (eop === 0x23) val = mod.globals[r.u32()] | 0;
                    else throw new Error("wasm全局初始化不支持0x" + eop.toString(16));
                }
                mod.globals.push((val&&typeof val==='object')?val:(val|0));
            }
        } else if (id === 7) { // Export
            const n = r.u32();
            for (let i = 0; i < n; i++) {
                const nl = r.u32();
                let name = "";
                for (let j = 0; j < nl; j++) name += String.fromCharCode(r.u8());
                const kind = r.u8();
                const idx = r.u32();
                if (kind === 0) {
                    mod.exports[name] = idx;
                    if (name === "run") mod.runIdx = idx;
                } else if (kind === 2) {
                    mod.memoryExports[name] = idx;
                }
            }
        } else if (id === 8) { // Start
            mod.startIdx = r.u32();
        } else if (id === 9) { // Element
            const n = r.u32();
            for (let i = 0; i < n; i++) {
                const flags = r.u32();
                let offset;
                if (flags === 0) {
                    offset = readOffsetExpr();
                } else if (flags === 2) {
                    if (r.u32() !== 0) throw new Error("wasm表索引不支持");
                    offset = readOffsetExpr();
                    if (r.u8() !== 0) throw new Error("wasm element种类不支持");
                } else {
                    throw new Error("wasm element标志不支持" + flags);
                }
                const cnt = r.u32();
                for (let j = 0; j < cnt; j++) {
                    const fidx = r.u32();
                    if (offset + j < 0 || offset + j >= mod.table.length) {
                        throw new Error("wasm element越界");
                    }
                    mod.table[offset + j] = fidx;
                }
            }
        } else if (id === 10) { // Code
            const n = r.u32();
            for (let i = 0; i < n; i++) {
                const bodySize = r.u32();
                const bodyStart = r.pos;
                const decls = r.u32();
                let extra = 0;
                for (let j = 0; j < decls; j++) { extra += r.u32(); r.u8(); }
                mod.bodies.push(input.slice(r.pos, bodyStart + bodySize));
                mod.extraLocals.push(extra);
                r.pos = bodyStart + bodySize;
            }
        } else if (id === 11) { // Data
            const n = r.u32();
            for (let i = 0; i < n; i++) {
                const flags = r.u32();
                if (flags === 0 || flags === 2) {
                    if (flags === 2) r.u32(); // memidx
                    const off = readOffsetExpr();
                    const len = r.u32();
                    for (let j = 0; j < len; j++) {
                        const b = r.u8();
                        if (off + j >= 0 && off + j < mod.memory.length) mod.memory[off + j] = b;
                    }
                } else if (flags === 1) {
                    r.skip(r.u32());
                } else {
                    throw new Error("wasm data标志不支持" + flags);
                }
            }
        }
        r.pos = start + size;
    }
    return mod;
}
function wasmFuncType(mod, funcIdx) {
    const ti = mod.funcTypeIdx[funcIdx];
    return ti == null ? null : (mod.types[ti] || null);
}
function wasmBlockArity(mod, blockType) {
    if (blockType === -64) return 0; // 0x40 空块
    if (blockType < 0) {
        if ((blockType & 0x7f) !== 0x7f) throw new Error("wasm块返回类型非i32");
        return 1;
    }
    const t = mod.types[blockType];
    if (!t) throw new Error("wasm blocktype非法");
    if (t.params.length !== 0) throw new Error("wasm带参块不支持");
    if (t.results.length > 1) throw new Error("wasm多返回值块不支持");
    if (t.results.length === 1 && t.results[0] !== 0x7f) throw new Error("wasm块返回类型非i32");
    return t.results.length;
}
function decodeWasmFunc(mod, bodyIdx) {
    if (mod.decoded[bodyIdx]) return mod.decoded[bodyIdx];
    const body = mod.bodies[bodyIdx];
    const r = wasmReader(body, 0);
    const ops = [], imms = [], arities = [], brTables = {};
    while (!r.eof()) {
        const op = r.u8();
        let imm = 0, arity = 0;
        if (op === 0x41) imm = r.s32();
        else if (op === 0x3f || op === 0x40) { r.u8(); imm = 0; }
        else if (op === 0x20 || op === 0x21 || op === 0x22 || op === 0x23 || op === 0x24 || op === 0x10 || op === 0x0c || op === 0x0d) imm = r.u32();
        else if (op === 0x11) { imm = r.u32(); if (r.u32() !== 0) throw new Error("wasm间接表索引不支持"); }
        else if (op === 0x0e) { const cnt = r.u32(); const tg = []; for (let ti = 0; ti < cnt; ti++) tg.push(r.u32()); tg.push(r.u32()); brTables[ops.length] = tg; imm = 0; }
        else if (op === 0x02 || op === 0x03 || op === 0x04) { imm = r.s32(); arity = wasmBlockArity(mod, imm); }
        else if ((op >= 0x28 && op <= 0x3e)) { r.u32(); imm = r.u32(); }
        else if (op === 0x42) imm = readI64Leb(r);
        else if (op === 0x00 || op === 0x01 || op === 0x05 || op === 0x0b || op === 0x0f ||
                 op === 0x1a || op === 0x1b || (op >= 0x45 && op <= 0x4f) ||
                 (op >= 0x45 && op <= 0xbf) || (op >= 0xc0 && op <= 0xc4)) imm = 0;
        else throw new Error("wasm指令不支持0x" + op.toString(16));
        ops.push(op); imms.push(imm); arities.push(arity);
    }
    const matchEnd = [], matchElse = [];
    for (let i = 0; i < ops.length; i++) { matchEnd.push(-1); matchElse.push(-1); }
    const open = [];
    for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (op === 0x02 || op === 0x03 || op === 0x04) open.push(i);
        else if (op === 0x05) { if (open.length) matchElse[open[open.length - 1]] = i; }
        else if (op === 0x0b) { if (open.length) matchEnd[open.pop()] = i; }
    }
    const decoded = {ops: ops, imms: imms, arities: arities, matchEnd: matchEnd, matchElse: matchElse, brTables: brTables};
    mod.decoded[bodyIdx] = decoded;
    return decoded;
}

function clz32(x) {
    x = x >>> 0;
    if (x === 0) return 32;
    let n = 0;
    if (x <= 0x0000ffff) { n += 16; x <<= 16; }
    if (x <= 0x00ffffff) { n += 8; x <<= 8; }
    if (x <= 0x0fffffff) { n += 4; x <<= 4; }
    if (x <= 0x3fffffff) { n += 2; x <<= 2; }
    if (x <= 0x7fffffff) { n += 1; }
    return n;
}
function truncNum(x) { return x < 0 ? Math.ceil(x) : Math.floor(x); }

/* ---- wasm i32 迷你解释器（导入 env.auth(cp,cl,vp,vl) 与 env.step(i,state)->i32） ---- */
function wasmInvoke(mod, funcIdx, args, hostCb, stepCb, depth, state, importFns) {
    if (depth > 512) throw new Error("wasm trap: call stack exhausted");
    const bodyIdx = funcIdx - mod.numImported;
    if (bodyIdx < 0 || bodyIdx >= mod.bodies.length) throw new Error("wasm函数索引越界");
    const type = wasmFuncType(mod, funcIdx);
    const resultArity = type ? type.results.length : 0;
    const locals = [];
    for (let i = 0; i < args.length; i++) locals.push((args[i]&&typeof args[i]==="object")?args[i]:(args[i]|0));
    for (let i = 0; i < mod.extraLocals[bodyIdx]; i++) locals.push(0);
    const dec = decodeWasmFunc(mod, bodyIdx);
    const ops = dec.ops, imms = dec.imms, arities = dec.arities;
    const mem = mod.memory;
    const stack = [];
    const frames = [{kind: 3, start: -1, elseIdx: -1, end: ops.length, arity: resultArity, height: 0}];

    function normalize(height, arity) {
        if (stack.length === height + arity) return;
        const vals = stack.splice(stack.length - arity, arity);
        stack.length = height;
        for (let i = 0; i < vals.length; i++) stack.push(vals[i]);
    }
    function doBranch(depthN) {
        const targetIdx = frames.length - 1 - depthN;
        if (targetIdx < 0) throw new Error("wasm trap: 非法分支深度");
        const target = frames[targetIdx];
        const vals = stack.splice(stack.length - target.arity, target.arity);
        stack.length = target.height;
        for (let i = 0; i < vals.length; i++) stack.push(vals[i]);
        if (target.kind === 3) return ops.length;
        if (target.kind === 1) { frames.length = targetIdx + 1; return target.start + 1; }
        frames.length = targetIdx;
        return target.end + 1;
    }
    function callFunction(callee, expectedTypeIdx) {
        const calleeType = wasmFuncType(mod, callee);
        if (!calleeType) throw new Error("wasm缺少函数签名");
        if (expectedTypeIdx >= 0) {
            const exp = mod.types[expectedTypeIdx];
            if (!exp || exp.params.length !== calleeType.params.length ||
                exp.results.length !== calleeType.results.length) {
                throw new Error("wasm trap: indirect call type mismatch");
            }
            for (let i = 0; i < exp.params.length; i++) {
                if (exp.params[i] !== calleeType.params[i]) throw new Error("wasm trap: indirect call type mismatch");
            }
            for (let i = 0; i < exp.results.length; i++) {
                if (exp.results[i] !== calleeType.results[i]) throw new Error("wasm trap: indirect call type mismatch");
            }
        }
        if (callee < mod.numImported) {
            if (importFns && importFns[callee]) {
                const iargv = [];
                for (let i = calleeType.params.length - 1; i >= 0; i--) iargv[i] = stack.pop();
                const iret = importFns[callee].apply(null, iargv);
                if (calleeType.results.length === 1) stack.push(iret | 0);
                return;
            }
            if (calleeType.params.length === 4 && calleeType.results.length === 0) {
                const vl = stack.pop(), vp = stack.pop(), cl = stack.pop(), cp = stack.pop();
                hostCb(cp, cl, vp, vl);
                return;
            }
            if (calleeType.params.length === 2 && calleeType.results.length === 1) {
                if (!stepCb) throw new Error("wasm需要env.step回调");
                const st = stack.pop(), idx = stack.pop();
                stack.push(stepCb(idx, st) | 0);
                return;
            }
            throw new Error("wasm导入函数不支持");
        }
        const argv = [];
        for (let i = calleeType.params.length - 1; i >= 0; i--) argv[i] = stack.pop();
        const rets = wasmInvoke(mod, callee, argv, hostCb, stepCb, depth + 1, state, importFns);
        for (let i = 0; i < rets.length; i++) stack.push(rets[i]);
    }
    function toI32(x) { return (x&&typeof x==="object") ? x.lo|0 : x | 0; }
    function toI64(x) { return toI64v(x); }
    function effAddr(base, offset) { return (toI32(base) >>> 0) + (offset >>> 0); }
    function checkRange(addr, len) {
        if (addr < 0 || addr + len > mem.length) throw new Error("wasm trap: out of bounds memory access");
    }

    let pc = 0;
    while (pc < ops.length) {
        const op = ops[pc];
        const imm = imms[pc];
        state.steps++;
        if (state.steps > 50000000) throw new Error("wasm trap: 执行步数超上限");
        let jumped = false;
        if (op === 0x00) throw new Error("wasm trap: unreachable");
        else if (op === 0x01) { /* nop */ }
        else if (op === 0x02) frames.push({kind: 0, start: pc, elseIdx: -1, end: dec.matchEnd[pc], arity: arities[pc], height: stack.length});
        else if (op === 0x03) frames.push({kind: 1, start: pc, elseIdx: -1, end: dec.matchEnd[pc], arity: 0, height: stack.length});
        else if (op === 0x04) {
            const cond = toI32(stack.pop());
            const height = stack.length;
            if (cond !== 0) {
                frames.push({kind: 2, start: pc, elseIdx: dec.matchElse[pc], end: dec.matchEnd[pc], arity: arities[pc], height: height});
            } else if (dec.matchElse[pc] >= 0) {
                frames.push({kind: 2, start: pc, elseIdx: dec.matchElse[pc], end: dec.matchEnd[pc], arity: arities[pc], height: height});
                pc = dec.matchElse[pc];
            } else {
                pc = dec.matchEnd[pc];
            }
        }
        else if (op === 0x05) {
            const frame = frames.pop();
            normalize(frame.height, frame.arity);
            pc = frame.end;
        }
        else if (op === 0x0b) {
            if (frames.length === 1) break;
            const frame = frames.pop();
            normalize(frame.height, frame.arity);
        }
        else if (op === 0x0c) { pc = doBranch(imm); jumped = true; }
        else if (op === 0x0d) { if (toI32(stack.pop()) !== 0) { pc = doBranch(imm); jumped = true; } }
        else if (op === 0x0e) { const tg = dec.brTables[pc] || [0]; const bi = toI32(stack.pop()) >>> 0; pc = doBranch(bi < tg.length - 1 ? tg[bi] : tg[tg.length - 1]); jumped = true; }
        else if (op === 0x0f) { pc = ops.length; jumped = true; }
        else if (op === 0x10) callFunction(imm, -1);
        else if (op === 0x11) {
            const idx = toI32(stack.pop());
            const callee = (idx >= 0 && idx < mod.table.length) ? mod.table[idx] : -1;
            if (callee < 0) throw new Error("wasm trap: undefined element");
            callFunction(callee, imm);
        }
        else if (op === 0x1a) stack.pop();
        else if (op === 0x1b) { const c = toI32(stack.pop()), b = stack.pop(), a = stack.pop(); stack.push(c !== 0 ? a : b); }
        else if (op === 0x20) stack.push(locals[imm]);
        else if (op === 0x21) locals[imm] = stack.pop();
        else if (op === 0x22) { const v = stack.pop(); locals[imm] = v; stack.push(v); }
        else if (op === 0x23) stack.push(mod.globals[imm]);
        else if (op === 0x24) mod.globals[imm] = stack.pop();
        else if (op === 0x28) { const a = effAddr(stack.pop(), imm); checkRange(a, 4);
            stack.push((mem[a] | (mem[a + 1] << 8) | (mem[a + 2] << 16) | (mem[a + 3] << 24)) | 0); }
        else if (op === 0x2c) { const a = effAddr(stack.pop(), imm); checkRange(a, 1);
            stack.push((mem[a] << 24) >> 24); }
        else if (op === 0x2d) { const a = effAddr(stack.pop(), imm); checkRange(a, 1);
            stack.push(mem[a]); }
        else if (op === 0x2e) { const a = effAddr(stack.pop(), imm); checkRange(a, 2);
            stack.push(((mem[a] | (mem[a + 1] << 8)) << 16) >> 16); }
        else if (op === 0x2f) { const a = effAddr(stack.pop(), imm); checkRange(a, 2);
            stack.push(mem[a] | (mem[a + 1] << 8)); }
        else if (op === 0x36) { const v = toI32(stack.pop()), a = effAddr(stack.pop(), imm); checkRange(a, 4);
            mem[a] = v & 0xff; mem[a + 1] = (v >> 8) & 0xff; mem[a + 2] = (v >> 16) & 0xff; mem[a + 3] = (v >> 24) & 0xff; }
        else if (op === 0x3a) { const v = toI32(stack.pop()), a = effAddr(stack.pop(), imm); checkRange(a, 1);
            mem[a] = v & 0xff; }
        else if (op === 0x3b) { const v = toI32(stack.pop()), a = effAddr(stack.pop(), imm); checkRange(a, 2);
            mem[a] = v & 0xff; mem[a + 1] = (v >> 8) & 0xff; }
        else if (op === 0x3f) stack.push((mem.length / 65536) | 0);
        else if (op === 0x40) { const delta = toI32(stack.pop()) >>> 0; const oldPages = (mem.length / 65536) | 0;
            if (delta > 0 && mem.length + delta * 65536 <= 268435456) { for (let gi = 0; gi < delta * 65536; gi++) mem.push(0); stack.push(oldPages); }
            else stack.push(delta === 0 ? oldPages : -1); }
        else if (op === 0x41) stack.push(imm | 0);
        else if (op >= 0x45 && op <= 0x4f) {
            if (op === 0x45) stack.push(toI32(stack.pop()) === 0 ? 1 : 0);
            else {
                const y = toI32(stack.pop()), x = toI32(stack.pop());
                let res = 0;
                if (op === 0x46) res = x === y;
                else if (op === 0x47) res = x !== y;
                else if (op === 0x48) res = x < y;
                else if (op === 0x49) res = (x >>> 0) < (y >>> 0);
                else if (op === 0x4a) res = x > y;
                else if (op === 0x4b) res = (x >>> 0) > (y >>> 0);
                else if (op === 0x4c) res = x <= y;
                else if (op === 0x4d) res = (x >>> 0) <= (y >>> 0);
                else if (op === 0x4e) res = x >= y;
                else if (op === 0x4f) res = (x >>> 0) >= (y >>> 0);
                stack.push(res ? 1 : 0);
            }
        }
        else if (op === 0x67) stack.push(clz32(toI32(stack.pop())));
        else if (op === 0x68) { const x = toI32(stack.pop()); stack.push(x === 0 ? 32 : 31 - clz32(x & -x)); }
        else if (op === 0x69) { let x = toI32(stack.pop()) >>> 0, c = 0; while (x) { c += x & 1; x >>>= 1; } stack.push(c); }
        else if (op >= 0x6a && op <= 0x78) {
            const y = toI32(stack.pop()), x = toI32(stack.pop());
            let res = 0;
            if (op === 0x6a) res = (x + y) | 0;
            else if (op === 0x6b) res = (x - y) | 0;
            else if (op === 0x6c) res = imul32(x, y);
            else if (op === 0x6d) {
                if (y === 0) throw new Error("wasm trap: integer divide by zero");
                if (x === -2147483648 && y === -1) throw new Error("wasm trap: integer overflow");
                res = truncNum(x / y) | 0;
            }
            else if (op === 0x6e) {
                if (y === 0) throw new Error("wasm trap: integer divide by zero");
                res = Math.floor((x >>> 0) / (y >>> 0)) | 0;
            }
            else if (op === 0x6f) {
                if (y === 0) throw new Error("wasm trap: integer divide by zero");
                res = (x % y) | 0;
            }
            else if (op === 0x70) {
                if (y === 0) throw new Error("wasm trap: integer divide by zero");
                res = ((x >>> 0) % (y >>> 0)) | 0;
            }
            else if (op === 0x71) res = x & y;
            else if (op === 0x72) res = x | y;
            else if (op === 0x73) res = x ^ y;
            else if (op === 0x74) res = x << (y & 31);
            else if (op === 0x75) res = x >> (y & 31);
            else if (op === 0x76) res = (x >>> (y & 31)) | 0;
            else if (op === 0x77) { const n = y & 31; res = n === 0 ? x : ((x << n) | (x >>> (32 - n))); }
            else if (op === 0x78) { const n = y & 31; res = n === 0 ? x : ((x >>> n) | (x << (32 - n))); }
            stack.push(res | 0);
        }
        else if (op === 0x42) stack.push(imm);
        else if (op >= 0x50 && op <= 0x5a) {
            if (op === 0x50) { const x = toI64(stack.pop()); stack.push((x.lo===0&&x.hi===0) ? 1 : 0); }
            else { const y = toI64(stack.pop()), x = toI64(stack.pop()); let res = 0;
                const eq = x.lo===y.lo && x.hi===y.hi;
                const ltS = x.hi!==y.hi ? x.hi<y.hi : (x.lo>>>0)<(y.lo>>>0);
                const ltU = i64CmpU(x,y)<0;
                if (op === 0x51) res = eq; else if (op === 0x52) res = !eq;
                else if (op === 0x53) res = ltS; else if (op === 0x54) res = ltU;
                else if (op === 0x55) res = !ltS && !eq; else if (op === 0x56) res = !ltU && !eq;
                else if (op === 0x57) res = ltS || eq; else if (op === 0x58) res = ltU || eq;
                else if (op === 0x59) res = !ltS; else if (op === 0x5a) res = !ltU;
                stack.push(res ? 1 : 0); }
        }
        else if (op >= 0x79 && op <= 0x8a) {
            if (op <= 0x7b) { const x = toI64(stack.pop());
                if (op === 0x79) stack.push(i64FromI32(x.hi!==0?clz32(x.hi):32+clz32(x.lo)));
                else if (op === 0x7a) { let c=0; if(x.lo===0){c=32;let v=x.hi>>>0;while(v&&!(v&1)){c++;v>>>=1;} if(x.hi===0)c=64;} else {let v=x.lo>>>0;while(!(v&1)){c++;v>>>=1;}} stack.push(i64FromI32(c)); }
                else { let c=0;let v=x.lo>>>0;while(v){c+=v&1;v>>>=1;} v=x.hi>>>0;while(v){c+=v&1;v>>>=1;} stack.push(i64FromI32(c)); } }
            else { const y = toI64(stack.pop()), x = toI64(stack.pop()); let res;
                if (op === 0x7c) res = i64Add(x,y); else if (op === 0x7d) res = i64Sub(x,y);
                else if (op === 0x7e) res = i64Mul(x,y);
                else if (op === 0x7f || op === 0x81) { if (y.lo===0&&y.hi===0) throw new Error("wasm trap: integer divide by zero");
                    const sx=x.hi<0, sy=y.hi<0; const dm=i64DivModU(sx?i64Neg(x):x, sy?i64Neg(y):y);
                    res = op===0x7f ? ((sx!==sy)?i64Neg(dm.q):dm.q) : (sx?i64Neg(dm.r):dm.r); }
                else if (op === 0x80 || op === 0x82) { if (y.lo===0&&y.hi===0) throw new Error("wasm trap: integer divide by zero");
                    const dm=i64DivModU(x,y); res = op===0x80?dm.q:dm.r; }
                else if (op === 0x83) res = I64(x.lo&y.lo,x.hi&y.hi);
                else if (op === 0x84) res = I64(x.lo|y.lo,x.hi|y.hi);
                else if (op === 0x85) res = I64(x.lo^y.lo,x.hi^y.hi);
                else if (op === 0x86) res = i64Shl(x,y.lo&63);
                else if (op === 0x87) res = i64ShrS(x,y.lo&63);
                else if (op === 0x88) res = i64ShrU(x,y.lo&63);
                else if (op === 0x89) res = i64Rotl(x,y.lo&63);
                else res = i64Rotr(x,y.lo&63);
                stack.push(res); }
        }
        else if (op === 0x29 || (op >= 0x30 && op <= 0x35)) { const a = effAddr(stack.pop(), imm);
            const n = op === 0x29 ? 8 : (op <= 0x31 ? 1 : (op <= 0x33 ? 2 : 4)); checkRange(a, n);
            let lo=0,hi=0; for (let bi=0;bi<n;bi++){ if(bi<4) lo=(lo|(mem[a+bi]<<(bi*8)))|0; else hi=(hi|(mem[a+bi]<<((bi-4)*8)))|0; }
            if (op===0x30) stack.push(i64FromI32((lo<<24)>>24));
            else if (op===0x32) stack.push(i64FromI32((lo<<16)>>16));
            else if (op===0x34) stack.push(i64FromI32(lo));
            else stack.push(I64(lo,hi)); }
        else if (op === 0x37 || (op >= 0x3c && op <= 0x3e)) { const v = toI64(stack.pop()), a = effAddr(stack.pop(), imm);
            const n = op === 0x37 ? 8 : (op === 0x3c ? 1 : (op === 0x3d ? 2 : 4)); checkRange(a, n);
            for (let bi = 0; bi < n; bi++) mem[a + bi] = bi<4 ? ((v.lo>>>(bi*8))&0xff) : ((v.hi>>>((bi-4)*8))&0xff); }
        else if (op === 0xa7) stack.push(toI32(stack.pop()));
        else if (op === 0xac) stack.push(i64FromI32(toI32(stack.pop())));
        else if (op === 0xad) stack.push(i64FromU32(toI32(stack.pop())));
        else if (op === 0xc2) { const x=toI64(stack.pop()); stack.push(i64FromI32((x.lo<<24)>>24)); }
        else if (op === 0xc3) { const x=toI64(stack.pop()); stack.push(i64FromI32((x.lo<<16)>>16)); }
        else if (op === 0xc4) { const x=toI64(stack.pop()); stack.push(i64FromI32(x.lo)); }
        else if (op === 0xc0) { const x = toI32(stack.pop()); stack.push((x << 24) >> 24); }
        else if (op === 0xc1) { const x = toI32(stack.pop()); stack.push((x << 16) >> 16); }
        else throw new Error("wasm指令不支持0x" + op.toString(16));
        if (!jumped) pc++;
    }
    normalize(frames[0].height, frames[0].arity);
    const out = [];
    for (let i = 0; i < resultArity; i++) out.push((stack[i]&&typeof stack[i]==='object')?stack[i]:(stack[i]|0));
    return out;
}

/* ---- 完整性 JS 指纹提取（v4 字符串 DJB2 / v5 数组 FNV-1a + env.step） ---- */
function firstWidthNoMin(css) {
    const re = /width\s*:\s*(\d+)px/g;
    let m;
    while ((m = re.exec(css))) {
        if (css.slice(Math.max(0, m.index - 4), m.index) === "min-") continue;
        return parseInt(m[1], 10);
    }
    return -1;
}
function extractCssWidthFromJs(js, highRe) {
    const m = /\.textContent\s*=\s*'([^']*!important[^']*)'/.exec(js);
    if (!m) throw new Error("指纹cssWidth未找到");
    const css = m[1];
    const hi = highRe.exec(css);
    if (hi) return parseInt(hi[1], 10);
    const w = firstWidthNoMin(css);
    if (w < 0) throw new Error("指纹cssWidth未解析");
    return w;
}
function extractFingerprintV4(js) {
    const gridM = /\.style\.cssText\s*=\s*'([^']*grid-template-columns[^']*)'/.exec(js);
    if (!gridM) throw new Error("指纹grid未找到");
    const cols = /grid-template-columns:\s*(\d+)px\s+1fr\s+(\d+)px/.exec(gridM[1]);
    if (!cols) throw new Error("指纹grid列宽未解析");
    const total = firstWidthNoMin(gridM[1]);
    if (total < 0) throw new Error("指纹grid总宽未解析");
    const gridWidth = total - parseInt(cols[1], 10) - parseInt(cols[2], 10);
    const cssWidth = extractCssWidthFromJs(js, /#[\w-]+\s+\.[\w-]+\s*\{\s*width\s*:\s*(\d+)px\s*!important/);
    const magics = [];
    const magicRe = /\?\s*(\d{4,})\s*:\s*0/g;
    let mm;
    while ((mm = magicRe.exec(js))) magics.push(parseInt(mm[1], 10));
    return {gridWidth: gridWidth, cssWidth: cssWidth, extraMagics: magics.slice(2)};
}
function djb2EnvHash(gridWidth, cssWidth, extraMagics) {
    const parts = [String(gridWidth), "83927", "61934", String(cssWidth)];
    for (let i = 0; i < extraMagics.length; i++) parts.push(String(extraMagics[i]));
    const s = parts.join("|");
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = (((h << 5) + h) + s.charCodeAt(i)) | 0;
    return h;
}
function extractFingerprintV5(js) {
    const gridM = /\.style\.cssText\s*=\s*'([^']*display:grid[^']*)'/.exec(js);
    if (!gridM) throw new Error("指纹v5 grid未找到");
    const total = firstWidthNoMin(gridM[1]);
    if (total < 0) throw new Error("指纹v5 grid总宽未解析");
    const cols = /\.style\.gridTemplateColumns\s*=\s*'(\d+)px\s+1fr\s+(\d+)px'/.exec(js);
    if (!cols) throw new Error("指纹v5列宽未解析");
    const gridWidth = total - parseInt(cols[1], 10) - parseInt(cols[2], 10);
    const cssWidth = extractCssWidthFromJs(js, /#[\w-]+\s*(?:>|\s)\s*\.[\w-]+\s*\{[^}]*?width\s*:\s*(\d+)px\s*!important/);
    const magics = [];
    const magicRe = /\(\s*(\d+)\s*\*\s*(\d+)\s*\*el\s*\+\s*(\d+)\s*\)/g;
    let mm;
    while ((mm = magicRe.exec(js))) {
        magics.push(parseInt(mm[1], 10) * parseInt(mm[2], 10) + parseInt(mm[3], 10));
    }
    if (magics.length < 3) throw new Error("指纹v5魔数未提取");
    return [gridWidth, magics[0], magics[1], cssWidth].concat(magics.slice(2));
}
function fingerprintV5Seed(values) {
    let h = 0x811c9dc5 | 0;
    for (let i = 0; i < values.length; i++) {
        h = imul32(h ^ values[i], 16777619);
        h = (h << 13) | (h >>> 19);
    }
    return h | 0;
}
function fingerprintV5Step(values, index, state) {
    const magic = values[((index % values.length) + values.length) % values.length];
    const mixed = imul32(state, 16777619) ^ magic ^ imul32(index, 1013904223);
    return ((mixed << 7) | (mixed >>> 25)) | 0;
}
function extractAtobWasmB64(js) {
    const head = /atob\s*\(/.exec(js);
    if (!head) return "";
    let rest = js.slice(head.index + head[0].length);
    let out = "";
    while (true) {
        const seg = /^\s*['"]([^'"]*)['"]\s*(\+|\))/.exec(rest);
        if (!seg) break;
        out += seg[1];
        rest = rest.slice(seg[0].length);
        if (seg[2] === ")") break;
    }
    return out;
}

function isWasmBytes(b){return b&&b.length>8&&b[0]===0&&b[1]===0x61&&b[2]===0x73&&b[3]===0x6d;}
function tryB64Wasm(str){try{const b=b64ToBytes(str);return isWasmBytes(b)?b:null;}catch(e){return null;}}

/* v7: variable resolver + rolling byte transform solver (diag pattern:
   Jy.atob(M2+uIZ+Ut3Q+Vx) then loop E8N=(211+idx*13)&255; E8N=(E8N+29)&255) */
function splitTopPlus(expr){const parts=[];let cur="",q=null,depth=0;
 for(let i=0;i<expr.length;i++){const c=expr[i];
  if(q){cur+=c;if(c==="\\"){cur+=expr[++i]||"";}else if(c===q)q=null;continue;}
  if(c==="'"||c==='"'){q=c;cur+=c;continue;}
  if(c==="("||c==="[")depth++; if(c===")"||c==="]")depth--;
  if(c==="+"&&depth===0){parts.push(cur);cur="";continue;} cur+=c;}
 if(cur.trim())parts.push(cur);return parts;}
function buildVarMap(js){
 const vars={},arrs={},nums={};
 let m;const numRe=/(?:var|let|const|,|;)\s*([A-Za-z_$][\w$]*)\s*=\s*(\d+)\s*(?=[,;\)])/g;
 while((m=numRe.exec(js)))nums[m[1]]=parseInt(m[2],10);
 const arrRe=/(?:var|let|const|,|;)\s*([A-Za-z_$][\w$]*)\s*=\s*\[((?:\s*(['"])((?:\\.|(?!\3)[^\\])*)\3\s*,?)+)\]/g;
 while((m=arrRe.exec(js)))arrs[m[1]]=stringLiterals(m[2]);
 for(let pass=0;pass<6;pass++){
  const asRe=/(?:var|let|const|,|;)\s*([A-Za-z_$][\w$]*)\s*=\s*([^;,]+)/g;
  while((m=asRe.exec(js))){
   const name=m[1],rhs=m[2].trim();
   if(vars[name]&&vars[name].length>20)continue;
   const v=resolveExpr(rhs,vars,arrs,nums,0);
   if(v!=null&&v!=="")vars[name]=v;
  }
 }
 return {vars:vars,arrs:arrs,nums:nums};
}
function resolveExpr(expr,vars,arrs,nums,depth){
 if(depth>8)return null;expr=String(expr||"").trim();
 const parts=splitTopPlus(expr);
 if(parts.length>1){let out="";for(let i=0;i<parts.length;i++){const v=resolveExpr(parts[i],vars,arrs,nums,depth+1);if(v==null)return null;out+=v;}return out;}
 let m=/^(['"])((?:\\.|(?!\1)[^\\])*)\1$/.exec(expr);
 if(m)return unescapeLit(m[2]);
 m=/^([A-Za-z_$][\w$]*)\s*\[\s*(\d+|[A-Za-z_$][\w$]*)\s*\]$/.exec(expr);
 if(m&&arrs[m[1]]){const idx=/^\d+$/.test(m[2])?parseInt(m[2],10):nums[m[2]];return idx!=null?arrs[m[1]][idx]:null;}
 m=/^([A-Za-z_$][\w$]*)\.join\s*\(\s*(['"])(.*?)\2\s*\)$/.exec(expr);
 if(m&&arrs[m[1]])return arrs[m[1]].join(m[3]);
 if(/^[A-Za-z_$][\w$]*$/.test(expr))return vars[expr]!=null?vars[expr]:null;
 m=/^(?:[A-Za-z_$][\w$]*\.)?atob\s*\(([\s\S]*)\)$/.exec(expr);
 if(m){const inner=resolveExpr(m[1],vars,arrs,nums,depth+1);if(inner==null)return null;
   try{const b=b64ToBytes(inner.replace(/\s+/g,""));let out="";for(let i=0;i<b.length;i++)out+=String.fromCharCode(b[i]);return out;}catch(e){return null;}}
 return null;
}
function atobCallExprs(js){
 const out=[];const re=/(?:[A-Za-z_$][\w$]*\s*\.\s*)?atob\s*\(/g;let m;
 while((m=re.exec(js))){
  let i=re.lastIndex,depth=1,q=null,start=i;
  for(;i<js.length&&depth>0;i++){const c=js[i];
   if(q){if(c==="\\")i++;else if(c===q)q=null;continue;}
   if(c==="'"||c==='"')q=c;else if(c==="(")depth++;else if(c===")")depth--;}
  out.push(js.slice(start,i-1));
 }
 return out;
}
function bytesHex(b,n){let o="";for(let i=0;i<Math.min(n,b.length);i++){const h=(b[i]&0xff).toString(16);o+=(h.length<2?"0":"")+h;}return o;}
function tryTransformWasm(bytes){
 if(!bytes||bytes.length<100)return null;
 const B=[];for(let i=0;i<bytes.length;i++)B.push(bytes[i]&0xff);
 if(isWasmBytes(B))return B;
 const magic=[0,0x61,0x73,0x6d];
 function check(out){if(!out||!isWasmBytes(out)||out[4]!==1||out[5]!==0||out[6]!==0||out[7]!==0)return null;
  let pos=8,secs=0;while(pos<out.length){const id=out[pos++];if(id>13)return null;let size=0,shift=0,byte;
   do{if(pos>=out.length)return null;byte=out[pos++];size|=(byte&0x7f)<<shift;shift+=7;if(shift>35)return null;}while(byte&0x80);
   if(pos+size>out.length)return null;pos+=size;secs++;}
  return secs>=1&&pos===out.length?out:null;}
 function mapAll(fn){const out=[];for(let i=0;i<B.length;i++)out.push(fn(B[i],i)&0xff);return check(out);}
 let r;
 const rev=B.slice().reverse(); if(isWasmBytes(rev))return rev;
 r=mapAll(function(b){return ((b&0x0f)<<4)|((b>>4)&0x0f);});if(r)return r;
 r=mapAll(function(b){return ~b;});if(r)return r;
 for(let sft=1;sft<8;sft++){r=mapAll(function(b){return ((b<<sft)|(b>>(8-sft)))&0xff;});if(r)return r;
  r=mapAll(function(b){return ((b>>sft)|(b<<(8-sft)))&0xff;});if(r)return r;}
 r=mapAll(function(b){let x=0;for(let i=0;i<8;i++)x=(x<<1)|((b>>i)&1);return x;});if(r)return r;
 for(let op=0;op<3;op++){
  const seed=op===0?(B[0]^magic[0]):op===1?((B[0]-magic[0])&0xff):((magic[0]-B[0])&0xff);
  r=mapAll(function(b,i){const k=(seed^(i&0xff))&0xff;return op===0?(b^k):op===1?(b-k):(b+k);});if(r)return r;
  r=mapAll(function(b,i){const k=(seed+i)&0xff;return op===0?(b^k):op===1?(b-k):(b+k);});if(r)return r;
 }
 for(let mode=0;mode<2;mode++)for(let op=0;op<3;op++){
  const seed=op===0?(B[0]^magic[0]):op===1?((B[0]-magic[0])&0xff):((magic[0]-B[0])&0xff);
  const out=[];let prev=seed;
  for(let i=0;i<B.length;i++){const o=(op===0?(B[i]^prev):op===1?(B[i]-prev):(B[i]+prev))&0xff;out.push(o);prev=mode===0?B[i]:o;}
  r=check(out);if(r)return r;
 }
 for(let op=0;op<3;op++){
  const ks=[];for(let i=0;i<4;i++)ks.push(op===0?(B[i]^magic[i]):op===1?((B[i]-magic[i])&0xff):((magic[i]-B[i])&0xff));
  const step=(ks[1]-ks[0])&0xff;
  if(((ks[0]+2*step)&0xff)!==ks[2]||((ks[0]+3*step)&0xff)!==ks[3])continue;
  r=mapAll(function(b,i){const k=(ks[0]+i*step)&0xff;return op===0?(b^k):op===1?(b-k):(b+k);});if(r)return r;
 }
 for(let op=0;op<3;op++){
  const k0=op===0?(B[0]^magic[0]):op===1?((B[0]-magic[0])&0xff):((magic[0]-B[0])&0xff);
  const need=[];for(let i=0;i<4;i++)need.push(op===0?(B[i]^magic[i]):op===1?((B[i]-magic[i])&0xff):((magic[i]-B[i])&0xff));
  for(let a=0;a<256;a++)for(let c=0;c<256;c++){
   if(((a*k0+c)&0xff)!==need[1])continue;
   if(((a*need[1]+c)&0xff)!==need[2]||((a*need[2]+c)&0xff)!==need[3])continue;
   let k=k0;const out=[];for(let i=0;i<B.length;i++){out.push((op===0?(B[i]^k):op===1?(B[i]-k):(B[i]+k))&0xff);k=(a*k+c)&0xff;}
   r=check(out);if(r)return r;
  }
 }
 for(let k=0;k<256;k++){
  r=mapAll(function(b){return b^k;});if(r)return r;
  r=mapAll(function(b){return b-k;});if(r)return r;
  r=mapAll(function(b){return b+k;});if(r)return r;
 }
 const rr=tryTransformWasmShallow(rev);if(rr)return rr;
 return null;
}
function tryTransformWasmShallow(B){
 const magic=[0,0x61,0x73,0x6d];
 for(let op=0;op<3;op++){
  const ks=[];for(let i=0;i<4;i++)ks.push(op===0?(B[i]^magic[i]):op===1?((B[i]-magic[i])&0xff):((magic[i]-B[i])&0xff));
  const step=(ks[1]-ks[0])&0xff;
  if(((ks[0]+2*step)&0xff)!==ks[2]||((ks[0]+3*step)&0xff)!==ks[3])continue;
  const out=[];for(let i=0;i<B.length;i++){const k=(ks[0]+i*step)&0xff;out.push((op===0?(B[i]^k):op===1?(B[i]-k):(B[i]+k))&0xff);}
  if(isWasmBytes(out)&&out[4]===1&&out[5]===0&&out[6]===0&&out[7]===0)return out;
 }
 for(let k=0;k<256;k++){const out=B.map(function(b){return (b^k)&0xff;});if(isWasmBytes(out))return out;}
 return null;
}
function tryResolvedWasm(str){
 if(!str||str.length<50)return null;
 const clean=String(str).replace(/\s+/g,"");
 const cands=[clean,clean.split("").reverse().join("")];
 for(let ci=0;ci<cands.length;ci++){
  const c=cands[ci];
  if(/^[A-Za-z0-9+/=_-]+$/.test(c)){
   try{const b=b64ToBytes(c.replace(/-/g,"+").replace(/_/g,"/"));const t=tryTransformWasm(b);if(t)return t;
    let inner="";for(let i=0;i<b.length;i++)inner+=String.fromCharCode(b[i]);
    inner=inner.replace(/\s+/g,"");
    if(inner.length>=100&&/^[A-Za-z0-9+/=]+$/.test(inner)){const b2=b64ToBytes(inner);const t2=tryTransformWasm(b2);if(t2)return t2;}
   }catch(e){}
  }
 }
 const raw=[];for(let i=0;i<str.length;i++)raw.push(str.charCodeAt(i)&0xff);
 return tryTransformWasm(raw);
}
function extractResolvedWasm(js){
 const map=buildVarMap(js);
 const exprs=atobCallExprs(js);
 for(let i=0;i<exprs.length;i++){
  const v=resolveExpr(exprs[i],map.vars,map.arrs,map.nums,0);
  if(v){const b=tryResolvedWasm(v);if(b)return b;
   const raw=[];for(let j=0;j<v.length;j++)raw.push(v.charCodeAt(j)&0xff);
   const t=tryTransformWasm(raw);if(t)return t;}
 }
 for(const k in map.vars){if(map.vars[k].length>=100){const b=tryResolvedWasm(map.vars[k]);if(b)return b;}}
 return null;
}
function atobDiagInfo(js){
 try{const map=buildVarMap(js);const exprs=atobCallExprs(js);let hexInfo="";
  const infos=exprs.map(function(e){const v=resolveExpr(e,map.vars,map.arrs,map.nums,0);
   if(v&&v.length>=100&&!hexInfo){
    const clean=String(v).replace(/\s+/g,"");
    if(/^[A-Za-z0-9+/=]+$/.test(clean)){try{const b=b64ToBytes(clean);hexInfo=" decodedLen="+b.length+" hex16="+bytesHex(b,16);}catch(err){}}
    if(!hexInfo){const raw=[];for(let i=0;i<v.length;i++)raw.push(v.charCodeAt(i)&0xff);hexInfo=" decodedLen="+raw.length+" hex16="+bytesHex(raw,16);}
   }
   return safeSnip(e,60)+"=>"+(v?v.length:"null");});
  return "atobExprs=["+infos.join(";")+"]"+hexInfo;
 }catch(e){return "atobExprs=err";}
}

function extractWasmBytes(js){
    js=String(js||"");
    let idx=0;
    while(true){const head=/atob\s*\(/.exec(js.slice(idx));if(!head)break;
        const sub=js.slice(idx+head.index);const b64=extractAtobWasmB64(sub);
        const b=b64&&tryB64Wasm(b64);if(b)return b;idx+=head.index+5;}
    let m=/data:application\/wasm;base64,([A-Za-z0-9+/=]+)/.exec(js);
    if(m){const b=tryB64Wasm(m[1]);if(b)return b;}
    const arrRe=/(?:Uint8Array\s*\(\s*)?\[\s*0\s*,\s*97\s*,\s*115\s*,\s*109\s*,([\d\s,]+)\]/g;
    while((m=arrRe.exec(js))){const nums=[0,97,115,109].concat(m[1].split(",").map(function(x){return parseInt(x,10)&0xff;}).filter(function(x){return !isNaN(x);}));
        if(isWasmBytes(nums))return nums;}
    const litRe=/(['"])((?:\\.|(?!\1)[^\\])*)\1(?:\s*\+\s*(['"])((?:\\.|(?!\3)[^\\])*)\3)*/g;
    while((m=litRe.exec(js))){
        let joined=m[0].replace(/['"]\s*\+\s*['"]/g,"").slice(1,-1);
        if(joined.length<100)continue;
        if(joined.indexOf("\\x")>=0||joined.indexOf("\\u")>=0){
            const bytes=[];let ok=true;
            for(let i=0;i<joined.length;i++){
                if(joined[i]==="\\"&&joined[i+1]==="x"){bytes.push(parseInt(joined.substr(i+2,2),16)&0xff);i+=3;}
                else if(joined[i]==="\\"&&joined[i+1]==="u"){bytes.push(parseInt(joined.substr(i+2,4),16)&0xff);i+=5;}
                else if(joined[i]==="\\"){bytes.push(joined.charCodeAt(i+1)&0xff);i++;}
                else bytes.push(joined.charCodeAt(i)&0xff);}
            if(isWasmBytes(bytes))return bytes;continue;}
        if(/^[A-Za-z0-9+/=\s]+$/.test(joined)){const b=tryB64Wasm(joined.replace(/\s+/g,""));if(b)return b;}
        const xb=tryXorWasm(unescapeLit(joined));if(xb)return xb;
    }
    const ab=extractStringArrayWasm(js);if(ab)return ab;
    const rb=extractResolvedWasm(js);if(rb)return rb;
    return null;
}

function unescapeLit(t){return String(t||"").replace(/\\x([0-9a-fA-F]{2})/g,function(a,h){return String.fromCharCode(parseInt(h,16));}).replace(/\\u([0-9a-fA-F]{4})/g,function(a,h){return String.fromCharCode(parseInt(h,16));}).replace(/\\(.)/g,"$1");}
function stringLiterals(js){const out=[];const re=/(['"])((?:\\.|(?!\1)[^\\])*)\1/g;let m;while((m=re.exec(js||"")))out.push(unescapeLit(m[2]));return out;}
function tryXorWasm(str){const raw=String(str||"");if(raw.length<100)return null;const k=raw.charCodeAt(0)&0xff;if(((raw.charCodeAt(1)&0xff)^k)!==0x61||((raw.charCodeAt(2)&0xff)^k)!==0x73||((raw.charCodeAt(3)&0xff)^k)!==0x6d)return null;const b=[];for(let i=0;i<raw.length;i++)b.push((raw.charCodeAt(i)&0xff)^k);return isWasmBytes(b)?b:null;}
function tryStrWasm(str){if(!str||str.length<50)return null;let b=tryB64Wasm(String(str).replace(/\s+/g,""));if(b)return b;b=tryXorWasm(str);if(b)return b;const rev=String(str).split("").reverse().join("");return tryB64Wasm(rev.replace(/\s+/g,""));}
function extractStringArrayWasm(js){
    const arrRe=/\[((?:\s*(['"])((?:\\.|(?!\2)[^\\])*)\2\s*,?)+)\]/g;let m;
    while((m=arrRe.exec(js||""))){
        const parts=stringLiterals(m[1]);if(parts.length<2)continue;
        const joined=parts.join("");let b=tryStrWasm(joined);if(b)return b;
        b=tryStrWasm(parts.slice().reverse().join(""));if(b)return b;
        for(let i=0;i<parts.length;i++){b=tryStrWasm(parts[i]);if(b)return b;}
    }
    const assignRe=/(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*(['"])((?:\\.|(?!\2)[^\\])*)\2/g;
    while((m=assignRe.exec(js||""))){const b=tryStrWasm(unescapeLit(m[3]));if(b)return b;}
    return null;
}
function integrityUrlLiterals(js){
    const out=[];const seen={};
    stringLiterals(js).forEach(function(t){
        const v=String(t||"").trim();
        if(!v||v.length>300)return;
        if(/^(https?:)?\/\//i.test(v)||v.charAt(0)==="/"||/\.wasm(\?|$)/i.test(v)||/(wasm|integrity|auth)/i.test(v)&&/[\/.]/.test(v)){
            if(!seen[v]){seen[v]=1;out.push(v);}
        }
    });
    return out;
}
function integrityDiagInfo(js){
    js=String(js||"");
    const parts=[];
    ["atob","fetch","WebAssembly","Uint8Array","fromCharCode"].forEach(function(kw){
        const i=js.indexOf(kw);
        if(i>=0)parts.push(kw+"@"+safeSnip(js.slice(Math.max(0,i-60),i+kw.length+60),140));
        else parts.push(kw+"@-");
    });
    return "urls=["+integrityUrlLiterals(js).join(",")+"] "+atobDiagInfo(js)+" ctx "+parts.join(" | ");
}
function wasmDiagInfo(html,js){
    const srcs=[];let m;const srcRe=/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;
    while((m=srcRe.exec(html||"")))srcs.push(m[1]);
    let longest="";const litRe=/(['"])((?:\\.|(?!\1)[^\\])*)\1/g;
    while((m=litRe.exec(js||"")))if(m[2].length>longest.length)longest=m[2];
    const kw=["WebAssembly","atob","integrity","device","params","Uint8Array","fetch","instantiate","fromCharCode","charCodeAt"].filter(function(k){return (js||"").indexOf(k)>=0;});
    return "scripts=["+srcs.join(",")+"] longestLit="+longest.length+":"+longest.slice(0,40)+" kw="+kw.join("/");
}

/* v9: ProxyPin 真实抓包实证新版完整性:DOM指纹(canvas像素/flex布局/Node常量/
   location)算 I1IC[5]+A9,wasm 宿主导入 w9.w9t/ll 混入指纹,exports run(A9)
   返回 ptr,内存 40B ckey(hex)+72B vkey(JSON),postMessage AUTH + sessionStorage。
   沙箱原样执行完整性 JS:伪造 document/canvas(光栅化)/flex offsetWidth/
   WebAssembly(Module/Instance 走迷你解释器),截获 ckey/vkey。 */
function deriveKeysSandbox(integrityJs, v1Url) {
    let code = String(integrityJs || "");
    const fnIdx = code.indexOf("function __");
    if (fnIdx >= 0) code = code.slice(fnIdx);
    const htmlCut = code.search(/<\/(scr|body|html)|<!DOCTYPE|<html[\s>]/i);
    if (htmlCut >= 0) code = code.slice(0, htmlCut);
    code = code.replace(/}catch\(e\)\{\}\}\)\(\);/g, "}catch(e){throw e}})();");
    code = code.replace(/if\s*\(\s*Function\.prototype\.toString\.call\([\s\S]*?\)\.indexOf\([\s\S]*?\)\s*===\s*-1\s*\)\s*return\s*;/g, "");
    code = code.replace(/([A-Za-z_$][\w$]*)\s*=\s*new Array\(([3-8])\)\s*;/,
        "$1=new Array($2);try{window.__fpArr=$1;}catch(e){}");
    let styleText = "";
    function makeCtx(w, h) {
        const px = [];
        for (let i = 0; i < w * h * 4; i++) px.push(0);
        let m = [1, 0, 0, 1, 0, 0];
        const ctx = {fillStyle: "#000000",
            setTransform: function (a, b, c, d, e, f) { m = [a, b, c, d, e, f]; },
            fillRect: function (x, y, rw, rh) {
                const col = String(ctx.fillStyle || "#000000");
                let R = 0, G = 0, B = 0;
                const rgbM = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(col);
                if (rgbM) { R = +rgbM[1]; G = +rgbM[2]; B = +rgbM[3]; }
                else if (col.charAt(0) === "#") {
                    const hx = col.length <= 4
                        ? col[1] + col[1] + col[2] + col[2] + col[3] + col[3]
                        : col.slice(1, 7);
                    R = parseInt(hx.slice(0, 2), 16) || 0; G = parseInt(hx.slice(2, 4), 16) || 0; B = parseInt(hx.slice(4, 6), 16) || 0;
                }
                const det = m[0] * m[3] - m[1] * m[2];
                if (!det) return;
                for (let py = 0; py < h; py++) for (let pxx = 0; pxx < w; pxx++) {
                    const dx = pxx + 0.5 - m[4], dy = py + 0.5 - m[5];
                    const ux = (m[3] * dx - m[2] * dy) / det, uy = (-m[1] * dx + m[0] * dy) / det;
                    if (ux >= x && ux < x + rw && uy >= y && uy < y + rh) {
                        const o = (py * w + pxx) * 4;
                        px[o] = R; px[o + 1] = G; px[o + 2] = B; px[o + 3] = 255;
                    }
                }
            },
            getImageData: function (x, y, gw, gh) {
                gw = gw || 1; gh = gh || 1;
                const data = [];
                for (let yy = 0; yy < gh; yy++) for (let xx = 0; xx < gw; xx++) {
                    const o = ((y + yy) * w + (x + xx)) * 4;
                    data.push(px[o] || 0, px[o + 1] || 0, px[o + 2] || 0, px[o + 3] || 0);
                }
                return {data: data, width: gw, height: gh};
            },
            measureText: function (t) { return {width: String(t || "").length * 7}; },
            createLinearGradient: function () { return {addColorStop: function () {}}; },
            createRadialGradient: function () { return {addColorStop: function () {}}; },
            save: function () {}, restore: function () {}, beginPath: function () {},
            closePath: function () {}, moveTo: function () {}, lineTo: function () {},
            arc: function () {}, rect: function () {}, fill: function () {},
            stroke: function () {}, clip: function () {}, clearRect: function () {},
            translate: function (a, b) { m[4] += a; m[5] += b; },
            scale: function (a, b) { m[0] *= a; m[3] *= b; },
            rotate: function () {}, drawImage: function () {},
            putImageData: function () {}, fillText: function () {}, strokeText: function () {}};
        return ctx;
    }
    function El(tag) {
        this.tagName = String(tag || ""); this.nodeName = this.tagName.toUpperCase();
        this.nodeType = 1; this.children = []; this.childNodes = this.children;
        this.attrs = {}; this.dataset = {}; this.className = ""; this._text = "";
        this.parent = null; this.parentNode = null; this.offsetParent = null;
        this.ownerDocument = null; this._ow = null; this._oh = null; this._cw = null; this._ch = null;
        // canvas 真实默认尺寸 300x150（变体若不设尺寸直接取像素，指纹按此算）
        if (this.nodeName === "CANVAS") { this.width = 300; this.height = 150; }
        else { this.width = 0; this.height = 0; }
        const st = {cssText: ""};
        st.setProperty = function (k, v) {
            st[k] = v;
            st.cssText = (st.cssText ? st.cssText + ";" : "") + k + ":" + v;
            if (/^--/.test(k)) styleText += ";" + k + ":" + v + ";";
        };
        st.getPropertyValue = function (k) {
            if (st[k] !== undefined) return String(st[k]);
            const mm = new RegExp("(?:^|;)\\s*" + String(k).replace(/[-]/g, "\\-") + "\\s*:\\s*([^;]+)").exec(st.cssText || "");
            return mm ? mm[1].trim() : "";
        };
        st.removeProperty = function (k) { delete st[k]; return ""; };
        this.style = st;
    }
    Object.defineProperty(El.prototype, "textContent", {configurable: true, enumerable: true,
        get: function () { return this._text; },
        set: function (v) { this._text = v; if (this.tagName === "style") styleText = String(v || ""); }
    });
    El.prototype.setAttribute = function (k, v) { this.attrs[k] = v; if (k === "id") this.id = v; if (k === "class") this.className = v; };
    El.prototype.getAttribute = function (k) { return this.attrs[k] !== undefined ? this.attrs[k] : null; };
    El.prototype.hasAttribute = function (k) { return this.attrs[k] !== undefined; };
    El.prototype.removeAttribute = function (k) { delete this.attrs[k]; };
    El.prototype.addEventListener = function () {};
    El.prototype.removeEventListener = function () {};
    El.prototype.querySelector = function () { return null; };
    El.prototype.querySelectorAll = function () { return []; };
    El.prototype.getElementsByTagName = function () { return []; };
    El.prototype.cloneNode = function () { const c = new El(this.tagName); c.className = this.className; c.attrs = Object.assign({}, this.attrs); c.style = Object.assign({}, this.style); return c; };
    El.prototype.toDataURL = function () { return "data:image/png;base64,iVBORw0KGgo="; };
    El.prototype.getBoundingClientRect = function () {
        const w2 = this.offsetWidth || 0, h2 = this.offsetHeight || 0;
        return {x: 0, y: 0, left: 0, top: 0, right: w2, bottom: h2, width: w2, height: h2};
    };
    El.prototype.appendChild = function (c) { c.parent = this; c.parentNode = this; this.children.push(c); return c; };
    El.prototype.insertBefore = function (c) { return this.appendChild(c); };
    Object.defineProperty(El.prototype, "firstChild", {configurable: true, get: function () { return this.children[0] || null; }});
    Object.defineProperty(El.prototype, "lastChild", {configurable: true, get: function () { return this.children[this.children.length - 1] || null; }});
    Object.defineProperty(El.prototype, "firstElementChild", {configurable: true, get: function () { return this.children[0] || null; }});
    El.prototype.removeChild = function (c) {
        this.children = this.children.filter(function (x) { return x !== c; });
        return c;
    };
    El.prototype.getContext = function () { return makeCtx(this.width || 64, this.height || 64); };
    Object.defineProperty(El.prototype, "offsetWidth", {configurable: true, enumerable: true, set: function (v) { this._ow = v; }, get: function () {
        if (this._ow !== null && this._ow !== undefined) return this._ow;
        let best = null;
        const re = /([^{}]+)\{[^}]*?width\s*:\s*(\d+(?:\.\d+)?)px\s*!important[^}]*\}/g;
        let mm;
        while ((mm = re.exec(styleText))) {
            const sel = mm[1].trim(), w = Math.round(parseFloat(mm[2]));
            const m2 = /\[([\w-]+)=["']?([^"\]']+)["']?\]\s*>?\s*\.([\w-]+)/.exec(sel);
            const cls = String(this.className||"").split(/\s+/);
            if (m2 && this.parent && this.parent.attrs[m2[1]] === m2[2] && cls.indexOf(m2[3])>=0) best = w;
            else if (this.id && sel.indexOf("#"+this.id)>=0) best = w;
            else if (cls.some(function(c){return c && sel.indexOf("."+c)>=0;}) && best === null) best = w;
        }
        if (best !== null) return best;
        if (this.parent && (/display\s*:\s*grid/.test(this.parent.style.cssText || "") || this.parent.style.display==="grid" || /display\s*:\s*grid/.test(styleText))) {
            const pcs = (this.parent.style.cssText || "") + ";grid-template-columns:" + (this.parent.style.gridTemplateColumns||"") + ";width:" + (this.parent.style.width||"") + ";" + styleText;
            const vars = {};
            let vm; const vre = /(--[\w-]+)\s*:\s*([\d.]+)px/g;
            while ((vm = vre.exec(pcs))) vars[vm[1]] = parseFloat(vm[2]);
            function subst(t) {
                return String(t || "").replace(/var\(\s*(--[\w-]+)\s*\)/g, function (a, n) {
                    return (vars[n] !== undefined ? vars[n] : 0) + "px";
                });
            }
            function evalPx(t) {
                t = subst(t).replace(/calc\(/g, "(").replace(/px/g, "");
                if (!/^[\d.\s()+\-*\/]+$/.test(t)) return 0;
                try { return Function("return (" + t + ")")() || 0; } catch (e) { return 0; }
            }
            const colsM = /grid-template-columns\s*:\s*([^;]+)/.exec(pcs);
            if (colsM) {
                const cols = []; let cur = "", depth = 0;
                const cs = colsM[1].trim();
                for (let i = 0; i < cs.length; i++) {
                    const ch = cs[i];
                    if (ch === "(") depth++;
                    if (ch === ")") depth--;
                    if (/\s/.test(ch) && depth === 0) { if (cur) { cols.push(cur); cur = ""; } }
                    else cur += ch;
                }
                if (cur) cols.push(cur);
                const idx = this.parent.children.indexOf(this);
                if (idx >= 0 && idx < cols.length) {
                    const col = cols[idx];
                    if (/fr$/.test(col)) {
                        const totalW = evalPx((pcs.match(/(?:^|;)width\s*:\s*([^;]+)/) || [])[1] || "0");
                        let fixed = 0, frSum = 0;
                        cols.forEach(function (c) {
                            if (/fr$/.test(c)) frSum += parseFloat(c) || 0;
                            else fixed += evalPx(c);
                        });
                        return frSum > 0 ? Math.round((totalW - fixed) * (parseFloat(col) || 0) / frSum) : 0;
                    }
                    return Math.round(evalPx(col));
                }
            }
            return 0;
        }
        if (this.parent && /display:flex/.test(this.parent.style.cssText || "")) {
            const W = parseFloat(((this.parent.style.cssText || "").match(/width:([\d.]+)px/) || [])[1] || 0);
            let fixed = 0, flexSum = 0;
            for (let i = 0; i < this.parent.children.length; i++) {
                const f = this.parent.children[i].style.cssText || "";
                const fg = (f.match(/flex:([\d.]+)/) || [])[1];
                const wm = f.match(/width:([\d.]+)px/);
                if (fg !== undefined && parseFloat(fg) === 0) fixed += wm ? parseFloat(wm[1]) : 0;
                else if (fg) flexSum += parseFloat(fg);
            }
            const my = (this.style.cssText || "").match(/flex:([\d.]+)/);
            if (my && parseFloat(my[1]) > 0 && flexSum > 0) return Math.round((W - fixed) * parseFloat(my[1]) / flexSum);
            const wm2 = (this.style.cssText || "").match(/width:([\d.]+)px/);
            return wm2 ? parseFloat(wm2[1]) : 0;
        }
        return 0;
    }});
    Object.defineProperty(El.prototype, "offsetHeight", {configurable: true, enumerable: true, set: function (v) { this._oh = v; }, get: function () {
        if (this._oh !== null && this._oh !== undefined) return this._oh;
        const hm = (this.style.cssText || "").match(/height:([\d.]+)px/);
        return hm ? parseFloat(hm[1]) : (this.height || 0);
    }});
    Object.defineProperty(El.prototype, "clientWidth", {configurable: true, enumerable: true, set: function (v) { this._cw = v; }, get: function () { return (this._cw !== null && this._cw !== undefined) ? this._cw : this.offsetWidth; }});
    Object.defineProperty(El.prototype, "clientHeight", {configurable: true, enumerable: true, set: function (v) { this._ch = v; }, get: function () { return (this._ch !== null && this._ch !== undefined) ? this._ch : this.offsetHeight; }});
    Object.defineProperty(El.prototype, "scrollWidth", {configurable: true, enumerable: true, set: function (v) { this._cw = v; }, get: function () { return this.clientWidth; }});
    Object.defineProperty(El.prototype, "scrollHeight", {configurable: true, enumerable: true, set: function (v) { this._ch = v; }, get: function () { return this.clientHeight; }});
    const captured = {};
    const iframeEl = new El("iframe");
    iframeEl.contentWindow = {postMessage: function (msg) { captured.msg = msg; }};
    const documentObj = {
        body: new El("body"), head: new El("head"), documentElement: new El("html"),
        cookie: "", title: "", readyState: "complete", hidden: false, visibilityState: "visible",
        createElement: function (t) { return new El(t); },
        createElementNS: function (ns, t) { return new El(t); },
        createTextNode: function (t) { const e = new El("#text"); e._text = String(t || ""); return e; },
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; },
        getElementsByTagName: function () { return []; },
        getElementsByClassName: function () { return []; },
        addEventListener: function () {}, removeEventListener: function () {},
        getElementById: function (id) { return id === "play_iframe" ? iframeEl : null; }
    };
    documentObj.documentElement.clientWidth = 1280;
    documentObj.documentElement.clientHeight = 720;
    function EventTarget() {}
    function NodeFn() {}
    NodeFn.ELEMENT_NODE = 1; NodeFn.ATTRIBUTE_NODE = 2; NodeFn.TEXT_NODE = 3;
    NodeFn.CDATA_SECTION_NODE = 4; NodeFn.ENTITY_REFERENCE_NODE = 5; NodeFn.ENTITY_NODE = 6;
    NodeFn.PROCESSING_INSTRUCTION_NODE = 7; NodeFn.COMMENT_NODE = 8; NodeFn.DOCUMENT_NODE = 9;
    NodeFn.DOCUMENT_TYPE_NODE = 10; NodeFn.DOCUMENT_FRAGMENT_NODE = 11; NodeFn.NOTATION_NODE = 12;
    function ElementFn() {}
    function HTMLDivElementFn() {}
    function StorageFn() {}
    Object.setPrototypeOf(NodeFn.prototype, EventTarget.prototype);
    Object.setPrototypeOf(ElementFn.prototype, NodeFn.prototype);
    Object.setPrototypeOf(HTMLDivElementFn.prototype, ElementFn.prototype);
    StorageFn.prototype.setItem = function () {};
    const session = {_v: {},
        setItem: function (k, v) { this._v[k] = v; },
        getItem: function (k) { return this._v[k]; }};
    function WasmModule(bytes) {
        const arr = [];
        for (let i = 0; i < bytes.length; i++) arr.push(bytes[i] & 0xff);
        this._mod = parseWasmModule(arr);
    }
    function WasmInstance(modObj, imports) {
        const mod = modObj._mod;
        const importFns = [];
        for (let i = 0; i < mod.imports.length; i++) {
            const imp = mod.imports[i];
            const fn = imports && imports[imp.module] && imports[imp.module][imp.name];
            if (typeof fn !== "function") throw new Error("wasm导入缺失" + imp.module + "." + imp.name);
            importFns.push(fn);
        }
        const exportsObj = {};
        const self = this;
        Object.keys(mod.exports).forEach(function (name) {
            const idx = mod.exports[name];
            exportsObj[name] = function () {
                const argv = [];
                for (let i = 0; i < arguments.length; i++) argv.push(arguments[i] | 0);
                const rets = wasmInvoke(mod, idx, argv, null, null, 0, {steps: 0}, importFns);
                return rets.length ? rets[0] : undefined;
            };
        });
        Object.keys(mod.memoryExports).forEach(function (name) {
            const memObj = {};
            Object.defineProperty(memObj, "buffer", {configurable: true, enumerable: true, set: function () {}, get: function () {
                return (typeof Uint8Array !== "undefined") ? new Uint8Array(mod.memory) : mod.memory.slice();
            }});
            exportsObj[name] = memObj;
        });
        self.exports = exportsObj;
        if (mod.startIdx >= 0 && !mod.started) {
            mod.started = true;
            wasmInvoke(mod, mod.startIdx, [], null, null, 0, {steps: 0}, importFns);
        }
    }
    const loc = {protocol: "https:", href: v1Url || "https://player.novipnoad.cc/v1/", host: "player.novipnoad.cc"};
    try {
        const u = /^(https?:)\/\/([^\/]+)/.exec(v1Url || "");
        if (u) { loc.protocol = u[1]; loc.host = u[2]; }
    } catch (e) {}
    const navObj = {userAgent: UA_PC, appVersion: "5.0 (Windows NT 10.0; Win64; x64)",
        platform: "Win32", language: "zh-CN", languages: ["zh-CN", "zh", "en"],
        hardwareConcurrency: 8, deviceMemory: 8, maxTouchPoints: 0, webdriver: false,
        vendor: "Google Inc.", product: "Gecko", plugins: [], mimeTypes: [],
        cookieEnabled: true, onLine: true};
    const screenObj = {width: 1920, height: 1080, availWidth: 1920, availHeight: 1040,
        colorDepth: 24, pixelDepth: 24};
    const windowObj = {
        document: documentObj, EventTarget: EventTarget, Node: NodeFn, Element: ElementFn,
        HTMLDivElement: HTMLDivElementFn, Storage: StorageFn, location: loc,
        navigator: navObj, screen: screenObj,
        innerWidth: 1280, innerHeight: 720, outerWidth: 1280, outerHeight: 800,
        devicePixelRatio: 1, frameElement: null,
        performance: {now: function () { return 0; }, timeOrigin: 0},
        crypto: {getRandomValues: function (a) { for (let i = 0; i < a.length; i++) a[i] = 0; return a; }},
        matchMedia: function (q) { return {matches: false, media: String(q || ""), addEventListener: function () {}, addListener: function () {}}; },
        getComputedStyle: function (el) {
            const cs = (el && el.style && el.style.cssText) || "";
            return {width: ((el && el.offsetWidth) || ((cs.match(/width:([\d.]+)px/) || [])[1] || "0")) + "px",
                height: ((cs.match(/height:([\d.]+)px/) || [])[1] || "0") + "px",
                fontSize: "16px", fontFamily: "sans-serif", display: "block",
                getPropertyValue: function (k) {
                    const mm = new RegExp("(?:^|;)\\s*" + String(k).replace(/[-]/g, "\\-") + "\\s*:\\s*([^;]+)").exec(cs);
                    return mm ? mm[1].trim() : "";
                }};
        },
        addEventListener: function () {}, removeEventListener: function () {},
        setTimeout: function () { return 0; }, clearTimeout: function () {},
        setInterval: function () { return 0; }, clearInterval: function () {},
        requestAnimationFrame: function () { return 0; },
        WebAssembly: {Module: WasmModule, Instance: WasmInstance},
        atob: function (x) {
            const b = b64ToBytes(String(x || ""));
            let out = "";
            for (let i = 0; i < b.length; i++) out += String.fromCharCode(b[i]);
            return out;
        },
        HTMLElement: ElementFn, HTMLCanvasElement: ElementFn,
        CanvasRenderingContext2D: function () {},
        btoa: function (x) {
            const str = String(x || ""); let out = "";
            for (let i = 0; i < str.length; i += 3) {
                const a = str.charCodeAt(i) & 0xff;
                const b = i + 1 < str.length ? str.charCodeAt(i + 1) & 0xff : 0;
                const c = i + 2 < str.length ? str.charCodeAt(i + 2) & 0xff : 0;
                out += B64_CHARS[a >> 2] + B64_CHARS[((a & 3) << 4) | (b >> 4)] +
                    (i + 1 < str.length ? B64_CHARS[((b & 15) << 2) | (c >> 6)] : "=") +
                    (i + 2 < str.length ? B64_CHARS[c & 63] : "=");
            }
            return out;
        },
        sessionStorage: session, localStorage: session, top: {}, parent: {}, self: null
    };
    windowObj.self = windowObj;
    const mathObj = {};
    Object.getOwnPropertyNames(Math).forEach(function (mk) { mathObj[mk] = Math[mk]; });
    mathObj.imul = imul32;
    let rngState = 123456789;
    mathObj.random = function () { rngState = (imul32(rngState, 1103515245) + 12345) | 0; return (rngState >>> 0) / 4294967296; };
    const RealDate = Date;
    function FakeDate() { return new RealDate(0); }
    FakeDate.now = function () { return 0; };
    FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC;
    FakeDate.prototype = RealDate.prototype;
    const runner = eval("(function(window,document,Math,navigator,screen,location,Date,performance,crypto,devicePixelRatio,innerWidth,innerHeight,outerWidth,outerHeight,getComputedStyle,matchMedia,self,top,parent,globalThis){" + code + "\n;return (typeof __==='function')?__:null;})");
    const fn = runner(windowObj, documentObj, mathObj, navObj, screenObj, loc, FakeDate,
        windowObj.performance, windowObj.crypto, 1, 1280, 720, 1280, 800,
        windowObj.getComputedStyle, windowObj.matchMedia, windowObj, windowObj.top, windowObj.parent, windowObj);
    if (!fn) throw new Error("完整性JS无__函数");
    fn();
    const ckey = captured.msg && captured.msg.ckey ? String(captured.msg.ckey) : "";
    const vkey = session._v.vkey ? String(session._v.vkey) : "";
    const fpArr = windowObj.__fpArr || [];
    const fpStr = "fp=[" + fpArr.join(",") + "]";
    let ckHex = ""; for (let ci2 = 0; ci2 < Math.min(ckey.length, 20); ci2++) { const hh = (ckey.charCodeAt(ci2) & 0xff).toString(16); ckHex += (hh.length < 2 ? "0" : "") + hh; }
    if (!/^[0-9a-f]{40}$/i.test(ckey)) throw new Error("沙箱ckey格式异常 len=" + ckey.length + " " + fpStr + " ckeyHex=" + ckHex + " vkey=" + vkey.slice(0,40) + " BigInt=" + (typeof BigInt) + " imul=" + (typeof Math.imul));
    if (vkey.charAt(0) !== "{") throw new Error("沙箱vkey格式异常 len=" + vkey.length + " " + fpStr + " ckeyHex=" + ckHex + " vkey=" + vkey.slice(0,40) + " BigInt=" + (typeof BigInt));
    return {ckey: ckey.toLowerCase(), vkey: vkey};
}

function deriveCkeyVkey(integrityJs, wasmOverride, v1Url) {
    if (!wasmOverride) {
        try { return deriveKeysSandbox(integrityJs, v1Url); } catch (eS) {
            if (/function __/.test(integrityJs)) throw new Error("沙箱派生失败 " + String(eS && eS.message || eS));
        }
    }
    const wasmBytes = wasmOverride || extractWasmBytes(integrityJs);
    if (!wasmBytes) throw new Error("完整性JS无wasm载体");
    const mod = parseWasmModule(wasmBytes);
    const runIdx = mod.runIdx >= 0 ? mod.runIdx : mod.numImported;
    function execute(seed, stepCb) {
        let ckey = "", vkey = "";
        const hostCb = function (cp, cl, vp, vl) {
            ckey = latin1FromMemory(mod.memory, cp, cl);
            vkey = latin1FromMemory(mod.memory, vp, vl);
        };
        wasmInvoke(mod, runIdx, [seed | 0], hostCb, stepCb, 0, {steps: 0});
        return {ckey: ckey, vkey: vkey};
    }
    function looksLikeKeys(keys) {
        return /^[0-9a-f]{40}$/.test(keys.ckey) && keys.vkey.charAt(0) === "{";
    }
    if (/var\s+M\s*=\s*\[/.test(integrityJs)) {
        const values = extractFingerprintV5(integrityJs);
        const keys = execute(fingerprintV5Seed(values), function (index, state) {
            return fingerprintV5Step(values, index, state);
        });
        if (!looksLikeKeys(keys)) throw new Error("v5派生ckey/vkey格式异常");
        return keys;
    }
    const fp = extractFingerprintV4(integrityJs);
    for (let count = fp.extraMagics.length; count >= 0; count--) {
        const keys = execute(
            djb2EnvHash(fp.gridWidth, fp.cssWidth, fp.extraMagics.slice(0, count)), null);
        if (looksLikeKeys(keys)) return keys;
    }
    throw new Error("v4派生ckey/vkey格式异常");
}

/* ---- jsapi 加密 videoUrl 解密（RC4，密钥由播放域名派生） ---- */
function jsonDecryptVideoUrl(ciphertext, hostName) {
    const PREFIX = "player.novipnoad.";
    const K9 = [0xfaf3, 0xc56d, 0x16a2, 0x9dd5, 0xbbd9, 0x2e02, 0xbefb, 0x6f03, 0x7ee1];
    const K16 = [0x9e37, 0x79b9, 0x1234, 0x5678, 0x9abc, 0xdef0, 0x2468, 0x1357,
                 0xa5a5, 0x5a5a, 0xf00f, 0x0ff0, 0xface, 0xcafe, 0xbeef, 0xdead];
    const PERM = [7, 2, 15, 4, 11, 0, 13, 6, 9, 14, 1, 8, 3, 10, 5, 12,
                  23, 18, 31, 20, 27, 16, 29, 22, 25, 30, 17, 24, 19, 26, 21, 28];
    const SEED = [0x11, 0x6c, 0xf5, 0x47, 0xc4, 0x96, 0x15, 0x5b, 0x70, 0x61, 0xdc, 0x7e, 0xeb, 0x69, 0x0b, 0x3b,
                  0x9b, 0x3d, 0xc7, 0x68, 0x63, 0x70, 0xec, 0x97, 0xc0, 0xb8, 0x40, 0x55, 0x58, 0xba, 0xd9, 0x9e,
                  0xc0, 0x9d, 0x77, 0x96, 0x76, 0x1b, 0x89, 0x7a, 0xd8, 0xb4, 0x8b, 0xa5, 0x72, 0x1a, 0x6e, 0x11,
                  0x72, 0x65, 0xa5, 0x48, 0xae, 0x86, 0x3d, 0x0a, 0x2f, 0xec, 0x5b, 0x7c, 0xce, 0x09, 0xba, 0x83];
    const host = String(hostName || "");
    let hash;
    if (host.length < 17) {
        hash = 999;
    } else {
        let sum = 0;
        for (let i = 0; i < 17; i++) sum += Math.abs((host.charCodeAt(i) & 0xff) - PREFIX.charCodeAt(i));
        let h = 0x811c9dc5 | 0;
        for (let i = 17; i < host.length; i++) h = imul32(h ^ (host.charCodeAt(i) & 0xff), 16777619);
        const hu = (h >>> 0) % 65521;
        let p = 1;
        for (let j = 0; j < 9; j++) p = (p * ((hu - K9[j] + 65521) % 65521)) % 65521;
        hash = (sum + p) & 0xffff;
    }
    function rotl16(x, n) { return ((x << n) | (x >>> (16 - n))) & 0xffff; }
    let s = [];
    for (let i = 0; i < 32; i++) s.push((SEED[2 * i] & 0xff) | ((SEED[2 * i + 1] & 0xff) << 8));
    for (let r = 0; r < 16; r++) {
        const k = K16[r];
        const t = [];
        for (let j = 0; j < 16; j++) {
            const a = s[j], b = s[j + 16];
            const y = (a + rotl16((b ^ k) & 0xffff, 7)) & 0xffff;
            const z = ((b ^ rotl16(y, 11)) ^ hash) & 0xffff;
            t[j] = y;
            t[j + 16] = z;
        }
        const ns = [];
        for (let j = 0; j < 32; j++) ns[PERM[j]] = t[j];
        s = ns;
    }
    const rc4Key = [];
    for (let i = 0; i < 8; i++) rc4Key.push((s[i] ^ ((s[(i + 7) % 32] >>> 8) & 0xff)) & 0xff);
    const data = b64ToBytes(ciphertext);
    const sbox = [];
    for (let i = 0; i < 256; i++) sbox.push(i);
    let jj = 0;
    for (let i = 0; i < 256; i++) {
        jj = (jj + sbox[i] + rc4Key[i % rc4Key.length]) & 0xff;
        const tmp = sbox[i]; sbox[i] = sbox[jj]; sbox[jj] = tmp;
    }
    let ii = 0; jj = 0;
    const out = new Array(data.length);
    for (let k = 0; k < data.length; k++) {
        ii = (ii + 1) & 0xff;
        const si = sbox[ii];
        jj = (jj + si) & 0xff;
        const sj = sbox[jj];
        sbox[ii] = sj; sbox[jj] = si;
        out[k] = data[k] ^ sbox[(si + sj) & 0xff];
    }
    return utf8DecodeBytes(out);
}

/* ---- 直解主流程 ---- */
async function fetchPlayFollow(url, headers, cookieHost, timeoutMs) {
    let cur = url;
    let r = null;
    const followDeadline = Date.now() + (timeoutMs || 3000);
    for (let hop = 0; hop < 3; hop++) {
        const hopRemain = followDeadline - Date.now();
        if (hop > 0 && hopRemain < 500) break;
        const hdrs = Object.assign({}, headers);
        const ck = cookieHeader(cookieHost);
        if (ck && !hdrs["Cookie"]) hdrs["Cookie"] = ck;
        r = await httpFull(cur, {headers: hdrs, timeout: Math.max(500, hopRemain)});
        saveCookies(cookieHost, r.headers);
        if (r.code >= 300 && r.code < 400) {
            const loc = getHeader(r.headers, "location").trim();
            const next = resolveUrl(loc, cookieHost, cur);
            if (next && next !== cur) { cur = next; continue; }
        }
        break;
    }
    return r;
}
async function directDecodeAttempt(vid, pkey, refPath, host, playHost, timeoutMs) {
    // 播放总预算 10s（用户规矩，v17 由 15s 收紧）：单次尝试内
    // v1≤4s、player.php/jsapi 各≤3s，且按剩余预算逐跳封顶。
    const budget = Math.min(10000, timeoutMs || 10000);
    const attemptDeadline = Date.now() + budget;
    const remainMs = function () { return attemptDeadline - Date.now(); };
    const v1Timeout = Math.max(1200, Math.min(4000, budget));
    const detailUrl = host + refPath;
    const docHeaders = {
        "User-Agent": UA_PC,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "identity",
        "Upgrade-Insecure-Requests": "1",
        "Connection": "keep-alive",
        "Referer": detailUrl
    };
    const v1Url = playHost + "/v1/?url=" + encodeOnce(vid) +
        "&pkey=" + encodeOnce(pkey) +
        "&ref=" + refPath;
    let r1;
    try {
        r1 = await fetchPlayFollow(v1Url, docHeaders, playHost, v1Timeout);
    } catch (e) {
        const err = new Error("直解v1请求失败 " + String(e && e.message || e));
        err.stage = "v1";
        throw err;
    }
    if (r1.code >= 400 || !r1.content || r1.content.length < 300 || isGarbled(r1.content) || isChallenge(r1.content)) {
        const err = new Error("直解v1加载失败 HTTP" + r1.code + " " + preview(r1.content, r1.headers));
        err.stage = (!r1.content || r1.content.length < 300) ? "v1-empty" : "v1";
        throw err;
    }
    const v1Html = r1.content;
    const deviceM = /params\[['"]device['"]\]\s*=\s*['"]([^'"]+)['"]/.exec(v1Html)
        || /params\.device\s*=\s*['"]([^'"]+)['"]/.exec(v1Html)
        || /['"]device['"]\s*:\s*['"]([^'"]+)['"]/.exec(v1Html)
        || /\bdevice\s*=\s*['"]([A-Za-z0-9_-]{8,})['"]/.exec(v1Html);
    if (!deviceM) throw new Error("直解[device]v1无device " + wasmDiagInfo(v1Html, v1Html) + " " + preview(v1Html, r1.headers));
    const device = deviceM[1];
    let integrityJs = "";
    const marker = "/*-- 浏览器完整性检查 --*/";
    const markerIdx = v1Html.indexOf(marker);
    if (markerIdx >= 0) {
        const rest = v1Html.slice(markerIdx + marker.length);
        const endIdx = rest.indexOf("</script>");
        integrityJs = endIdx >= 0 ? rest.slice(0, endIdx) : rest;
    } else {
        integrityJs = v1Html;
    }
    let keys;
    try {
        keys = deriveCkeyVkey(integrityJs, null, v1Url);
    } catch (e1) {
        if (timeoutMs) {
            throw new Error("直解[wasm]" + String(e1 && e1.message || e1) +
                " integrityLen=" + integrityJs.length);
        }
        const candUrls = integrityUrlLiterals(integrityJs).filter(function (u) {
            return /\.wasm(\?|$)/i.test(u) || /(wasm|integrity|auth)/i.test(u);
        });
        for (let ci = 0; ci < candUrls.length && ci < 6 && !keys; ci++) {
            try {
                const wUrl = resolveUrl(candUrls[ci], playHost, v1Url);
                if (!wUrl) continue;
                const rw = await httpFull(wUrl, {headers: Object.assign({}, docHeaders, {"Referer": v1Url, "Accept": "*/*"}), timeout: Math.max(800, Math.min(2000, remainMs())), buffer: 2});
                if (!rw || rw.code >= 400 || !rw.content) continue;
                let wb = tryB64Wasm(String(rw.content).replace(/\s+/g, ""));
                if (!wb) { const raw = []; const c = String(rw.content); for (let bi = 0; bi < c.length; bi++) raw.push(c.charCodeAt(bi) & 0xff); if (isWasmBytes(raw)) wb = raw; }
                if (wb) keys = deriveCkeyVkey(integrityJs, wb);
            } catch (e3) {}
        }
        if (!keys && integrityJs.indexOf("atob") < 0 && integrityJs.indexOf("WebAssembly") < 0) {
        // v16: 外链脚本（jquery/player-rtc）实证无 wasm，默认不拉，
        // 仅完整性 JS 无 atob/WebAssembly 载体迹象时才兜底拉取。
        let combined = integrityJs + "\n" + v1Html;
        const srcs = [];
        let sm; const srcRe2 = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;
        while ((sm = srcRe2.exec(v1Html))) srcs.push(sm[1]);
        for (let si = 0; si < srcs.length && si < 8; si++) {
            try {
                const sUrl = resolveUrl(srcs[si], playHost, v1Url);
                if (!sUrl) continue;
                const rs = await fetchPlayFollow(sUrl, Object.assign({}, docHeaders, {"Referer": v1Url, "Accept": "*/*"}), playHost);
                if (rs && rs.content) combined += "\n" + rs.content;
            } catch (e2) {}
        }
        try {
            keys = deriveCkeyVkey(combined, null, v1Url);
            integrityJs = combined;
        } catch (e) {
            throw new Error("直解[wasm]" + String(e && e.message || e) +
                " integrityLen=" + integrityJs.length +
                " " + integrityDiagInfo(integrityJs));
        }
        }
        if (!keys) {
            throw new Error("直解[wasm]" + String(e1 && e1.message || e1) +
                " integrityLen=" + integrityJs.length +
                " " + integrityDiagInfo(integrityJs));
        }
    }
    let vkey;
    try { vkey = JSON.parse(keys.vkey); } catch (e) { throw new Error("直解[wasm]vkey非JSON " + safeSnip(keys.vkey, 80)); }
    const phpUrl = playHost + "/v1/player.php?id=" + encodeOnce(vid) +
        "&device=" + encodeURIComponent(device);
    const r2 = await fetchPlayFollow(phpUrl, Object.assign({}, docHeaders, {"Referer": v1Url}), playHost, Math.max(800, Math.min(3000, remainMs())));
    if (r2.code >= 400 || !r2.content || r2.content.length < 100 || isGarbled(r2.content)) {
        throw new Error("直解[player.php]失败 HTTP" + r2.code + " " + preview(r2.content, r2.headers));
    }
    const jsapiM = /(?:const|var|let)\s+jsapi\s*=\s*['"](.*?)['"]\s*;/.exec(r2.content);
    if (!jsapiM) throw new Error("直解[player.php]无jsapi " + preview(r2.content, r2.headers));
    let jsapi = decode(jsapiM[1]).trim();
    if (!/^https?:\/\//i.test(jsapi)) jsapi = resolveUrl(jsapi, playHost, phpUrl);
    if (!jsapi) throw new Error("直解[player.php]jsapi地址非法");
    const jsapiUrl = jsapi + (jsapi.indexOf("?") >= 0 ? "&" : "?") +
        "ckey=" + keys.ckey.toUpperCase() +
        "&ref=" + encodeOnce(vkey.ref || refPath) +
        "&ip=" + encodeURIComponent(vkey.ip || "") +
        "&time=" + encodeURIComponent(vkey.time || "");
    const r3 = await fetchPlayFollow(jsapiUrl, {
        "User-Agent": UA_PC,
        "Referer": phpUrl,
        "Accept": "*/*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "identity",
        "Connection": "keep-alive",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "Priority": "u=0, i",
        "Sec-Ch-Ua": "\"Chromium\";v=\"130\", \"Google Chrome\";v=\"130\", \"Not?A_Brand\";v=\"99\"",
        "Sec-Ch-Ua-Platform": "\"Windows\""
    }, playHost, Math.max(800, Math.min(3000, remainMs())));
    if (r3.code >= 400 || !r3.content) {
        throw new Error("直解[jsapi]失败 HTTP" + r3.code + " " + preview(r3.content, r3.headers));
    }
    const videoUrlM = /(?:var|let|const)\s+videoUrl\s*=\s*JSON\.decrypt\(\s*['"](.*?)['"]\s*\)\s*;/.exec(r3.content);
    if (!videoUrlM) throw new Error("直解[jsapi]无videoUrl " + preview(r3.content, r3.headers));
    const playHostName = playHost.replace(/^https?:\/\//i, "").split("/")[0].split(":")[0];
    const decrypted = jsonDecryptVideoUrl(videoUrlM[1], playHostName);
    let info;
    try { info = JSON.parse(decrypted); } catch (e) {
        throw new Error("直解[decrypt]结果非JSON " + safeSnip(decrypted, 120));
    }
    const quality = info && Array.isArray(info.quality) ? info.quality : [];
    if (!quality.length) throw new Error("直解[decrypt]quality为空 code=" + (info && info.code));
    let qi = parseInt(info.defaultQuality, 10);
    if (!(qi >= 0 && qi < quality.length)) qi = 0;
    const playUrl = String((quality[qi] && quality[qi].url) || "");
    if (!/^https?:\/\//i.test(playUrl)) throw new Error("直解[decrypt]播放地址非法");
    return {
        url: playUrl,
        header: {"Origin": playHost + "/", "User-Agent": UA_PC}
    };
}
async function directDecodePlay(vid, pkey, refPath, host, playerHost) {
    // v16: 成功直链内存缓存（TTL 10 分钟），同集重播/切回秒开；
    // 进行中去重，详情预取与点播共用同一次直解。
    const cached = directLinkCache[vid];
    if (cached && Date.now() - cached.ts < DIRECT_CACHE_TTL) return cached;
    if (directInflight[vid]) return directInflight[vid];
    const task = (async function () {
        // 完整性变体随机 + 弱网空 v1：自动重试、总预算 10 秒封顶。
        // 空/短 v1 先同镜像立即重试一次（多为瞬时空响应），再轮换镜像。
        const mirrors = [];
        function addMirror(h) {
            if (!h) return;
            const httpsH = String(h).replace(/^http:\/\//i, "https://").replace(/\/+$/, "");
            if (mirrors.indexOf(httpsH) < 0) mirrors.push(httpsH);
        }
        addMirror("https://player.novipnoad.cc");
        addMirror(playerHost);
        HOSTS.forEach(function (h) {
            addMirror(h.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player."));
        });
        const deadline = Date.now() + 9500; // 总预算10s留余量
        let lastErr = null;
        let mi = 0;
        for (let i = 0; i < 6; i++) {
            const remain = deadline - Date.now();
            if (i > 0 && remain < 2500) break;
            const playHost = mirrors[mi % mirrors.length];
            try {
                const direct = await directDecodeAttempt(vid, pkey, refPath, host, playHost, remain);
                if (direct && direct.url) {
                    direct.ts = Date.now();
                    directLinkCache[vid] = direct;
                    return direct;
                }
                lastErr = new Error("直解无地址 " + playHost);
                mi++;
            } catch (e) {
                lastErr = e;
                // 空 v1：同镜像立即重试（不推进镜像），其余错误换镜像换变体
                if (!(e && e.stage === "v1-empty" && i % 2 === 0)) mi++;
            }
        }
        throw lastErr || new Error("直解失败");
    })();
    directInflight[vid] = task;
    try {
        return await task;
    } finally {
        if (directInflight[vid] === task) delete directInflight[vid];
    }
}
function prefetchFirstEpisode(eps, detailId, host, playerHost) {
    // 详情加载后异步预取首集直链入缓存，点播时命中秒开。
    // 仅壳有异步 http（globalThis.http 返回 Promise）时才跑，避免同步
    // req 阻塞详情返回；失败静默，点播时正常直解。
    try {
        if (!eps || !eps.length) return;
        const dollar = eps[0].indexOf("$");
        if (dollar < 0) return;
        const parts = eps[0].slice(dollar + 1).split("|");
        if (!/^M\d+$/.test(parts[0] || "")) return;
        const vid = normalizeVid(parts[1] || "");
        const pkey = safeUnencode(parts[2] || "");
        if (!vid || !pkey || directLinkCache[vid] || directInflight[vid]) return;
        const g = globalThis.http;
        if (typeof g !== "function") return;
        const refPath = detailId.indexOf("/") === 0 ? detailId : ("/" + detailId);
        const p = directDecodePlay(vid, pkey, refPath, host, playerHost);
        if (p && typeof p.catch === "function") p.catch(function () {});
    } catch (e) {}
}
/* ---------------- 诊断线路（v7）：直解失败原因可见化 ----------------
 * 诊断集（mode D7）只跑直解、不回退嗅探；失败时把原因做成一页大字 HTML
 * 经壳本地 proxy 返回给嗅探 WebView（proxy 恒 200 规范不变），同时写入
 * lastDiag——重进详情页时 vod_content 尾部会带上次诊断，分类诊断条目
 * 也能看。proxy 只服务诊断页，不再服务预拉取的 v1/player.php（v3 的
 * proxy 嗅探因 origin/integrity JS 在 WebView 跑不通而卡死，v4 已删）。 */
function escapeHtmlText(t) {
    return String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function diagPlayResult(errText) {
    lastDiag = errText;
    const html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\">" +
        "<title>NO视频诊断</title></head>" +
        "<body style=\"background:#111;color:#fff;font-size:28px;padding:24px;word-break:break-all\">" +
        "<h2>NO视频多集直解诊断</h2><pre style=\"white-space:pre-wrap;font-size:22px\">" +
        escapeHtmlText(errText) + "</pre></body></html>";
    const key = putPlayHtml(html);
    const short = String(errText || "").replace(/\s+/g, " ").slice(0, 120);
    return {
        parse: 1,
        jx: 0,
        url: buildProxyUrl({k: key, t: "diag.html", e: short}),
        header: {"User-Agent": UA_VIA}
    };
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
            const r = await fetchPage(id, isValidDetailHtml, true);
            const html = r.html;
            const titleM = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
            const title = titleM ? decode(titleM[1].replace(/<[^>]+>/g, "")) : id;
            const og = /<meta[^>]+property\s*=\s*["']?og:image["']?[^>]*>/i.exec(html);
            const pic = og ? picUrl(attr(og[0], "content"), r.host) : "";
            const desc = cleanDescription(html);

            let pkey = "", vid = "";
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
            prefetchFirstEpisode(eps, id, r.host, playerHost);
            return {
                list: [{
                    vod_id: id,
                    vod_name: title,
                    vod_pic: pic,
                    vod_remarks: eps.length > 1 ? ("共" + eps.length + "集") : "",
                    vod_content: lastDiag
                        ? (desc + "\n\n【上次播放诊断】\n" + lastDiag)
                        : desc,
                    vod_play_from: "在线播放",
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
        const vid = normalizeVid(parts[1] || "");
        const pkey = safeUnencode(parts[2] || "");
        const detail = parts[3] || "";
        const host = parts[4] || goodHost || HOSTS[0];
        const playerHost = parts[5] || host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
        const refPath = detail.indexOf("/") === 0 ? detail : ("/" + detail);

        if (mode === "S" || !vid || !pkey) {
            return {
                parse: 1,
                jx: 0,
                url: host + refPath,
                header: {"User-Agent": UA_VIA, "Referer": host + "/"}
            };
        }

        // v16: 单线路在线播放直解 parse:0（兼容旧 M/B/D 集 id）。
        // 失败诊断只写简介尾部（lastDiag），不再提示切备用线。
        try {
            const direct = await directDecodePlay(vid, pkey, refPath, host, playerHost);
            if (direct && direct.url) {
                lastDiag = "";
                return {parse: 0, jx: 0, url: direct.url, header: direct.header};
            }
            throw new Error("直解无地址");
        } catch (e) {
            const diagText = "多集直解失败 vid=" + vid + " ref=" + refPath + "\n" +
                String(e && e.message || e);
            return diagPlayResult(diagText + "\n请稍后重试本集");
        }
    },
    proxy(params) {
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
