// 追影 zhuiying3.cc TVBox JS 源 v2
// MacCMS 站: 大类 电影/电视剧/动漫/综艺/短剧, 类型/地区/年份/排序筛选嵌套
// 路径(搜索索引实证): /vodtype/{slug}.html /vodshow/{slug}-{area}-{by}-{class}-----{page}---{year}.html
//   /video/{code}.html 详情, /play/{code}-{sid}-{nid}.html 播放, 线路 NB/BD/BF/MD/LZ源
// 官方镜像(发布页 zhuiying.vip): zhuiying1/2/3 .cc/.com 自动切换
// v2: 真机+本出口动态页全空响应(nginx 444 断连, 静态404页/api closed 可回, 疑 WAF/IP拦截);
//     扩镜像 5/6/7(搜索索引实证)+http, 每镜像限时轮换+双UA+cookie回放, 诊断带全部尝试记录
// 规矩: 静态零请求home / pagecount=999 / 失败诊断项 / search≤5s quick回空 / player≤10s
import {dual, httpFull} from "../lib/dual.js";

const HOSTS = ["https://www.zhuiying3.cc", "https://www.zhuiying1.com",
    "https://www.zhuiying2.com", "https://www.zhuiying3.com",
    "https://www.zhuiying1.cc", "https://www.zhuiying2.cc",
    "https://www.zhuiying5.cc", "https://www.zhuiying6.cc", "https://www.zhuiying7.com",
    "https://www.zhuiying5.com", "https://www.zhuiying6.com", "https://www.zhuiying7.cc",
    "https://zhuiying3.cc", "http://www.zhuiying3.cc", "http://www.zhuiying1.com"];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";
const MOBILE_UA = "Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36";
const PROFILES = [
    {"User-Agent": UA, "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", "Referer": "https://zhuiying.vip/"},
    {"User-Agent": MOBILE_UA, "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9", "Referer": "https://zhuiying.vip/"}
];
let cookieJar = "";
let lastDiag = "";
let goodHost = HOSTS[0];

const CLASSES = [
    {type_id: "dianying", type_name: "电影"},
    {type_id: "dianshiju", type_name: "电视剧"},
    {type_id: "dongman", type_name: "动漫"},
    {type_id: "zongyi", type_name: "综艺"},
    {type_id: "duanju", type_name: "短剧"}
];
function vals(list) {
    return [{n: "全部", v: ""}].concat(list.map(function (s) { return {n: s, v: s}; }));
}
const AREAS = ["中国大陆", "中国香港", "中国台湾", "美国", "日本", "韩国", "泰国", "英国", "法国", "德国", "意大利"];
const YEARS = [];
for (let y = 2026; y >= 2000; y--) YEARS.push(String(y));
YEARS.push("90年代", "80年代", "70年代", "其他");
const BY = [{n: "综合排序", v: ""}, {n: "热度最高", v: "hits"}, {n: "最新上线", v: "time"}, {n: "最好评", v: "score"}];
function filtersFor(types) {
    return [
        {key: "class", name: "类型", value: vals(types)},
        {key: "area", name: "地区", value: vals(AREAS)},
        {key: "year", name: "年份", value: vals(YEARS)},
        {key: "by", name: "排序", value: BY}
    ];
}
const FILTERS = {
    "dianying": filtersFor(["剧情", "动作", "喜剧", "爱情", "科幻", "恐怖", "悬疑", "惊悚", "犯罪", "奇幻", "冒险", "战争", "动画", "家庭", "历史", "古装", "武侠", "纪录", "其他"]),
    "dianshiju": filtersFor(["爱情", "古装", "悬疑", "都市", "喜剧", "战争", "剧情", "青春", "历史", "网剧", "奇幻", "冒险", "励志", "犯罪", "商战", "恐怖", "穿越", "农村", "人物", "商业", "生活", "其他"]),
    "dongman": filtersFor(["动漫", "国产动漫", "日本动漫", "欧美动漫", "热血", "奇幻", "冒险", "搞笑", "剧情", "动作", "其他"]),
    "zongyi": filtersFor(["大陆综艺", "港台综艺", "日韩综艺", "欧美综艺", "真人秀", "脱口秀", "音乐", "其他"]),
    "duanju": filtersFor(["短剧", "漫剧", "AI漫剧", "重生民国", "穿越年代", "古装仙侠", "都市脑洞", "其他"])
};

