// NO视频 novipnoad.cc TVBox JS 源
// 分类对齐站点导航：剧集（港/台/欧美/日/韩/泰/土耳其剧筛选）/电影/动画/综艺/音乐/短片/其他
// 镜像（findno.tv 导航页）：cc/uk/net/us/xyz/com/ca 自动切换
// 播放：详情页 window.playInfo 的 vid/pkey 拼播放器页，交壳 WebView 嗅探（parse:1）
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
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";
let goodHost = "";

const CLASSES = [
    {type_id: "tv", type_name: "剧集"},
    {type_id: "movie", type_name: "电影"},
    {type_id: "anime", type_name: "动画"},
    {type_id: "shows", type_name: "综艺"},
    {type_id: "music", type_name: "音乐"},
    {type_id: "short", type_name: "短片"},
    {type_id: "other", type_name: "其他"}
];
const ORDER_FILTER = {key: "orderby", name: "排序", value: [
    {n: "时间", v: "date"}, {n: "标题", v: "title"}, {n: "浏览量", v: "view"},
    {n: "点赞", v: "like"}, {n: "评论", v: "comment"}
]};
const FILTERS = {
    tv: [
        {key: "sub", name: "地区", value: [
            {n: "全部", v: ""}, {n: "港剧", v: "hongkong"}, {n: "台剧", v: "taiwan"},
            {n: "欧美剧", v: "western"}, {n: "日剧", v: "japan"}, {n: "韩剧", v: "korea"},
            {n: "泰剧", v: "thailand"}, {n: "土耳其剧", v: "turkey"}
        ]},
        ORDER_FILTER
    ]
};
CLASSES.forEach(c => { if (!FILTERS[c.type_id]) FILTERS[c.type_id] = [ORDER_FILTER]; });

