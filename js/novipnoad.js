// NO视频 novipnoad TVBox JS 源
// 仅依赖 lib/dual.js 既有的 {dual, http, httpFull}，不修改 dual.js。
// 分类对齐站点导航：剧集（港/台/欧美/日/韩/泰/土耳其剧筛选）/电影/动画/综艺/音乐/短片/其他
// 镜像（findno.tv）：uk/cc/net/us/xyz/com/ca 自动切换（uk 优先）
// 播放：详情页 window.playInfo + 选集 data-vid 拼播放器页，交壳 WebView 嗅探（parse:1）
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

const UA_PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const UA_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const UA_AND = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

// 移除与 OkHttp TLS 指纹冲突的 Sec-Ch-Ua / Sec-Fetch-Site: same-origin；
// 首位用 Safari 画像（合法不发 Sec-Ch-Ua），其次干净 Android/PC 浏览器头。
const PROFILES = [
    {
        "User-Agent": UA_IOS,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9,en;q=0.8"
    },
    {
        "User-Agent": UA_AND,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Upgrade-Insecure-Requests": "1"
    },
    {
        "User-Agent": UA_PC,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Upgrade-Insecure-Requests": "1"
    }
];

let goodHost = "";
let goodProfile = 0;
let lastDiag = "";
const cookieJar = {};

const CLASSES = [
    {type_id: "tv", type_name: "剧集"},
    {type_id: "movie", type_name: "电影"},
    {type_id: "anime", type_name: "动画"},
    {type_id: "shows", type_name: "综艺"},
    {type_id: "music", type_name: "音乐"},
    {type_id: "short", type_name: "短片"},
    {type_id: "other", type_name: "其他"}
];
const ORDER_FILTER = {
    key: "orderby",
    name: "排序",
    value: [
        {n: "时间", v: "date"},
        {n: "标题", v: "title"},
        {n: "浏览量", v: "view"},
        {n: "点赞", v: "like"},
        {n: "评论", v: "comment"}
    ]
};
const FILTERS = {
    tv: [
        {
            key: "sub",
            name: "地区",
            value: [
                {n: "全部", v: ""},
                {n: "港剧", v: "hongkong"},
                {n: "台剧", v: "taiwan"},
                {n: "欧美剧", v: "western"},
                {n: "日剧", v: "japan"},
                {n: "韩剧", v: "korea"},
                {n: "泰剧", v: "thailand"},
                {n: "土耳其剧", v: "turkey"}
            ]
        },
        ORDER_FILTER
    ]
};
CLASSES.forEach(c => { if (!FILTERS[c.type_id]) FILTERS[c.type_id] = [ORDER_FILTER]; });

function decode(s) {
    return String(s || "")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
        .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/&quot;/g, "\"")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&nbsp;/g, " ")
        .trim();
}
function attr(tag, name) {
    const m = new RegExp("(?:^|[\\s<])" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+))", "i").exec(tag || "");
    return m ? decode(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || ""))) : "";
}
function getHeader(hdrs, name) {
    if (!hdrs || typeof hdrs !== "object") return "";
    const low = name.toLowerCase();
    const keys = Object.keys(hdrs);
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === low) {
            const v = hdrs[keys[i]];
            return Array.isArray(v) ? String(v[0] || "") : String(v || "");
        }
    }
    return "";
}
function saveCookies(host, hdrs) {
    try {
        if (!hdrs || typeof hdrs !== "object") return;
        let sc = null;
        const keys = Object.keys(hdrs);
        for (let i = 0; i < keys.length; i++) {
            if (keys[i].toLowerCase() === "set-cookie") { sc = hdrs[keys[i]]; break; }
        }
        if (!sc) return;
        const arr = Array.isArray(sc) ? sc : String(sc).split(/,\s*(?=[^;,\s]+=)/);
        const jar = cookieJar[host] || (cookieJar[host] = {});
        for (let i = 0; i < arr.length; i++) {
            const m = /^\s*([^=;]+)=([^;]*)/.exec(String(arr[i]));
            if (m) jar[m[1].trim()] = m[2].trim();
        }
    } catch (e) {}
}
function cookieHeader(host) {
    const jar = cookieJar[host] || {};
    return Object.keys(jar).map(k => k + "=" + jar[k]).join("; ");
}
function isChallenge(html) {
    return /Just a moment|cf-mitigated|challenges\.cloudflare\.com|Attention Required|cf-browser-verification|_cf_chl_opt/i.test(html || "");
}
function preview(html) {
    const raw = String(html || "");
    const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
    const title = decode(t ? t[1].replace(/<[^>]+>/g, "") : "").slice(0, 40);
    return "L" + raw.length + (title ? " T:" + title : "");
}
function shortHost(host) {
    return String(host || "").replace(/^https?:\/\/(?:www\.)?/i, "");
}