function decode(s) {
    return String(s || "")
        .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); })
        .replace(/&#x([0-9a-f]+);/gi, function (m, n) { return String.fromCharCode(parseInt(n, 16)); })
        .replace(/&quot;/g, "\"").replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
        .trim();
}
function stripTags(s) { return decode(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(); }
function attr(tag, name) {
    const m = new RegExp("(?:^|[\\s<])" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+))", "i").exec(tag || "");
    return m ? decode(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || ""))) : "";
}
function errText(e) {
    const s = String(e && e.message || e || "未知错误");
    return s.length > 160 ? s.slice(0, 160) : s;
}
function diagItem(stage, e) {
    lastDiag = stage + ": " + String(e && e.message || e || "未知错误");
    return {vod_id: "zhuiying-diag",
        vod_name: "⚠ 追影" + stage + "失败 " + errText(e).slice(0, 60),
        vod_pic: "", vod_remarks: lastDiag.slice(0, 120)};
}
function diagPage(pg, stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 36, total: 1};
}
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: 36, total: 0};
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
    if (!u || u.indexOf("data:") === 0) return "";
    if (/^https?:\/\//i.test(u)) return u;
    if (u.indexOf("//") === 0) return "https:" + u;
    if (u.charAt(0) === "/") return host + u;
    return host + "/" + u;
}
function pageResult(list, pg, fullSize) {
    const page = Math.max(1, parseInt(pg) || 1);
    const hasMore = list.length >= fullSize;
    return {list: list, page: page, pagecount: hasMore ? 999 : page,
        limit: fullSize, total: hasMore ? 999 * fullSize : (page - 1) * fullSize + list.length};
}

async function fetchPage(path, budgetMs) {
    const deadline = Date.now() + (budgetMs || 8000);
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    const attempts = [];
    for (let i = 0; i < hosts.length; i++) {
        const remain = deadline - Date.now();
        if (remain < 600) break;
        const headers = Object.assign({}, PROFILES[i % PROFILES.length]);
        if (cookieJar) headers["Cookie"] = cookieJar;
        try {
            const r = await httpFull(hosts[i] + path, {
                headers: headers, timeout: Math.max(600, Math.min(remain, 2200))});
            const sc = r.headers && (r.headers["set-cookie"] || r.headers["Set-Cookie"]);
            if (sc) cookieJar = String(Array.isArray(sc) ? sc[0] : sc).split(";")[0];
            const len = (r.content || "").length;
            if (r.code >= 400) { attempts.push(hosts[i] + " HTTP" + r.code + " len=" + len); continue; }
            if (len < 200 || r.content.trim() === "closed") {
                attempts.push(hosts[i] + " 空响应 code=" + r.code + " len=" + len); continue;
            }
            goodHost = hosts[i];
            return {html: r.content, host: hosts[i]};
        } catch (e) {
            attempts.push(hosts[i] + " " + errText(e).slice(0, 60));
        }
    }
    throw new Error("全部镜像无数据 [" + attempts.join(" | ") + "] path=" + path);
}

/* 列表: 详情链接 /video/{code}.html 锚点, 前后窗口取封面/标题/备注 */
function parseCards(html, host) {
    const list = [], seen = {};
    const re = /<a\b[^>]*href="(?:https?:\/\/[^"/]+)?\/video\/([A-Za-z0-9]+)\.html"[^>]*>/gi;
    let m;
    while ((m = re.exec(html))) {
        const code = m[1];
        if (seen[code]) continue;
        const before = html.slice(Math.max(0, m.index - 1500), m.index);
        const after = html.slice(m.index, m.index + 1200);
        let name = attr(m[0], "title");
        let pic = "";
        const afterImgs = after.match(/<img\b[^>]*>/gi) || [];
        const beforeImgs = before.match(/<img\b[^>]*>/gi) || [];
        const imgTags = afterImgs.concat(beforeImgs.reverse());
        for (let i = 0; i < imgTags.length; i++) {
            const p = absUrl(attr(imgTags[i], "data-original") || attr(imgTags[i], "data-src") || attr(imgTags[i], "src"), host);
            if (p && p.indexOf("load.gif") < 0 && p.indexOf("logo") < 0 && p.indexOf("errorpic") < 0) {
                pic = p;
                if (!name) name = attr(imgTags[i], "alt").replace(/海报$/, "");
                break;
            }
        }
        if (!name) {
            const tM = /^<a\b[^>]*>(?:<[^>]+>)*\s*([^<]{1,60})/.exec(after);
            if (tM) name = decode(tM[1]);
        }
        name = decode(name).replace(/\s+/g, " ");
        if (!name || /^(播放|加追|喜欢|不喜欢|查看更多|立即播放)$/.test(name)) continue;
        seen[code] = 1;
        let remarks = "";
        const note = /(更新至[^\s<]{1,12}|全\d+集|已完结[^\s<]{0,8}|完结|HD|1080P|正片)/.exec(stripTags(after.slice(0, 600)));
        if (note) remarks = note[1];
        list.push({vod_id: code, vod_name: name, vod_pic: pic, vod_remarks: remarks});
    }
    return list;
}

