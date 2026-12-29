// 低端影视 ddys.io / dduanys.* TVBox JS 源
// 仅依赖 lib/dual.js 既有的 {dual, httpFull, isLegacy}，不修改 dual.js / aptv.js。
import {dual, httpFull, isLegacy} from "../lib/dual.js";

// 镜像优先（对 OkHttp 稳定 200），主域 ddys.io 并行竞速（异步壳 4 域同时起跑，同步壳优先稳连镜像）
const HOSTS = [
    "https://dduanys.beauty",
    "https://dduanys.homes",
    "https://dduanys.lol",
    "https://ddys.io"
];

const UA_MOBILE = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";

const cookieJar = {}; // host -> {k: v}
let goodHost = "";
const badUntil = {};
const hostMs = {};
const lineAlt = {};
const probeCache = {};
const pageCache = {};
let lastAttempts = "";
let lastDiag = "";

const CLASSES = [
    {type_id: "movie", type_name: "电影"},
    {type_id: "series", type_name: "剧集"},
    {type_id: "variety", type_name: "综艺"},
    {type_id: "anime", type_name: "动漫"}
];
const FILTERS = {"movie": [{"key": "sort", "name": "排序", "value": [{"n": "最新更新", "v": ""}, {"n": "豆瓣评分", "v": "rating"}, {"n": "近期热门", "v": "popular"}]}, {"key": "genre", "name": "分类", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "action"}, {"n": "喜剧", "v": "comedy"}, {"n": "爱情", "v": "romance"}, {"n": "科幻", "v": "scifi"}, {"n": "悬疑", "v": "thriller"}, {"n": "剧情", "v": "drama"}, {"n": "恐怖", "v": "horror"}, {"n": "惊悚", "v": "suspense"}, {"n": "冒险", "v": "adventure"}, {"n": "战争", "v": "war"}, {"n": "历史", "v": "history"}, {"n": "传记", "v": "biography"}, {"n": "犯罪", "v": "crime"}, {"n": "西部", "v": "western"}, {"n": "奇幻", "v": "fantasy"}, {"n": "音乐", "v": "music"}, {"n": "歌舞", "v": "musical"}, {"n": "家庭", "v": "family"}, {"n": "运动", "v": "sport"}, {"n": "古装", "v": "costume"}, {"n": "武侠", "v": "martial"}, {"n": "都市", "v": "urban"}, {"n": "灾难", "v": "disaster"}, {"n": "纪录片", "v": "documentary"}, {"n": "动画", "v": "animation"}, {"n": "短片", "v": "short"}, {"n": "真人秀", "v": "realityshow"}, {"n": "脱口秀", "v": "talkshow"}, {"n": "黑色幽默", "v": "darkcomedy"}, {"n": "末日", "v": "apocalypse"}, {"n": "谍战", "v": "espionage"}, {"n": "职场", "v": "workplace"}, {"n": "校园", "v": "campus"}, {"n": "推理", "v": "mystery"}, {"n": "情色", "v": "erotic"}, {"n": "其他", "v": "other"}]}, {"key": "region", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国", "v": "china"}, {"n": "美国", "v": "usa"}, {"n": "日本", "v": "japan"}, {"n": "韩国", "v": "korea"}, {"n": "英国", "v": "uk"}, {"n": "法国", "v": "france"}, {"n": "德国", "v": "germany"}, {"n": "印度", "v": "india"}, {"n": "意大利", "v": "italy"}, {"n": "西班牙", "v": "spain"}, {"n": "加拿大", "v": "canada"}, {"n": "澳大利亚", "v": "australia"}, {"n": "俄罗斯", "v": "russia"}, {"n": "泰国", "v": "thailand"}, {"n": "中国香港", "v": "hongkong"}, {"n": "中国台湾", "v": "taiwan"}, {"n": "中国澳门", "v": "macau"}, {"n": "巴西", "v": "brazil"}, {"n": "墨西哥", "v": "mexico"}, {"n": "土耳其", "v": "turkey"}, {"n": "瑞典", "v": "sweden"}, {"n": "丹麦", "v": "denmark"}, {"n": "挪威", "v": "norway"}, {"n": "荷兰", "v": "netherlands"}, {"n": "伊朗", "v": "iran"}, {"n": "波兰", "v": "poland"}, {"n": "新加坡", "v": "singapore"}, {"n": "马来西亚", "v": "malaysia"}, {"n": "越南", "v": "vietnam"}, {"n": "菲律宾", "v": "philippines"}, {"n": "印度尼西亚", "v": "indonesia"}, {"n": "阿根廷", "v": "argentina"}, {"n": "南非", "v": "southafrica"}, {"n": "其他", "v": "other"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2030", "v": "2030"}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}]}], "series": [{"key": "sort", "name": "排序", "value": [{"n": "最新更新", "v": ""}, {"n": "豆瓣评分", "v": "rating"}, {"n": "近期热门", "v": "popular"}]}, {"key": "genre", "name": "分类", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "action"}, {"n": "喜剧", "v": "comedy"}, {"n": "爱情", "v": "romance"}, {"n": "科幻", "v": "scifi"}, {"n": "悬疑", "v": "thriller"}, {"n": "剧情", "v": "drama"}, {"n": "恐怖", "v": "horror"}, {"n": "惊悚", "v": "suspense"}, {"n": "冒险", "v": "adventure"}, {"n": "战争", "v": "war"}, {"n": "历史", "v": "history"}, {"n": "传记", "v": "biography"}, {"n": "犯罪", "v": "crime"}, {"n": "西部", "v": "western"}, {"n": "奇幻", "v": "fantasy"}, {"n": "音乐", "v": "music"}, {"n": "歌舞", "v": "musical"}, {"n": "家庭", "v": "family"}, {"n": "运动", "v": "sport"}, {"n": "古装", "v": "costume"}, {"n": "武侠", "v": "martial"}, {"n": "都市", "v": "urban"}, {"n": "灾难", "v": "disaster"}, {"n": "纪录片", "v": "documentary"}, {"n": "动画", "v": "animation"}, {"n": "短片", "v": "short"}, {"n": "真人秀", "v": "realityshow"}, {"n": "脱口秀", "v": "talkshow"}, {"n": "黑色幽默", "v": "darkcomedy"}, {"n": "末日", "v": "apocalypse"}, {"n": "谍战", "v": "espionage"}, {"n": "职场", "v": "workplace"}, {"n": "校园", "v": "campus"}, {"n": "推理", "v": "mystery"}, {"n": "情色", "v": "erotic"}, {"n": "其他", "v": "other"}]}, {"key": "region", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国", "v": "china"}, {"n": "美国", "v": "usa"}, {"n": "日本", "v": "japan"}, {"n": "韩国", "v": "korea"}, {"n": "英国", "v": "uk"}, {"n": "法国", "v": "france"}, {"n": "德国", "v": "germany"}, {"n": "印度", "v": "india"}, {"n": "意大利", "v": "italy"}, {"n": "西班牙", "v": "spain"}, {"n": "加拿大", "v": "canada"}, {"n": "澳大利亚", "v": "australia"}, {"n": "俄罗斯", "v": "russia"}, {"n": "泰国", "v": "thailand"}, {"n": "中国香港", "v": "hongkong"}, {"n": "中国台湾", "v": "taiwan"}, {"n": "中国澳门", "v": "macau"}, {"n": "巴西", "v": "brazil"}, {"n": "墨西哥", "v": "mexico"}, {"n": "土耳其", "v": "turkey"}, {"n": "瑞典", "v": "sweden"}, {"n": "丹麦", "v": "denmark"}, {"n": "挪威", "v": "norway"}, {"n": "荷兰", "v": "netherlands"}, {"n": "伊朗", "v": "iran"}, {"n": "波兰", "v": "poland"}, {"n": "新加坡", "v": "singapore"}, {"n": "马来西亚", "v": "malaysia"}, {"n": "越南", "v": "vietnam"}, {"n": "菲律宾", "v": "philippines"}, {"n": "印度尼西亚", "v": "indonesia"}, {"n": "阿根廷", "v": "argentina"}, {"n": "南非", "v": "southafrica"}, {"n": "其他", "v": "other"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2030", "v": "2030"}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}]}], "variety": [{"key": "sort", "name": "排序", "value": [{"n": "最新更新", "v": ""}, {"n": "豆瓣评分", "v": "rating"}, {"n": "近期热门", "v": "popular"}]}, {"key": "genre", "name": "分类", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "action"}, {"n": "喜剧", "v": "comedy"}, {"n": "爱情", "v": "romance"}, {"n": "科幻", "v": "scifi"}, {"n": "悬疑", "v": "thriller"}, {"n": "剧情", "v": "drama"}, {"n": "恐怖", "v": "horror"}, {"n": "惊悚", "v": "suspense"}, {"n": "冒险", "v": "adventure"}, {"n": "战争", "v": "war"}, {"n": "历史", "v": "history"}, {"n": "传记", "v": "biography"}, {"n": "犯罪", "v": "crime"}, {"n": "西部", "v": "western"}, {"n": "奇幻", "v": "fantasy"}, {"n": "音乐", "v": "music"}, {"n": "歌舞", "v": "musical"}, {"n": "家庭", "v": "family"}, {"n": "运动", "v": "sport"}, {"n": "古装", "v": "costume"}, {"n": "武侠", "v": "martial"}, {"n": "都市", "v": "urban"}, {"n": "灾难", "v": "disaster"}, {"n": "纪录片", "v": "documentary"}, {"n": "动画", "v": "animation"}, {"n": "短片", "v": "short"}, {"n": "真人秀", "v": "realityshow"}, {"n": "脱口秀", "v": "talkshow"}, {"n": "黑色幽默", "v": "darkcomedy"}, {"n": "末日", "v": "apocalypse"}, {"n": "谍战", "v": "espionage"}, {"n": "职场", "v": "workplace"}, {"n": "校园", "v": "campus"}, {"n": "推理", "v": "mystery"}, {"n": "情色", "v": "erotic"}, {"n": "其他", "v": "other"}]}, {"key": "region", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国", "v": "china"}, {"n": "美国", "v": "usa"}, {"n": "日本", "v": "japan"}, {"n": "韩国", "v": "korea"}, {"n": "英国", "v": "uk"}, {"n": "法国", "v": "france"}, {"n": "德国", "v": "germany"}, {"n": "印度", "v": "india"}, {"n": "意大利", "v": "italy"}, {"n": "西班牙", "v": "spain"}, {"n": "加拿大", "v": "canada"}, {"n": "澳大利亚", "v": "australia"}, {"n": "俄罗斯", "v": "russia"}, {"n": "泰国", "v": "thailand"}, {"n": "中国香港", "v": "hongkong"}, {"n": "中国台湾", "v": "taiwan"}, {"n": "中国澳门", "v": "macau"}, {"n": "巴西", "v": "brazil"}, {"n": "墨西哥", "v": "mexico"}, {"n": "土耳其", "v": "turkey"}, {"n": "瑞典", "v": "sweden"}, {"n": "丹麦", "v": "denmark"}, {"n": "挪威", "v": "norway"}, {"n": "荷兰", "v": "netherlands"}, {"n": "伊朗", "v": "iran"}, {"n": "波兰", "v": "poland"}, {"n": "新加坡", "v": "singapore"}, {"n": "马来西亚", "v": "malaysia"}, {"n": "越南", "v": "vietnam"}, {"n": "菲律宾", "v": "philippines"}, {"n": "印度尼西亚", "v": "indonesia"}, {"n": "阿根廷", "v": "argentina"}, {"n": "南非", "v": "southafrica"}, {"n": "其他", "v": "other"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2030", "v": "2030"}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}]}], "anime": [{"key": "sort", "name": "排序", "value": [{"n": "最新更新", "v": ""}, {"n": "豆瓣评分", "v": "rating"}, {"n": "近期热门", "v": "popular"}]}, {"key": "genre", "name": "分类", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "action"}, {"n": "喜剧", "v": "comedy"}, {"n": "爱情", "v": "romance"}, {"n": "科幻", "v": "scifi"}, {"n": "悬疑", "v": "thriller"}, {"n": "剧情", "v": "drama"}, {"n": "恐怖", "v": "horror"}, {"n": "惊悚", "v": "suspense"}, {"n": "冒险", "v": "adventure"}, {"n": "战争", "v": "war"}, {"n": "历史", "v": "history"}, {"n": "传记", "v": "biography"}, {"n": "犯罪", "v": "crime"}, {"n": "西部", "v": "western"}, {"n": "奇幻", "v": "fantasy"}, {"n": "音乐", "v": "music"}, {"n": "歌舞", "v": "musical"}, {"n": "家庭", "v": "family"}, {"n": "运动", "v": "sport"}, {"n": "古装", "v": "costume"}, {"n": "武侠", "v": "martial"}, {"n": "都市", "v": "urban"}, {"n": "灾难", "v": "disaster"}, {"n": "纪录片", "v": "documentary"}, {"n": "动画", "v": "animation"}, {"n": "短片", "v": "short"}, {"n": "真人秀", "v": "realityshow"}, {"n": "脱口秀", "v": "talkshow"}, {"n": "黑色幽默", "v": "darkcomedy"}, {"n": "末日", "v": "apocalypse"}, {"n": "谍战", "v": "espionage"}, {"n": "职场", "v": "workplace"}, {"n": "校园", "v": "campus"}, {"n": "推理", "v": "mystery"}, {"n": "情色", "v": "erotic"}, {"n": "其他", "v": "other"}]}, {"key": "region", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国", "v": "china"}, {"n": "美国", "v": "usa"}, {"n": "日本", "v": "japan"}, {"n": "韩国", "v": "korea"}, {"n": "英国", "v": "uk"}, {"n": "法国", "v": "france"}, {"n": "德国", "v": "germany"}, {"n": "印度", "v": "india"}, {"n": "意大利", "v": "italy"}, {"n": "西班牙", "v": "spain"}, {"n": "加拿大", "v": "canada"}, {"n": "澳大利亚", "v": "australia"}, {"n": "俄罗斯", "v": "russia"}, {"n": "泰国", "v": "thailand"}, {"n": "中国香港", "v": "hongkong"}, {"n": "中国台湾", "v": "taiwan"}, {"n": "中国澳门", "v": "macau"}, {"n": "巴西", "v": "brazil"}, {"n": "墨西哥", "v": "mexico"}, {"n": "土耳其", "v": "turkey"}, {"n": "瑞典", "v": "sweden"}, {"n": "丹麦", "v": "denmark"}, {"n": "挪威", "v": "norway"}, {"n": "荷兰", "v": "netherlands"}, {"n": "伊朗", "v": "iran"}, {"n": "波兰", "v": "poland"}, {"n": "新加坡", "v": "singapore"}, {"n": "马来西亚", "v": "malaysia"}, {"n": "越南", "v": "vietnam"}, {"n": "菲律宾", "v": "philippines"}, {"n": "印度尼西亚", "v": "indonesia"}, {"n": "阿根廷", "v": "argentina"}, {"n": "南非", "v": "southafrica"}, {"n": "其他", "v": "other"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2030", "v": "2030"}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}]}]};