async function requestOnce(host, path, prof, timeoutMs) {
    let url = host + path;
    let r = null;
    let html = "";
    for (let hop = 0; hop < 3; hop++) {
        const headers = Object.assign({}, prof, {"Referer": host + "/"});
        const ck = cookieHeader(host);
        if (ck) headers["Cookie"] = ck;
        r = await httpFull(url, {headers: headers, timeout: timeoutMs});
        saveCookies(host, r.headers);
        html = r.content || "";
        if (r.code >= 300 && r.code < 400) {
            const loc = getHeader(r.headers, "location").trim();
            if (loc) {
                url = /^https?:\/\//i.test(loc)
                    ? loc
                    : (loc.indexOf("//") === 0 ? "https:" + loc : host + (loc.indexOf("/") === 0 ? loc : "/" + loc));
                continue;
            }
        }
        break;
    }
    return {r: r || {code: 0, headers: {}, content: ""}, html: html};
}

// 限时轮询（总预算 9.5 秒内必返回结果或诊断，避免 9 次串行超时把壳卡成“没找到数据”）
async function fetchPage(path, validator) {
    const hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS.slice();
    const errs = [];
    const cfHosts = [];
    const deadline = Date.now() + 9500;

    // 第一轮：按镜像顺序用主画像快速探测（单次 3.5 秒，已锁定镜像给 6 秒）
    for (let hi = 0; hi < hosts.length; hi++) {
        const left = deadline - Date.now();
        if (hi > 0 && left <= 1200) {
            errs.push("剩余" + (hosts.length - hi) + "镜像跳过(防壳超时)");
            break;
        }
        const host = hosts[hi];
        const pi = (host === goodHost) ? goodProfile : 0;
        const perTimeout = (host === goodHost) ? Math.min(6000, Math.max(2500, left)) : Math.min(3500, Math.max(1800, left));
        try {
            const res = await requestOnce(host, path, PROFILES[pi], perTimeout);
            const code = res.r.code;
            const html = res.html;
            const tag = shortHost(host);
            if (code >= 400) {
                const cf = isChallenge(html);
                if (cf || code === 403) cfHosts.push(host);
                throw new Error(tag + " HTTP" + code + (cf ? " CF盾 " : " ") + preview(html));
            }
            if (!html || html.length < 100) throw new Error(tag + " 空响应 " + preview(html));
            if (isChallenge(html)) {
                cfHosts.push(host);
                throw new Error(tag + " CF盾 " + preview(html));
            }
            if (validator && !validator(html, host)) throw new Error(tag + " 无列表 " + preview(html));
            goodHost = host;
            goodProfile = pi;
            return {host: host, html: html};
        } catch (e) {
            if (host === goodHost) goodHost = "";
            const m = String(e && e.message || e);
            errs.push(m.indexOf(shortHost(host)) === 0 ? m : (shortHost(host) + " " + m));
        }
    }

    // 第二轮：若剩余时间充足且有镜像快速返回了 403/CF，仅对前 2 个快响应镜像试备用画像
    for (let ci = 0; ci < Math.min(cfHosts.length, 2); ci++) {
        const host = cfHosts[ci];
        for (let pi = 1; pi < PROFILES.length; pi++) {
            const left = deadline - Date.now();
            if (left <= 1500) break;
            try {
                const res = await requestOnce(host, path, PROFILES[pi], Math.min(3000, left));
                if (res.r.code < 400 && res.html.length >= 100 && !isChallenge(res.html) && (!validator || validator(res.html, host))) {
                    goodHost = host;
                    goodProfile = pi;
                    return {host: host, html: res.html};
                }
            } catch (e) {}
        }
    }

    throw new Error(errs.join(" | "));
}