function parseDetail(html, code, host) {
    let name = "";
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    if (h1) name = stripTags(h1[1]);
    if (!name) {
        const t = /<title>([^<]+)<\/title>/.exec(html);
        if (t) name = decode(t[1]).split(/[-_|]/)[0].replace(/免费在线观看|在线观看/g, "").trim();
    }
    let pic = "";
    const og = /property="og:image"[^>]*content="([^"]+)"/.exec(html) || /content="([^"]+)"[^>]*property="og:image"/.exec(html);
    if (og) pic = absUrl(og[1], host);
    if (!pic) {
        const imgM = /<img\b[^>]*>/i.exec(html.slice(0, 20000));
        if (imgM) pic = absUrl(attr(imgM[0], "data-original") || attr(imgM[0], "src"), host);
    }
    let content = "";
    const desc = /name="description"[^>]*content="([^"]+)"/.exec(html);
    if (desc) content = decode(desc[1]);
    const plot = /(?:剧情简介|简介)[\s\S]{0,80}?<[^>]+>([\s\S]{20,2000}?)<\/(?:div|p)>/.exec(html);
    if (plot && stripTags(plot[1]).length > content.length) content = stripTags(plot[1]);
    const yearM = /\b(20\d{2}|19\d{2})\b/.exec(stripTags(html.slice(0, 8000)));

    const lineNames = [];
    const lnRe = /(NB|BD|BF|MD|LZ)源/g;
    let lm;
    while ((lm = lnRe.exec(html))) {
        const n = lm[1] + "源";
        if (lineNames.indexOf(n) < 0) lineNames.push(n);
    }
    const groups = {}, order = [];
    const epRe = new RegExp('href="(?:https?://[^"/]+)?/play/' + code + '-(\\d+)-(\\d+)\\.html"[^>]*>(?:<[^>]+>)*\\s*([^<]*)', "g");
    let em;
    while ((em = epRe.exec(html))) {
        const sid = em[1];
        if (!groups[sid]) { groups[sid] = []; order.push(sid); }
        const key = sid + "|" + em[2];
        if (groups[sid].some(function (e) { return e.key === key; })) continue;
        const epName = decode(em[3]).replace(/[$#]/g, " ").trim() || ("第" + em[2] + "集");
        groups[sid].push({key: key, nid: +em[2], text: epName + "$" + code + "|" + sid + "|" + em[2]});
    }
    order.sort(function (a, b) { return +a - +b; });
    const lines = order.map(function (sid, i) {
        const eps = groups[sid].sort(function (a, b) { return a.nid - b.nid; })
            .map(function (e) { return e.text; });
        return {name: lineNames[i] || ("线路" + sid), eps: eps};
    }).filter(function (l) { return l.eps.length; });
    if (!lines.length) throw new Error("详情无选集 code=" + code);
    const seenName = {};
    lines.forEach(function (l) {
        if (seenName[l.name]) l.name = l.name + "·备";
        seenName[l.name] = 1;
    });
    return {
        vod_id: code, vod_name: name || ("追影 " + code), vod_pic: pic,
        vod_remarks: lines[0].eps.length + "集",
        vod_year: yearM ? yearM[1] : "", vod_area: "",
        vod_director: "", vod_actor: "", vod_content: content,
        vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
        vod_play_url: lines.map(function (l) { return l.eps.join("#"); }).join("$$$")
    };
}

function parsePlayerAaaa(html) {
    const idx = html.indexOf("player_aaaa");
    if (idx < 0) return null;
    const s = html.slice(idx);
    const start = s.indexOf("{");
    if (start < 0) return null;
    let depth = 0, end = -1, inStr = false, esc = false;
    for (let i = start; i < s.length; i++) {
        const c = s[i];
        if (inStr) {
            if (esc) esc = false;
            else if (c === "\\") esc = true;
            else if (c === "\"") inStr = false;
            continue;
        }
        if (c === "\"") inStr = true;
        else if (c === "{") depth++;
        else if (c === "}") { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) return null;
    try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { return null; }
}
function b64decode(s) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "", buf = 0, bits = 0;
    for (let i = 0; i < s.length; i++) {
        const v = chars.indexOf(s[i]);
        if (v < 0) continue;
        buf = (buf << 6) | v; bits += 6;
        if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 255); }
    }
    return out;
}
async function resolveOnce(code, sid, nid, deadline) {
    const remain = deadline - Date.now();
    const page = await fetchPage("/play/" + code + "-" + sid + "-" + nid + ".html",
        Math.min(7000, remain));
    const j = parsePlayerAaaa(page.html);
    if (j && j.url) {
        let url = String(j.url);
        if (j.encrypt === 1) url = unescape(url);
        else if (j.encrypt === 2) url = unescape(b64decode(url));
        if (/^https?:\/\//i.test(url)) return {parse: 0, url: url, referer: page.host + "/"};
    }
    const m3u8 = /https?:\/\/[^\s"'<>]+\.m3u8[^\s"'<>]*/.exec(page.html);
    if (m3u8) return {parse: 0, url: decode(m3u8[0]), referer: page.host + "/"};
    const iframe = /<iframe\b[^>]*src="([^"]+)"/i.exec(page.html);
    if (iframe) return {parse: 1, url: absUrl(iframe[1], page.host), referer: page.host + "/"};
    throw new Error("播放页无直链/iframe len=" + page.html.length);
}
async function resolvePlay(code, sid, nid, deadline) {
    let lastErr = null;
    for (let i = 0; i < 2; i++) {
        if (deadline - Date.now() < 1200) break;
        try { return await resolveOnce(code, sid, nid, deadline); }
        catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("播放解析超时");
}

const logic = {
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        try {
            const page = await fetchPage("/vodshow/dianying-----------.html", 7000);
            return {list: parseCards(page.html, page.host)};
        } catch (e) { return {list: [diagItem("主页", e)]}; }
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const slug = String(tid || "dianying");
        // /vodshow/{slug}-{area}-{by}-{class}-----{page}---{year}.html (12段)
        const seg = [slug, ext.area || "", ext.by || "", ext["class"] || "",
            "", "", "", "", page > 1 ? String(page) : "", "", "", ext.year || ""];
        const path = "/vodshow/" + seg.map(function (s) { return encodeURIComponent(s); }).join("-") + ".html";
        try {
            const r = await fetchPage(path, 8000);
            const list = parseCards(r.html, r.host);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            return pageResult(list, page, 30);
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const code = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        if (code === "zhuiying-diag") {
            return {list: [{vod_id: code, vod_name: "⚠ 追影诊断",
                vod_pic: "", vod_remarks: "诊断",
                vod_content: lastDiag || "暂无诊断记录，先打开任意分类再点诊断条目",
                vod_play_from: "诊断", vod_play_url: "失败$zhuiying-diag"}]};
        }
        try {
            if (!/^[A-Za-z0-9]+$/.test(code)) throw new Error("详情id非法: " + code);
            const r = await fetchPage("/video/" + code + ".html", 8000);
            return {list: [parseDetail(r.html, code, r.host)]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$zhuiying-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        const kw = encodeURIComponent(keyword);
        const seg = [keyword, "", "", "", "", "", "", "", "", "",
            page > 1 ? String(page) : "", "", "", ""];
        const paths = [
            "/vodsearch/" + seg.map(function (s) { return encodeURIComponent(s); }).join("-") + ".html",
            "/vodsearch/" + kw + ".html",
            "/search/" + kw + ".html",
            "/index.php/vod/search/wd/" + kw + ".html"
        ];
        const deadline = Date.now() + 4500;
        let lastErr = null;
        for (let i = 0; i < paths.length; i++) {
            const remain = deadline - Date.now();
            if (remain < 700) break;
            try {
                const r = await fetchPage(paths[i], remain);
                const list = parseCards(r.html, r.host);
                if (list.length) return pageResult(list, page, 30);
                lastErr = new Error("搜索空列表 " + paths[i]);
            } catch (e) { lastErr = e; }
        }
        return isQuick ? emptyPage(page) : diagPage(page, "搜索", lastErr || new Error("搜索失败"));
    },
    async playerContent(flag, id) {
        try {
            const parts = String(id || "").split("|");
            if (parts.length !== 3 || !/^[A-Za-z0-9]+$/.test(parts[0]) ||
                !/^\d+$/.test(parts[1]) || !/^\d+$/.test(parts[2]))
                throw new Error("选集id非法: " + id);
            const res = await resolvePlay(parts[0], parts[1], parts[2], Date.now() + 9500);
            return {parse: res.parse, jx: 0, url: res.url,
                header: {"User-Agent": UA, "Referer": res.referer}};
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "追影播放失败(10s内): " + errText(e) + "，请切备用线路/换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