/* ---------------- 基础工具 ---------------- */
function decode(s) {
    return String(s || "")
        .replace(/&quot;/g, "\"")
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&nbsp;/g, " ")
        .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); })
        .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); })
        .replace(/&amp;/g, "&")
        .trim();
}
function stripTags(s) {
    return decode(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}
function attr(tag, name) {
    const m = new RegExp("(?:^|[\\s<])" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+))", "i").exec(tag || "");
    return m ? decode(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || ""))) : "";
}
function errText(e) {
    return String((e && e.message) || e || "未知错误").slice(0, 300);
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
function saveCookie(host, r) {
    try {
        const map = normalizeHeaders(r && r.headers);
        let sc = null;
        const keys = Object.keys(map);
        for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === "set-cookie") { sc = map[keys[i]]; break; }
        }
        if (!sc) return;
        const arr = Array.isArray(sc) ? sc : String(sc).split(/,(?=\s*[A-Za-z0-9_\-]+=)/);
        const jar = cookieJar[host] || (cookieJar[host] = {});
        arr.forEach(function (part) {
            const m = /^\s*([A-Za-z0-9_\-]+)=([^;]*)/.exec(String(part));
            if (m && !/^(?:expires|max-age|path|domain|samesite|secure|httponly)$/i.test(m[1])) {
                jar[m[1]] = m[2].trim();
            }
        });
    } catch (e) {}
}
function cookieStr(host) {
    const jar = cookieJar[host] || {};
    return Object.keys(jar).map(function (k) { return k + "=" + jar[k]; }).join("; ");
}
function isGarbled(text) {
    const head = String(text || "").slice(0, 260);
    if (!head) return false;
    let bad = 0;
    for (let i = 0; i < head.length; i++) {
        const c = head.charCodeAt(i);
        if (c === 0xFFFD || (c < 9) || (c > 13 && c < 32)) bad++;
    }
    return bad >= 3;
}
function isCfPage(text) {
    return /Just a moment|cf-mitigated|challenges\.cloudflare\.com|Attention Required|cf-browser-verification/i.test(text || "");
}

