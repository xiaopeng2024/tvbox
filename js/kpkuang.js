// 看片狂人 kpkuang.fyi TVBox JS 源 v4 封面选国内可达源+分页扩容
// MacCMS 站: 大类 电影/连续剧/动漫/综艺/短剧, 子类/年份/地区/排序筛选嵌套
// 列表走 /vodtype/{id}/ 卡片切片分页(vodshow 对部分出口 CF 验证, 筛选时先试 vodshow 失败回退)
// 搜索走站点 kpdata esearch 接口; 播放走 vodplay?embed=1 配置直链, iframe 线嗅探
// 规矩: 静态零请求home/homeVod / pagecount=999 / 诊断项 / search≤4.5s quick回空 / player≤9.5s
import {dual, httpFull} from "../lib/dual.js";

const HOSTS = ["https://kpkuang.fyi", "https://www.kpkuang.cfd", "https://kpkuang.cfd", "https://www.kpkuang.us", "https://kpkuang.us"];
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
let goodHost = HOSTS[0];
let lastAttempts = "";
const lineCache = {};
const listCache = {};

const CLASSES = [
    {type_id: "1", type_name: "电影"},
    {type_id: "2", type_name: "连续剧"},
    {type_id: "4", type_name: "动漫"},
    {type_id: "3", type_name: "综艺"},
    {type_id: "37", type_name: "短剧"}
];
function subFilter(pairs) {
    return {key: "sub", name: "类型", value: [{n: "全部", v: ""}].concat(
        pairs.map(function (p) { return {n: p[1], v: p[0]}; }))};
}
const YEAR = {key: "year", name: "年份", value: [{n: "全部", v: ""}].concat(
    [2026,2025,2024,2023,2022,2021,2020,2019,2018,2017].map(function (y) {
        return {n: String(y), v: String(y)}; }))};
const AREA = {key: "area", name: "地区", value: [{n: "全部", v: ""}].concat(
    ["中国大陆","香港","台湾","美国","法国","英国","日本","韩国","德国","泰国"].map(function (a) {
        return {n: a, v: a}; }))};
const SORT = {key: "by", name: "排序", value: [
    {n: "默认", v: ""}, {n: "月热门", v: "hits_month"}]};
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

