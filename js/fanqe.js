// 番茄酱影视 fanqe.cc TVBox JS 源 v1
// MacCMS 站: 大类 电影/电视剧/综艺/动漫/体育, 子类/地区/年份/排序筛选嵌套
// 播放: 详情选集 -> 播放页 player_aaaa -> 按线路换票
//   xiguam3u8(超清2, na:票) GET /noad/parse.php?t= 换 m3u8 (票绑IP, 同机直连无碍)
//   kkytest/kky3(番茄/番茄三) GET /noad/kky_play.php?vid= + X-Kky-Token(player_aaaa.kky)
//   jsm3u8(超清1) 直链 m3u8; yzxm3u8 -> /noad/yzx_play.php?t=
// 线路按网站 tab 原顺序+原名展示,不重排(换票/重试只在 playerContent 内部)
// 规矩: 静态零请求home / pagecount=999 / 失败诊断项 / search≤5s quick回空 / player≤10s
import {dual, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = ["https://fanqe.cc", "https://www.fanqe.cc"];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";
const DOC_HEADERS = {
    "User-Agent": UA,
    "Accept-Encoding": "identity",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"
};
let goodHost = HOSTS[0];

const CLASSES = [
    {type_id: "1", type_name: "电影"},
    {type_id: "2", type_name: "电视剧"},
    {type_id: "3", type_name: "综艺"},
    {type_id: "4", type_name: "动漫"},
    {type_id: "46", type_name: "体育"}
];
function fv(pairs) {
    const out = [{n: "全部", v: ""}];
    for (let i = 0; i < pairs.length; i++) out.push({n: pairs[i][0], v: String(pairs[i][1])});
    return out;
}
const YEAR_FILTER = {key: "year", name: "年份", value: fv([
    ["2026", "2026"], ["2025", "2025"], ["2024", "2024"], ["2023", "2023"],
    ["2022", "2022"], ["2021", "2021"], ["2020年前", "2020年前"],
    ["2010年前", "2010年前"], ["2000年前", "2000年前"]])};
const SORT_FILTER = {key: "by", name: "排序", value: [
    {n: "按最新", v: "time"}, {n: "按最热", v: "hits"}, {n: "按评分", v: "score"}]};
const FILTERS = {
    "1": [
        {key: "sub", name: "类型", value: fv([
            ["动作片", 6], ["喜剧片", 7], ["爱情片", 8], ["悬疑", "c:悬疑"],
            ["科幻片", 9], ["恐怖片", 10], ["剧情片", 11], ["战争片", 12],
            ["记录片", 20], ["动画片", 37], ["悬疑片", 49], ["犯罪片", 50],
            ["灾难片", 51], ["奇幻片", 52]])},
        {key: "area", name: "地区", value: fv([
            ["大陆", "大陆"], ["香港", "香港"], ["台湾", "台湾"], ["美国", "美国"],
            ["韩国", "韩国"], ["日本", "日本"], ["英国", "英国"], ["法国", "法国"],
            ["泰国", "泰国"], ["印度", "印度"], ["加拿大", "加拿大"], ["西班牙", "西班牙"],
            ["俄罗斯", "俄罗斯"], ["德国", "德国"], ["意大利", "意大利"], ["其它", "其它"]])},
        YEAR_FILTER, SORT_FILTER],
    "2": [
        {key: "sub", name: "类型", value: fv([
            ["国产剧", 13], ["香港剧", 14], ["韩国剧", 15], ["欧美剧", 16],
            ["台湾剧", 21], ["日本剧", 22], ["海外剧", 23], ["泰国剧", 24]])},
        YEAR_FILTER, SORT_FILTER],
    "3": [
        {key: "sub", name: "类型", value: fv([
            ["大陆综艺", 25], ["港台综艺", 26], ["日韩综艺", 27], ["欧美综艺", 28]])},
        YEAR_FILTER, SORT_FILTER],
    "4": [
        {key: "sub", name: "类型", value: fv([
            ["国产动漫", 29], ["日韩动漫", 30], ["欧美动漫", 31],
            ["港台动漫", 32], ["海外动漫", 33]])},
        YEAR_FILTER, SORT_FILTER],
    "46": [
        {key: "sub", name: "类型", value: fv([["足球", 47], ["篮球", 48]])},
        YEAR_FILTER, SORT_FILTER]
};

/* ---------------- 基础工具 ---------------- */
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
    return {
        vod_id: "fanqe-diag",
        vod_name: "⚠ 番茄酱影视请求失败（截图发我）",
        vod_pic: "",
        vod_remarks: stage + ": " + errText(e)
    };
}
function diagPage(pg, stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 40, total: 1};
}
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: 40, total: 0};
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
    return {
        list: list, page: page,
        pagecount: hasMore ? 999 : page,
        limit: fullSize,
        total: hasMore ? 999 * fullSize : (page - 1) * fullSize + list.length
    };
}