function picUrl(raw, host) {
    if (!raw) return "";
    const s = decode(raw).trim();
    if (!s || /^data:/i.test(s) || /blank\.gif|loading\.gif/i.test(s)) return "";
    let u = s.replace(/^http:\/\//i, "https://");
    if (u.indexOf("//") === 0) u = "https:" + u;
    if (u.indexOf("/") === 0) u = host + u;
    u = u.replace(/[\s\u0080-\uffff]/g, ch => encodeURIComponent(ch));
    const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_IOS;
    let out = u + "@Referer=" + host + "/@User-Agent=" + ua;
    const ck = cookieHeader(host);
    if (ck && ck.indexOf("@") < 0) out += "@Cookie=" + ck;
    return out;
}

function pickImg(block, host) {
    const imgRe = /<img\s[^>]*>/gi;
    let im;
    while ((im = imgRe.exec(block))) {
        const tag = im[0];
        const cands = [
            attr(tag, "data-original"),
            attr(tag, "data-src"),
            attr(tag, "data-lazy-src"),
            attr(tag, "src")
        ];
        for (let i = 0; i < cands.length; i++) {
            const u = picUrl(cands[i], host);
            if (u) return u;
        }
    }
    return "";
}

function parseList(html, host) {
    const raw = String(html || "");
    const out = [];
    const seen = {};
    const blocks = raw.split(/video-item/);
    for (let i = 1; i < blocks.length; i++) {
        const b = blocks[i].slice(0, 4000);
        const a = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>/i.exec(b);
        if (!a) continue;
        const href = decode(a[1] || a[2] || a[3] || "");
        const idm = /(\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)?\d+\.html)/i.exec(href);
        if (!idm || seen[idm[1]]) continue;
        const pic = pickImg(b, host);
        let title = attr(a[0], "title");
        if (!title) {
            const h3 = /<h[234][^>]*>([\s\S]*?)<\/h[234]>/i.exec(b);
            if (h3) title = decode(h3[1].replace(/<[^>]+>/g, ""));
        }
        if (!title) continue;
        seen[idm[1]] = 1;
        const remarkM = /【([^】]*(?:集全|完结|更新|1080P|中字|HD)[^】]*)】\s*$/.exec(title);
        out.push({
            vod_id: idm[1],
            vod_name: title,
            vod_pic: pic,
            vod_remarks: remarkM ? remarkM[1] : ""
        });
    }
    if (!out.length) {
        const re = /<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
        let m;
        while ((m = re.exec(raw))) {
            const href = decode(m[1] || m[2] || m[3] || "");
            const idm = /(\/[a-z0-9_-]+\/(?:[a-z0-9_-]+\/)?\d+\.html)/i.exec(href);
            if (!idm || seen[idm[1]]) continue;
            const win = raw.slice(Math.max(0, m.index - 500), m.index + 1500);
            const pic = pickImg(win, host);
            let title = attr(m[0], "title") || decode((m[4] || "").replace(/<[^>]+>/g, ""));
            if (!title) {
                const h3 = /<h[234][^>]*>([\s\S]*?)<\/h[234]>/i.exec(win);
                if (h3) title = decode(h3[1].replace(/<[^>]+>/g, ""));
            }
            if (!title) continue;
            seen[idm[1]] = 1;
            out.push({vod_id: idm[1], vod_name: title, vod_pic: pic, vod_remarks: ""});
        }
    }
    return out;
}

function hasNextPage(html, pg) {
    if (/nextpostslink|rel=["']?next["']?|class=["'][^"']*\bnext\b[^"']*["']/i.test(html || "")) return true;
    return new RegExp("/page/" + (pg + 1) + "(?:/|\\?|$)").test(html || "");
}

function diagItem(where, e, pg) {
    const rawMsg = String(e && e.message || e).replace(/</g, "[").replace(/>/g, "]").slice(0, 1200);
    const isCf = /HTTP403|CF盾|Just a moment|cf-mitigated/i.test(rawMsg);
    lastDiag = where + "失败\n" + rawMsg +
        (isCf
            ? "\n\n所有可达镜像均触发 Cloudflare 403/人机盾：OkHttp 纯 JS 请求无法过 CF 验证，请尝试切换网络/开关 VPN 或更换出口节点。"
            : "\n\n镜像请求超时或结构变化，请将本页截图发我排查。");
    return {
        vod_id: pg > 1 ? ("novipnoad-diag-p" + pg) : "novipnoad-diag",
        vod_name: isCf ? "⚠ NO视频CF拦截·点开看" : ("⚠ NO视频" + where + "失败·点开看"),
        vod_pic: "",
        vod_remarks: "点开看各镜像状态",
        vod_content: lastDiag
    };
}

function pageResult(list, pg, hasNext) {
    return {
        page: pg,
        pagecount: hasNext ? 999 : pg,
        limit: Math.max(list.length, 1),
        total: hasNext ? 99999 : (pg - 1) * 16 + list.length,
        list: list
    };
}

function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") { try { return JSON.parse(extend) || {}; } catch (e) { return {}; } }
    return extend;
}