function decode(s) {
    return String(s || "")
        .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); })
        .replace(/&#x([0-9a-f]+);/gi, function (m, n) { return String.fromCharCode(parseInt(n, 16)); })
        .replace(/&quot;/g, "\"").replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
}
function stripTags(s) { return decode(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(); }
function attr(tag, name) {
    const m = new RegExp("(?:^|[\\s<])" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+))", "i").exec(tag || "");
    return m ? decode(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || ""))) : "";
}
function errText(e) {
    const s = String(e && e.message || e || "未知错误");
    return (s.length > 140 ? s.slice(0, 140) : s) + (lastAttempts ? " [" + lastAttempts + "]" : "");
}
function diagItem(stage, e) {
    return {vod_id: "kpkuang-diag", vod_name: "⚠ 看片狂人请求失败（截图发我）",
        vod_pic: "", vod_remarks: stage + ": " + errText(e)};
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
function garbled(s) {
    const head = String(s || "").slice(0, 260);
    let bad = 0;
    for (let i = 0; i < head.length; i++) {
        const c = head.charCodeAt(i);
        if (c === 0xFFFD || (c < 32 && c !== 10 && c !== 13 && c !== 9)) bad++;
    }
    return bad > 4;
}
async function fetchPage(path, budgetMs, refererPath, maxHosts) {
    const deadline = Date.now() + (budgetMs || 8000);
    let hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    if (maxHosts) hosts = hosts.slice(0, maxHosts);
    const attempts = [];
    let lastErr = null;
    for (let round = 0; round < (maxHosts ? 1 : 2); round++) for (let i = 0; i < hosts.length; i++) {
        const remain = deadline - Date.now();
        if (remain < 700) break;
        const t0 = Date.now();
        try {
            const headers = {"User-Agent": UA, "Accept-Encoding": "identity",
                "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
                "Accept-Language": "zh-CN,zh;q=0.9",
                "Referer": hosts[i] + (refererPath || "/")};
            let r = await httpFull(hosts[i] + path, {headers: headers, timeout: Math.max(700, Math.min(remain, 3000))});
            if (r.code < 400 && garbled(r.content)) {
                const h2 = Object.assign({}, headers); delete h2["Accept-Encoding"];
                r = await httpFull(hosts[i] + path, {headers: h2, timeout: Math.max(700, Math.min(deadline - Date.now(), 3000))});
            }
            attempts.push(hosts[i].replace("https://", "") + ":" + r.code + "/" + (Date.now() - t0) + "ms");
            if (r.code >= 400) throw new Error("HTTP " + r.code);
            if (!r.content || r.content.length < 200) throw new Error("空响应 len=" + (r.content || "").length);
            if (/Just a moment|challenge-platform/.test(r.content.slice(0, 3000)) &&
                r.content.indexOf("voddetail") < 0 && r.content.indexOf("al-playback-config") < 0 && r.content.indexOf("al-card") < 0) throw new Error("CF验证页");
            goodHost = hosts[i];
            lastAttempts = attempts.join(" ");
            return {html: r.content, host: hosts[i]};
        } catch (e) {
            if (attempts.length === round * hosts.length + i) attempts.push(hosts[i].replace("https://", "") + ":" + errText(e).slice(0, 40));
            lastErr = e;
        }
    }
    lastAttempts = attempts.join(" ");
    throw lastErr || new Error("请求失败");
}

function pickPic(imgTag, host) {
    // 站点给多源封面 data-image-sources, 网页出错自动换源; TVBox 只有一个地址,
    // 选国内最可达的: 站内upload(实测100%) > dpic豆瓣代理(95%) > amazon > tmdb(国内常被墙)
    let sources = [];
    const raw = attr(imgTag, "data-image-sources");
    if (raw) { try { sources = JSON.parse(raw) || []; } catch (e) { sources = []; } }
    if (!sources.length) sources = [attr(imgTag, "data-src") || attr(imgTag, "data-original") || attr(imgTag, "src")];
    let best = "", bestRank = 99;
    sources.forEach(function (u) {
        u = String(u || "");
        if (!u || u.indexOf("placeholder") >= 0 || u.indexOf("data:") === 0) return;
        const dm = /^https?:\/\/(img\d+\.doubanio\.com\/.*)$/.exec(u);
        if (dm) u = "https://dpic.flixfiend.top/" + dm[1];
        let rank = 4;
        if (u.charAt(0) === "/" || u.indexOf("/upload/") >= 0) rank = 0;
        else if (u.indexOf("dpic.flixfiend.top") >= 0) rank = 1;
        else if (u.indexOf("media-amazon") >= 0) rank = 2;
        else if (u.indexOf("image.tmdb.org") >= 0) rank = 3;
        if (rank < bestRank) { bestRank = rank; best = u; }
    });
    return absUrl(best, host);
}
function parseCards(html, host) {
    const list = [], seen = {};
    const re = /<article class="anime-blog al-card[^"]*">([\s\S]*?)<\/article>/gi;
    let m;
    while ((m = re.exec(html))) {
        const seg = m[1];
        const idM = /href="\/voddetail\/(\d+)\.html"/.exec(seg);
        if (!idM || seen[idM[1]]) continue;
        const imgM = /<img\b[^>]*>/i.exec(seg);
        const pic = imgM ? pickPic(imgM[0], host) : "";
        let name = "";
        const tM = /al-card-title[^>]*>(?:<a[^>]*>)?([^<]+)/.exec(seg);
        if (tM) name = decode(tM[1]);
        if (!name) {
            const aM = /aria-label="([^"]+)的更多操作"/.exec(seg);
            if (aM) name = decode(aM[1]);
        }
        if (!name) continue;
        seen[idM[1]] = 1;
        const rM = /al-remarks[^>]*>\s*([^<]{1,40}?)\s*</.exec(seg);
        const yM = /text-box[^>]*>\s*(\d{4})\s*</.exec(seg);
        list.push({vod_id: idM[1], vod_name: name, vod_pic: pic,
            vod_remarks: rM ? decode(rM[1]) : (yM ? yM[1] : "")});
    }
    return list;
}
function parseFedCards(html, host) {
    // /vodtype/{id}/page/2/ 是另一套模板(fed-list), 与聚合页文章卡是不同集合
    const list = [], seen = {};
    const re = /<a class="fed-list-pics[^"]*" href="\/voddetail\/(\d+)\/" data-original="([^"]+)"[\s\S]{0,700}?<span class="cinema_title">([^<]+)<\/span>(?:[\s\S]{0,200}?<span class="fed-list-name[^"]*">([^<]*)<\/span>)?/gi;
    let m;
    while ((m = re.exec(html))) {
        if (seen[m[1]]) continue;
        seen[m[1]] = 1;
        list.push({vod_id: m[1], vod_name: decode(m[3]),
            vod_pic: absUrl(m[2], host),
            vod_remarks: m[4] ? decode(m[4]).replace(/&nbsp;/g, " ") : ""});
    }
    return list;
}
function b64decode(s) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "", buf = 0, bits = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s.charAt(i);
        if (c === "=") break;
        const v = chars.indexOf(c);
        if (v < 0) continue;
        buf = (buf << 6) | v; bits += 6;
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
                    const p = e.split("$"); nameByNid[p[1].split("|")[2]] = p[0];
                });
                const full = [];
                const cap = Math.min(total, 1500);
                for (let n = 1; n <= cap; n++)
                    full.push((nameByNid[n] || ("第" + n + "集")) + "$" + vid + "|" + sidKeys[0] + "|" + n);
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
        vod_id: vid, vod_name: name, vod_pic: pic,
        vod_remarks: "", vod_content: descM ? stripTags(descM[1]).slice(0, 500) : "",
        vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
        vod_play_url: lines.map(function (l) { return l.eps.join("#"); }).join("$$$")
    };
}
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
        try {
            // 真分页优先: vodshow?page=N (单主机快试, CF拦则回退聚合页切片)
            const qs = ["page=" + page];
            if (ext.year) qs.push("year=" + encodeURIComponent(ext.year));
            if (ext.area) qs.push("area=" + encodeURIComponent(ext.area));
            if (ext.by) qs.push("by=" + encodeURIComponent(ext.by));
            try {
                const r = await fetchPage("/vodshow/" + id + ".html?" + qs.join("&"),
                    4000, "/vodtype/" + id + "/", 1);
                const got = parseCards(r.html, r.host);
                if (got.length >= 10) {
                    // 不足一页也不能把 pagecount 设成当前页, 壳会停止翻页
                    return {list: got, page: page, pagecount: 999,
                        limit: got.length, total: 999 * got.length};
                }
            } catch (e) { /* 回退聚合页 */ }
            if (ext.year || ext.area || ext.by) {
                // 筛选页被拦时不能拿未筛选聚合页冒充, 但聚合页至少有内容; 备注靠详情
            }
            const cached = listCache[id];
            let list;
            if (cached && Date.now() - cached.t < 180000) list = cached.list;
            else {
                const r2 = await fetchPage("/vodtype/" + id + "/", 7000, "/");
                list = parseCards(r2.html, r2.host);
                try {
                    const r3 = await fetchPage("/vodtype/" + id + "/page/2/", 5000, "/vodtype/" + id + "/");
                    const seenIds = {};
                    list.forEach(function (v) { seenIds[v.vod_id] = 1; });
                    parseFedCards(r3.html, r3.host).forEach(function (v) {
                        if (!seenIds[v.vod_id]) { seenIds[v.vod_id] = 1; list.push(v); }
                    });
                } catch (e) { /* 第二套列表拿不到就只用聚合页 */ }
                listCache[id] = {t: Date.now(), list: list};
            }
            if (!list.length && page === 1) throw new Error("分类空列表 id=" + id);
            const size = 20;
            const pages = Math.max(1, Math.ceil(list.length / size));
            return {list: list.slice((page - 1) * size, page * size), page: page,
                pagecount: pages, limit: size, total: list.length};
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (!/^\d+$/.test(vid)) throw new Error("详情id非法: " + vid);
            const r = await fetchPage("/voddetail/" + vid + ".html", 8000, "/");
            const d = parseDetail(r.html, vid, r.host);
            if (!d.vod_play_url) throw new Error("详情无播放线路");
            return {list: [d]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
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
            const r = await httpFull(url, {timeout: 4500, headers: {
                "User-Agent": UA, "Accept-Encoding": "identity",
                "Referer": goodHost + "/"}});
            if (r.code >= 400) throw new Error("HTTP " + r.code);
            const jm = /\{[\s\S]*\}/.exec(r.content || "");
            if (!jm) throw new Error("搜索空响应");
            const j = JSON.parse(jm[0]);
            const arr = j.js ? JSON.parse(b64decode(j.js)) : [];
            const list = arr.map(function (it) {
                const d = it.data || {};
                return {vod_id: String(it.id), vod_name: d.vod_name || "",
                    vod_pic: pickPic('<img data-image-sources="' +
                        JSON.stringify([d.vod_douban_cover, d.vod_pic, d.vod_imdb_poster]
                            .filter(Boolean)).replace(/"/g, "&quot;") + '">', goodHost),
                    vod_remarks: [d.vod_year, d.vod_area].filter(Boolean).join(" ")};
            }).filter(function (v) { return v.vod_name; });
            const size = 40;
            const slice = list.slice((page - 1) * size, page * size);
            return {list: slice, page: page,
                pagecount: list.length > page * size ? 999 : page,
                limit: size, total: list.length};
        } catch (e) { return isQuick ? emptyPage(page) : diagPage(page, "搜索", e); }
    },
    async playerContent(flag, id) {
        const deadline = Date.now() + 9500;
        try {
            const parts = String(id || "").split("|");
            if (parts.length !== 3 || !parts.every(function (p) { return /^\d+$/.test(p); }))
                throw new Error("选集id非法: " + id);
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
                        // 超清等嵌入页: 抓页提取 m3u8, 提不到才嗅探
                        try {
                            const er = await httpFull(url, {timeout: 2500, headers: {
                                "User-Agent": UA, "Accept-Encoding": "identity",
                                "Referer": r.host + "/"}});
                            const mm = /https?:[^"'\\ ]+\.m3u8[^"'\\ ]*/.exec(
                                String(er.content || "").replace(/\\\//g, "/"));
                            if (mm) url = mm[0];
                            else if (k + 1 < Math.min(sids.length, 4)) continue;
                            else return {parse: 1, jx: 0, url: url,
                                header: {"User-Agent": UA, "Referer": r.host + "/"}};
                        } catch (e) {
                            if (k + 1 < Math.min(sids.length, 4)) continue;
                            return {parse: 1, jx: 0, url: url,
                                header: {"User-Agent": UA, "Referer": r.host + "/"}};
                        }
                    }
                    // 探活播放列表, 死线自动切下一条好线(同集)
                    if (/\.m3u8(\?|$)/i.test(url) && deadline - Date.now() > 1500) {
                        try {
                            const pr = await httpFull(url, {timeout: 2200, headers: {
                                "User-Agent": UA, "Accept-Encoding": "identity",
                                "Referer": r.host + "/"}});
                            if (pr.code >= 400 || String(pr.content || "").indexOf("#EXT") < 0)
                                throw new Error("线路探活 HTTP " + pr.code);
                        } catch (e) {
                            lastErr = e;
                            if (k + 1 < Math.min(sids.length, 4)) continue;
                            // 无缓存线路可切时仍直给(国内网络可能可播)
                            if (!lineCache[vid]) return {parse: 0, jx: 0, url: url,
                                header: {"User-Agent": UA, "Referer": r.host + "/"}};
                            throw e;
                        }
                    }
                    return {parse: 0, jx: 0, url: url,
                        header: {"User-Agent": UA, "Referer": r.host + "/"}};
                } catch (e) { lastErr = e; }
            }
            throw lastErr || new Error("全部线路失败");
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "看片狂人播放失败(10s内): " + errText(e) + "，请切备用线路/换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
