// 多乐影院 drys.top TVBox JS 源 v1
// WordPress 站: 大类 电影/剧集/动画/综艺/高分经典/纪录片, 地区子类+类型筛选嵌套
// 播放: 详情选集 -> jdys.neonets.cc iframe 页 AES-CBC 加密配置(密钥/IV 页面公开下发, 运行时解析)
// 规矩: 静态零请求home/homeVod / pagecount=999 / 诊断项 / search≤4.5s quick回空 / player≤9.5s
import {dual, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = ["https://www.drys.top", "https://drys.top"];
const UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
let goodHost = HOSTS[0];
let lastAttempts = "";

const CLASSES = [
    {type_id: "movies", type_name: "电影"},
    {type_id: "tv-series", type_name: "剧集"},
    {type_id: "ainmes", type_name: "动画"},
    {type_id: "variety-show", type_name: "综艺"},
    {type_id: "classic", type_name: "高分经典"},
    {type_id: "documentary", type_name: "纪录片"}
];
function subFilter(pairs) {
    return {key: "sub", name: "地区", value: [{n: "全部", v: ""}].concat(
        pairs.map(function (p) { return {n: p[1], v: p[0]}; }))};
}
const GENRE = {key: "genre", name: "类型", value: [{n: "全部", v: ""}].concat(
    [["action","动作"],["adventure","冒险"],["drama","剧情"],["sci-fi","科幻"],
     ["mystery","悬疑"],["thriller","惊悚"],["fantasy","奇幻"],["crime","犯罪"],
     ["comedy","喜剧"],["horror","恐怖"],["romance","爱情"]].map(function (p) {
        return {n: p[1], v: p[0]}; }))};
const FILTERS = {
    "movies": [subFilter([["movies/chinese-movies","华语电影"],["movies/western-movies","欧美电影"],
        ["movies/eastasia-movies","日韩电影"],["movies/animemovie","动画电影"]]), GENRE],
    "tv-series": [subFilter([["tv-series/chinese-series","华语剧"],["tv-series/western-series","欧美剧"],
        ["tv-series/eastasia-series","日韩剧"]]), GENRE],
    "ainmes": [subFilter([["ainmes/new-animes","当季新番"]])],
    "variety-show": [subFilter([["variety-show/chinese-variety","华语综艺"],
        ["variety-show/eastasia-variety","日韩综艺"],["variety-show/western-variety","欧美综艺"]])],
    "classic": [GENRE],
    "documentary": [GENRE]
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
    return {vod_id: "drys-diag", vod_name: "⚠ 多乐影院请求失败（截图发我）",
        vod_pic: "", vod_remarks: stage + ": " + errText(e)};
}
function diagPage(pg, stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 30, total: 1};
}
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: 30, total: 0};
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
async function fetchUrl(url, budgetMs, referer) {
    const t0 = Date.now();
    const headers = {"User-Agent": UA, "Accept-Encoding": "identity",
        "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9", "Referer": referer || (goodHost + "/")};
    let r = await httpFull(url, {headers: headers, timeout: budgetMs || 8000});
    if (r.code < 400 && garbled(r.content)) {
        const h2 = Object.assign({}, headers); delete h2["Accept-Encoding"];
        r = await httpFull(url, {headers: h2, timeout: budgetMs || 8000});
    }
    lastAttempts = url.replace(/^https?:\/\//, "").slice(0, 60) + ":" + r.code + "/" + (Date.now() - t0) + "ms";
    if (r.code >= 400) throw new Error("HTTP " + r.code);
    if (!r.content || r.content.length < 200) throw new Error("空响应 len=" + (r.content || "").length);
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
async function fetchPage(path, budgetMs) {
    const hosts = [goodHost].concat(HOSTS.filter(function (h) { return h !== goodHost; }));
    const out = await raceHosts(hosts, budgetMs || 8000, async function (host, ms) {
        const html = await fetchUrl(host + path, ms, host + "/");
        return {html: html, host: host};
    });
    goodHost = out.host;
    return out;
}
function parseCards(html) {
    const list = [], seen = {};
    const re = /<a[^>]*href="https?:\/\/[^"]*\/movie\/(\d+)\.html\/?"[^>]*>\s*<img[^>]*class="thumb"[^>]*>/gi;
    let m;
    while ((m = re.exec(html))) {
        if (seen[m[1]]) continue;
        const imgTag = /<img[^>]*>/.exec(m[0])[0];
        const name = attr(imgTag, "alt");
        if (!name) continue;
        seen[m[1]] = 1;
        const seg = html.slice(m.index, m.index + 900);
        const rM = /class="rating">\s*([\d.]+)/.exec(seg);
        list.push({vod_id: m[1], vod_name: name,
            vod_pic: attr(imgTag, "data-src") || attr(imgTag, "src"),
            vod_remarks: rM ? ("豆瓣 " + rM[1]) : ""});
    }
    return list;
}
function b64ToBytes(s) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const out = [];
    let buf = 0, bits = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s.charAt(i);
        if (c === "=") break;
        const v = chars.indexOf(c);
        if (v < 0) continue;
        buf = (buf << 6) | v; bits += 6;
        if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 0xFF); }
    }
    return out;
}
function utf8Bytes(s) {
    const out = [];
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 0xFF);
    return out;
}
// AES-256，S 盒由 GF(2^8) 求逆 + 仿射变换生成，避免手写表出错
const SBOX = [], INV_SBOX = [];
(function buildSbox() {
    const p = new Array(256), q = new Array(256);
    let x = 1, y = 1;
    do {
        x = x ^ ((x << 1) & 255) ^ (x & 0x80 ? 0x1b : 0);
        y ^= (y << 1) & 255; y ^= (y << 2) & 255; y ^= (y << 4) & 255;
        y &= 255; if (y & 0x80) y ^= 0x09; y &= 255;
        p[x] = y; q[y] = x;
    } while (x !== 1);
    p[0] = 0; q[0] = 0;
    for (let i = 0; i < 256; i++) {
        let s = q[i];
        s ^= ((q[i] << 1) | (q[i] >> 7)) & 255;
        s ^= ((q[i] << 2) | (q[i] >> 6)) & 255;
        s ^= ((q[i] << 3) | (q[i] >> 5)) & 255;
        s ^= ((q[i] << 4) | (q[i] >> 4)) & 255;
        s = (s ^ 0x63) & 255;
        SBOX[i] = s; INV_SBOX[s] = i;
    }
})();
function aesRoundKeys(key) {
    const Nk = key.length / 4, Nr = Nk + 6;
    const w = key.slice();
    const rcon = [1,2,4,8,16,32,64,128,27,54,108,216,171,77];
    for (let i = Nk; i < 4 * (Nr + 1); i++) {
        let t = w.slice((i - 1) * 4, i * 4);
        if (i % Nk === 0) t = [SBOX[t[1]] ^ rcon[i / Nk - 1], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
        else if (Nk > 6 && i % Nk === 4) t = t.map(v => SBOX[v]);
        for (let j = 0; j < 4; j++) w.push(w[(i - Nk) * 4 + j] ^ t[j]);
    }
    return {w, Nr};
}
function xtime(a) { return ((a << 1) & 255) ^ (a & 0x80 ? 0x1b : 0); }
function gmul(a, b) {
    let r = 0;
    while (b) { if (b & 1) r ^= a; a = xtime(a); b >>= 1; }
    return r;
}
function aesBlock(block, rk, decrypt) {
    const {w, Nr} = rk;
    let s = block.slice();
    const addKey = round => { for (let i = 0; i < 16; i++) s[i] ^= w[round * 16 + i]; };
    const sub = box => { s = s.map(v => box[v]); };
    const shift = inv => {
        const t = s.slice();
        for (let r = 0; r < 4; r++)
            for (let c = 0; c < 4; c++)
                s[c * 4 + r] = t[((c + (inv ? 4 - r : r)) % 4) * 4 + r];
    };
    const mix = inv => {
        for (let c = 0; c < 4; c++) {
            const a = s.slice(c * 4, c * 4 + 4);
            if (!inv) {
                s[c*4]   = gmul(a[0],2) ^ gmul(a[1],3) ^ a[2] ^ a[3];
                s[c*4+1] = a[0] ^ gmul(a[1],2) ^ gmul(a[2],3) ^ a[3];
                s[c*4+2] = a[0] ^ a[1] ^ gmul(a[2],2) ^ gmul(a[3],3);
                s[c*4+3] = gmul(a[0],3) ^ a[1] ^ a[2] ^ gmul(a[3],2);
            } else {
                s[c*4]   = gmul(a[0],14) ^ gmul(a[1],11) ^ gmul(a[2],13) ^ gmul(a[3],9);
                s[c*4+1] = gmul(a[0],9) ^ gmul(a[1],14) ^ gmul(a[2],11) ^ gmul(a[3],13);
                s[c*4+2] = gmul(a[0],13) ^ gmul(a[1],9) ^ gmul(a[2],14) ^ gmul(a[3],11);
                s[c*4+3] = gmul(a[0],11) ^ gmul(a[1],13) ^ gmul(a[2],9) ^ gmul(a[3],14);
            }
        }
    };
    if (!decrypt) {
        addKey(0);
        for (let r = 1; r < Nr; r++) { sub(SBOX); shift(false); mix(false); addKey(r); }
        sub(SBOX); shift(false); addKey(Nr);
    } else {
        addKey(Nr);
        for (let r = Nr - 1; r >= 1; r--) { shift(true); sub(INV_SBOX); addKey(r); mix(true); }
        shift(true); sub(INV_SBOX); addKey(0);
    }
    return s;
}

function aesCbcDecrypt(data, key, iv) {
    const rk = aesRoundKeys(key);
    const out = [];
    let prev = iv.slice();
    for (let off = 0; off + 16 <= data.length; off += 16) {
        const block = data.slice(off, off + 16);
        const dec = aesBlock(block, rk, true);
        for (let i = 0; i < 16; i++) out.push(dec[i] ^ prev[i]);
        prev = block;
    }
    const pad = out[out.length - 1];
    if (pad > 0 && pad <= 16) out.length -= pad;
    let bin = "";
    for (let i = 0; i < out.length; i += 8192)
        bin += String.fromCharCode.apply(null, out.slice(i, i + 8192));
    try { return decodeURIComponent(escape(bin)); } catch (e) { return bin; }
}
function parseDetail(html, vid) {
    const tM = /<title>([^<]+)<\/title>/.exec(html);
    let name = tM ? decode(tM[1]).replace(/在线观看.*$/, "").trim() : ("多乐影院 " + vid);
    let pic = "";
    const ogM = /property="og:image" content="([^"]+)"/.exec(html);
    if (ogM) pic = decode(ogM[1]);
    const eps = [], seen = {};
    const boxM = /paly_list_btn">([\s\S]*?)<\/div>/.exec(html);
    const seg = boxM ? boxM[1] : html;
    const epRe = /<a[^>]*href="https?:\/\/[^"]*\/v_play\/([A-Za-z0-9+/=]+)\.html"[^>]*>([\s\S]*?)<\/a>/gi;
    let em;
    while ((em = epRe.exec(seg))) {
        if (seen[em[1]]) continue;
        seen[em[1]] = 1;
        let epName = stripTags(em[2]).replace(/立即播放\s*/, "").replace(/[()（）]/g, "").trim();
        if (!epName || epName === name) epName = eps.length ? ("第" + (eps.length + 1) + "集") : "播放";
        eps.push(epName.replace(/[$#]/g, " ").slice(0, 40) + "$" + em[1]);
    }
    const descM = /电影介绍[\s\S]{0,200}?<\/div>([\s\S]{0,800}?)<div/.exec(html);
    // 站内单线路: 标题取选集框上方 ypxingq_t 原名(在线播放),不另造备用线;
    // 嗅探兜底移到 playerContent 内部自动切换
    const btnIdx = html.indexOf("paly_list_btn");
    const headSeg = btnIdx >= 0 ? html.slice(Math.max(0, btnIdx - 300), btnIdx) : "";
    const headM = /ypxingq_t[^>]*>([^<]+)</.exec(headSeg);
    const lineName = headM ? decode(headM[1]) : "在线播放";
    return {
        vod_id: vid, vod_name: name, vod_pic: pic, vod_remarks: "",
        vod_content: descM ? stripTags(descM[1]).slice(0, 500) : "",
        vod_play_from: lineName,
        vod_play_url: eps.join("#")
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
        const slug = ext.genre || ext.sub || String(tid || "movies");
        const path = "/" + slug + "/" + (page > 1 ? ("page/" + page + "/") : "");
        try {
            const r = await fetchPage(path, 7000);
            const list = parseCards(r.html);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            const hasMore = list.length >= 24;
            return {list: list, page: page, pagecount: hasMore ? 999 : page,
                limit: 30, total: hasMore ? 999 * 30 : (page - 1) * 30 + list.length};
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (!/^\d+$/.test(vid)) throw new Error("详情id非法: " + vid);
            const r = await fetchPage("/movie/" + vid + ".html/", 8000);
            const d = parseDetail(r.html, vid);
            if (d.vod_play_url.indexOf("$") < 0 || d.vod_play_url === "$$$")
                throw new Error("详情无播放选集");
            return {list: [d]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$drys-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        const path = (page > 1 ? ("/page/" + page + "/") : "/") + "?s=" + encodeURIComponent(keyword);
        try {
            const r = await fetchPage(path, 4500);
            const list = parseCards(r.html);
            const hasMore = list.length >= 24;
            return {list: list, page: page, pagecount: hasMore ? 999 : page,
                limit: 30, total: hasMore ? 999 * 30 : (page - 1) * 30 + list.length};
        } catch (e) { return isQuick ? emptyPage(page) : diagPage(page, "搜索", e); }
    },
    async playerContent(flag, id) {
        try {
            const raw = String(id || "");
            const token = raw.indexOf("sniff|") === 0 ? raw.slice(6) : raw;
            if (!/^[A-Za-z0-9+/=]+$/.test(token)) throw new Error("选集id非法: " + id);
            const html = await fetchUrl(
                "https://jdys.neonets.cc/v_play_iframe/" + token + ".html",
                9000, goodHost + "/v_play/" + token + ".html");
            const blobM = /var\s+\w+="([A-Za-z0-9+/=]{100,})"/.exec(html);
            const keyM = /Utf8\.parse\("([^"]+)"\)/.exec(html);
            const ivM = /Utf8\.parse\((\d+)\)/.exec(html);
            if (!blobM || !keyM || !ivM) throw new Error("播放配置缺失");
            const plain = aesCbcDecrypt(b64ToBytes(blobM[1]),
                utf8Bytes(keyM[1]), utf8Bytes(ivM[1]));
            const urlM = /video:\s*\{url:\s*"([^"]+)"/.exec(plain) ||
                /(https?:\/\/[^"']+\.m3u8[^"']*)/.exec(plain);
            if (!urlM) throw new Error("播放地址为空");
            return {parse: 0, jx: 0, url: urlM[1],
                header: {"User-Agent": UA, "Referer": "https://jdys.neonets.cc/"}};
        } catch (e) {
            // 内部自动切换: 直链解析失败时回退站点播放页嗅探,不展示额外线路
            const raw = String(id || "");
            const token = raw.indexOf("sniff|") === 0 ? raw.slice(6) : raw;
            if (/^[A-Za-z0-9+/=]+$/.test(token))
                return {parse: 1, jx: 0,
                    url: goodHost + "/v_play/" + token + ".html",
                    header: {"User-Agent": UA, "Referer": goodHost + "/"}};
            return {parse: 0, jx: 0, url: "",
                msg: "多乐影院播放失败(10s内): " + errText(e) + "，请换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
