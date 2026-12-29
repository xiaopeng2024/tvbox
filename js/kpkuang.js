// 看片狂人 kpkuang.fyi TVBox JS 源 v5 真分页修复+三通道卡片解析+路由冷却
// 仅依赖 lib/dual.js 既有的 {dual, httpFull}，不修改 dual.js / aptv.js。
import {dual, httpFull} from "../lib/dual.js";

const HOSTS = [
    "https://kpkuang.fyi",
    "https://www.kpkuang.cfd",
    "https://kpkuang.cfd",
    "https://www.kpkuang.us",
    "https://kpkuang.us"
];
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

let goodHost = HOSTS[0];
let lastAttempts = "";
let lastDiag = "";
let vodshowDeadUntil = 0;

const cookieJar = {};
const badHostUntil = {};
const lineCache = {};
const nextPageCache = {}; // cacheKey:page -> relPath
const firstIdsCache = {}; // cacheKey -> {vod_id: 1}
const modeCache = {};     // cacheKey -> "vodshow" | "vodtype"

const CLASSES = [
    {type_id: "1", type_name: "电影"},
    {type_id: "2", type_name: "连续剧"},
    {type_id: "4", type_name: "动漫"},
    {type_id: "3", type_name: "综艺"},
    {type_id: "37", type_name: "短剧"}
];
function subFilter(pairs) {
    return {
        key: "sub",
        name: "类型",
        value: [{n: "全部", v: ""}].concat(pairs.map(function (p) { return {n: p[1], v: p[0]}; }))
    };
}
const YEAR = {
    key: "year",
    name: "年份",
    value: [{n: "全部", v: ""}].concat([2026,2025,2024,2023,2022,2021,2020,2019,2018,2017].map(function (y) {
        return {n: String(y), v: String(y)};
    }))
};
const AREA = {
    key: "area",
    name: "地区",
    value: [{n: "全部", v: ""}].concat(["中国大陆","香港","台湾","美国","法国","英国","日本","韩国","德国","泰国"].map(function (a) {
        return {n: a, v: a};
    }))
};
const SORT = {
    key: "by",
    name: "排序",
    value: [{n: "默认", v: ""}, {n: "月热门", v: "hits_month"}]
};
const FILTERS = {
    "1": [subFilter([["6","动作片"],["7","喜剧片"],["8","爱情片"],["9","科幻片"],["10","恐怖片"],
        ["11","剧情片"],["12","战争片"],["31","动画片"],["29","纪录片"],["26","考驾照"]]), YEAR, AREA, SORT],
    "2": [subFilter([["13","国产剧"],["14","港剧"],["15","日剧"],["16","欧美剧"],["23","韩剧"],
        ["22","越南剧"],["21","泰剧"],["30","海外剧"],["20","台剧"]]), YEAR, AREA, SORT],
    "4": [YEAR, AREA, SORT],
    "3": [YEAR, AREA, SORT],
    "37": [subFilter([["46","有声动漫"],["45","成长逆袭"],["44","女频恋爱"],["43","反转爽剧"],
        ["42","古装仙侠"],["41","年代穿越"],["40","脑洞悬疑"],["39","现代都市"],["36","爽文短剧"]]), YEAR, AREA, SORT]
};