function decode(s) {
    return String(s || "")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
        .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
}
function attr(tag, name) {
    const m = new RegExp("(?:^|\\s)" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i").exec(tag || "");
    return m ? decode(m[1] || m[2] || m[3] || "") : "";
}
function isChallenge(html) {
    return /Just a moment|cf-mitigated|challenges\.cloudflare\.com|Attention Required/i.test(html || "");
}
const PROFILES = [
    {"User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
     "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", "Sec-Ch-Ua": '"Chromium";v="136", "Google Chrome";v="136", "Not.A/Brand";v="99"',
     "Sec-Ch-Ua-Mobile": "?0", "Sec-Ch-Ua-Platform": '"Windows"', "Sec-Fetch-Dest": "document",
     "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Site": "same-origin", "Upgrade-Insecure-Requests": "1"},
    {"User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36",
     "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
     "Accept-Language": "zh-CN,zh;q=0.9", "Sec-Ch-Ua-Mobile": "?1", "Sec-Ch-Ua-Platform": '"Android"',
     "Sec-Fetch-Dest": "document", "Sec-Fetch-Mode": "navigate", "Upgrade-Insecure-Requests": "1"},
    {"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
     "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
     "Accept-Language": "zh-CN,zh-Hans;q=0.9"}
];
const cookieJar = {};
function saveCookies(host, headers) {
    try {
        let sc = headers && (headers["set-cookie"] || headers["Set-Cookie"]);
        if (!sc) return;
        if (!Array.isArray(sc)) sc = [sc];
        const jar = cookieJar[host] || (cookieJar[host] = {});
        sc.forEach(c => { const m = /^\s*([^=;]+)=([^;]*)/.exec(String(c)); if (m) jar[m[1]] = m[2]; });
    } catch (e) {}
}
function cookieHeader(host) {
    const jar = cookieJar[host] || {};
    return Object.keys(jar).map(k => k + "=" + jar[k]).join("; ");
}
function preview(html) {
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html || "");
    return "len=" + (html || "").length + " title=" + decode(t ? t[1].replace(/<[^>]+>/g, "") : "").slice(0, 60);
}
async function fetchPage(path, validator) {
    const hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS;
    const errs = [];
    for (let hi = 0; hi < hosts.length; hi++) {
        const host = hosts[hi];
        const profiles = hi === 0 ? PROFILES : [PROFILES[0]];
        for (const prof of profiles) {
            try {
                let url = host + path, r = null, html = "";
                for (let hop = 0; hop < 4; hop++) {
                    const headers = Object.assign({}, prof, {"Referer": host + "/"});
                    const ck = cookieHeader(host);
                    if (ck) headers["Cookie"] = ck;
                    r = await httpFull(url, {headers, timeout: 8000});
                    saveCookies(host, r.headers);
                    html = r.content || "";
                    const loc = r.headers && (r.headers.location || r.headers.Location);
                    if (r.code >= 300 && r.code < 400 && loc) {
                        url = /^https?:\/\//i.test(loc) ? loc : host + (loc.startsWith("/") ? loc : "/" + loc);
                        continue;
                    }
                    break;
                }
                const tag = host.replace("https://www.", "");
                if (r.code >= 400) throw new Error(tag + " HTTP" + r.code + (isChallenge(html) ? " CF验证 " : " ") + preview(html));
                if (isChallenge(html)) throw new Error(tag + " CF验证页 " + preview(html));
                if (validator && !validator(html)) throw new Error(tag + " 无列表 " + preview(html));
                goodHost = host;
                return {host, html};
            } catch (e) {
                const m = String(e && e.message || e);
                if (!errs.includes(m)) errs.push(m);
            }
        }
    }
    throw new Error(errs.join("; "));
}
function picUrl(raw, host) {
    if (!raw) return "";
    let u = raw.replace(/^http:\/\//i, "https://");
    if (u.startsWith("//")) u = "https:" + u;
    if (u.startsWith("/")) u = host + u;
    return u + "@Referer=" + host + "/@User-Agent=" + UA;
}
function parseList(html, host) {
    const out = [], seen = {};
    const blocks = String(html || "").split(/video-item/);
    for (let i = 1; i < blocks.length; i++) {
        const b = blocks[i].slice(0, 4000);
        const a = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>/i.exec(b);
        if (!a) continue;
        const href = decode(a[1] || a[2] || a[3] || "");
        const idm = /(\/[a-z]+\/(?:[a-z]+\/)?\d+\.html)/i.exec(href);
        if (!idm || seen[idm[1]]) continue;
        const img = /<img\s[^>]*>/i.exec(b);
        const pic = img ? (attr(img[0], "data-original") || attr(img[0], "src")) : "";
        let title = attr(a[0], "title");
        if (!title) {
            const h3 = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(b);
            if (h3) title = decode(h3[1].replace(/<[^>]+>/g, ""));
        }
        if (!title) continue;
        seen[idm[1]] = 1;
        const remarkM = /【([^】]*(?:集全|完结|更新|1080P|中字)[^】]*)】\s*$/.exec(title);
        out.push({vod_id: idm[1], vod_name: title, vod_pic: picUrl(pic, host),
            vod_remarks: remarkM ? remarkM[1] : ""});
    }
    if (!out.length) {
        const re = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
        let m;
        while ((m = re.exec(String(html || "")))) {
            const href = decode(m[1] || m[2] || m[3] || "");
            const idm = /(\/[a-z]+\/(?:[a-z]+\/)?\d+\.html)/i.exec(href);
            if (!idm || seen[idm[1]]) continue;
            const win = String(html).slice(Math.max(0, m.index - 500), m.index + 1500);
            const img = /<img\s[^>]*>/i.exec(win);
            const pic = img ? (attr(img[0], "data-original") || attr(img[0], "src")) : "";
            let title = attr(m[0], "title") || decode((m[4] || "").replace(/<[^>]+>/g, ""));
            if (!title) { const h3 = /<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(win); if (h3) title = decode(h3[1].replace(/<[^>]+>/g, "")); }
            if (!title) continue;
            seen[idm[1]] = 1;
            out.push({vod_id: idm[1], vod_name: title, vod_pic: picUrl(pic, host), vod_remarks: ""});
        }
    }
    return out;
}
function diagItem(where, e) {
    const msg = String(e && e.message || e).replace(/</g, "[").replace(/>/g, "]").slice(0, 900);
    return {vod_id: "novipnoad-diag", vod_name: "⚠ NO视频" + where + "失败·点开看",
        vod_pic: "", vod_remarks: "诊断", vod_content: msg};
}
function pageResult(list, pg, hasNext) {
    return {page: pg, pagecount: hasNext ? 999 : pg, limit: list.length || 16,
        total: hasNext ? 99999 : list.length, list};
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") { try { return JSON.parse(extend); } catch (e) { return {}; } }
    return extend;
}

const logic = {
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        try {
            const r = await fetchPage("/", h => parseList(h, "").length > 0);
            return {list: parseList(r.html, r.host).slice(0, 30)};
        } catch (e) { return {list: [diagItem("首页", e)]}; }
    },
    async categoryContent(tid, pg, filter, extend) {
        pg = parseInt(pg) || 1;
        const ext = parseExtend(extend);
        const orderby = ext.orderby || "date";
        let cat = String(tid || "tv");
        if (cat === "tv" && ext.sub) cat = "tv/" + ext.sub;
        const path = "/" + cat + "/page/" + pg + "/?orderby=" + orderby;
        try {
            const r = await fetchPage(path, h => parseList(h, "").length > 0);
            const list = parseList(r.html, r.host);
            const hasNext = /nextpostslink/.test(r.html);
            return pageResult(list, pg, hasNext);
        } catch (e) {
            const d = pageResult([diagItem("分类", e)], pg, false);
            return d;
        }
    },
    async searchContent(wd, quick, pg) {
        pg = parseInt(pg) || 1;
        const path = (pg > 1 ? "/page/" + pg + "/" : "/") + "?s=" + encodeURIComponent(wd || "");
        try {
            const r = await fetchPage(path, h => parseList(h, "").length > 0);
            return pageResult(parseList(r.html, r.host), pg, /nextpostslink/.test(r.html));
        } catch (e) { return pageResult([diagItem("搜索", e)], pg, false); }
    },
    async detailContent(ids) {
        const id = String(Array.isArray(ids) ? ids[0] : ids);
        if (id === "novipnoad-diag") {
            return {list: [{vod_id: id, vod_name: "⚠ NO视频诊断", vod_pic: "",
                vod_play_from: "诊断", vod_play_url: "无播放$diag"}]};
        }
        try {
            const r = await fetchPage(id, h => /playInfo|video-item/.test(h));
            const html = r.html;
            const titleM = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
            const title = titleM ? decode(titleM[1].replace(/<[^>]+>/g, "")) : id;
            const og = /property\s*=\s*["']og:image["'][^>]*content\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i.exec(html);
            const pic = og ? picUrl(decode(og[1] || og[2] || og[3] || ""), r.host) : "";
            const descM = /item-content[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i.exec(html);
            const desc = descM ? decode(descM[1].replace(/<[^>]+>/g, "")) : "";
            const piM = /window\.playInfo\s*=\s*(\{[\s\S]*?\})\s*;/.exec(html);
            let pkey = "", vid = "";
            if (piM) {
                try { const pi = JSON.parse(piM[1]); vid = pi.vid || ""; pkey = pi.pkey || ""; } catch (e) {}
            }
            const eps = [];
            const btnRe = /multilink-btn[^>]*data-vid\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)</gi;
            let bm;
            while ((bm = btnRe.exec(html))) {
                const v = decode(bm[1] || bm[2] || bm[3] || "");
                const name = decode(bm[4].replace(/<[^>]+>/g, "")) || ("第" + (eps.length + 1) + "集");
                if (v) eps.push(name.replace(/[$#]/g, " ") + "$" + v + "|" + pkey + "|" + id + "|" + r.host);
            }
            if (!eps.length && vid) eps.push("播放$" + vid + "|" + pkey + "|" + id + "|" + r.host);
            if (!eps.length) throw new Error("详情页无 playInfo/选集 len=" + html.length);
            return {list: [{vod_id: id, vod_name: title, vod_pic: pic, vod_content: desc,
                vod_play_from: "NO视频", vod_play_url: eps.join("#")}]};
        } catch (e) {
            const d = diagItem("详情", e);
            return {list: [{vod_id: id, vod_name: d.vod_name, vod_pic: "", vod_content: d.vod_content,
                vod_play_from: "诊断", vod_play_url: "无播放$diag"}]};
        }
    },
    async playerContent(flag, id, flags) {
        const parts = String(id || "").split("|");
        const vid = parts[0] || "", pkey = parts[1] || "", detail = parts[2] || "";
        const host = parts[3] || goodHost || HOSTS[0];
        const playerHost = host.replace("://www.", "://player.");
        const url = playerHost + "/v1/?url=" + encodeURIComponent(vid) +
            "&pkey=" + encodeURIComponent(pkey) + "&ref=" + encodeURIComponent(host + detail);
        return {parse: 1, jx: 0, url,
            header: {"User-Agent": UA, "Referer": host + "/", "Origin": host}};
    },
    proxy(params) {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
