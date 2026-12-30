// 拾光影视 tv.time1080.xyz TVBox JS 源 v1
// 首页热榜五频道 电影/电视剧/动漫/综艺/短剧 (api/quark_hot.php, 40条/页, 封面走本站poster_proxy)
// 搜索聚合双采集源: 巨量(mj, 直链m3u8) + 官采(qilin, 官方平台页走站点解析器jx.lxyy.club嗅探)
// 热榜条目详情按片名聚合双源同名结果, 线路按聚合接口返回原顺序展示,不置顶
// 规矩: 静态零请求home/homeVod / pagecount=999 / 诊断项 / search≤4.5s quick回空 / player≤9.5s
//       Accept-Encoding identity+乱码省略AE重试 / 旧壳串行新壳并行 / proxy同步恒200 / 无atob
import {dual, httpFull, isLegacy} from "../lib/dual.js";

// 备用域名核查(2026-12-30): 裸域/www 的 time1080.xyz 均为 nginx 404,公开渠道未见镜像,
 // 只有 tv 子域可用;保留竞速框架,新增镜像时往 HOSTS 里加即可自动测速
const HOSTS = ["https://tv.time1080.xyz"];
let goodHost = HOSTS[0];
const UA = "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const PARSER = "https://jx.lxyy.club/index.php?url=";
let lastAttempts = "";

const CLASSES = [
    {type_id: "movie", type_name: "电影"},
    {type_id: "tv", type_name: "电视剧"},
    {type_id: "anime", type_name: "动漫"},
    {type_id: "variety", type_name: "综艺"},
    {type_id: "short", type_name: "短剧"}
];
const SRC_FILTER = [{key: "src", name: "来源", value: [
    {n: "全部来源", v: ""}, {n: "巨量", v: "mj"}, {n: "官采", v: "qilin"}]}];
const FILTERS = {};
CLASSES.forEach(function (c) { FILTERS[c.type_id] = SRC_FILTER; });
const GROUP_NAME = {qq: "腾讯", qiyi: "爱奇艺", youku: "优酷", mgtv: "芒果", bilibili: "B站"};

