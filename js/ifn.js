// IFN (cn1.ifn.watch) CatVod JS 源
// 仅依赖 lib/dual.js 既有的 {dual, httpFull}，不修改 dual.js。
import {dual, httpFull, isLegacy} from "../lib/dual.js";

const HOST = "https://cn1.ifn.watch";
const UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

// 凭据只从 ext 读，禁止写死（仓库公开）。

let creds = {email: "", password: ""};
let extUrl = "";
let extNote = "未调用init";
let accessToken = "";
let lastPlayErr = "";
const cookieJar = {};

const PLAY_BUDGET_MS = 9500;

/* ---------------- ext 解析（兼容 {stype, ext} / JSON / email|password / URL） ---------------- */
function parseExt(ext, depth) {
    if (depth > 3) return;
    if (!ext) {
        if (!depth) extNote = "ext为空";
        return;
    }
    if (typeof ext === "object") {
        if (ext.ext != null && ext.ext !== "") {
            parseExt(ext.ext, (depth || 0) + 1);
            if (creds.email && creds.password) return;
        }
        if (ext.data != null && ext.data !== "") {
            parseExt(ext.data, (depth || 0) + 1);
            if (creds.email && creds.password) return;
        }
        const em = ext.email || ext.user || ext.username || ext.account || "";
        const pw = ext.password || ext.pass || ext.pwd || "";
        if (em || pw) {
            creds.email = String(em).trim();
            creds.password = String(pw).trim();
            extNote = creds.email && creds.password ? "已填" : "缺少邮箱或密码";
            return;
        }
        if (!depth) extNote = "ext对象无email/password";
        return;
    }
    const s = String(ext).trim();
    if (!s) {
        if (!depth) extNote = "ext为空";
        return;
    }
    if (/^https?:\/\//i.test(s)) {
        extUrl = s;
        extNote = "远程ext";
        return;
    }
    try {
        const o = JSON.parse(s);
        if (o && typeof o === "object") {
            parseExt(o, (depth || 0) + 1);
            return;
        }
    } catch (e) {}
    const bar = s.indexOf("|");
    if (bar > 0) {
        creds.email = s.slice(0, bar).trim();
        creds.password = s.slice(bar + 1).trim();
        extNote = creds.email && creds.password ? "已填" : "格式缺项";
        return;
    }
    const colon = s.indexOf(":");
    if (colon > 0 && s.slice(0, colon).indexOf("@") > 0) {
        creds.email = s.slice(0, colon).trim();
        creds.password = s.slice(colon + 1).trim();
        extNote = creds.email && creds.password ? "已填" : "格式缺项";
        return;
    }
    extNote = "ext格式无法识别";
}

function parseExtendObj(extend) {
    if (!extend) return {};
    if (typeof extend === "string") {
        try { const o = JSON.parse(extend); return (o && typeof o === "object") ? o : {}; } catch (e) { return {}; }
    }
    return (typeof extend === "object") ? extend : {};
}

