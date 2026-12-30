// 美剧窝 mjwo.net TVBox JS 源 v1
// 大类 美剧/电影/港剧, 类型/年份/状态/排序筛选嵌套(/show/); 电影子类为站点 type slug
// 站点有 MacGuard 校验: silent/slider 两模式, 运行时过校验存 cookie(__mg_pass)回带
// 搜索走 /index.php/ajax/suggest; 播放 play页 player_aaaa -> juhe 解析 super.php 多线路探活选线
import {dual, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = ["https://www.mjwo.net", "https://mjwo.net", "https://www.imjw.cc", "https://www.meijuwo.org"];
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
let goodHost = HOSTS[0];
let lastAttempts = "";
const cookieJar = {};

const CLASSES = [
    {type_id: "meiju", type_name: "美剧"},
    {type_id: "dianying", type_name: "电影"},
    {type_id: "gangju", type_name: "港剧"}
];
const GENRES = ["剧情","喜剧","动作","爱情","科幻","悬疑","惊悚","犯罪","奇幻","冒险","战争","历史","传记","家庭","动画","古装","武侠","西部","音乐","歌舞","纪录","运动","都市","青春","校园","生活","同性","穿越","灾难","恐怖"];
function filterOf(key, name, vals) {
    return {key: key, name: name, value: [{n: "全部", v: ""}].concat(
        vals.map(function (v) { return Array.isArray(v) ? {n: v[1], v: v[0]} : {n: v, v: v}; }))};
}
const FILTERS = {
    "meiju": [filterOf("class", "类型", GENRES),
        filterOf("year", "年份", [["2026","2026"],["2025","2025"],["2024","2024"],["2023","2023"],["2022","2022"],["2021","2021"],["2020","2020"],["2010-2019","10年代"],["2000-2009","00年代"],["1990-1999","90年代"]]),
        filterOf("isend", "状态", ["连载","完结"]),
        filterOf("by", "排序", [["hits","人气"],["score","评分"],["time","时间"]])],
    "dianying": [filterOf("sub", "类型", [["dongzuopian","动作片"],["xijupian","喜剧片"],["aiqingpian","爱情片"],["kehuanpian","科幻片"],["kongbupian","恐怖片"],["juqingpian","剧情片"],["zhanzhengpian","战争片"],["donghuapian","动画片"]]),
        filterOf("class", "题材", GENRES),
        filterOf("year", "年份", [["2026","2026"],["2025","2025"],["2024","2024"],["2023","2023"],["2022","2022"],["2021","2021"],["2020","2020"],["2010-2019","10年代"],["2000-2009","00年代"]]),
        filterOf("by", "排序", [["hits","人气"],["score","评分"],["time","时间"]])],
    "gangju": [filterOf("class", "类型", GENRES),
        filterOf("year", "年份", [["2026","2026"],["2025","2025"],["2024","2024"],["2023","2023"],["2022","2022"],["2021","2021"],["2020","2020"],["2010-2019","10年代"]]),
        filterOf("by", "排序", [["hits","人气"],["score","评分"],["time","时间"]])]
};

function decode(s) {
    return String(s || "").replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); })
        .replace(/&quot;/g, "\"").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
}
function stripTags(s) { return decode(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(); }
function errText(e) {
    const s = String(e && e.message || e || "未知错误");
    return (s.length > 140 ? s.slice(0, 140) : s) + (lastAttempts ? " [" + lastAttempts + "]" : "");
}
function diagItem(stage, e) {
    return {vod_id: "mjwo-diag", vod_name: "⚠ 美剧窝请求失败（截图发我）", vod_pic: "",
        vod_remarks: stage + ": " + errText(e)};
}
function diagPage(stage, e) { return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 24, total: 1}; }
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: 24, total: 0};
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") { try { return JSON.parse(extend) || {}; } catch (e) { return {}; } }
    return extend;
}
function saveCookies(host, headers) {
    if (!headers) return;
    Object.keys(headers).forEach(function (k) {
        if (k.toLowerCase() === "set-cookie") {
            const v = headers[k];
            (Array.isArray(v) ? v : [v]).forEach(function (c) {
                const m = /^([^=;]+)=([^;]*)/.exec(String(c || ""));
                if (m) { cookieJar[host] = cookieJar[host] || {}; cookieJar[host][m[1]] = m[2]; }
            });
        }
    });
}
function cookieHeader(host) {
    const jar = cookieJar[host] || {};
    return Object.keys(jar).map(function (k) { return k + "=" + jar[k]; }).join("; ");
}
async function rawGet(host, path, timeout, refererPath) {
    const headers = {"User-Agent": UA, "Accept-Encoding": "identity",
        "Accept": "text/html,application/xhtml+xml,*/*;q=0.8", "Accept-Language": "zh-CN,zh;q=0.9",
        "Referer": host + (refererPath || "/")};
    const ck = cookieHeader(host);
    if (ck) headers["Cookie"] = ck;
    const r = await httpFull(host + path, {headers: headers, timeout: timeout});
    saveCookies(host, r.headers);
    return r;
}
async function passGuard(host, html, timeout) {
    const tokM = /var tok = "([^"]+)"/.exec(html || "");
    if (!tokM) return false;
    let payload;
    if (html.indexOf("滑块") >= 0) {
        const pts = [];
        for (let i = 0; i < 36; i++)
            pts.push([Math.round(i * 8.5), 400 + ((i * 7) % 5) - 2, i * 35]);
        payload = {mode: "slider", token: tokM[1], dur: 1250, pts: pts, wd: 0, plat: "Linux armv8l"};
    } else {
        payload = {mode: "silent", token: tokM[1], wd: 0, plat: "Linux armv8l", tp: 5,
            gpu: "Adreno (TM) 730", sw: 412, sh: 915};
    }
    const headers = {"User-Agent": UA, "Accept-Encoding": "identity",
        "Content-Type": "application/json", "Referer": host + "/"};
    const ck = cookieHeader(host);
    if (ck) headers["Cookie"] = ck;
    const r = await httpFull(host + "/_mg/verify",
        {method: "post", headers: headers, body: JSON.stringify(payload), timeout: timeout});
    saveCookies(host, r.headers);
    return String(r.content || "").indexOf("\"ok\":true") >= 0 || String(r.content || "").indexOf("\"ok\": true") >= 0;
}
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
async function fetchOneHost(host, path, budgetMs, refererPath, attempts) {
    const deadline = Date.now() + budgetMs;
    const t0 = Date.now();
    let r = await rawGet(host, path, Math.min(budgetMs, 3500), refererPath);
    for (let g = 0; g < 3 && /浏览器安全校验|滑块校验/.test(r.content || ""); g++) {
        const remain = deadline - Date.now();
        if (remain < 700) break;
        const ok = await passGuard(host, r.content, Math.min(3000, remain));
        attempts.push(host.replace("https://", "") + ":guard" + (ok ? "ok" : "fail"));
        r = await rawGet(host, path,
            Math.min(3500, Math.max(700, deadline - Date.now())), refererPath);
    }
    if (/浏览器安全校验|滑块校验/.test(r.content || "")) throw new Error("安全校验未过");
    attempts.push(host.replace("https://", "") + ":" + r.code + "/" + (Date.now() - t0) + "ms");
    if (r.code >= 400) throw new Error("HTTP " + r.code);
    if (!r.content || r.content.length < 500) throw new Error("空响应 len=" + (r.content || "").length);
    return {html: r.content, host: host};
}
async function fetchPage(path, budgetMs, refererPath) {
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    const attempts = [];
    try {
        const out = await raceHosts(hosts, budgetMs || 8000, function (host, ms) {
            return fetchOneHost(host, path, ms, refererPath, attempts);
        });
        goodHost = out.host;
        lastAttempts = attempts.join(" ");
        return out;
    } catch (e) {
        lastAttempts = attempts.join(" ");
        throw e;
    }
}
function parseCards(html) {
    const list = [], seen = {};
    const re = /<a class="myui-vodlist__thumb[^"]*" href="\/vod\/(\d+)\/" title="([^"]+)" data-original="([^"]*)">([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html))) {
        if (seen[m[1]]) continue;
        seen[m[1]] = 1;
        const rM = /pic-text[^>]*>\s*([^<]{1,30}?)\s*</.exec(m[4]);
        list.push({vod_id: m[1], vod_name: decode(m[2]), vod_pic: decode(m[3]),
            vod_remarks: rM ? decode(rM[1]) : ""});
    }
    return list;
}
const logic = {
    async homeContent() { return {class: CLASSES, filters: FILTERS}; },
    async homeVideoContent() { return {list: []}; },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const slug = ext.sub ? String(ext.sub) : String(tid || "meiju");
        try {
            let path;
            if (ext.class || ext.year || ext.by || ext.isend) {
                path = "/show/" + slug + "/";
                if (ext.class) path += "class/" + encodeURIComponent(ext.class) + "/";
                if (ext.year) path += "year/" + encodeURIComponent(ext.year) + "/";
                if (ext.isend) path += "isend/" + encodeURIComponent(ext.isend) + "/";
                if (ext.by) path += "by/" + encodeURIComponent(ext.by) + "/";
                if (page > 1) path += "page/" + page + "/";
            } else {
                path = page > 1 ? "/type/" + slug + "-" + page + "/" : "/type/" + slug + "/";
            }
            const r = await fetchPage(path, 8000, "/");
            const list = parseCards(r.html);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            return {list: list, page: page, pagecount: list.length ? 999 : page,
                limit: 24, total: list.length ? 999 * 24 : 0};
        } catch (e) { return diagPage("分类", e); }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (!/^\d+$/.test(vid)) throw new Error("详情id非法: " + vid);
            const r = await fetchPage("/vod/" + vid + "/", 8000, "/");
            const titleM = /<title>([^<]+)<\/title>/.exec(r.html);
            let name = titleM ? decode(titleM[1]).split("-")[0] : ("美剧窝 " + vid);
            const picM = /myui-vodlist__thumb picture"[^>]*>[\s\S]*?data-original="([^"]+)"/.exec(r.html) ||
                /data-original="([^"]+)"/.exec(r.html);
            // 线路按 sid 首次出现顺序(网站原顺序)分组,线名取站内 tab 原名,不合并成一条
            const tabs = [];
            const tabRes = [
                /<a[^>]+href="#playlist\d+"[^>]*>([\s\S]*?)<\/a>/gi,
                /data-dropdown-value="([^"]+)"/g,
                /<a[^>]+data-toggle="tab"[^>]*>([\s\S]*?)<\/a>/gi
            ];
            for (let ti = 0; ti < tabRes.length && !tabs.length; ti++) {
                let tm;
                while ((tm = tabRes[ti].exec(r.html))) {
                    const label = stripTags(tm[1]).replace(/\s*\d+\s*$/, "").trim();
                    if (label && label.length <= 20) tabs.push(label);
                }
            }
            const lines = [], lineBySid = {}, seen = {};
            const epRe = /<a[^>]+href="\/play\/(\d+)-(\d+)-(\d+)\/"[^>]*>([\s\S]*?)<\/a>/gi;
            let em;
            while ((em = epRe.exec(r.html))) {
                if (em[1] !== vid) continue;
                const key = em[2] + "-" + em[3];
                if (seen[key]) continue;
                const epName = stripTags(em[4]);
                if (!epName || epName === name) continue;
                seen[key] = 1;
                if (!lineBySid[em[2]]) {
                    lineBySid[em[2]] = {name: tabs[lines.length] || ("线路" + (lines.length + 1)), eps: []};
                    lines.push(lineBySid[em[2]]);
                }
                lineBySid[em[2]].eps.push(
                    epName.replace(/[$#]/g, " ") + "$" + vid + "|" + em[2] + "|" + em[3]);
            }
            if (!lines.length) throw new Error("详情无选集");
            const seenName = {};
            lines.forEach(function (l) {
                if (seenName[l.name]) l.name = l.name + "·备";
                seenName[l.name] = 1;
            });
            const descM = /剧情介绍[\s\S]{0,80}?<[^>]+>([\s\S]{0,600}?)<\//.exec(r.html);
            return {list: [{vod_id: vid, vod_name: name, vod_pic: picM ? decode(picM[1]) : "",
                vod_remarks: "", vod_content: descM ? stripTags(descM[1]).slice(0, 500) : "",
                vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
                vod_play_url: lines.map(function (l) { return l.eps.join("#"); }).join("$$$")}]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks; d.vod_play_from = "诊断"; d.vod_play_url = "失败$mjwo-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        try {
            const r = await fetchPage("/index.php/ajax/suggest?mid=1&wd=" +
                encodeURIComponent(keyword), 4500, "/");
            const j = JSON.parse(r.html);
            const list = (j.list || []).map(function (it) {
                return {vod_id: String(it.id), vod_name: it.name || "",
                    vod_pic: it.pic || "", vod_remarks: it.year ? String(it.year) : ""};
            }).filter(function (v) { return v.vod_name; });
            return {list: page === 1 ? list : [], page: page,
                pagecount: page, limit: 24, total: list.length};
        } catch (e) { return isQuick ? emptyPage(page) : diagPage("搜索", e); }
    },
    async playerContent(flag, id) {
        const deadline = Date.now() + 9500;
        try {
            const parts = String(id || "").split("|");
            if (parts.length !== 3 || !parts.every(function (p) { return /^\d+$/.test(p); }))
                throw new Error("选集id非法: " + id);
            const r = await fetchPage("/play/" + parts[0] + "-" + parts[1] + "-" + parts[2] + "/",
                Math.min(5000, deadline - Date.now()), "/vod/" + parts[0] + "/");
            const pm = /player_aaaa\s*=\s*(\{[\s\S]*?\})\s*<\/script>/.exec(r.html);
            if (!pm) throw new Error("player_aaaa缺失");
            const cfg = JSON.parse(pm[1]);
            let url = cfg.url || "";
            if (cfg.encrypt === 1) {
                try { url = decodeURIComponent(url); } catch (e) {}
            }
            if (/^https?:\/\//.test(url) && /\.(m3u8|mp4)(\?|$)/i.test(url))
                return {parse: 0, jx: 0, url: url, header: {"User-Agent": UA, "Referer": r.host + "/"}};
            // juhe 云播: 解析页多线路, 探活选第一条能播的
            const parseUrl = "https://edge.apiimg.com/super.php?id=" + url;
            const pr = await httpFull(parseUrl, {timeout: Math.min(4000, deadline - Date.now()),
                headers: {"User-Agent": UA, "Accept-Encoding": "identity", "Referer": r.host + "/"}});
            const body = String(pr.content || "").replace(/\\\//g, "/").replace(/\\u0026/g, "&");
            const urls = [];
            const ure = /https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/g;
            let um;
            while ((um = ure.exec(body))) if (urls.indexOf(um[0]) < 0) urls.push(um[0]);
            if (!urls.length) return {parse: 1, jx: 0, url: parseUrl,
                header: {"User-Agent": UA, "Referer": r.host + "/"}};
            for (let i = 0; i < Math.min(urls.length, 5); i++) {
                if (deadline - Date.now() < 1200) break;
                try {
                    const t = await httpFull(urls[i], {timeout: 2000, headers: {
                        "User-Agent": UA, "Accept-Encoding": "identity",
                        "Referer": "https://edge.apiimg.com/"}});
                    if (t.code < 400 && String(t.content || "").indexOf("#EXT") >= 0)
                        return {parse: 0, jx: 0, url: urls[i],
                            header: {"User-Agent": UA, "Referer": "https://edge.apiimg.com/"}};
                } catch (e) {}
            }
            return {parse: 0, jx: 0, url: urls[0],
                header: {"User-Agent": UA, "Referer": "https://edge.apiimg.com/"}};
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "美剧窝播放失败(10s内): " + errText(e) + "，请换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