// 核心修复：默认使用 Accept-Encoding: identity 禁止服务器下发壳无法解压的 br/zstd/原始 gzip；
// 当 autoGzip=true 时完全省略 Accept-Encoding，交由 OkHttp 内置透明 gzip 拦截器自动解压。
function docHeaders(host, profile, autoGzip) {
    const h = {
        "User-Agent": profile === 1 ? UA_IOS : UA_MOBILE,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Upgrade-Insecure-Requests": "1"
    };
    if (!autoGzip) h["Accept-Encoding"] = "identity";
    const ck = cookieStr(host);
    if (ck) h["Cookie"] = ck;
    return h;
}

function diagItem(stage, e) {
    const msg = errText(e);
    lastDiag = stage + "失败: " + msg + (lastAttempts ? "\n尝试详情: " + lastAttempts : "");
    return {
        vod_id: "ddys-diag",
        vod_name: "⚠ 低端影视" + stage + "失败·点开看",
        vod_pic: "",
        vod_remarks: msg.slice(0, 60)
    };
}
function diagPage(pg, stage, e) {
    return {page: pg, pagecount: pg, limit: 24, total: 1, list: [diagItem(stage, e)]};
}
function emptyPage(pg) {
    return {page: pg, pagecount: pg, limit: 24, total: 0, list: []};
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") { try { return JSON.parse(extend) || {}; } catch (e) { return {}; } }
    return extend;
}
function pageResult(list, pg) {
    const full = list.length >= 24;
    return {
        page: pg,
        pagecount: full ? 999 : pg,
        limit: 24,
        total: full ? 999 * 24 : (pg - 1) * 24 + list.length,
        list: list
    };
}

