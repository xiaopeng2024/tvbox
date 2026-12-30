// 剧圈圈在线 jqqzx.me TVBox JS 源 v1
// MacCMS 站: 大类 电影/剧集/综艺/动漫, 类型/地区/年份/排序筛选嵌套(vodshow)
// 播放: /play/{id}-{sid}-{nid}.html player_aaaa -> /jx/player.php 解析器
//   POST /jx/api.php vid -> data.url 两套前端解密(Decode1 XOR+字母替换 / Decode2 自定义字母表)
// 搜索: vodsearch 有验证码, 走 /index.php/ajax/suggest
// 规矩: 静态零请求home/homeVod / pagecount=999 / 诊断项 / search≤4.5s quick回空 / player≤9.5s
import {dual, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = ["https://www.jqqzx.me", "https://www.jqqzx.one"];
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
let goodHost = HOSTS[0];
let lastAttempts = "";
let lastPlayErr = "";

const CLASSES = [
    {type_id: "dianying", type_name: "电影"},
    {type_id: "juji", type_name: "剧集"},
    {type_id: "zongyi", type_name: "综艺"},
    {type_id: "dongman", type_name: "动漫"}
];
function f(key, name, vals) {
    return {key: key, name: name, value: [{n: "全部", v: ""}].concat(
        vals.map(function (v) { return {n: v, v: v}; }))};
}
const AREA = ["大陆","美国","韩国","日本","泰国","香港","台湾","新加坡","马来西亚","印度","英国","法国","德国","加拿大","西班牙","俄罗斯","其它"];
const YEARS = [];
for (let y = 2027; y >= 1980; y--) YEARS.push(String(y));
const SORT = {key: "by", name: "排序", value: [
    {n: "时间排序", v: ""}, {n: "人气排序", v: "hits"}, {n: "评分排序", v: "score"}]};
const FILTERS = {
    "dianying": [
        f("class", "类型", ["Netflix","喜剧","爱情","恐怖","动作","科幻","剧情","战争","犯罪","动画","奇幻","武侠","冒险","枪战","悬疑","惊悚","古装","历史","家庭","同性","运动","儿童","经典","青春","文艺","微电影","纪录片","网络电影"]),
        f("area", "地区", AREA), f("year", "年份", YEARS), SORT],
    "juji": [
        f("class", "类型", ["Netflix","爱情","言情","都市","家庭","战争","喜剧","古装","武侠","偶像","历史","悬疑","科幻","冒险","惊悚","犯罪","运动","恐怖","剧情","奇幻","纪录片","灾难","动作"]),
        f("area", "地区", AREA), f("year", "年份", YEARS), SORT],
    "zongyi": [
        f("class", "类型", ["Netflix","纪录片","真人秀","音乐","喜剧","脱口秀","文化","美食"]),
        f("area", "地区", AREA), f("year", "年份", YEARS), SORT],
    "dongman": [
        f("class", "类型", ["Netflix","奇幻","动作","科幻","喜剧","冒险","后宫","爱情","悬疑","机战","战争","其他"]),
        f("area", "地区", ["大陆","日本","美国"]), f("year", "年份", YEARS), SORT]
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
    const s = String(e && e.message || e || "未知错误").replace(/</g, "‹").replace(/>/g, "›");
    return (s.length > 140 ? s.slice(0, 140) : s) + (lastAttempts ? " [" + lastAttempts + "]" : "");
}
function diagItem(stage, e) {
    return {vod_id: "jqqzx-diag", vod_name: "⚠ 剧圈圈在线请求失败（截图发我）",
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
function garbled(s) {
    const head = String(s || "").slice(0, 260);
    let bad = 0;
    for (let i = 0; i < head.length; i++) {
        const c = head.charCodeAt(i);
        if (c === 0xFFFD || (c < 32 && c !== 10 && c !== 13 && c !== 9)) bad++;
    }
    return bad > 4;
}
async function fetchUrl(url, budgetMs, referer, postBody) {
    const t0 = Date.now();
    const headers = {"User-Agent": UA, "Accept-Encoding": "identity",
        "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9", "Referer": referer || (goodHost + "/")};
    const opts = {headers: headers, timeout: budgetMs || 8000};
    if (postBody != null) {
        opts.method = "post";
        opts.body = postBody;
        headers["Content-Type"] = "application/x-www-form-urlencoded";
        headers["X-Requested-With"] = "XMLHttpRequest";
    }
    let r = await httpFull(url, opts);
    if (r.code < 400 && garbled(r.content)) {
        const h2 = Object.assign({}, headers); delete h2["Accept-Encoding"];
        r = await httpFull(url, Object.assign({}, opts, {headers: h2}));
    }
    lastAttempts = url.replace(/^https?:\/\//, "").slice(0, 60) + ":" + r.code + "/" + (Date.now() - t0) + "ms";
    if (r.code >= 400) throw new Error("HTTP " + r.code);
    if (!r.content || r.content.length < 50) throw new Error("空响应 len=" + (r.content || "").length);
    return r.content;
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
async function fetchPage(path, budgetMs, postBody) {
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    const out = await raceHosts(postBody != null ? hosts.slice(0, 1) : hosts,
        budgetMs || 8000, async function (host, ms) {
            const html = await fetchUrl(host + path, ms, host + "/", postBody);
            return {html: html, host: host};
        });
    goodHost = out.host;
    return out;
}
function parseCards(html) {
    const list = [], seen = {};
    const re = /<a[^>]*href="\/vod\/(\d+)\.html"[^>]*title="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html))) {
        if (seen[m[1]]) continue;
        const imgM = /<img[^>]*>/.exec(m[3]);
        const pic = imgM ? (attr(imgM[0], "data-original") || attr(imgM[0], "data-src") || attr(imgM[0], "src")) : "";
        if (pic.indexOf("meituan") >= 0 && !imgM) continue;
        seen[m[1]] = 1;
        const noteM = /module-item-note">([^<]+)</.exec(m[3]);
        list.push({vod_id: m[1], vod_name: decode(m[2]),
            vod_pic: pic.indexOf("meituan") >= 0 ? "" : pic,
            vod_remarks: noteM ? decode(noteM[1]) : ""});
    }
    return list;
}
function b64ToStr(s) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "", buf = 0, bits = 0;
    s = String(s || "").replace(/[^A-Za-z0-9+/=]/g, "");
    for (let i = 0; i < s.length; i++) {
        const c = s.charAt(i);
        if (c === "=") break;
        const v = chars.indexOf(c);
        if (v < 0) continue;
        buf = (buf << 6) | v; bits += 6;
        if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 0xFF); }
    }
    return out;
}
// Decode1: b64解 -> XOR md5("test")hex -> b64解 -> A/B/C 字母替换
function decode1(s) {
    const key = "098f6bcd4621d373cade4e832627b4f6";
    const raw = b64ToStr(s);
    let code = "";
    for (let i = 0; i < raw.length; i++)
        code += String.fromCharCode(raw.charCodeAt(i) ^ key.charCodeAt(i % 32));
    const inner = b64ToStr(code);
    const parts = inner.split("/");
    if (parts.length < 3) return "";
    const a = JSON.parse(b64ToStr(parts[0]));
    const b = JSON.parse(b64ToStr(parts[1]));
    const rest = b64ToStr(parts.slice(2).join("/"));
    let out = "";
    for (let i = 0; i < rest.length; i++) {
        const c = rest.charAt(i);
        const idx = b.indexOf(c);
        out += (/[a-zA-Z]/.test(c) && a.indexOf(c) >= 0 && idx >= 0) ? a[idx] : c;
    }
    return out;
}
// Decode2: b64解 -> 每3取1 -> 自定义字母表旋转
function decode2(s) {
    const AL = "PXhw7UT1B0a9kQDKZsjIASmOezxYG4CHo5Jyfg2b8FLpEvRr3WtVnlqMidu6cN";
    const raw = b64ToStr(s);
    let out = "";
    for (let i = 1; i < raw.length; i += 3) {
        const c = raw.charAt(i);
        const idx = AL.indexOf(c);
        out += idx < 0 ? c : AL.charAt((idx + 59) % 62);
    }
    return out;
}
function utf8Decode(bin) {
    try { return decodeURIComponent(escape(bin)); } catch (e) { return bin; }
}
function decryptUrl(s) {
    const tries = [decode1, decode2];
    for (let i = 0; i < tries.length; i++) {
        try {
            const u = utf8Decode(tries[i](s));
            if (/^https?:\/\//.test(u)) return u;
        } catch (e) {}
    }
    return "";
}
function parseDetail(html, vid) {
    const h1 = /<h1[^>]*>([^<]+)<\/h1>/.exec(html);
    const name = h1 ? decode(h1[1]) : ("剧圈圈在线 " + vid);
    const picM = /<img[^>]*data-original="([^"]+)"[^>]*alt="[^"]*"/.exec(html);
    const tabs = [];
    const tabRe = /data-dropdown-value="([^"]+)"/g;
    let tm;
    while ((tm = tabRe.exec(html))) tabs.push(decode(tm[1]));
    // panels in tab order: split by id="panelN"
    const panels = html.split(/id="panel\d+"/).slice(1);
    const froms = [], urls = [];
    for (let i = 0; i < panels.length; i++) {
        const eps = [], seen = {};
        const epRe = /href="\/play\/(\d+)-(\d+)-(\d+)\.html"[^>]*>([\s\S]*?)<\/a>/gi;
        let em;
        while ((em = epRe.exec(panels[i]))) {
            const key = em[2] + "-" + em[3];
            if (seen[key]) continue;
            seen[key] = 1;
            let epName = stripTags(em[4]) || ("第" + em[3] + "集");
            eps.push(epName.replace(/[$#]/g, " ").slice(0, 40) + "$" + vid + "-" + key);
        }
        if (eps.length) {
            froms.push(tabs[i] || ("线路" + (i + 1)));
            urls.push(eps.join("#"));
        }
    }
    const descM = /module-info-introduction[^>]*>([\s\S]{0,900}?)<\/div>/.exec(html) ||
        /<meta name="description" content="([^"]+)"/.exec(html);
    let content = descM ? stripTags(descM[1]).slice(0, 500) : "";
    if (lastPlayErr) content = "[上次播放失败: " + lastPlayErr + "] " + content;
    // 线路按网站 tab 原顺序+原名展示,不重排(探活/切线只在 playerContent 内部)
    return {
        vod_id: vid, vod_name: name,
        vod_pic: picM ? decode(picM[1]) : "", vod_remarks: "",
        vod_content: content,
        vod_play_from: froms.join("$$$"),
        vod_play_url: urls.join("$$$")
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
        const id = String(tid || "dianying");
        let path = "/vodshow/";
        if (ext.class) path += "class/" + encodeURIComponent(ext.class) + "/";
        if (ext.area) path += "area/" + encodeURIComponent(ext.area) + "/";
        if (ext.by) path += "by/" + encodeURIComponent(ext.by) + "/";
        path += "id/" + id + "/";
        if (ext.year) path += "year/" + encodeURIComponent(ext.year) + "/";
        if (page > 1) path += "page/" + page + "/";
        path = path.replace(/\/$/, ".html");
        try {
            const r = await fetchPage(path, 7000);
            const list = parseCards(r.html);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            const hasMore = list.length >= 30;
            return {list: list, page: page, pagecount: hasMore ? 999 : page,
                limit: 40, total: hasMore ? 999 * 40 : (page - 1) * 40 + list.length};
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (!/^\d+$/.test(vid)) throw new Error("详情id非法: " + vid);
            const r = await fetchPage("/vod/" + vid + ".html", 8000);
            const d = parseDetail(r.html, vid);
            if (!d.vod_play_from) throw new Error("详情无播放选集");
            return {list: [d]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$jqqzx-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword || page > 1) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        try {
            const r = await fetchPage(
                "/index.php/ajax/suggest?mid=1&wd=" + encodeURIComponent(keyword), 4500);
            const j = JSON.parse(r.html);
            const list = (j.list || []).map(function (v) {
                return {vod_id: String(v.id), vod_name: v.name || "",
                    vod_pic: v.pic || "", vod_remarks: ""};
            });
            return {list: list, page: 1, pagecount: 1, limit: 40, total: list.length};
        } catch (e) { return isQuick ? emptyPage(page) : diagPage(page, "搜索", e); }
    },
    async playerContent(flag, id) {
        const deadline = Date.now() + 9500;
        try {
            const raw = String(id || "");
            if (!/^\d+-\d+-\d+$/.test(raw)) throw new Error("选集id非法: " + id);
            const playPath = "/play/" + raw + ".html";
            const r = await fetchPage(playPath, Math.min(5000, deadline - Date.now()));
            const m = /player_aaaa=(\{[\s\S]*?\})<\/script>/.exec(r.html) ||
                /player_aaaa=(\{.*)/.exec(r.html);
            if (!m) throw new Error("播放页无player_aaaa");
            let s = m[1], depth = 0, end = 0;
            for (let i = 0; i < s.length; i++) {
                if (s.charAt(i) === "{") depth++;
                else if (s.charAt(i) === "}") { depth--; if (!depth) { end = i + 1; break; } }
            }
            const o = JSON.parse(s.slice(0, end));
            let vid = String(o.url || "");
            if (o.encrypt === 1) vid = b64ToStr(vid);
            else if (o.encrypt === 2) vid = b64ToStr(decodeURIComponent(vid));
            if (/^https?:\/\//.test(vid))
                return {parse: 0, jx: 0, url: vid,
                    header: {"User-Agent": UA, "Referer": r.host + "/"}};
            if (!vid) throw new Error("播放页url为空");
            const remain = deadline - Date.now();
            if (remain < 1000) throw new Error("播放超时");
            const apiHtml = await fetchUrl(r.host + "/jx/api.php",
                Math.min(5000, remain), r.host + "/jx/player.php?vid=" + encodeURIComponent(vid),
                "vid=" + encodeURIComponent(vid));
            const jm = /\{"code"[\s\S]*\}/.exec(apiHtml);
            if (!jm) throw new Error("解析接口无JSON");
            const j = JSON.parse(jm[0]);
            const enc = j && j.data && j.data.url;
            if (!enc) throw new Error("解析接口无url code=" + (j && j.code));
            const url = decryptUrl(enc);
            if (!url) throw new Error("解密失败 type=" + (j.data.type || "") + "（该线可能无资源，换线）");
            lastPlayErr = "";
            return {parse: 0, jx: 0, url: url,
                header: {"User-Agent": UA, "Referer": r.host + "/"}};
        } catch (e) {
            lastPlayErr = errText(e);
            return {parse: 0, jx: 0, url: "",
                msg: "剧圈圈在线播放失败(10s内): " + lastPlayErr + "，请切其它线路/换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