function errText(e) {
    const s = String(e && e.message || e || "未知错误").replace(/[<>]/g, " ");
    return s.length > 160 ? s.slice(0, 160) : s;
}
function diagItem(stage, e) {
    return {vod_id: "time1080-diag", vod_name: "⚠ 拾光影视请求失败（截图发我）",
        vod_pic: "", vod_remarks: stage + ": " + errText(e) + " [" + lastAttempts + "]"};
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
function garbled(s) {
    const head = String(s || "").slice(0, 260);
    let bad = 0;
    for (let i = 0; i < head.length; i++) {
        const c = head.charCodeAt(i);
        if (c === 0xfffd || (c < 32 && c !== 9 && c !== 10 && c !== 13)) bad++;
    }
    return bad > 4;
}
function withDeadline(promise, ms, label) {
    return Promise.race([promise, new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error(label + "超时" + ms + "ms")); }, ms);
    })]);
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
async function fetchJSONOne(host, path, budgetMs, attempts) {
    const deadline = Date.now() + budgetMs;
    let lastErr = null;
    for (let i = 0; i < 2; i++) {
        const remain = deadline - Date.now();
        if (remain < 600) break;
        const headers = {"User-Agent": UA, "Accept": "application/json,text/plain,*/*",
            "Accept-Language": "zh-CN,zh;q=0.9", "Referer": host + "/"};
        if (i === 0) headers["Accept-Encoding"] = "identity";
        const t0 = Date.now();
        try {
            const r = await withDeadline(
                httpFull(host + path, {headers: headers, timeout: remain}), remain, "请求");
            attempts.push(host.replace("https://", "") + ":" + r.code + "/" + (Date.now() - t0) + "ms");
            if (r.code >= 400) throw new Error("HTTP " + r.code);
            if (garbled(r.content)) throw new Error("响应乱码(压缩未解)");
            return {json: JSON.parse(r.content), host: host};
        } catch (e) {
            attempts.push(host.replace("https://", "") + ":" + errText(e) + "/" + (Date.now() - t0) + "ms");
            lastErr = e;
            if (!/乱码/.test(String(e && e.message || e))) break;
        }
    }
    throw lastErr || new Error("请求失败");
}
async function fetchJSON(path, budgetMs) {
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    const attempts = [];
    try {
        const out = await raceHosts(hosts, budgetMs, function (host, ms) {
            return fetchJSONOne(host, path, ms, attempts);
        });
        goodHost = out.host;
        lastAttempts = attempts.join(" ");
        return out.json;
    } catch (e) {
        lastAttempts = attempts.join(" ");
        throw e;
    }
}
function picUrl(p) {
    p = String(p || "").trim();
    if (!p) return "";
    if (p.indexOf("api/") === 0) return goodHost + "/" + p;
    if (p.indexOf("//") === 0) return "https:" + p;
    if (p.indexOf("http://") === 0) return "https://" + p.slice(7);
    return p;
}
function normName(s) {
    return String(s || "").toLowerCase().replace(/[\s　·・:：\-—_《》「」『』()（）\[\]]/g, "");
}
function cleanEp(s) {
    return String(s || "").replace(/[$#]/g, " ").trim() || "正片";
}
function linesFromDetail(d) {
    const lines = [];
    const srcName = d.source === "mj" ? "巨量" : "官采";
    (d.episodes || []).forEach(function (g) {
        const eps = (g.episodes || []).filter(function (e) { return e && e.url; })
            .map(function (e) { return cleanEp(e.name) + "$" + encodeURIComponent(e.url); });
        if (!eps.length) return;
        let gname = GROUP_NAME[String(g.group || "").toLowerCase()] || String(g.group || "");
        if (gname === "线路1") gname = "";
        lines.push({name: srcName + (gname ? "·" + gname : ""), eps: eps});
    });
    if (!lines.length && d.play_url) {
        const eps = String(d.play_url).split("#").map(function (part) {
            const i = part.indexOf("$");
            if (i < 0) return "";
            return cleanEp(part.slice(0, i)) + "$" + encodeURIComponent(part.slice(i + 1));
        }).filter(Boolean);
        if (eps.length) lines.push({name: srcName, eps: eps});
    }
    return lines;
}
async function fetchDetail(source, id, budgetMs) {
    const j = await fetchJSON("/api/proxy.php?action=detail&source=" +
        encodeURIComponent(source) + "&id=" + encodeURIComponent(id), budgetMs);
    if (!j.success || !j.details || !j.details.length) throw new Error("详情为空 " + source);
    return j.details[0];
}
function buildVod(base, details) {
    let lines = [];
    // 线路保持聚合接口返回原顺序,不按来源优先级重排
    details.forEach(function (d) { lines = lines.concat(linesFromDetail(d)); });
    const seen = {};
    lines.forEach(function (l) {
        if (seen[l.name]) l.name += "·备";
        seen[l.name] = 1;
    });
    if (!lines.length) throw new Error("详情无播放线路");
    const d0 = details[0];
    return {
        vod_id: base.id, vod_name: base.name || d0.name || "",
        vod_pic: base.pic || picUrl(d0.pic),
        vod_remarks: d0.remarks || "",
        vod_year: base.year || d0.year || "", vod_area: d0.area || "",
        vod_director: d0.director || "",
        vod_actor: String(d0.actor || "").replace(/^\[\]$/, ""),
        vod_content: String(d0.content || "").replace(/<[^>]+>/g, " "),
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
        const cat = CLASSES.some(function (c) { return c.type_id === tid; }) ? tid : "movie";
        try {
            const j = await fetchJSON("/api/quark_hot.php?category=" + cat + "&page=" + page, 6000);
            if (!j.success) throw new Error(j.message || "热榜接口失败");
            const list = (j.items || []).filter(function (v) { return v && v.name; })
                .map(function (v) {
                    return {
                        vod_id: "h|" + encodeURIComponent(v.name) + "|" +
                            encodeURIComponent(picUrl(v.poster_proxy || v.pic)) + "|" +
                            (v.year || "") + "|" + (ext.src || ""),
                        vod_name: v.name,
                        vod_pic: picUrl(v.poster_proxy || v.pic),
                        vod_remarks: (v.year ? v.year + " " : "") + "热榜#" + (v.rank || "")
                    };
                });
            if (!list.length && page === 1) throw new Error("分类空列表 " + cat);
            return {list: list, page: page, pagecount: j.has_more ? 999 : page,
                limit: 40, total: j.has_more ? 999 * 40 : (page - 1) * 40 + list.length};
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            const parts = vid.split("|");
            if (parts[0] === "s" && parts.length >= 3) {
                const d = await fetchDetail(parts[1], parts[2], 8000);
                const name = parts[3] ? decodeURIComponent(parts[3]) : d.name;
                return {list: [buildVod({id: vid, name: name}, [d])]};
            }
            if (parts[0] === "h" && parts.length >= 2) {
                const name = decodeURIComponent(parts[1]);
                const pic = parts[2] ? decodeURIComponent(parts[2]) : "";
                const year = parts[3] || "";
                const src = parts[4] || "";
                const j = await fetchJSON("/api/proxy.php?action=search&wd=" +
                    encodeURIComponent(name) + "&page=1&source=" +
                    encodeURIComponent(src || "qilin,mj"), 8000);
                const results = (j && j.results) || [];
                if (!results.length) throw new Error("双源未搜到《" + name + "》");
                const exact = results.filter(function (r) {
                    return normName(r.name) === normName(name);
                });
                const pool = exact.length ? exact : results;
                // 每源取首个命中,顺序按接口返回原顺序,不按来源重排
                const picks = [], pickedSrc = {};
                pool.forEach(function (r) {
                    if (!pickedSrc[r.source]) { pickedSrc[r.source] = 1; picks.push(r); }
                });
                if (!picks.length) picks.push(pool[0]);
                let details;
                if (isLegacy()) {
                    details = [];
                    for (let i = 0; i < picks.length; i++) {
                        try { details.push(await fetchDetail(picks[i].source, picks[i].id, 6000)); }
                        catch (e) { if (!details.length && i === picks.length - 1) throw e; }
                    }
                } else {
                    const settled = await Promise.all(picks.map(function (p) {
                        return fetchDetail(p.source, p.id, 6000).catch(function () { return null; });
                    }));
                    details = settled.filter(Boolean);
                }
                if (!details.length) throw new Error("详情获取失败");
                return {list: [buildVod({id: vid, name: name, pic: pic, year: year}, details)]};
            }
            throw new Error("详情id非法: " + vid);
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$time1080-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        try {
            const j = await fetchJSON("/api/proxy.php?action=search&wd=" +
                encodeURIComponent(keyword) + "&page=" + page + "&source=qilin,mj", 4500);
            const list = ((j && j.results) || []).filter(function (r) { return r && r.name; })
                .map(function (r) {
                    return {
                        vod_id: "s|" + r.source + "|" + r.id + "|" + encodeURIComponent(r.name),
                        vod_name: String(r.name).trim(),
                        vod_pic: picUrl(r.pic),
                        vod_remarks: [r.source_name, r.remarks].filter(Boolean).join(" ")
                    };
                });
            const hasMore = list.length >= 15;
            return {list: list, page: page, pagecount: hasMore ? 999 : page,
                limit: 40, total: hasMore ? 999 * 40 : list.length};
        } catch (e) { return isQuick ? emptyPage(page) : diagPage(page, "搜索", e); }
    },
    async playerContent(flag, id) {
        try {
            const url = decodeURIComponent(String(id || ""));
            if (!/^https?:\/\//i.test(url)) throw new Error("选集id非法");
            if (/\.m3u8(\?|$)/i.test(url) || /\.mp4(\?|$)/i.test(url)) {
                return {parse: 0, jx: 0, url: url,
                    header: {"User-Agent": UA, "Referer": goodHost + "/"}};
            }
            return {parse: 1, jx: 1, url: PARSER + encodeURIComponent(url),
                header: {"User-Agent": UA, "Referer": goodHost + "/"}};
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "拾光影视播放失败: " + errText(e) + "，请切备用线路/换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