/* ---------------- 基础工具 ---------------- */
function decode(s) {
    return String(s || "")
        .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); })
        .replace(/&#x([0-9a-f]+);/gi, function (m, n) { return String.fromCharCode(parseInt(n, 16)); })
        .replace(/&quot;/g, "\"")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&nbsp;/g, " ")
        .trim();
}
function stripTags(s) {
    return decode(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}
function attr(tag, name) {
    const m = new RegExp("(?:^|[\\s<])" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+))", "i").exec(tag || "");
    return m ? decode(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || ""))) : "";
}
function rawErr(e) {
    const s = String(e && e.message || e || "未知错误");
    return s.length > 140 ? s.slice(0, 140) : s;
}
function errText(e) {
    return rawErr(e) + (lastAttempts ? " [" + lastAttempts + "]" : "");
}
function diagItem(stage, e, pg) {
    const msg = stage + ": " + errText(e);
    lastDiag = msg.replace(/</g, "[").replace(/>/g, "]");
    return {
        vod_id: pg > 1 ? ("kpkuang-diag-p" + pg) : "kpkuang-diag",
        vod_name: "⚠ 看片狂人" + stage + "失败·点开看",
        vod_pic: "",
        vod_remarks: rawErr(e).slice(0, 50)
    };
}
function diagPage(pg, stage, e) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {
        list: [diagItem(stage, e, page)],
        page: page,
        pagecount: page,
        limit: 20,
        total: page * 20
    };
}
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: 20, total: (page - 1) * 20};
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") {
        try { return JSON.parse(extend) || {}; } catch (e) { return {}; }
    }
    return extend;
}
function absUrl(u, host) {
    u = decode(u || "");
    if (!u || u.indexOf("data:") === 0 || /^javascript:/i.test(u)) return "";
    if (/^https?:\/\//i.test(u)) return u;
    if (u.indexOf("//") === 0) return "https:" + u;
    if (u.charAt(0) === "/") return host + u;
    return host + "/" + u;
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
    return u.charAt(0) === "/" ? u : ("/" + u);
}
function normalizeHeaders(hdrs) {
    if (!hdrs) return {};
    if (typeof hdrs === "string") {
        try { const o = JSON.parse(hdrs); if (o && typeof o === "object") return o; } catch (e) {}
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
        for (let i = 0; i < arr.length; i++) {
            const kv = String(arr[i]).split(";")[0].trim();
            const eq = kv.indexOf("=");
            if (eq > 0) {
                const k = kv.slice(0, eq).trim();
                if (!/^(?:expires|max-age|path|domain|samesite|secure|httponly)$/i.test(k)) {
                    jar[k] = kv.slice(eq + 1).trim();
                }
            }
        }
    } catch (e) {}
}
function cookieStr(host) {
    const jar = cookieJar[host] || {};
    return Object.keys(jar).map(function (k) { return k + "=" + jar[k]; }).join("; ");
}
function garbled(s) {
    const head = String(s || "").slice(0, 260);
    let bad = 0;
    for (let i = 0; i < head.length; i++) {
        const c = head.charCodeAt(i);
        if (c === 0xFFFD || (c < 32 && c !== 10 && c !== 13 && c !== 9)) bad++;
    }
    return bad > 4;
}
function isCfBlock(html) {
    const head = String(html || "").slice(0, 3500);
    return /Just a moment|challenge-platform|cf-mitigated|Attention Required/i.test(head) &&
        html.indexOf("voddetail") < 0 &&
        html.indexOf("al-playback-config") < 0 &&
        html.indexOf("al-card") < 0 &&
        html.indexOf("fed-list") < 0;
}

function orderedHosts(maxHosts) {
    const now = Date.now();
    const base = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    const idxMap = {};
    base.forEach(function (h, i) { idxMap[h] = i; });
    base.sort(function (a, b) {
        const ba = badHostUntil[a] > now ? 1 : 0;
        const bb = badHostUntil[b] > now ? 1 : 0;
        if (ba !== bb) return ba - bb;
        return idxMap[a] - idxMap[b];
    });
    return maxHosts ? base.slice(0, maxHosts) : base;
}

async function fetchPage(path, budgetMs, refererPath, maxHosts) {
    const deadline = Date.now() + (budgetMs || 6500);
    const hosts = orderedHosts(maxHosts);
    const attempts = [];
    let lastErr = null;

    for (let i = 0; i < hosts.length; i++) {
        const remain = deadline - Date.now();
        if (i > 0 && remain < 800) break;
        const host = hosts[i];
        const tag = host.replace(/^https?:\/\//i, "");
        const t0 = Date.now();
        try {
            let url = host + path;
            let r = null;
            for (let hop = 0; hop < 3; hop++) {
                const headers = {
                    "User-Agent": UA,
                    "Accept-Encoding": "identity",
                    "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
                    "Accept-Language": "zh-CN,zh;q=0.9",
                    "Referer": host + (refererPath || "/")
                };
                const ck = cookieStr(host);
                if (ck) headers["Cookie"] = ck;

                const perMs = Math.max(800, Math.min(deadline - Date.now(), 2800));
                r = await httpFull(url, {headers: headers, timeout: perMs});
                saveCookies(host, r.headers);

                if (r.code >= 300 && r.code < 400) {
                    const loc = getHeader(r.headers, "location").trim();
                    const nextU = absUrl(loc, host);
                    if (nextU && nextU !== url) { url = nextU; continue; }
                }
                if (r.code < 400 && garbled(r.content)) {
                    const h2 = Object.assign({}, headers);
                    delete h2["Accept-Encoding"];
                    r = await httpFull(url, {headers: h2, timeout: Math.max(800, Math.min(deadline - Date.now(), 2800))});
                    saveCookies(host, r.headers);
                }
                break;
            }
            const ms = Date.now() - t0;
            attempts.push(tag + ":" + r.code + "/" + ms + "ms");
            if (r.code === 404) {
                const e404 = new Error("HTTP 404");
                e404.httpCode = 404;
                throw e404;
            }
            if (r.code >= 400) {
                if (r.code === 403 || r.code === 503 || r.code >= 520) badHostUntil[host] = Date.now() + 45000;
                const err = new Error("HTTP " + r.code);
                err.httpCode = r.code;
                throw err;
            }
            if (!r.content || r.content.length < 200) throw new Error("空响应 len=" + (r.content || "").length);
            if (garbled(r.content)) throw new Error("压缩乱码");
            if (isCfBlock(r.content)) {
                const eCf = new Error("CF验证页");
                eCf.isCf = true;
                throw eCf;
            }
            delete badHostUntil[host];
            goodHost = host;
            lastAttempts = attempts.join(" ");
            return {html: r.content, host: host};
        } catch (e) {
            if (e && e.httpCode === 404) {
                lastAttempts = attempts.join(" ");
                throw e; // 404 说明该页码路径本身不存在，无需换镜像白耗时间
            }
            if (!/HTTP|CF验证页/.test(rawErr(e))) {
                badHostUntil[host] = Date.now() + 45000;
                attempts.push(tag + ":" + rawErr(e).slice(0, 32));
            }
            lastErr = e;
        }
    }
    lastAttempts = attempts.join(" ");
    throw lastErr || new Error("请求失败");
}

/* ---------------- 封面与三通道卡片解析 ---------------- */
function normalizePic(raw, host) {
    let u = decode(String(raw || "")).trim();
    if (!u || u.indexOf("placeholder") >= 0 || u.indexOf("data:") === 0 || /blank\.gif|loading\.(?:gif|png)/i.test(u)) {
        return "";
    }
    const dm = /^https?:\/\/(img\d+\.doubanio\.com\/.*)$/i.exec(u);
    if (dm) u = "https://dpic.flixfiend.top/" + dm[1];
    return absUrl(u, host);
}

function pickPic(imgTag, host) {
    let sources = [];
    const raw = attr(imgTag, "data-image-sources");
    if (raw) { try { sources = JSON.parse(raw) || []; } catch (e) { sources = []; } }
    if (!sources.length) {
        sources = [
            attr(imgTag, "data-original"),
            attr(imgTag, "data-src"),
            attr(imgTag, "data-lazy-src"),
            attr(imgTag, "src")
        ];
    }
    let best = "", bestRank = 99;
    sources.forEach(function (u) {
        u = normalizePic(u, host);
        if (!u) return;
        let rank = 4;
        if (u.indexOf(host + "/") === 0 || u.indexOf("/upload/") >= 0) rank = 0;
        else if (u.indexOf("dpic.flixfiend.top") >= 0) rank = 1;
        else if (u.indexOf("media-amazon") >= 0) rank = 2;
        else if (u.indexOf("image.tmdb.org") >= 0) rank = 3;
        if (rank < bestRank) { bestRank = rank; best = u; }
    });
    return best;
}

function parseCards(html, host) {
    const list = [], seen = {};
    const re = /<article\b[^>]*class\s*=\s*["'][^"']*al-card[^"']*["'][^>]*>([\s\S]*?)<\/article>/gi;
    let m;
    while ((m = re.exec(html))) {
        const seg = m[1];
        const idM = /href\s*=\s*["']?\/voddetail\/(\d+)(?:\.html|\/)/i.exec(seg);
        if (!idM || seen[idM[1]]) continue;
        const imgM = /<img\b[^>]*>/i.exec(seg);
        const pic = imgM ? pickPic(imgM[0], host) : "";
        let name = "";
        const tM = /al-card-title[^>]*>(?:<a[^>]*>)?([^<]+)/i.exec(seg);
        if (tM) name = decode(tM[1]);
        if (!name) {
            const aM = /aria-label\s*=\s*["']([^"']+)的更多操作["']/i.exec(seg);
            if (aM) name = decode(aM[1]);
        }
        if (!name && imgM) name = attr(imgM[0], "alt");
        if (!name) continue;
        seen[idM[1]] = 1;
        const rM = /al-remarks[^>]*>\s*([^<]{1,40}?)\s*</i.exec(seg);
        const yM = /text-box[^>]*>\s*(\d{4})\s*</i.exec(seg);
        list.push({
            vod_id: idM[1],
            vod_name: name,
            vod_pic: pic,
            vod_remarks: rM ? decode(rM[1]) : (yM ? yM[1] : "")
        });
    }
    return list;
}

function parseFedCards(html, host) {
    const raw = String(html || "");
    const list = [], seen = {};
    // 兼容任意属性顺序、单/双/无引号、/voddetail/123/ 与 /voddetail/123.html
    const picRe = /<a\b([^>]*class\s*=\s*["']?[^"'>]*fed-list-pics[^"'>]*["']?[^>]*)>/gi;
    let m;
    while ((m = picRe.exec(raw))) {
        const aTag = "<a " + m[1] + ">";
        const href = attr(aTag, "href");
        const idM = /\/voddetail\/(\d+)(?:\.html|\/|$)/i.exec(href);
        if (!idM || seen[idM[1]]) continue;

        const nextPic = raw.indexOf("fed-list-pics", m.index + m[0].length);
        let seg = raw.slice(m.index, nextPic > m.index ? Math.min(nextPic, m.index + 1400) : m.index + 1400);
        const liEnd = seg.search(/<\/li>/i);
        if (liEnd > 0) seg = seg.slice(0, liEnd);

        let pic = pickPic(aTag, host);
        if (!pic) {
            const imgM = /<img\b[^>]*>/i.exec(seg);
            if (imgM) pic = pickPic(imgM[0], host);
        }

        let name = "";
        const ctM = /<span\b[^>]*class\s*=\s*["']?[^"'>]*cinema_title[^"'>]*["']?[^>]*>([\s\S]*?)<\/span>/i.exec(seg);
        if (ctM) name = stripTags(ctM[1]);
        if (!name) {
            const ftM = /<a\b[^>]*class\s*=\s*["']?[^"'>]*fed-list-title[^"'>]*["']?[^>]*>([\s\S]*?)<\/a>/i.exec(seg);
            if (ftM) name = stripTags(ftM[1]);
        }
        if (!name) name = attr(aTag, "title");
        if (!name) {
            const imgM = /<img\b[^>]*>/i.exec(seg);
            if (imgM) name = attr(imgM[0], "alt");
        }
        if (!name) continue;

        let remarks = "";
        const rm = /<span\b[^>]*class\s*=\s*["']?[^"'>]*(?:fed-list-remarks|fed-list-name|fed-list-score)[^"'>]*["']?[^>]*>([\s\S]*?)<\/span>/i.exec(seg);
        if (rm) remarks = stripTags(rm[1]);

        seen[idM[1]] = 1;
        list.push({vod_id: idM[1], vod_name: name, vod_pic: pic, vod_remarks: remarks});
    }
    return list;
}

function parseAnyCards(html, host) {
    const c1 = parseCards(html, host);
    if (c1.length) return c1;
    const c2 = parseFedCards(html, host);
    if (c2.length) return c2;

    // 通道3兜底：全局聚合 /voddetail/{id} 链接
    const raw = String(html || "");
    const list = [], byId = {};
    const aRe = /<a\b([^>]*href\s*=\s*["']?[^"'\s>]*\/voddetail\/(\d+)(?:\.html|\/)?[^"'\s>]*["']?[^>]*)>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = aRe.exec(raw))) {
        const id = m[2];
        const aTag = "<a " + m[1] + ">";
        const inner = m[3] || "";
        const win = raw.slice(Math.max(0, m.index - 200), Math.min(raw.length, m.index + m[0].length + 400));
        let pic = pickPic(aTag, host);
        if (!pic) {
            const im = /<img\b[^>]*>/i.exec(inner) || /<img\b[^>]*>/i.exec(win);
            if (im) pic = pickPic(im[0], host);
        }
        let name = attr(aTag, "title") || stripTags(inner);
        if (/^(?:立即播放|播放|详情|查看详情|更多)$/i.test(name)) name = "";
        if (!byId[id]) {
            if (!name && !pic) continue;
            byId[id] = {vod_id: id, vod_name: name, vod_pic: pic, vod_remarks: ""};
            list.push(byId[id]);
        } else {
            if (!byId[id].vod_name && name) byId[id].vod_name = name;
            if (!byId[id].vod_pic && pic) byId[id].vod_pic = pic;
        }
    }
    return list.filter(function (v) { return v.vod_name; });
}

/* ---------------- 分页解析（自动识别真实下一页 URL 与总页数） ---------------- */
function extractPageNumFromHref(href) {
    const h = String(href || "");
    const m = /\/page\/(\d+)(?:\/|\?|$)/i.exec(h) ||
        /[?&]page=(\d+)(?:&|$)/i.exec(h) ||
        /\/vodtype\/\d+-(\d+)\.html/i.exec(h) ||
        /\/vodtype\/\d+\/index-(\d+)\.html/i.exec(h) ||
        /\/vodshow\/\d+-[^"'/?]*-(\d+)---[^"'/?]*\.html/i.exec(h);
    return m ? parseInt(m[1], 10) : 0;
}

function extractPaging(html, pg) {
    const raw = String(html || "");
    let nextPath = "";
    let maxPage = pg;
    let explicitEnd = false;

    const linkNext = /<link\b[^>]*rel\s*=\s*["']?next["']?[^>]*>/i.exec(raw);
    if (linkNext) {
        const p = toRelPath(attr(linkNext[0], "href"));
        if (p) nextPath = p;
    }

    const navM = /<(?:div|ul|nav)\b[^>]*class\s*=\s*["']?[^"'>]*(?:fed-page-info|al-page|pagination|page-nav|pager)[^"'>]*["']?[^>]*>([\s\S]*?)<\/(?:div|ul|nav)>/i.exec(raw);
    const scope = navM ? navM[1] : raw;

    if (navM) {
        const txtAll = stripTags(navM[1]);
        const frac = /(\d+)\s*\/\s*(\d+)/.exec(txtAll);
        if (frac) {
            const cur = parseInt(frac[1], 10), tot = parseInt(frac[2], 10);
            if (tot > maxPage && tot < 50000) maxPage = tot;
            if (tot > 0 && (pg >= tot || cur >= tot)) explicitEnd = true;
        }
    }

    const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = aRe.exec(scope))) {
        const aTag = "<a " + m[1] + ">";
        const href = attr(aTag, "href");
        if (!href || /^javascript:|#|^\/voddetail\/|^\/vodplay\//i.test(href)) continue;

        const cls = attr(aTag, "class");
        const rel = attr(aTag, "rel");
        const txt = stripTags(m[2]);
        const pNum = extractPageNumFromHref(href);
        const isNextBtn = /\bnext\b/i.test(cls) || /^next$/i.test(rel) || /^(?:下一页|下页|next|»|›|>)$/i.test(txt);

        if (!navM && !pNum && !isNextBtn) continue;

        if (pNum > maxPage && pNum < 50000) maxPage = pNum;
        if (pNum === pg + 1 && !nextPath) nextPath = toRelPath(href);
        if (isNextBtn && !nextPath && (!pNum || pNum > pg)) nextPath = toRelPath(href);
    }

    if (explicitEnd) return {hasMore: false, nextPath: "", maxPage: maxPage};
    if (nextPath || maxPage > pg) return {hasMore: true, nextPath: nextPath, maxPage: Math.max(maxPage, pg + 1)};
    return {hasMore: null, nextPath: "", maxPage: pg};
}

function isDuplicateOfFirst(list, firstIds) {
    if (!firstIds || !list.length) return false;
    let dup = 0;
    for (let i = 0; i < list.length; i++) {
        if (firstIds[list[i].vod_id]) dup++;
    }
    return dup >= Math.max(1, Math.ceil(list.length * 0.75));
}

function buildCategoryCandidates(id, page, ext, cacheKey) {
    const out = [];
    const add = function (p, mode) {
        if (!p) return;
        for (let i = 0; i < out.length; i++) if (out[i].path === p) return;
        out.push({path: p, mode: mode});
    };

    const hasFilter = Boolean(ext.year || ext.area || ext.by);
    const qs = ["page=" + page];
    if (ext.year) qs.push("year=" + encodeURIComponent(ext.year));
    if (ext.area) qs.push("area=" + encodeURIComponent(ext.area));
    if (ext.by) qs.push("by=" + encodeURIComponent(ext.by));
    const vodshowQuery = "/vodshow/" + id + ".html?" + qs.join("&");
    const vodshowDash = "/vodshow/" + id + "-" + encodeURIComponent(ext.area || "") + "-" +
        encodeURIComponent(ext.by || "") + "------" + page + "---" + encodeURIComponent(ext.year || "") + ".html";
    const vodtypePath = page === 1 ? ("/vodtype/" + id + "/") : ("/vodtype/" + id + "/page/" + page + "/");
    const vodtypeDash = page === 1 ? "" : ("/vodtype/" + id + "-" + page + ".html");

    // 1. 翻页最高优先级：直接使用上一页 HTML 分页栏抓到的真实下一页链接
    if (page > 1 && nextPageCache[cacheKey + ":" + page]) {
        const cachedNext = nextPageCache[cacheKey + ":" + page];
        add(cachedNext, cachedNext.indexOf("/vodshow/") === 0 ? "vodshow" : "vodtype");
    }

    const vodshowAllowed = hasFilter || Date.now() >= vodshowDeadUntil;
    const preferVodtype = !hasFilter && modeCache[cacheKey] === "vodtype";

    if (hasFilter) {
        add(vodshowQuery, "vodshow");
        add(vodshowDash, "vodshow");
        add(vodtypePath, "vodtype");
        if (vodtypeDash) add(vodtypeDash, "vodtype");
        return out;
    }

    if (preferVodtype || !vodshowAllowed) {
        add(vodtypePath, "vodtype");
        if (vodtypeDash) add(vodtypeDash, "vodtype");
        if (vodshowAllowed) {
            add(vodshowQuery, "vodshow");
            add(vodshowDash, "vodshow");
        }
    } else {
        add(vodshowQuery, "vodshow");
        add(vodtypePath, "vodtype");
        if (vodtypeDash) add(vodtypeDash, "vodtype");
        add(vodshowDash, "vodshow");
    }
    return out;
}

/* ---------------- 详情解析 ---------------- */
function b64decode(s) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "", buf = 0, bits = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s.charAt(i);
        if (c === "=") break;
        const v = chars.indexOf(c);
        if (v < 0) continue;
        buf = (buf << 6) | v;
        bits += 6;
        if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 0xFF); }
    }
    try { return decodeURIComponent(escape(out)); } catch (e) { return out; }
}

function parseDetail(html, vid, host) {
    const nameM = /<h1[^>]*>([^<]+)<\/h1>/.exec(html);
    const name = nameM ? decode(nameM[1]) : ("看片狂人 " + vid);
    let pic = "";
    const imgM = /<img[^>]*class="al-poster"[^>]*>/i.exec(html) || /<img[^>]*data-image-sources[^>]*>/i.exec(html);
    if (imgM) pic = pickPic(imgM[0], host);
    const lines = [];
    const panelRe = /id="al-line-\d+"[^>]*data-label="([^"]+)"[^>]*data-total="(\d+)"[^>]*>([\s\S]*?)(?=id="al-line-\d+"|<\/section>)/gi;
    let pm;
    while ((pm = panelRe.exec(html))) {
        const eps = [], seenEp = {};
        const epRe = /<a class="al-episode" href="\/vodplay\/(\d+)-(\d+)-(\d+)\.html"[^>]*>([\s\S]*?)<\/a>/gi;
        let em;
        while ((em = epRe.exec(pm[3]))) {
            const key = em[2] + "-" + em[3];
            if (seenEp[key]) continue;
            seenEp[key] = 1;
            let epName = stripTags(em[4]).replace(/\s*\d+ 个服务器.*$/, "").trim();
            if (!epName) epName = "第" + em[3] + "集";
            eps.push(epName.replace(/[$#]/g, " ") + "$" + vid + "|" + em[2] + "|" + em[3]);
        }
        const total = parseInt(pm[2]) || eps.length;
        if (eps.length && total > eps.length) {
            const sids = {};
            eps.forEach(function (e) { sids[e.split("|")[1]] = 1; });
            const sidKeys = Object.keys(sids);
            if (sidKeys.length === 1) {
                const nameByNid = {};
                eps.forEach(function (e) {
                    const p = e.split("$");
                    nameByNid[p[1].split("|")[2]] = p[0];
                });
                const full = [];
                const cap = Math.min(total, 1500);
                for (let n = 1; n <= cap; n++) {
                    full.push((nameByNid[n] || ("第" + n + "集")) + "$" + vid + "|" + sidKeys[0] + "|" + n);
                }
                lines.push({name: decode(pm[1]), eps: full});
            } else lines.push({name: decode(pm[1]), eps: eps});
        } else if (eps.length) lines.push({name: decode(pm[1]), eps: eps});
    }
    if (!lines.length) {
        const eps = [], seenEp = {};
        const epRe = /href="\/vodplay\/(\d+)-(\d+)-(\d+)\.html"/gi;
        let em;
        while ((em = epRe.exec(html))) {
            if (em[2] === "0" && em[3] === "0") continue;
            const key = em[2] + "-" + em[3];
            if (seenEp[key]) continue;
            seenEp[key] = 1;
            eps.push("播放" + (eps.length + 1) + "$" + vid + "|" + em[2] + "|" + em[3]);
        }
        if (eps.length) lines.push({name: "在线播放", eps: eps});
    }
    const GOOD = ["IK影视", "奇缘云", "720高清云", "萌动次元", "菲菲云", "红牛云", "极映云", "睿映HD", "星光云"];
    const BAD = ["电影天堂", "高清资源库", "无极云播", "闪电云", "U咖云", "少年HD", "萌果云", "量子云", "豆包HD", "超清线路", "暴风SD", "VIP解析"];
    function rank(n) {
        const g = GOOD.indexOf(n); if (g >= 0) return g;
        if (/VIP解析/.test(n)) return 120;
        const b = BAD.indexOf(n); if (b >= 0) return 100 + b;
        return 50;
    }
    lines.sort(function (a, b) { return rank(a.name) - rank(b.name); });
    lineCache[vid] = lines.map(function (l) {
        const m = /\$(\d+)\|(\d+)\|/.exec(l.eps[0] || "");
        return {name: l.name, sid: m ? m[2] : ""};
    }).filter(function (l) { return l.sid; });
    const descM = /简介\s*<\/[^>]+>([\s\S]{0,600}?)<section/.exec(html);
    return {
        vod_id: vid,
        vod_name: name,
        vod_pic: pic,
        vod_remarks: "",
        vod_content: descM ? stripTags(descM[1]).slice(0, 500) : "",
        vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
        vod_play_url: lines.map(function (l) { return l.eps.join("#"); }).join("$$$")
    };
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
        const id = ext.sub ? String(ext.sub) : String(tid || "1");
        const cacheKey = id + "|" + (ext.year || "") + "|" + (ext.area || "") + "|" + (ext.by || "");
        const candidates = buildCategoryCandidates(id, page, ext, cacheKey);
        const deadline = Date.now() + 8500;
        const firstIds = page > 1 ? firstIdsCache[cacheKey] : null;
        let lastErr = null;
        let allEndSignal = true;

        for (let i = 0; i < candidates.length; i++) {
            const remain = deadline - Date.now();
            if (i > 0 && remain < 1200) break;
            const cand = candidates[i];
            const isQuickProbe = cand.mode === "vodshow" && i === 0 && candidates.length > 1;
            const stepBudget = isQuickProbe ? Math.min(2600, remain) : Math.min(5500, remain);
            const maxHosts = isQuickProbe ? 1 : (page > 1 ? 2 : 3);
            const ref = page > 1 ? ("/vodtype/" + id + "/") : "/";

            try {
                const r = await fetchPage(cand.path, stepBudget, ref, maxHosts);
                const list = parseAnyCards(r.html, r.host);
                if (!list.length) {
                    lastErr = new Error("列表为空 " + cand.path);
                    continue;
                }
                if (page > 1 && isDuplicateOfFirst(list, firstIds)) {
                    lastErr = new Error("与第1页重复 " + cand.path);
                    continue;
                }

                if (page === 1) {
                    const idSet = {};
                    list.forEach(function (v) { idSet[v.vod_id] = 1; });
                    firstIdsCache[cacheKey] = idSet;
                }
                modeCache[cacheKey] = cand.mode;

                const paging = extractPaging(r.html, page);
                let nextPath = paging.nextPath;
                if (!nextPath && cand.mode === "vodtype" && paging.hasMore !== false) {
                    nextPath = "/vodtype/" + id + "/page/" + (page + 1) + "/";
                }
                if (nextPath) nextPageCache[cacheKey + ":" + (page + 1)] = nextPath;

                const hasMore = paging.hasMore !== null ? paging.hasMore : (list.length >= 12 || page === 1);
                const pc = hasMore ? Math.max(paging.maxPage || (page + 1), page + 1) : page;
                const lim = Math.max(list.length, 1);
                return {
                    list: list,
                    page: page,
                    pagecount: pc,
                    limit: lim,
                    total: hasMore ? pc * lim : (page - 1) * lim + list.length
                };
            } catch (e) {
                lastErr = e;
                if (cand.mode === "vodshow" && (e.isCf || e.httpCode === 403 || e.httpCode === 503)) {
                    vodshowDeadUntil = Date.now() + 180000;
                }
                if (!(e && e.httpCode === 404)) allEndSignal = false;
            }
        }

        // 翻页命中 404 或与第 1 页重复/空列表时视为到达末页，正常收尾不弹失败
        if (page > 1 && (allEndSignal || /404|重复|列表为空/.test(rawErr(lastErr)))) {
            return emptyPage(page);
        }
        return diagPage(page, "分类", lastErr || new Error("分页加载失败"));
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        if (vid.indexOf("kpkuang-diag") === 0) {
            return {
                list: [{
                    vod_id: vid,
                    vod_name: "⚠ 看片狂人诊断",
                    vod_pic: "",
                    vod_remarks: "点绿色简介看全文",
                    vod_content: lastDiag || ("暂无详情 [" + lastAttempts + "]"),
                    vod_play_from: "诊断",
                    vod_play_url: "无播放$kpkuang-diag"
                }]
            };
        }
        try {
            if (!/^\d+$/.test(vid)) throw new Error("详情id非法: " + vid);
            const r = await fetchPage("/voddetail/" + vid + ".html", 8000, "/");
            const d = parseDetail(r.html, vid, r.host);
            if (!d.vod_play_url) throw new Error("详情无播放线路");
            return {list: [d]};
        } catch (e) {
            const d = diagItem("详情", e, 1);
            d.vod_content = lastDiag;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$kpkuang-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        try {
            const url = "https://kpdata.flixfiend.top/esearch/index?kw=" +
                encodeURIComponent(keyword) + "&callback=cb&ts=" + Date.now();
            const r = await httpFull(url, {
                timeout: 4500,
                headers: {"User-Agent": UA, "Accept-Encoding": "identity", "Referer": goodHost + "/"}
            });
            if (r.code >= 400) throw new Error("HTTP " + r.code);
            const jm = /\{[\s\S]*\}/.exec(r.content || "");
            if (!jm) throw new Error("搜索空响应");
            const j = JSON.parse(jm[0]);
            const arr = j.js ? JSON.parse(b64decode(j.js)) : [];
            const list = arr.map(function (it) {
                const d = it.data || {};
                return {
                    vod_id: String(it.id),
                    vod_name: d.vod_name || "",
                    vod_pic: pickPic('<img data-image-sources="' +
                        JSON.stringify([d.vod_douban_cover, d.vod_pic, d.vod_imdb_poster]
                            .filter(Boolean)).replace(/"/g, "&quot;") + '">', goodHost),
                    vod_remarks: [d.vod_year, d.vod_area].filter(Boolean).join(" ")
                };
            }).filter(function (v) { return v.vod_name; });
            const size = 40;
            const slice = list.slice((page - 1) * size, page * size);
            return {
                list: slice,
                page: page,
                pagecount: list.length > page * size ? 999 : page,
                limit: size,
                total: list.length
            };
        } catch (e) {
            return isQuick ? emptyPage(page) : diagPage(page, "搜索", e);
        }
    },
    async playerContent(flag, id) {
        const deadline = Date.now() + 9500;
        try {
            const parts = String(id || "").split("|");
            if (parts.length !== 3 || !parts.every(function (p) { return /^\d+$/.test(p); })) {
                throw new Error("选集id非法: " + id);
            }
            const vid = parts[0], nid = parts[2];
            const sids = [parts[1]];
            (lineCache[vid] || []).forEach(function (l) {
                if (sids.indexOf(l.sid) < 0) sids.push(l.sid);
            });
            let lastErr = null;
            for (let k = 0; k < Math.min(sids.length, 4); k++) {
                if (deadline - Date.now() < 1200) break;
                try {
                    const path = "/vodplay/" + vid + "-" + sids[k] + "-" + nid + ".html?embed=1";
                    const r = await fetchPage(path, Math.min(4000, deadline - Date.now()),
                        "/voddetail/" + vid + ".html");
                    const cm = /id="al-playback-config"[^>]*>([\s\S]*?)<\/script>/.exec(r.html);
                    if (!cm) throw new Error("播放配置缺失");
                    const cfg = JSON.parse(cm[1]);
                    let url = cfg.url || "";
                    if (!url && cfg.frameUrl) {
                        const um = /[?&]url=([^&]+)/.exec(cfg.frameUrl);
                        url = um ? decodeURIComponent(um[1]) : cfg.frameUrl;
                    }
                    if (!url) throw new Error("播放地址为空");
                    if (!/\.(m3u8|mp4|flv)(\?|$)/i.test(url)) {
                        try {
                            const er = await httpFull(url, {
                                timeout: 2500,
                                headers: {"User-Agent": UA, "Accept-Encoding": "identity", "Referer": r.host + "/"}
                            });
                            const mm = /https?:[^"'\\ ]+\.m3u8[^"'\\ ]*/.exec(
                                String(er.content || "").replace(/\\\//g, "/"));
                            if (mm) url = mm[0];
                            else if (k + 1 < Math.min(sids.length, 4)) continue;
                            else return {parse: 1, jx: 0, url: url, header: {"User-Agent": UA, "Referer": r.host + "/"}};
                        } catch (e) {
                            if (k + 1 < Math.min(sids.length, 4)) continue;
                            return {parse: 1, jx: 0, url: url, header: {"User-Agent": UA, "Referer": r.host + "/"}};
                        }
                    }
                    if (/\.m3u8(\?|$)/i.test(url) && deadline - Date.now() > 1500) {
                        try {
                            const pr = await httpFull(url, {
                                timeout: 2200,
                                headers: {"User-Agent": UA, "Accept-Encoding": "identity", "Referer": r.host + "/"}
                            });
                            if (pr.code >= 400 || String(pr.content || "").indexOf("#EXT") < 0) {
                                throw new Error("线路探活 HTTP " + pr.code);
                            }
                        } catch (e) {
                            lastErr = e;
                            if (k + 1 < Math.min(sids.length, 4)) continue;
                            if (!lineCache[vid]) {
                                return {parse: 0, jx: 0, url: url, header: {"User-Agent": UA, "Referer": r.host + "/"}};
                            }
                            throw e;
                        }
                    }
                    return {parse: 0, jx: 0, url: url, header: {"User-Agent": UA, "Referer": r.host + "/"}};
                } catch (e) { lastErr = e; }
            }
            throw lastErr || new Error("全部线路失败");
        } catch (e) {
            return {
                parse: 0,
                jx: 0,
                url: "",
                msg: "看片狂人播放失败(10s内): " + errText(e) + "，请切备用线路/换源"
            };
        }
    },
    proxy() {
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