/* ---------------- Cookie 与网络工具 ---------------- */
function normalizeHeaders(hdrs) {
    if (!hdrs) return {};
    if (typeof hdrs === "string") {
        try { const o = JSON.parse(hdrs); if (o && typeof o === "object") return o; } catch (e) {}
        return {};
    }
    return typeof hdrs === "object" ? hdrs : {};
}
function saveCookies(hdrs) {
    try {
        const map = normalizeHeaders(hdrs);
        let sc = null;
        const keys = Object.keys(map);
        for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === "set-cookie") { sc = map[keys[i]]; break; }
        }
        if (!sc) return;
        const arr = Array.isArray(sc) ? sc : String(sc).split(/,\s*(?=[^;,\s]+=)/);
        for (let i = 0; i < arr.length; i++) {
            const raw = String(arr[i] || "");
            const kv = raw.split(";")[0].trim();
            const eq = kv.indexOf("=");
            if (eq <= 0) continue;
            const k = kv.slice(0, eq).trim();
            const v = kv.slice(eq + 1).trim();
            if (/^(?:expires|max-age|path|domain|samesite|secure|httponly)$/i.test(k)) continue;
            if (/;\s*(?:max-age\s*=\s*-?0+(?:\s*;|$)|expires\s*=\s*[^;]*(?:1970|1969))/i.test(raw)) {
                delete cookieJar[k];
            } else {
                cookieJar[k] = v;
            }
        }
    } catch (e) {}
}
function clearCookies() {
    Object.keys(cookieJar).forEach(function (k) { delete cookieJar[k]; });
}
function cookieHeader() {
    return Object.keys(cookieJar).map(function (k) { return k + "=" + cookieJar[k]; }).join("; ");
}
function isGarbled(text) {
    const head = String(text || "").slice(0, 200);
    let bad = 0;
    for (let i = 0; i < head.length; i++) {
        const c = head.charCodeAt(i);
        if (c === 0xFFFD || (c < 9) || (c > 13 && c < 32)) bad++;
    }
    return bad >= 3;
}
function errText(e) {
    const s = e && e.message ? String(e.message) : String(e || "未知错误");
    return s.length > 160 ? s.slice(0, 160) : s;
}
function diagPage(stage, e) {
    return {
        list: [{
            vod_id: "ifn-diag",
            vod_name: "⚠ IFN请求失败（点开看）",
            vod_pic: "",
            vod_remarks: stage + ": " + errText(e)
        }],
        page: 1, pagecount: 1, limit: 30, total: 1
    };
}
function unescapeHtml(s) {
    return String(s || "")
        .replace(/&quot;/g, "\"")
        .replace(/&#x27;/g, "'")
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");
}
function stageErr(stage, e) {
    const err = new Error("[" + stage + "] " + errText(e));
    err.stage = stage;
    return err;
}
function withTimeout(p, ms, stage) {
    if (typeof Promise === "undefined" || !p || typeof p.then !== "function") return p;
    let timer = null;
    const race = Promise.race([
        p,
        new Promise(function (_, reject) {
            if (typeof setTimeout === "function") {
                timer = setTimeout(function () { reject(new Error(stage + "超时")); }, ms);
            }
        })
    ]);
    return race.then(
        function (v) { if (timer != null && typeof clearTimeout === "function") clearTimeout(timer); return v; },
        function (e) { if (timer != null && typeof clearTimeout === "function") clearTimeout(timer); throw e; }
    );
}

async function fetchHtml(path, timeoutMs) {
    const r = await httpFull(HOST + path, {
        method: "get",
        headers: {
            "User-Agent": UA,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
            "Accept-Encoding": "identity",
            "Referer": HOST + "/"
        },
        timeout: timeoutMs || 10000
    });
    saveCookies(r.headers);
    if (r.code >= 400) throw new Error("HTTP " + r.code);
    const text = r.content || "";
    if (!text || text.length < 500) throw new Error("页面为空 len=" + text.length);
    if (isGarbled(text)) throw new Error("响应压缩乱码");
    return text;
}

async function postJson(path, payload, extraHeaders, timeoutMs, stage) {
    const hdrs = Object.assign({
        "User-Agent": UA,
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Accept-Encoding": "identity",
        "Content-Type": "application/json",
        "Origin": HOST,
        "Referer": HOST + "/"
    }, extraHeaders || {});
    const ck = cookieHeader();
    if (ck) hdrs["Cookie"] = ck;

    const ms = Math.max(1500, timeoutMs || 5000);
    let r;
    try {
        r = await withTimeout(
            httpFull(HOST + path, {
                method: "post",
                headers: hdrs,
                body: JSON.stringify(payload),
                timeout: ms
            }),
            ms + 800,
            stage
        );
    } catch (e) {
        throw stageErr(stage, e);
    }
    saveCookies(r.headers);
    const text = r.content || "";
    if (isGarbled(text)) throw stageErr(stage, new Error("HTTP " + r.code + " 响应压缩乱码"));
    let data = null;
    try { data = JSON.parse(text); } catch (e) {}
    if (r.code >= 400) {
        const msg = (data && (data.message || data.error || data.msg)) || text.replace(/\s+/g, " ").slice(0, 90);
        const err = stageErr(stage, new Error("HTTP " + r.code + (msg ? " " + msg : "")));
        err.httpCode = r.code;
        throw err;
    }
    if (!data || typeof data !== "object") {
        throw stageErr(stage, new Error("响应非JSON " + text.replace(/\s+/g, " ").slice(0, 60)));
    }
    return data;
}

async function ensureCreds(timeoutMs) {
    if (creds.email && creds.password) return;
    if (extUrl) {
        try {
            const r = await withTimeout(
                httpFull(extUrl, {
                    method: "get",
                    headers: {"User-Agent": UA, "Accept-Encoding": "identity"},
                    timeout: Math.min(3500, timeoutMs || 3500)
                }),
                4000,
                "读配置"
            );
            if (r.code < 400 && r.content) parseExt(r.content, 1);
        } catch (e) {
            throw stageErr("读配置", e);
        }
    }
    if (!creds.email || !creds.password) {
        throw stageErr("登录", new Error("未填账号(" + extNote + ")"));
    }
}

async function login(timeoutMs) {
    if (accessToken) return accessToken;
    await ensureCreds(timeoutMs);
    const d = await postJson(
        "/api/auth/login",
        {email: creds.email, password: creds.password},
        {"Referer": HOST + "/login"},
        Math.min(5000, timeoutMs || 5000),
        "登录"
    );
    const tok = (d.auth && d.auth.session && d.auth.session.access_token) ||
        (d.session && d.session.access_token) ||
        (d.data && (d.data.access_token || (d.data.session && d.data.session.access_token))) ||
        d.access_token ||
        d.token ||
        "";
    if (!tok) {
        throw stageErr("登录", new Error("未返回token " + (d.message || d.error || JSON.stringify(d).slice(0, 80))));
    }
    accessToken = String(tok);
    return accessToken;
}

/* ---------------- 页面解析 ---------------- */
function parseCards(html) {
    const list = [];
    const seen = {};
    const re = /<a href="\/detail\/([^"]+)" title="([^"]*)"[^>]*>/g;
    let m;
    while ((m = re.exec(html))) {
        const id = m[1];
        if (seen[id]) continue;
        seen[id] = 1;
        const seg = html.slice(m.index, m.index + 4000);
        const pic = /src="(\/api\/image\/[^"]+)"/.exec(seg);
        const score = /([\d.]+)\s*分/.exec(seg.replace(/<[^>]+>/g, " "));
        list.push({
            vod_id: id,
            vod_name: unescapeHtml(m[2]),
            vod_pic: pic ? HOST + pic[1] : "",
            vod_remarks: score ? score[1] + "分" : ""
        });
    }
    return list;
}