/* ---------------- 页面拉取（双域名自动测速, 总预算封顶） ---------------- */
// 备用域名自动测速: 新壳并行竞速(硬截止)取最快胜出并记住; 旧壳同步串行短超时逐个试,胜出记住
async function raceHosts(hosts, budgetMs, attempt) {
    const deadline = Date.now() + budgetMs;
    if (!isLegacy() && hosts.length > 1) {
        const race = hosts.slice(0, 3);
        const winner = await new Promise(function (resolve) {
            let settled = 0, lastErr = null, done = false;
            const timer = setTimeout(function () {
                if (!done) { done = true; resolve({err: lastErr || new Error("竞速超时")}); }
            }, budgetMs);
            race.forEach(function (h) {
                attempt(h, budgetMs).then(
                    function (r) { if (!done) { done = true; clearTimeout(timer); resolve(r); } },
                    function (e) {
                        lastErr = e; settled++;
                        if (settled >= race.length && !done) {
                            done = true; clearTimeout(timer); resolve({err: lastErr});
                        }
                    });
            });
        });
        if (winner && !winner.err) return winner;
        let lastErr = winner && winner.err;
        for (let i = 3; i < hosts.length; i++) {
            const remain = deadline - Date.now();
            if (remain < 700) break;
            try { return await attempt(hosts[i], remain); } catch (e) { lastErr = e; }
        }
        throw lastErr || new Error("请求失败");
    }
    let lastErr = null;
    for (let i = 0; i < hosts.length; i++) {
        const remain = deadline - Date.now();
        if (remain < 700) break;
        const perHost = i === hosts.length - 1 ? remain : Math.min(remain, 3500);
        try { return await attempt(hosts[i], Math.max(700, perHost)); }
        catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("请求失败");
}
async function fetchPage(path, budgetMs, headers) {
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    const out = await raceHosts(hosts, budgetMs || 8000, async function (host, ms) {
        const r = await httpFull(host + path, {
            headers: Object.assign({}, DOC_HEADERS, headers || {}),
            timeout: ms
        });
        if (r.code >= 400) throw new Error("HTTP " + r.code);
        if (!r.content || r.content.length < 200) throw new Error("空响应 len=" + (r.content || "").length);
        return {html: r.content, host: host};
    });
    goodHost = out.host;
    return out;
}
async function fetchJSON(host, path, budgetMs, headers) {
    const r = await httpFull(host + path, {
        headers: Object.assign({}, DOC_HEADERS, {"Accept": "application/json, */*"}, headers || {}),
        timeout: Math.max(800, budgetMs || 4000)
    });
    if (r.code >= 400) throw new Error("HTTP " + r.code);
    return JSON.parse(r.content);
}

/* ---------------- 列表解析 ---------------- */
function parseCards(html, host) {
    const list = [];
    const seen = {};
    const re = /<a\b[^>]*class="[^"]*public-list-exp[^"]*"[^>]*>/gi;
    let m;
    while ((m = re.exec(html))) {
        const href = attr(m[0], "href");
        const idM = /\/vod\/detail\/id\/(\d+)\.html/.exec(href);
        if (!idM || seen[idM[1]]) continue;
        const seg = html.slice(m.index, m.index + 2200);
        const imgM = /<img\b[^>]*>/i.exec(seg);
        let pic = "", name = attr(m[0], "title");
        if (imgM) {
            pic = absUrl(attr(imgM[0], "data-src") || attr(imgM[0], "src"), host);
            if (!name) name = attr(imgM[0], "alt").replace(/(封面图|封面背景|海报图片)$/, "");
        }
        if (!name) {
            const tM = /class="[^"]*time-title[^"]*"[^>]*>([^<]+)</.exec(seg);
            if (tM) name = decode(tM[1]);
        }
        if (!name) continue;
        seen[idM[1]] = 1;
        let remarks = "";
        const prb = /public-list-prb[^>]*>\s*([^<]{1,30}?)\s*</.exec(seg);
        if (prb) remarks = decode(prb[1]);
        if (!remarks) {
            const sub = /public-list-subtitle[^>]*>\s*([^<]{1,40}?)\s*</.exec(seg);
            if (sub) remarks = decode(sub[1]);
        }
        list.push({vod_id: idM[1], vod_name: name, vod_pic: pic, vod_remarks: remarks});
    }
    return list;
}

/* ---------------- 详情解析 ---------------- */
function metaLine(html, label) {
    const re = new RegExp("<strong[^>]*>\\s*" + label + "\\s*:\\s*</strong>([\\s\\S]*?)</div>");
    const m = re.exec(html);
    if (!m) return "";
    return stripTags(m[1].replace(/<span class="slash">\/<\/span>/g, "/")).replace(/\s*\/\s*$/, "");
}
function parseDetail(html, vid, host) {
    const nameM = /<h1 class="slide-info-title[^"]*">([\s\S]*?)<\/h1>/.exec(html);
    const titleM = /<title>([^<]+)<\/title>/.exec(html);
    const name = nameM ? stripTags(nameM[1])
        : (titleM ? decode(titleM[1]).split(" - ")[0] : ("番茄酱 " + vid));
    let pic = "";
    const picM = /detail-pic">[\s\S]{0,400}?<img\b[^>]*>/i.exec(html);
    if (picM) pic = absUrl(attr(picM[0], "data-src") || attr(picM[0], "src"), host);
    const remarks = metaLine(html, "备注");
    const director = metaLine(html, "导演");
    const actor = metaLine(html, "演员");
    let content = "";
    const plotM = /fq-detail-plot[\s\S]{0,200}?<div class="text"[^>]*>([\s\S]*?)<\/div>/.exec(html)
        || /<meta name="description" content="([^"]*)"/.exec(html);
    if (plotM) content = stripTags(plotM[1]);
    const yearM = /\/vod\/show\/id\/\d+\/year\/(\d{4})\.html/.exec(html);
    const areaM = /\/vod\/search\/area\/([^"/]+)\.html/.exec(html);

    // 线路 tab(data-form+名) 与选集 box 按顺序一一对应
    const tabs = [];
    const tabRe = /<a data-form="([^"]+)" class="vod-playerUrl[^"]*">([\s\S]*?)<\/a>/g;
    let tm;
    while ((tm = tabRe.exec(html))) {
        const label = stripTags(tm[2].split("<span")[0]).trim();
        tabs.push({from: tm[1], name: label || tm[1]});
    }
    const boxes = html.split("anthology-list-box").slice(1);
    const lines = [];
    for (let i = 0; i < boxes.length; i++) {
        const eps = [];
        const epRe = /href="\/index\.php\/vod\/play\/id\/(\d+)\/sid\/(\d+)\/nid\/(\d+)\.html"[^>]*>([\s\S]*?)<\/a>/g;
        let em;
        while ((em = epRe.exec(boxes[i]))) {
            const epName = stripTags(em[4]).replace(/[$#]/g, " ") || ("第" + em[3] + "集");
            eps.push(epName + "$" + em[1] + "|" + em[2] + "|" + em[3]);
        }
        if (!eps.length) continue;
        const tab = tabs[i] || {from: "", name: "线路" + (i + 1)};
        lines.push({from: tab.from, name: tab.name, eps: eps});
    }
    if (!lines.length) throw new Error("详情无选集 vid=" + vid);
    // 线路保持网站 tab 原顺序,不置顶任何线路
    const seenName = {};
    lines.forEach(function (l) {
        if (seenName[l.name]) l.name = l.name + "·" + l.from;
        seenName[l.name] = 1;
    });
    return {
        vod_id: vid,
        vod_name: name,
        vod_pic: pic,
        vod_remarks: remarks,
        vod_year: yearM ? yearM[1] : "",
        vod_area: areaM ? decodeURIComponent(areaM[1]) : "",
        vod_director: director,
        vod_actor: actor,
        vod_content: content,
        vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
        vod_play_url: lines.map(function (l) { return l.eps.join("#"); }).join("$$$")
    };
}

/* ---------------- 播放换票 ---------------- */
function parsePlayerAaaa(html) {
    const idx = html.indexOf("var player_aaaa=");
    if (idx < 0) throw new Error("播放页无 player_aaaa");
    const s = html.slice(idx + 16);
    let depth = 0, end = -1;
    for (let i = 0; i < s.length; i++) {
        if (s[i] === "{") depth++;
        else if (s[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) throw new Error("player_aaaa 解析失败");
    return JSON.parse(s.slice(0, end + 1));
}
async function resolveOnce(vid, sid, nid, deadline) {
    const remain = function () { return deadline - Date.now(); };
    const playPath = "/index.php/vod/play/id/" + vid + "/sid/" + sid + "/nid/" + nid + ".html";
    const page = await fetchPage(playPath, Math.min(5000, remain()));
    const j = parsePlayerAaaa(page.html);
    const url = String(j.url || "");
    const from = String(j.from || "");
    if (/^https?:\/\//i.test(url)) return {url: url, host: page.host};
    if (/^na:(xiguam3u8|dyttm3u8):/.test(url) || from === "yzxm3u8") {
        const ep = from === "yzxm3u8" ? "/noad/yzx_play.php?t=" : "/noad/parse.php?t=";
        const r = await fetchJSON(page.host, ep + encodeURIComponent(url), Math.min(4000, remain()),
            {"Referer": page.host + playPath});
        if (r && r.code === 200 && /^https?:\/\//i.test(r.url || "")) return {url: r.url, host: page.host};
        throw new Error("换票失败 " + from + " code=" + (r && r.code) + " " + (r && r.msg || ""));
    }
    if (j.kky || from.indexOf("kky") === 0) {
        let token = String(j.kky || "");
        for (let attempt = 0; attempt < 2; attempt++) {
            const r = await fetchJSON(page.host, "/noad/kky_play.php?vid=" + encodeURIComponent(url),
                Math.min(4000, remain()),
                {"Referer": page.host + playPath, "X-Kky-Token": token});
            if (r && r.code === 200 && /^https?:\/\//i.test(r.url || "")) return {url: r.url, host: page.host};
            if (r && r.code === 403 && r.msg === "token" && attempt === 0) {
                const meta = await fetchJSON(page.host, playPath + "?meta=1", Math.min(3000, remain()),
                    {"Referer": page.host + playPath});
                token = String((meta && meta.kky) || "");
                if (!token) break;
                continue;
            }
            throw new Error("kky换票失败 code=" + (r && r.code) + " " + (r && r.msg || ""));
        }
        throw new Error("kky换票失败 token");
    }
    throw new Error("未知线路 from=" + from + " url=" + url.slice(0, 40));
}
async function resolvePlay(vid, sid, nid, deadline) {
    let lastErr = null;
    for (let i = 0; i < 2; i++) {
        if (deadline - Date.now() < 1200) break;
        try { return await resolveOnce(vid, sid, nid, deadline); }
        catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("播放解析超时");
}

/* ---------------- logic ---------------- */
const logic = {
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        try {
            const page = await fetchPage("/index.php/vod/show/id/1.html", 6000);
            return {list: parseCards(page.html, page.host)};
        } catch (e) { return {list: [diagItem("主页", e)]}; }
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        let id = String(tid || "1");
        let cls = "";
        if (ext.sub) {
            if (String(ext.sub).indexOf("c:") === 0) cls = String(ext.sub).slice(2);
            else id = String(ext.sub);
        }
        let path = "/index.php/vod/show/";
        if (ext.area) path += "area/" + encodeURIComponent(ext.area) + "/";
        if (ext.by) path += "by/" + encodeURIComponent(ext.by) + "/";
        if (cls) path += "class/" + encodeURIComponent(cls) + "/";
        path += "id/" + encodeURIComponent(id) + "/";
        if (ext.year) path += "year/" + encodeURIComponent(ext.year) + "/";
        if (page > 1) path += "page/" + page + "/";
        path = path.replace(/\/$/, "") + ".html";
        try {
            const r = await fetchPage(path, 8000);
            const list = parseCards(r.html, r.host);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            return pageResult(list, page, 40);
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (!/^\d+$/.test(vid)) throw new Error("详情id非法: " + vid);
            const r = await fetchPage("/index.php/vod/detail/id/" + vid + ".html", 8000);
            return {list: [parseDetail(r.html, vid, r.host)]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$fanqe-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        let path = "/index.php/vod/search/wd/" + encodeURIComponent(keyword);
        if (page > 1) path += "/page/" + page;
        path += ".html";
        try {
            const r = await fetchPage(path, 4500);
            return pageResult(parseCards(r.html, r.host), page, 30);
        } catch (e) { return isQuick ? emptyPage(page) : diagPage(page, "搜索", e); }
    },
    async playerContent(flag, id) {
        try {
            const parts = String(id || "").split("|");
            if (parts.length !== 3 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1]) || !/^\d+$/.test(parts[2]))
                throw new Error("选集id非法: " + id);
            const res = await resolvePlay(parts[0], parts[1], parts[2], Date.now() + 9500);
            return {
                parse: 0, jx: 0, url: res.url,
                header: {"User-Agent": UA, "Referer": res.host + "/"}
            };
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "番茄酱影视播放失败(10s内): " + errText(e) + "，请切备用线路/换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