const logic = {
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    // 首页零请求，防止启动时与「剧集」分类抢占 QuickJS 线程导致壳超时报“没找到数据”
    async homeVideoContent() {
        return {list: []};
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const orderby = ext.orderby || "date";
        let cat = String(tid || "tv");
        if (cat === "tv" && ext.sub) cat = "tv/" + ext.sub;

        // 第 1 页直接走 /cat/ 避免 WordPress /page/1/ 多余 301 重定向
        let path = "/" + cat + "/";
        if (page > 1) path += "page/" + page + "/";
        if (orderby && orderby !== "date") path += "?orderby=" + encodeURIComponent(orderby);

        try {
            const r = await fetchPage(path, (h, host) => parseList(h, host).length > 0);
            const list = parseList(r.html, r.host);
            return pageResult(list, page, hasNextPage(r.html, page));
        } catch (e) {
            if (page > 1 && /HTTP404/.test(String(e && e.message || e))) {
                return pageResult([], page, false);
            }
            return pageResult([diagItem("分类", e, page)], page, false);
        }
    },
    async searchContent(wd, quick, pg) {
        const page = Math.max(1, parseInt(pg) || 1);
        const path = (page > 1 ? "/page/" + page + "/" : "/") + "?s=" + encodeURIComponent(String(wd || "").trim());
        try {
            const r = await fetchPage(path, (h, host) => parseList(h, host).length > 0);
            return pageResult(parseList(r.html, r.host), page, hasNextPage(r.html, page));
        } catch (e) {
            if (page > 1) return pageResult([], page, false);
            return pageResult([diagItem("搜索", e, page)], page, false);
        }
    },
    async detailContent(ids) {
        const id = String(Array.isArray(ids) ? ids[0] : ids);
        if (id.indexOf("novipnoad-diag") === 0) {
            return {
                list: [{
                    vod_id: id,
                    vod_name: "⚠ NO视频诊断",
                    vod_pic: "",
                    vod_remarks: "点绿色简介看全文",
                    vod_content: lastDiag || "暂无诊断记录，请重新进分类再点开本条。",
                    vod_play_from: "诊断",
                    vod_play_url: "无播放$diag"
                }]
            };
        }
        try {
            const r = await fetchPage(id, h => /playInfo|data-vid|video-item/i.test(h));
            const html = r.html;
            const titleM = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
            const title = titleM ? decode(titleM[1].replace(/<[^>]+>/g, "")) : id;
            const og = /<meta[^>]+property\s*=\s*["']og:image["'][^>]*>/i.exec(html);
            const pic = og ? picUrl(attr(og[0], "content"), r.host) : "";
            const descM = /item-content[^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i.exec(html);
            const desc = descM ? decode(descM[1].replace(/<[^>]+>/g, "")) : "";
            const piM = /window\.playInfo\s*=\s*(\{[\s\S]*?\})\s*;/.exec(html);
            let pkey = "", vid = "";
            if (piM) {
                try {
                    const pi = JSON.parse(piM[1]);
                    vid = pi.vid || "";
                    pkey = pi.pkey || "";
                } catch (e) {}
            }

            // 不依赖属性顺序，兼容 data-vid 在 class 前后的写法
            const eps = [];
            const seenVid = {};
            const btnRe = /<(?:a|button|span|li)\b([^>]*data-vid\s*=\s*[^>]+)>([\s\S]*?)<\/(?:a|button|span|li)>/gi;
            let bm;
            while ((bm = btnRe.exec(html))) {
                const tag = "<a " + bm[1] + ">";
                const v = attr(tag, "data-vid");
                if (!v || seenVid[v]) continue;
                seenVid[v] = 1;
                const name = decode(bm[2].replace(/<[^>]+>/g, "")) || ("第" + (eps.length + 1) + "集");
                eps.push(name.replace(/[$#]/g, " ") + "$" + v + "|" + pkey + "|" + id + "|" + r.host);
            }
            if (!eps.length && vid) eps.push("播放$" + vid + "|" + pkey + "|" + id + "|" + r.host);
            if (!eps.length) throw new Error("详情页无 playInfo/选集 " + preview(html));

            return {
                list: [{
                    vod_id: id,
                    vod_name: title,
                    vod_pic: pic,
                    vod_content: desc,
                    vod_play_from: "NO视频",
                    vod_play_url: eps.join("#")
                }]
            };
        } catch (e) {
            const d = diagItem("详情", e, 1);
            return {
                list: [{
                    vod_id: id,
                    vod_name: d.vod_name,
                    vod_pic: "",
                    vod_content: d.vod_content,
                    vod_play_from: "诊断",
                    vod_play_url: "无播放$diag"
                }]
            };
        }
    },
    async playerContent(flag, id, flags) {
        const parts = String(id || "").split("|");
        const vid = parts[0] || "";
        const pkey = parts[1] || "";
        const detail = parts[2] || "";
        const host = parts[3] || goodHost || HOSTS[0];
        const playerHost = host.replace(/^(https?:\/\/)(?:www\.)?/i, "$1player.");
        const ua = (PROFILES[goodProfile] && PROFILES[goodProfile]["User-Agent"]) || UA_PC;
        const url = playerHost + "/v1/?url=" + encodeURIComponent(vid) +
            "&pkey=" + encodeURIComponent(pkey) + "&ref=" + encodeURIComponent(host + detail);
        return {
            parse: 1,
            jx: 0,
            url: url,
            header: {"User-Agent": ua, "Referer": host + "/", "Origin": host}
        };
    },
    proxy(params) {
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