const CLASSES = [
    {type_id: "3", type_name: "电影"}, {type_id: "4", type_name: "剧集"},
    {type_id: "5", type_name: "综艺"}, {type_id: "6", type_name: "动漫"},
    {type_id: "8", type_name: "短剧"}, {type_id: "7", type_name: "纪录片"},
    {type_id: "40", type_name: "4K"}
];
const FILTERS = {"3": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "喜剧", "v": "19"}, {"n": "爱情", "v": "20"}, {"n": "动作", "v": "21"}, {"n": "犯罪", "v": "22"}, {"n": "科幻", "v": "23"}, {"n": "奇幻", "v": "24"}, {"n": "冒险", "v": "25"}, {"n": "灾难", "v": "26"}, {"n": "惊悚", "v": "27"}, {"n": "恐怖", "v": "123"}, {"n": "剧情", "v": "28"}, {"n": "战争", "v": "29"}, {"n": "歌舞", "v": "30"}, {"n": "经典", "v": "31"}, {"n": "悬疑", "v": "32"}, {"n": "动画", "v": "113"}, {"n": "同性", "v": "124"}, {"n": "网络电影", "v": "125"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "4": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "偶像", "v": "129"}, {"n": "言情", "v": "127"}, {"n": "爱情", "v": "146"}, {"n": "古装", "v": "126"}, {"n": "历史", "v": "141"}, {"n": "玄幻", "v": "142"}, {"n": "谍战", "v": "136"}, {"n": "都市", "v": "132"}, {"n": "历险", "v": "143"}, {"n": "科幻", "v": "144"}, {"n": "军旅", "v": "135"}, {"n": "喜剧", "v": "133"}, {"n": "武侠", "v": "128"}, {"n": "江湖", "v": "145"}, {"n": "青春", "v": "131"}, {"n": "罪案", "v": "138"}, {"n": "家庭", "v": "130"}, {"n": "战争", "v": "134"}, {"n": "悬疑", "v": "137"}, {"n": "穿越", "v": "139"}, {"n": "宫廷", "v": "140"}, {"n": "神话", "v": "147"}, {"n": "商战", "v": "148"}, {"n": "警匪", "v": "149"}, {"n": "动作", "v": "150"}, {"n": "惊悚", "v": "151"}, {"n": "剧情", "v": "152"}, {"n": "同性", "v": "153"}, {"n": "奇幻", "v": "154"}, {"n": "短剧", "v": "155"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "5": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "真人秀", "v": "39"}, {"n": "选秀", "v": "38"}, {"n": "网综", "v": "94"}, {"n": "脱口秀", "v": "43"}, {"n": "搞笑", "v": "40"}, {"n": "竞技", "v": "91"}, {"n": "情感", "v": "33"}, {"n": "访谈", "v": "34"}, {"n": "演唱会", "v": "44"}, {"n": "晚会", "v": "92"}, {"n": "其它", "v": "45"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "6": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "热血", "v": "46"}, {"n": "格斗", "v": "47"}, {"n": "机战", "v": "48"}, {"n": "少女", "v": "49"}, {"n": "竞技", "v": "51"}, {"n": "科幻", "v": "52"}, {"n": "魔幻", "v": "53"}, {"n": "爆笑", "v": "54"}, {"n": "推理", "v": "55"}, {"n": "灵异", "v": "56"}, {"n": "穿越", "v": "116"}, {"n": "泡面", "v": "117"}, {"n": "治愈", "v": "118"}, {"n": "校园", "v": "119"}, {"n": "恋爱", "v": "120"}, {"n": "冒险", "v": "121"}, {"n": "剧场", "v": "57"}, {"n": "耽美", "v": "122"}, {"n": "其它", "v": "58"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "8": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "偶像", "v": "68"}, {"n": "爱情", "v": "69"}, {"n": "言情", "v": "72"}, {"n": "古装", "v": "70"}, {"n": "历史", "v": "71"}, {"n": "玄幻", "v": "73"}, {"n": "谍战", "v": "74"}, {"n": "都市", "v": "158"}, {"n": "历险", "v": "159"}, {"n": "科幻", "v": "160"}, {"n": "军旅", "v": "161"}, {"n": "喜剧", "v": "162"}, {"n": "武侠", "v": "163"}, {"n": "江湖", "v": "164"}, {"n": "罪案", "v": "165"}, {"n": "青春", "v": "166"}, {"n": "家庭", "v": "167"}, {"n": "战争", "v": "168"}, {"n": "悬疑", "v": "169"}, {"n": "穿越", "v": "170"}, {"n": "宫廷", "v": "171"}, {"n": "神话", "v": "172"}, {"n": "商战", "v": "175"}, {"n": "警匪", "v": "176"}, {"n": "动作", "v": "177"}, {"n": "惊悚", "v": "178"}, {"n": "剧情", "v": "179"}, {"n": "同性", "v": "180"}, {"n": "奇幻", "v": "181"}, {"n": "女性", "v": "182"}, {"n": "系统", "v": "183"}, {"n": "逆袭", "v": "185"}, {"n": "无敌", "v": "184"}, {"n": "乡村", "v": "186"}, {"n": "古风", "v": "187"}, {"n": "赘婿", "v": "188"}, {"n": "萌宝", "v": "189"}, {"n": "种田", "v": "190"}, {"n": "犯罪", "v": "191"}, {"n": "年代", "v": "192"}, {"n": "志怪", "v": "193"}, {"n": "战神", "v": "194"}, {"n": "婚姻", "v": "195"}, {"n": "现言", "v": "196"}, {"n": "宫斗", "v": "197"}, {"n": "友情", "v": "198"}, {"n": "职场", "v": "199"}, {"n": "民国", "v": "200"}, {"n": "法律", "v": "201"}, {"n": "抗战", "v": "202"}, {"n": "时空", "v": "203"}, {"n": "反转", "v": "204"}, {"n": "仙侠", "v": "205"}, {"n": "末世", "v": "206"}, {"n": "体育", "v": "207"}, {"n": "刑侦", "v": "208"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "7": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "文化", "v": "50"}, {"n": "探索", "v": "59"}, {"n": "军事", "v": "60"}, {"n": "解密", "v": "61"}, {"n": "科技", "v": "62"}, {"n": "历史", "v": "63"}, {"n": "人物", "v": "64"}, {"n": "自然", "v": "66"}, {"n": "其它", "v": "67"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "40": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}]};