function rankedHosts() {
    const now = Date.now();
    const base = (goodHost && !(badUntil[goodHost] > now))
        ? [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }))
        : HOSTS.slice();
    const idxMap = {};
    base.forEach(function (h, i) { idxMap[h] = i; });
    return base.slice().sort(function (a, b) {
        const ba = badUntil[a] > now ? 1 : 0;
        const bb = badUntil[b] > now ? 1 : 0;
        if (ba !== bb) return ba - bb;
        const ma = hostMs[a] != null ? hostMs[a] : 99999;
        const mb = hostMs[b] != null ? hostMs[b] : 99999;
        if (ma !== mb) return ma - mb;
        return idxMap[a] - idxMap[b];
    });
}
function noteHost(host, ms, ok) {
    if (ok) {
        hostMs[host] = hostMs[host] != null ? Math.round(hostMs[host] * 0.5 + ms * 0.5) : ms;
        delete badUntil[host];
    } else {
        hostMs[host] = Math.max(hostMs[host] || 0, 5000);
        badUntil[host] = Date.now() + 30000;
    }
}
function shortHost(host) {
    return String(host || "").replace(/^https?:\/\//i, "");
}
function validPage(r, path) {
    if (!r) return "无响应";
    if (r.code >= 400) return "HTTP" + r.code + (isCfPage(r.content) ? "(CF)" : "");
    const c = r.content || "";
    if (c.length < 400) return "空L" + c.length;
    if (isGarbled(c)) return "压缩乱码(" + (getHeader(r.headers, "content-encoding") || "bin") + ")";
    if (isCfPage(c)) return "CF验证页";
    if (c.indexOf("movie-card") < 0 && c.indexOf("switchSource") < 0 &&
        !/href=["']\/(?:movie|series|variety|anime)\/[a-z0-9]/i.test(c) &&
        path.indexOf("/search") !== 0) {
        return "无列表L" + c.length;
    }
    return "";
}

async function fetchOneHost(host, path, timeoutMs, attempts) {
    const t0 = Date.now();
    const tag = shortHost(host);
    let r = await httpFull(host + path, {headers: docHeaders(host, 0, false), timeout: timeoutMs});
    saveCookie(host, r);

    // 若遇到未解压压缩流，去掉 Accept-Encoding 让 OkHttp 自动透明解压 gzip 重试一次
    if (r && r.code < 400 && isGarbled(r.content)) {
        attempts.push(tag + " 乱码重试");
        r = await httpFull(host + path, {headers: docHeaders(host, 0, true), timeout: Math.max(1200, timeoutMs - (Date.now() - t0))});
        saveCookie(host, r);
    } else if (r && r.code === 403 && Date.now() - t0 < timeoutMs - 1500) {
        r = await httpFull(host + path, {headers: docHeaders(host, 1, false), timeout: Math.max(1200, timeoutMs - (Date.now() - t0))});
        saveCookie(host, r);
    }

    const ms = Date.now() - t0;
    const bad = validPage(r, path);
    attempts.push(tag + ":" + (bad || r.code) + "/" + ms + "ms");
    if (bad) {
        noteHost(host, ms, false);
        throw new Error(tag + " " + bad);
    }
    noteHost(host, ms, true);
    return {html: r.content, host: host, t: Date.now(), ms: ms};
}

// 异步壳（FongMi 5.9.3 / CatVod）：全镜像并行竞速 + 硬截止；
// 旧壳（同步 req）：严格按超时预算顺序尝试，首个成功立刻返回，绝不堵死主线程。
async function fetchPage(path, budgetMs, useCache) {
    if (useCache) {
        const c = pageCache[path];
        if (c && Date.now() - c.t < 120000) {
            lastAttempts = "cache " + shortHost(c.host);
            return c;
        }
    }
    const totalMs = budgetMs || 7000;
    const deadline = Date.now() + totalMs;
    const hosts = rankedHosts();
    const attempts = [];

    if (!isLegacy()) {
        try {
            const out = await new Promise(function (resolve, reject) {
                let settled = false, failed = 0, lastErr = null, timer = null;
                function finish(fn, val) {
                    if (settled) return;
                    settled = true;
                    if (timer != null && typeof clearTimeout === "function") clearTimeout(timer);
                    fn(val);
                }
                if (typeof setTimeout === "function") {
                    timer = setTimeout(function () {
                        attempts.push("硬截止" + totalMs + "ms");
                        finish(reject, lastErr || new Error("全部镜像超时"));
                    }, totalMs);
                }
                hosts.forEach(function (host) {
                    fetchOneHost(host, path, totalMs, attempts).then(
                        function (res) { finish(resolve, res); },
                        function (err) {
                            lastErr = err;
                            failed++;
                            if (failed >= hosts.length) finish(reject, lastErr || new Error("全部镜像失败"));
                        }
                    );
                });
            });
            goodHost = out.host;
            lastAttempts = attempts.join(" | ") + " -> 胜出:" + shortHost(out.host);
            if (useCache) pageCache[path] = out;
            return out;
        } catch (e) {
            lastAttempts = attempts.join(" | ");
            throw e;
        }
    }

    // 旧壳同步模式：顺序短超时尝试，首个 200 立即返回
    let lastErr = null;
    for (let i = 0; i < hosts.length; i++) {
        const rem = deadline - Date.now();
        if (i > 0 && rem < 1000) {
            attempts.push("剩余" + (hosts.length - i) + "镜像跳过");
            break;
        }
        try {
            const out = await fetchOneHost(hosts[i], path, Math.min(2800, Math.max(1200, rem)), attempts);
            goodHost = out.host;
            lastAttempts = attempts.join(" | ");
            if (useCache) pageCache[path] = out;
            return out;
        } catch (e) {
            lastErr = e;
        }
    }
    lastAttempts = attempts.join(" | ");
    throw lastErr || new Error("请求失败");
}

/* ---------------- 列表、封面与详情解析 ---------------- */
function picDirect(u, host) {
    const raw = decode(String(u || "")).trim();
    if (!raw || /^data:/i.test(raw)) return "";
    if (raw.indexOf("//") === 0) return "https:" + raw;
    if (raw.indexOf("/") === 0) return (host || goodHost || HOSTS[0]) + raw;
    return raw.replace(/^http:\/\//i, "https://");
}

function parseCards(html, host) {
    const raw = String(html || "");
    const list = [];
    const seen = {};

    const re = /<a\b([^>]*href\s*=\s*["']\/(movie|series|variety|anime)\/([a-z0-9][a-z0-9\-]*)["'][^>]*)>/gi;
    let m;
    while ((m = re.exec(raw))) {
        const aTag = m[1] || "";
        if (aTag.indexOf("overflow-hidden") < 0 && aTag.indexOf("movie-card") < 0 &&
            raw.slice(Math.max(0, m.index - 200), m.index).indexOf("movie-card") < 0) {
            continue;
        }
        const id = m[2] + "/" + m[3];
        if (seen[id]) continue;
        const seg = raw.slice(m.index, m.index + 2800);
        const imgM = /<img\b[^>]*>/i.exec(seg);
        const pic = imgM ? picDirect(
            attr(imgM[0], "data-original") || attr(imgM[0], "data-src") || attr(imgM[0], "src"),
            host
        ) : "";
        const titleM = /<h3[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/i.exec(seg);
        const name = titleM ? stripTags(titleM[1]) : (imgM ? attr(imgM[0], "alt") : "");
        if (!name) continue;
        seen[id] = 1;
        const meta = /text-xs text-gray-500[^>]*>\s*([^<]+)/.exec(seg);
        const online = /在线：(\d+)/.exec(seg);
        const score = /poster-badge badge-top-right[^>]*>\s*([\d.]+)/.exec(seg);
        let remarks = meta ? decode(meta[1]) : "";
        if (score) remarks += (remarks ? " · " : "") + "★" + score[1];
        if (online) remarks += (remarks ? " · " : "") + "在线" + online[1];
        list.push({vod_id: id, vod_name: name, vod_pic: pic, vod_remarks: remarks});
    }

    if (list.length) return list;

    // 兜底：无视 class 变化直接提取所有详情页链接
    re.lastIndex = 0;
    while ((m = re.exec(raw))) {
        const id = m[2] + "/" + m[3];
        if (seen[id]) continue;
        const seg = raw.slice(m.index, m.index + 2400);
        const imgM = /<img\b[^>]*>/i.exec(seg);
        if (!imgM) continue;
        const pic = picDirect(
            attr(imgM[0], "data-original") || attr(imgM[0], "data-src") || attr(imgM[0], "src"),
            host
        );
        const titleM = /<h[234][^>]*>([\s\S]*?)<\/h[234]>/i.exec(seg);
        const name = titleM ? stripTags(titleM[1]) : (attr(imgM[0], "alt") || attr("<a " + m[1] + ">", "title"));
        if (!name) continue;
        seen[id] = 1;
        list.push({vod_id: id, vod_name: name, vod_pic: pic, vod_remarks: ""});
    }
    return list;
}

function parseDetail(html, vid, host) {
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    const name = h1 ? stripTags(h1[1].split("<span")[0]) : vid;
    const coverM = /<img\b[^>]*src\s*=\s*["'](https?:\/\/img\.[^"']+)["'][^>]*>/i.exec(html);
    const h1Idx = h1 ? h1.index : 0;
    const text = stripTags(html.slice(h1Idx, h1Idx + 12000));
    const meta = /(\d{4})\s*·\s*([^·]{1,20}?)\s*·\s*([^\s]{1,30}?)(?:\s|豆瓣)/.exec(text);
    const director = /导演：\s*([^\s]+(?:\s*\/\s*[^\s]+)*?)\s+主演：/.exec(text);
    const actor = /主演：\s*(.+?)\s+(?:分享|剧情介绍)/.exec(text);
    const intro = /剧情介绍<\/h2>[\s\S]*?<div class="prose[^"]*">([\s\S]*?)<\/div>/i.exec(html);

    const lines = [];
    const seenUrl = {};
    const swIdx = html.indexOf("switchSource(");
    const swHtml = swIdx >= 0 ? html.slice(swIdx, swIdx + 100000) : html;
    const re = /switchSource\(\d+,\s*(?:&quot;|"|')((?:\\.|[^"'\\])*)(?:&quot;|"|'),\s*(?:&quot;|"|')([^"'&]*)(?:&quot;|"|')\)[^>]*>([\s\S]*?)<\/(?:button|a|div|span)>/gi;
    let m;
    while ((m = re.exec(swHtml))) {
        let raw = "";
        try { raw = JSON.parse("\"" + m[1].replace(/"/g, "\\\"") + "\""); } catch (e) {
            raw = decode(m[1]).replace(/\\\//g, "/");
        }
        if (!raw || seenUrl[raw]) continue;
        seenUrl[raw] = 1;
        const label = stripTags(m[3]) || ("播放源" + (lines.length + 1));
        const eps = [], rawEps = [];
        raw.split("#").forEach(function (part) {
            const i = part.indexOf("$");
            if (i > 0) {
                const epName = part.slice(0, i).trim().replace(/[$#]/g, " ");
                const epUrl = part.slice(i + 1).trim();
                if (epUrl) {
                    eps.push(epName + "$" + encodeURIComponent(epUrl));
                    rawEps.push({name: epName, url: epUrl});
                }
            } else if (/^https?:\/\//i.test(part.trim())) {
                const epUrl = part.trim();
                eps.push("播放$" + encodeURIComponent(epUrl));
                rawEps.push({name: "播放", url: epUrl});
            }
        });
        if (eps.length) lines.push({name: label, url: eps.join("#"), rawEps: rawEps});
    }
    if (!lines.length) throw new Error("详情无在线播放源(可能只有网盘)");
    registerLines(lines);

    return {
        vod_id: vid,
        vod_name: name,
        vod_pic: coverM ? picDirect(coverM[1], host) : "",
        vod_year: meta ? meta[1] : "",
        vod_area: meta ? meta[2].trim() : "",
        vod_class: meta ? meta[3].trim() : "",
        vod_director: director ? director[1].trim() : "",
        vod_actor: actor ? actor[1].trim().slice(0, 300) : "",
        vod_content: intro ? stripTags(intro[1]).slice(0, 2000) : "",
        vod_remarks: lines.length + "条线路 · " + shortHost(host),
        vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
        vod_play_url: lines.map(function (l) { return l.url; }).join("$$$")
    };
}

/* ---------------- 异步线路探活（仅非 legacy 异步壳启用，绝不阻塞旧壳） ---------------- */
function probeUrl(url, timeoutMs) {
    if (isLegacy()) return Promise.resolve(null);
    const cached = probeCache[url];
    if (cached && Date.now() - cached.t < 300000) return Promise.resolve(cached);
    const t0 = Date.now();
    const msLimit = timeoutMs || 2500;
    const reqP = httpFull(url, {
        headers: {
            "User-Agent": UA_MOBILE,
            "Accept": "*/*",
            "Accept-Encoding": "identity",
            "Referer": (goodHost || HOSTS[0]) + "/"
        },
        timeout: msLimit
    });
    const capped = (typeof setTimeout === "function")
        ? Promise.race([reqP, new Promise(function (res) { setTimeout(function () { res({code: 0, content: ""}); }, msLimit); })])
        : reqP;
    return capped.then(function (r) {
        const ms = Date.now() - t0;
        const dead = r.code === 403 || r.code === 404 || r.code === 410;
        const ok = r.code < 400 && /#EXTM3U/.test(r.content || "");
        const out = {t: Date.now(), ok: ok, dead: dead, ms: ms, url: url};
        if (ok || dead) probeCache[url] = out;
        return out;
    }, function () {
        return {t: Date.now(), ok: false, dead: false, ms: Date.now() - t0, url: url};
    });
}

function registerLines(lines) {
    try {
        const byEp = {};
        lines.forEach(function (l) {
            (l.rawEps || []).forEach(function (ep) {
                if (!byEp[ep.name]) byEp[ep.name] = [];
                if (byEp[ep.name].indexOf(ep.url) < 0) byEp[ep.name].push(ep.url);
            });
        });
        Object.keys(byEp).forEach(function (name) {
            byEp[name].forEach(function (u) {
                lineAlt[u] = byEp[name].filter(function (x) { return x !== u; });
            });
        });
        // 仅异步壳后台探活首集，避免旧壳同步阻塞详情页
        if (!isLegacy()) {
            lines.slice(0, 4).forEach(function (l) {
                const first = l.rawEps && l.rawEps[0];
                if (first && /\.m3u8(\?|$)/i.test(first.url)) probeUrl(first.url, 2500);
            });
        }
    } catch (e) {}
}

function encodePlayUrl(u) {
    return String(u).replace(/[^\x00-\x7F]/g, function (c) { return encodeURIComponent(c); });
}

/* ---------------- 业务逻辑 ---------------- */
const logic = {
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        const c = pageCache["/movie"];
        if (c && Date.now() - c.t < 120000) return {list: parseCards(c.html, c.host)};
        return {list: []};
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const type = /^(movie|series|variety|anime)$/.test(String(tid)) ? String(tid) : "movie";
        let path;
        if (ext.genre) path = "/" + type + "/genre/" + encodeURIComponent(ext.genre);
        else if (ext.region) path = "/" + type + "/region/" + encodeURIComponent(ext.region);
        else if (ext.year) path = "/" + type + "/year/" + encodeURIComponent(ext.year);
        else if (ext.sort) path = "/" + encodeURIComponent(ext.sort) + "/" + type;
        else path = "/" + type;
        if (page > 1) path += "/page/" + page;
        try {
            const r = await fetchPage(path, 7000, true);
            const list = parseCards(r.html, r.host);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            return pageResult(list, page);
        } catch (e) {
            return diagPage(page, "分类", e);
        }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        if (vid === "ddys-diag") {
            return {
                list: [{
                    vod_id: vid,
                    vod_name: "⚠ 低端影视诊断",
                    vod_pic: "",
                    vod_remarks: "点绿色简介看全文",
                    vod_content: lastDiag || ("暂无详情 | " + lastAttempts),
                    vod_play_from: "诊断",
                    vod_play_url: "无播放$ddys-diag"
                }]
            };
        }
        try {
            if (!/^(movie|series|variety|anime)\/[a-z0-9][a-z0-9\-]*$/.test(vid)) {
                throw new Error("详情id非法: " + vid);
            }
            const r = await fetchPage("/" + vid, 7000, true);
            return {list: [parseDetail(r.html, vid, r.host)]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = lastDiag;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$ddys-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword || page > 1) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        try {
            const r = await fetchPage("/search?q=" + encodeURIComponent(keyword), isQuick ? 3500 : 5000, true);
            const list = parseCards(r.html, r.host);
            return {page: 1, pagecount: 1, limit: 24, total: list.length, list: list};
        } catch (e) {
            return isQuick ? emptyPage(page) : diagPage(page, "搜索", e);
        }
    },
    async playerContent(flag, id) {
        try {
            const url = decodeURIComponent(String(id || ""));
            if (!/^https?:\/\/[^\s#]+\.(m3u8|mp4)(\?[^\s#]*)?$/i.test(url)) {
                throw new Error("播放地址非法: " + url.slice(0, 120));
            }
            const header = {
                "User-Agent": UA_MOBILE,
                "Referer": (goodHost || HOSTS[0]) + "/"
            };
            const play = function (u) { return {parse: 0, jx: 0, url: encodePlayUrl(u), header: header}; };

            if (isLegacy() || !/\.m3u8(\?|$)/i.test(url)) return play(url);

            const cands = [url].concat(lineAlt[url] || []);
            const knownOk = cands.filter(function (u) {
                const c = probeCache[u];
                return c && c.ok && Date.now() - c.t < 300000;
            }).sort(function (a, b) { return probeCache[a].ms - probeCache[b].ms; });
            if (knownOk.length) return play(knownOk[0]);

            const chosenDead = probeCache[url] && probeCache[url].dead;
            const unknown = cands.filter(function (u) { return !probeCache[u]; });
            if (!unknown.length) {
                if (chosenDead) throw new Error("各播放源均已失效");
                return play(url);
            }

            const results = await new Promise(function (resolve) {
                let done = false, settled = 0;
                const acc = [];
                unknown.forEach(function (u) {
                    probeUrl(u, 1500).then(function (r) {
                        if (done) return;
                        if (r && r.ok) { done = true; resolve([r]); return; }
                        acc.push(r);
                        settled++;
                        if (settled >= unknown.length) { done = true; resolve(acc); }
                    });
                });
            });
            const alive = results.filter(function (r) { return r && r.ok; })
                .sort(function (a, b) { return a.ms - b.ms; });
            if (alive.length) return play(alive[0].url);
            const allDead = cands.every(function (u) {
                const c = probeCache[u];
                return c && c.dead;
            });
            if (allDead) throw new Error("各播放源均已失效(403/404)");
            return play(url);
        } catch (e) {
            return {
                parse: 0, jx: 0, url: "",
                msg: "低端影视播放失败: " + errText(e) + "，请切备用播放源/换源"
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