function field(s, name) {
    const m = new RegExp('"' + name + '":"((?:\\\\.|[^"\\\\])*)"').exec(s);
    if (!m) return "";
    try { return JSON.parse('"' + m[1] + '"'); } catch (e) { return m[1]; }
}

async function detail(id) {
    const html = await fetchHtml("/detail/" + id);
    const s = html.replace(/\\"/g, "\"");
    const mediaId = field(s, "mediaId");
    if (!mediaId) throw new Error("详情无 mediaId");
    const safeMediaId = String(mediaId).replace(/[$#|]/g, "");
    const safeDetailId = String(id).replace(/[$#|]/g, "");
    const eps = [];
    const epSeg = /"episodes":\[([^\]]*)\]/.exec(s);
    if (epSeg) {
        const re = /\{"id":(\d+),"title":"((?:\\.|[^"\\])*)"\}/g;
        let m;
        while ((m = re.exec(epSeg[1]))) {
            let t = m[2];
            try { t = JSON.parse('"' + t + '"'); } catch (e) {}
            eps.push(t.replace(/[$#]/g, " ") + "$" + safeMediaId + "|" + m[1] + "|" + safeDetailId);
        }
    }
    if (!eps.length) throw new Error("详情无选集");

    const year = (field(s, "date") || "").slice(0, 4);
    const cover = field(s, "coverImgUrl");
    const pic = cover ? (/^https?:\/\//i.test(cover) ? cover : HOST + cover) : "";
    const statusText = field(s, "updateStatus") || "";
    const hasCreds = Boolean((creds.email && creds.password) || extUrl);
    const acctTag = hasCreds ? "1积分/集" : ("⚠" + extNote);
    let desc = field(s, "description") || "";
    if (lastPlayErr) {
        desc = "【上次播放报错】" + lastPlayErr + "\n\n" + desc;
    }

    return {
        list: [{
            vod_id: id,
            vod_name: field(s, "title"),
            vod_pic: pic,
            vod_remarks: (statusText ? (statusText + " · ") : "") + acctTag,
            vod_year: year,
            vod_area: field(s, "regional"),
            vod_lang: field(s, "lang"),
            vod_actor: field(s, "actor"),
            vod_director: field(s, "director"),
            vod_content: desc,
            vod_play_from: "在线播放",
            vod_play_url: eps.join("#")
        }]
    };
}

async function play(flag, id) {
    const parts = String(id || "").split("|");
    let mediaId = parts[0] || "";
    try { mediaId = decodeURIComponent(mediaId); } catch (e) {}
    const episodeId = parts[1] || "";
    const detailId = parts[2] || "";
    if (!mediaId || !episodeId) throw stageErr("参数", new Error("播放参数无效"));

    const refUrl = detailId ? (HOST + "/detail/" + detailId) : (HOST + "/");
    const deadline = Date.now() + PLAY_BUDGET_MS;

    for (let attempt = 0; attempt < 2; attempt++) {
        const remain1 = deadline - Date.now();
        if (remain1 < 2000) throw stageErr("超时", new Error("请求超时，请切线路/换源"));

        const tok = await login(Math.min(5000, remain1 - 1200));
        const remain2 = deadline - Date.now();
        if (remain2 < 1500) throw stageErr("超时", new Error("登录后超时，请切线路/换源"));

        let d;
        try {
            d = await postJson(
                "/api/play/token",
                {
                    mediaId: mediaId,
                    episodeId: String(episodeId),
                    title: "IFN",
                    quality: "normal",
                    inline: true,
                    next: null
                },
                {
                    "Authorization": "Bearer " + tok,
                    "Referer": refUrl
                },
                Math.min(5500, remain2),
                "令牌"
            );
        } catch (e) {
            if (attempt === 0 && (e.httpCode === 401 || e.httpCode === 403 || /授权|过期|登录|unauthor|expired/i.test(errText(e))) && deadline - Date.now() > 3500) {
                accessToken = "";
                clearCookies();
                continue;
            }
            throw e;
        }

        const rawPath = (d && (d.playlistPath || d.playlistUrl || d.url || d.streamUrl ||
            (d.data && (d.data.playlistPath || d.data.playlistUrl || d.data.url)))) || "";
        if (rawPath) {
            lastPlayErr = "";
            let playUrl = /^https?:\/\//i.test(rawPath)
                ? rawPath
                : (HOST + (rawPath.indexOf("/") === 0 ? rawPath : ("/" + rawPath)));
            if (playUrl.indexOf("ts=true") < 0) {
                playUrl += (playUrl.indexOf("?") >= 0 ? "&" : "?") + "ts=true&reslo=false";
            }
            let url = "";
            try { url = await proxiedPlayUrl(playUrl, deadline); } catch (e) { url = ""; }
            return {
                parse: 0,
                url: url || playUrl,
                header: {"User-Agent": UA, "Referer": HOST + "/"}
            };
        }

        const errMsg = (d && (d.message || d.error || d.msg)) || JSON.stringify(d).slice(0, 90);
        if (attempt === 0 && /授权|过期|登录|unauthor|expired/i.test(errMsg) && deadline - Date.now() > 3500) {
            accessToken = "";
            clearCookies();
            continue;
        }
        throw stageErr("令牌", new Error(errMsg));
    }
    throw stageErr("令牌", new Error("播放失败"));
}


/* ---- m3u8 分片改写 ts 代理，经壳本地 proxy 同步下发 ----
   旧壳 dual.safeProxy: proxy 返回 Promise 直接换占位图，故 proxy 必须同步；
   改写在 playerContent(可异步)预先做好存缓存，proxy 只查缓存。 */
let proxyUrlFn = null;
const m3u8Cache = {};
const m3u8Order = [];
function b64OfText(text) {
    const bytes = [];
    for (let i = 0; i < text.length; i++) {
        let c = text.charCodeAt(i);
        if (c < 128) bytes.push(c);
        else if (c < 2048) { bytes.push(192 | (c >> 6), 128 | (c & 63)); }
        else { bytes.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63)); }
    }
    const B = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
        out += B[a >> 2] + B[((a & 3) << 4) | ((b || 0) >> 4)] +
            (b == null ? "=" : B[((b & 15) << 2) | ((c || 0) >> 6)]) +
            (c == null ? "=" : B[c & 63]);
    }
    return out;
}
function absUrl(base, u) {
    if (/^https?:\/\//i.test(u)) return u;
    const m = /^(https?:\/\/[^\/]+)(\/[^?#]*)?/.exec(base);
    if (!m) return u;
    if (u.indexOf("//") === 0) return base.split(":")[0] + ":" + u;
    if (u.charAt(0) === "/") return m[1] + u;
    const dir = (m[2] || "/").replace(/[^\/]*$/, "");
    return m[1] + dir + u;
}
function rewriteM3u8(text, baseUrl) {
    let n = 0;
    const wrap = function (u) {
        const abs = absUrl(baseUrl, u.trim());
        if (/^https:\/\/ts\d+\.ifn\.watch\//i.test(abs)) return abs;
        n++;
        return "https://ts" + ((n - 1) % 10 + 1) + ".ifn.watch/api/ts?url=" + encodeURIComponent(abs);
    };
    const lines = String(text).split(/\r?\n/).map(function (line) {
        const t = line.trim();
        if (!t) return line;
        if (t.charAt(0) === "#") return line.replace(/URI="([^"]+)"/g, function (_, u) { return 'URI="' + wrap(u) + '"'; });
        return wrap(t);
    });
    return {text: lines.join("\n"), segments: n};
}
function m3u8ProxyUrl(id) {
    if (proxyUrlFn) {
        try {
            const r = proxyUrlFn({type: "m3u8", id: id});
            if (typeof r === "string" && r) return r;
        } catch (e) {}
    }
    let base = "";
    try { if (typeof getProxy === "function") base = getProxy(true); } catch (e) {}
    if (typeof base !== "string" || !base) base = "http://127.0.0.1:9978/proxy?do=js";
    return base + "&type=m3u8&id=" + encodeURIComponent(id);
}
function proxyParam(params, key) {
    try {
        let p = params;
        if (typeof p === "string") {
            const t = p.trim();
            if (t.charAt(0) === "{") { try { p = JSON.parse(t); } catch (e) { p = null; } }
            if (!p || typeof p !== "object") {
                p = {};
                t.split("&").forEach(function (pair) {
                    const i = pair.indexOf("=");
                    if (i > 0) p[pair.slice(0, i)] = pair.slice(i + 1);
                });
            }
        }
        let v = p && p[key] != null ? p[key] : "";
        if (Array.isArray(v)) v = v.length ? v[0] : "";
        v = String(v || "");
        try { v = decodeURIComponent(v); } catch (e) {}
        return v;
    } catch (e) { return ""; }
}
const PLACEHOLDER = [200, "image/png", "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=", {"Cache-Control": "no-store"}, 1];
function m3u8Proxy(params) {
    try {
        if (proxyParam(params, "type") !== "m3u8") return PLACEHOLDER;
        const hit = m3u8Cache[proxyParam(params, "id")];
        if (!hit || Date.now() - hit.at > 3600000) return PLACEHOLDER;
        const headers = {"Cache-Control": "no-store"};
        if (isLegacy() || !proxyUrlFn)
            return [200, "application/vnd.apple.mpegurl", b64OfText(hit.text), headers, 1];
        const bytes = [];
        for (let i = 0; i < hit.text.length; i++) bytes.push(hit.text.charCodeAt(i) & 255);
        return [200, "application/vnd.apple.mpegurl", bytes, headers];
    } catch (e) { return PLACEHOLDER; }
}
async function proxiedPlayUrl(playUrl, deadline) {
    const remain = deadline - Date.now();
    if (remain < 1200) return "";
    const r = await httpFull(playUrl, {
        method: "get",
        headers: {"User-Agent": UA, "Referer": HOST + "/", "Accept-Encoding": "identity"},
        timeout: Math.min(4000, remain)
    });
    if (r.code >= 400 || !r.content || r.content.indexOf("#EXTM3U") < 0) return "";
    const rw = rewriteM3u8(r.content, playUrl);
    if (!rw.segments) return "";
    const id = "ifn" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
    m3u8Cache[id] = {text: rw.text, at: Date.now()};
    m3u8Order.push(id);
    while (m3u8Order.length > 4) delete m3u8Cache[m3u8Order.shift()];
    return m3u8ProxyUrl(id);
}

function diagPlayResult(msg) {
    lastPlayErr = String(msg) + " [ext=" + extNote + "]";
    return {
        parse: 0,
        jx: 0,
        url: "",
        msg: "IFN播放失败: " + lastPlayErr
    };
}

const logic = {
    init(ext) {
        parseExt(ext, 0);
    },
    async homeContent(filter) {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        try { return {list: parseCards(await fetchHtml("/category/3")).slice(0, 30)}; }
        catch (e) { return {list: []}; }
    },
    async categoryContent(tid, pg, filter, extend) {
        try {
            const page = Math.max(1, parseInt(pg) || 1);
            const ext = parseExtendObj(extend);
            const qs = ["page=" + page];
            ["subCategory", "sort", "resolution", "area", "language", "year", "status"].forEach(function (k) {
                if (ext[k]) qs.push(k + "=" + encodeURIComponent(ext[k]));
            });
            const list = parseCards(await fetchHtml("/category/" + tid + "?" + qs.join("&")));
            if (!list.length) throw new Error("列表为空");
            return {list: list, page: page, pagecount: 999, limit: list.length, total: 99999};
        } catch (e) {
            return diagPage("分类", e);
        }
    },
    async detailContent(ids) {
        const id = String((Array.isArray(ids) ? ids[0] : ids) || "");
        try {
            return await detail(id);
        } catch (e) {
            return {
                list: [{
                    vod_id: id,
                    vod_name: "⚠ IFN详情失败（截图发我）",
                    vod_pic: "",
                    vod_remarks: errText(e),
                    vod_play_from: "在线播放",
                    vod_play_url: "诊断$diag"
                }]
            };
        }
    },
    async searchContent(wd, quick, pg) {
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        try {
            const list = parseCards(await fetchHtml("/search?q=" + encodeURIComponent(wd), 4800));
            if (!list.length) {
                if (isQuick) return {list: [], page: 1, pagecount: 1, limit: 30, total: 0};
                throw new Error("搜索无结果");
            }
            return {list: list, page: 1, pagecount: 1, limit: list.length, total: list.length};
        } catch (e) {
            if (isQuick) return {list: [], page: 1, pagecount: 1, limit: 30, total: 0};
            return diagPage("搜索", e);
        }
    },
    async playerContent(flag, id) {
        try { return await play(flag, id); }
        catch (e) { return diagPlayResult(errText(e)); }
    },
    setProxyUrl(fn) { proxyUrlFn = fn; },
    proxy(params) { return m3u8Proxy(params); }
};

export default dual(logic);
