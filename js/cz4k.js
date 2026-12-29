// 厂长资源 (cz4k.com) CatVod JS 源
import {dual, http, httpFull} from "../lib/dual.js";

const HOSTS = ["https://www.4kcz.com", "https://www.cz4k.com", "https://czzy.top"];
let goodHost = "", goodProfile = -1, lastDiag = "";
const cookieJar = {};
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// 移除 HTTPS 下易异常的 Connection: close，补齐标准浏览器请求头
const PROFILES = [
    host => ({
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "Referer": host + "/",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "same-origin"
    }),
    host => ({
        "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Referer": host + "/"
    }),
    host => ({
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
        "Referer": host + "/"
    })
];

/* ---------------- 分类/筛选字典 ---------------- */
const CLASSES = [
    ["movie_bt", "全部"], ["zhanchangtuijian", "站长推荐"],
    ["dyy", "电影"], ["dianshiju", "电视剧"], ["dohua", "动画"],
    ["guochanju", "国产剧"], ["mj", "美剧"], ["hj", "韩剧"], ["rj", "日剧"],
    ["hwj", "海外剧（其他）"], ["huayudianying", "华语电影"],
    ["meiguodianying", "欧美电影"], ["ribendianying", "日本电影"],
    ["hanguodianying", "韩国电影"], ["yingguodianying", "英国电影"],
    ["faguodianying", "法国电影"], ["yindudianying", "印度电影"],
    ["eluosidianying", "俄罗斯电影"], ["jianadadianying", "加拿大电影"],
    ["huiyuanzhuanqu", "会员专区"]
];
const TAGS = [
    ["", "全部"], ["chuanji", "传记"], ["etet", "儿童"], ["maoxian", "冒险"],
    ["juqing", "剧情"], ["dozuo", "动作"], ["doman", "动漫"], ["dhh", "动画"],
    ["lishi", "历史"], ["guzhuang", "古装"], ["tongxing", "同性"],
    ["xiju", "喜剧"], ["qihuan", "奇幻"], ["jiating", "家庭"],
    ["kubu", "恐怖"], ["xuanyi", "悬疑"], ["qingse", "情色"],
    ["kingsong", "惊悚"], ["zhanzhen", "战争"], ["gw", "歌舞"],
    ["wuxia", "武侠"], ["zainan", "灾难"], ["aiqing", "爱情"],
    ["fanzui", "犯罪"], ["dp", "短片"], ["kh", "科幻"], ["jlpp", "纪录片"],
    ["xb", "西部"], ["yd", "运动"], ["yy", "音乐"]
];
function filters() {
    const tag = {
        key: "tag", name: "类型", init: "",
        value: TAGS.map(t => ({n: t[1], v: t[0]}))
    };
    const out = {};
    CLASSES.forEach(c => { out[c[0]] = [tag]; });
    return out;
}

/* ---------------- 工具 ---------------- */
function errText(e) {
    const s = e && e.message ? String(e.message) : String(e || "未知错误");
    return s.length > 160 ? s.slice(0, 160) : s;
}
function diagItem(stage, e) {
    const msg = errText(e);
    lastDiag = stage + "失败\n" + msg +
        "\n\n厂长站前有雷池 WAF，会按 IP/网络拦截：开着 VPN 时出口 IP 常被拦，" +
        "请关掉 VPN（或换节点）再试；手机浏览器能打开 www.4kcz.com 时源一般就能用。";
    let name = "⚠ 厂长加载失败·点开看";
    if (/403|468|WAF|验证/.test(msg)) name = "⚠ 厂长WAF拦截·点开看";
    else if (/timeout|超时|timed/i.test(msg)) name = "⚠ 厂长超时·网络慢";
    else if (/为空|无结果|无效/.test(msg)) name = "⚠ 厂长无数据·点开看";
    return {
        vod_id: "cz4k-diag", vod_name: name,
        vod_pic: "", vod_remarks: "点开看错误详情"
    };
}
function diagPage(stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 20, total: 1};
}
function stripTags(s) {
    return String(s || "").replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;/g, "'")
        .replace(/\s+/g, " ").trim();
}
function attr(tag, name) {
    const m = String(tag || "").match(new RegExp(name + "\\s*=\\s*[\"']([^\"']*)[\"']", "i"));
    return m ? m[1] : "";
}
function absUrl(url, host) {
    const u = String(url || "").trim();
    if (!u || /^data:/i.test(u)) return "";
    if (u.indexOf("//") === 0) return "https:" + u;
    if (u.indexOf("/") === 0) return host + u;
    return u;
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") {
        try { return JSON.parse(extend) || {}; } catch (e) { return {}; }
    }
    return extend;
}

/* ---------------- Cookie 与跳转处理 ---------------- */
function saveCookies(host, hdrs) {
    if (!hdrs || typeof hdrs !== "object") return;
    let raw = null;
    const keys = Object.keys(hdrs);
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === "set-cookie") { raw = hdrs[keys[i]]; break; }
    }
    if (!raw) return;
    const arr = Array.isArray(raw) ? raw : String(raw).split(/,\s*(?=[^;,\s]+=)/);
    if (!cookieJar[host]) cookieJar[host] = {};
    for (let i = 0; i < arr.length; i++) {
        const kv = String(arr[i]).split(";")[0].trim();
        const eq = kv.indexOf("=");
        if (eq > 0) cookieJar[host][kv.slice(0, eq).trim()] = kv.slice(eq + 1).trim();
    }
}
function buildCookie(host, extra) {
    const merged = Object.assign({esc_search_captcha: "1"}, cookieJar[host] || {});
    if (extra) {
        String(extra).split(";").forEach(pair => {
            const p = pair.trim();
            const eq = p.indexOf("=");
            if (eq > 0) merged[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
        });
    }
    return Object.keys(merged).map(k => k + "=" + merged[k]).join("; ");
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
function extractRedirect(html, host, curUrl) {
    if (!html || html.length > 4000) return "";
    const m = html.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i)
        || html.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+url=([^"'\s>]+)/i);
    if (!m) return "";
    const target = m[1].trim();
    if (!target || target === curUrl) return "";
    if (/^https?:\/\//i.test(target)) return target;
    if (target.indexOf("//") === 0) return "https:" + target;
    if (target.indexOf("/") === 0) return host + target;
    if (target.indexOf("?") === 0) return curUrl.split("?")[0] + target;
    return host + "/" + target;
}

const WAF_RE = /safeline|slg-title|人机验证|正在进行人机识别|访问已被拦截|Just a moment|cf-browser-verification|Attention Required|安全检查/i;

// 带域名/画像兜底、Cookie 持久化、宝塔 btwaf/302 跳转跟踪与内容校验的页面拉取
async function fetchPage(path, validator) {
    const hosts = goodHost ? [goodHost].concat(HOSTS.filter(h => h !== goodHost)) : HOSTS;
    const order = goodProfile >= 0
        ? [goodProfile].concat(PROFILES.map((_, i) => i).filter(i => i !== goodProfile))
        : PROFILES.map((_, i) => i);
    const errs = [];

    for (let hi = 0; hi < hosts.length; hi++) {
        const host = hosts[hi];
        for (let oi = 0; oi < order.length; oi++) {
            const pi = order[oi];
            try {
                let url = host + path;
                let res = null;
                // 最多跟随 2 次 30x 或 btwaf/JS 跳转
                for (let hop = 0; hop < 3; hop++) {
                    const hdrs = Object.assign({}, PROFILES[pi](host));
                    hdrs["Cookie"] = buildCookie(host, hdrs["Cookie"]);
                    res = await httpFull(url, {headers: hdrs});
                    saveCookies(host, res.headers);

                    if (res.code >= 300 && res.code < 400) {
                        const loc = getHeader(res.headers, "location");
                        if (loc) {
                            url = absUrl(loc, host) || url;
                            continue;
                        }
                    }
                    const nextUrl = extractRedirect(res.content, host, url);
                    if (nextUrl) {
                        url = nextUrl;
                        continue;
                    }
                    break;
                }

                const html = res ? res.content : "";
                if (res && res.code >= 400) {
                    const wafTag = WAF_RE.test(html) ? " WAF拦截" : "";
                    throw new Error("HTTP " + res.code + wafTag);
                }
                if (!html || html.length < 50) throw new Error("响应为空");
                if (WAF_RE.test(html)) throw new Error("WAF拦截");
                if (validator && !validator(html)) throw new Error("页面无效（非目标内容页）");

                goodHost = host;
                goodProfile = pi;
                return {host: host, html: html};
            } catch (e) {
                const em = errText(e);
                if (host === goodHost && pi === goodProfile) {
                    goodHost = "";
                    goodProfile = -1;
                }
                errs.push(host.replace("https://", "") + " " + em);
                // 仅在 403/WAF/空响应/无效页时换请求头画像；超时、网络错误、404 直接切换下一个域名
                if (!/403|405|468|503|WAF|为空|验证|无效/i.test(em)) break;
            }
        }
    }
    throw new Error(errs.join("; "));
}

/* ---------------- 列表解析 ---------------- */
function parseList(html, host) {
    const list = [];
    const seen = {};
    // 仅匹配最内层 <li>，避免外层导航或容器嵌套截断
    const liRe = /<li(?:\s[^>]*)?>(?:(?!<li\b)[\s\S])*?<\/li>/gi;
    let m;
    while ((m = liRe.exec(html)) !== null) {
        const li = m[0];
        const a = li.match(/<a[^>]+href=["']([^"']*\/movie\/[^"']+?\.html)["'][^>]*>/i);
        if (!a) continue;
        const id = a[1].replace(/.*?\/movie\//, "").replace(/\.html.*$/, "");
        if (!id || seen[id]) continue;

        const img = li.match(/<img[^>]*>/i);
        let name = img ? attr(img[0], "alt") : "";
        if (!name) {
            const h = li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i) ||
                      li.match(/class=["'][^"']*dytit[^"']*["'][^>]*>([\s\S]*?)<\/(?:h\d|div|p|a)>/i);
            name = h ? stripTags(h[1]) : "";
        }
        if (!name) continue;
        seen[id] = 1;

        let pic = "";
        if (img) {
            const candidates = [
                attr(img[0], "data-original"),
                attr(img[0], "data-src"),
                attr(img[0], "data-lazy-src"),
                attr(img[0], "src")
            ];
            for (let i = 0; i < candidates.length; i++) {
                pic = absUrl(candidates[i], host);
                if (pic) break;
            }
        }

        const jidi = li.match(/<div[^>]+class=["'][^"']*jidi[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
                     li.match(/class=["'][^"']*jidi[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|span)>/i);
        const hd = li.match(/<div[^>]+class=["'][^"']*hdinfo[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
                   li.match(/class=["'][^"']*hdinfo[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|span)>/i);
        list.push({
            vod_id: id,
            vod_name: stripTags(name),
            vod_pic: pic,
            vod_remarks: stripTags(jidi ? jidi[1] : (hd ? hd[1] : ""))
        });
    }
    return list;
}
function hasNext(html, pg) {
    if (/class=["'][^"']*pagenavi[^"']*["'][\s\S]*?(?:下一页|next)/i.test(html)) return true;
    return new RegExp("/page/" + (pg + 1) + "(?:[\"'/]|$)").test(html);
}
function pageResult(list, pg, more) {
    return {
        list: list, page: pg, pagecount: more ? 999 : pg,
        limit: Math.max(list.length, 1),
        total: more ? 999 * 20 : (pg - 1) * 20 + list.length
    };
}

/* ---------------- AES-128-CBC 解密 ---------------- */
const SBOX = new Array(256), INV_SBOX = new Array(256);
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
    return {w: w, Nr: Nr};
}
function xtime(a) { return ((a << 1) & 255) ^ (a & 0x80 ? 0x1b : 0); }
function gmul(a, b) {
    let r = 0;
    while (b) { if (b & 1) r ^= a; a = xtime(a); b >>= 1; }
    return r;
}
function aesDecryptBlock(block, rk) {
    const w = rk.w, Nr = rk.Nr;
    let s = block.slice();
    const addKey = round => { for (let i = 0; i < 16; i++) s[i] ^= w[round * 16 + i]; };
    const shift = () => {
        const t = s.slice();
        for (let r = 0; r < 4; r++)
            for (let c = 0; c < 4; c++)
                s[c * 4 + r] = t[((c + 4 - r) % 4) * 4 + r];
    };
    const mix = () => {
        for (let c = 0; c < 4; c++) {
            const a = s.slice(c * 4, c * 4 + 4);
            s[c*4]   = gmul(a[0],14) ^ gmul(a[1],11) ^ gmul(a[2],13) ^ gmul(a[3],9);
            s[c*4+1] = gmul(a[0],9) ^ gmul(a[1],14) ^ gmul(a[2],11) ^ gmul(a[3],13);
            s[c*4+2] = gmul(a[0],13) ^ gmul(a[1],9) ^ gmul(a[2],14) ^ gmul(a[3],11);
            s[c*4+3] = gmul(a[0],11) ^ gmul(a[1],13) ^ gmul(a[2],9) ^ gmul(a[3],14);
        }
    };
    addKey(Nr);
    for (let r = Nr - 1; r >= 1; r--) {
        shift(); s = s.map(v => INV_SBOX[v]); addKey(r); mix();
    }
    shift(); s = s.map(v => INV_SBOX[v]); addKey(0);
    return s;
}
function utf8Bytes(s) {
    const b = [];
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c < 128) b.push(c);
        else if (c < 2048) { b.push(192 | (c >> 6), 128 | (c & 63)); }
        else {
            if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
                const c2 = s.charCodeAt(++i);
                c = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
                b.push(240 | (c >> 18), 128 | ((c >> 12) & 63), 128 | ((c >> 6) & 63), 128 | (c & 63));
            } else b.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
        }
    }
    return b;
}
function utf8Decode(b) {
    let s = "";
    for (let i = 0; i < b.length;) {
        const c = b[i++];
        if (c < 128) s += String.fromCharCode(c);
        else if (c >= 240) {
            const cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
            const v = cp - 0x10000;
            s += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
        } else if (c >= 224) s += String.fromCharCode(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
        else s += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
    }
    return s;
}
function b64Decode(s) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const clean = String(s || "").replace(/[^A-Za-z0-9+/=]/g, "");
    const out = [];
    for (let i = 0; i < clean.length; i += 4) {
        const a = chars.indexOf(clean[i]), b = chars.indexOf(clean[i + 1]);
        const c = clean[i + 2] === "=" ? -1 : chars.indexOf(clean[i + 2]);
        const d = clean[i + 3] === "=" ? -1 : chars.indexOf(clean[i + 3]);
        out.push((a << 2) | (b >> 4));
        if (c >= 0) out.push(((b & 15) << 4) | (c >> 2));
        if (d >= 0) out.push(((c & 3) << 6) | d);
    }
    return out;
}
function aesCbcDecryptB64(b64, keyStr, ivStr) {
    const cipher = b64Decode(b64);
    const keyBytes = Array.isArray(keyStr) ? keyStr.slice() : utf8Bytes(String(keyStr || ""));
    const rk = aesRoundKeys(keyBytes);
    let prev = Array.isArray(ivStr) ? ivStr.slice() : utf8Bytes(String(ivStr || ""));
    while (prev.length < 16) prev.push(0);
    prev = prev.slice(0, 16);

    const out = [];
    for (let i = 0; i + 16 <= cipher.length; i += 16) {
        const block = cipher.slice(i, i + 16);
        const dec = aesDecryptBlock(block, rk);
        for (let j = 0; j < 16; j++) out.push(dec[j] ^ prev[j]);
        prev = block;
    }
    // 严格校验 PKCS#7 填充
    const pad = out.length ? out[out.length - 1] : 0;
    if (pad >= 1 && pad <= 16 && out.length >= pad) {
        let validPad = true;
        for (let k = 1; k <= pad; k++) {
            if (out[out.length - k] !== pad) { validPad = false; break; }
        }
        if (validPad) out.length -= pad;
    }
    return utf8Decode(out);
}
function cryptoShim() {
    return {
        enc: {
            Utf8: {parse: s => utf8Bytes(String(s))},
            Base64: {parse: s => b64Decode(String(s))}
        },
        mode: {CBC: {}},
        pad: {Pkcs7: {}},
        AES: {
            decrypt: function (cipher, key, opts) {
                const rawCipher = (cipher && typeof cipher === "object" && cipher.ciphertext)
                    ? cipher.ciphertext : cipher;
                const iv = opts && opts.iv ? opts.iv : "";
                const text = aesCbcDecryptB64(String(rawCipher), key, iv);
                return {toString: () => text};
            }
        }
    };
}

/* ---------------- 业务 ---------------- */
const hasMovies = html => /\/movie\/[^"']+?\.html/i.test(html);

const logic = {
    async homeContent() {
        return {
            class: CLASSES.map(c => ({type_id: c[0], type_name: c[1]})),
            filters: filters()
        };
    },
    // 修复：首页不再返回空列表，直接拉取最新影视列表
    async homeVideoContent() {
        const paths = ["/movie_bt", "/"];
        let lastErr = null;
        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i], hasMovies);
                const list = parseList(r.html, r.host);
                if (list.length) return {list: list};
            } catch (e) { lastErr = e; }
        }
        return {list: [diagItem("首页", lastErr || new Error("首页无数据"))]};
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const tag = ext.tag || "";

        let mainPath = "/movie_bt";
        if (tag) mainPath += "/movie_bt_tags/" + encodeURIComponent(tag);
        if (tid && tid !== "movie_bt")
            mainPath += "/movie_bt_series/" + encodeURIComponent(tid);
        if (page > 1) mainPath += "/page/" + page;

        const paths = [mainPath];
        // 兼容站长推荐/会员专区等部分镜像挂在根目录的情况
        if (tid && tid !== "movie_bt" && !tag) {
            paths.push("/" + encodeURIComponent(tid) + (page > 1 ? "/page/" + page : ""));
        }

        let lastErr = null;
        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i], hasMovies);
                const list = parseList(r.html, r.host);
                if (list.length) return pageResult(list, page, hasNext(r.html, page));
                lastErr = new Error("列表为空（页面结构可能已变）");
            } catch (e) { lastErr = e; }
        }
        return diagPage("分类", lastErr);
    },
    async detailContent(ids) {
        const id = String((Array.isArray(ids) ? ids[0] : ids) || "");
        if (id === "cz4k-diag") {
            return {
                list: [{
                    vod_id: id, vod_name: "⚠ 厂长资源诊断",
                    vod_pic: "", vod_remarks: "请查看下方错误详情",
                    vod_content: lastDiag || "暂无错误详情，重新进分类再点开本条。",
                    vod_play_from: "诊断", vod_play_url: "无播放$cz4k-diag"
                }]
            };
        }
        try {
            const r = await fetchPage(
                "/movie/" + encodeURIComponent(id) + ".html",
                html => /\/v_play\/|moviedteail|<h1/i.test(html)
            );
            const html = r.html;
            const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
            const dyimg = html.match(/class=["'][^"']*dyimg[^"']*["'][\s\S]*?<img[^>]*>/i);
            let pic = "";
            if (dyimg) {
                pic = absUrl(attr(dyimg[0], "data-original") || attr(dyimg[0], "data-src") || attr(dyimg[0], "src"), r.host);
            }
            const vod = {
                vod_id: id, vod_name: h1 ? stripTags(h1[1]) : id,
                vod_pic: pic, vod_remarks: "", vod_content: ""
            };
            const ctx = html.match(/class=["'][^"']*yp_context[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
            if (ctx) vod.vod_content = stripTags(ctx[1]);

            const infoBlock = html.match(/class=["'][^"']*moviedteail_list[^"']*["'][\s\S]*?<\/ul>/i);
            if (infoBlock) {
                const infoRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
                let m;
                while ((m = infoRe.exec(infoBlock[0])) !== null) {
                    const t = stripTags(m[1]);
                    const kv = t.match(/^([^：:]{2,6})[：:]\s*(.*)$/);
                    if (!kv) continue;
                    if (/地区/.test(kv[1])) vod.vod_area = kv[2];
                    else if (/年份/.test(kv[1])) vod.vod_year = kv[2];
                    else if (/导演/.test(kv[1])) vod.vod_director = kv[2];
                    else if (/主演/.test(kv[1])) vod.vod_actor = kv[2];
                    else if (/语言/.test(kv[1])) vod.vod_lang = kv[2];
                    else if (/类型/.test(kv[1])) vod.type_name = kv[2];
                    else if (/豆瓣/.test(kv[1])) vod.vod_remarks = kv[2];
                    else if (/剧情|简介/.test(kv[1]) && !vod.vod_content) vod.vod_content = kv[2];
                }
            }

            // 解析所有线路名称与播放列表
            const tabNames = [];
            const boxRe = /class=["'][^"']*mi_paly_box[^"']*["'][\s\S]*?(?=class=["'][^"']*paly_list_btn)/gi;
            let bm;
            while ((bm = boxRe.exec(html)) !== null) {
                const spanRe = /<span[^>]*>([\s\S]*?)<\/span>/gi;
                let sm;
                while ((sm = spanRe.exec(bm[0])) !== null) {
                    const n = stripTags(sm[1]);
                    if (n) tabNames.push(n);
                }
            }

            const groups = [];
            const groupRe = /class=["'][^"']*paly_list_btn[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
            let gm;
            while ((gm = groupRe.exec(html)) !== null) {
                const eps = [];
                const aRe = /<a[^>]+href=["']([^"']*\/v_play\/[^"']+?\.html)["'][^>]*>([\s\S]*?)<\/a>/gi;
                let am;
                while ((am = aRe.exec(gm[1])) !== null) {
                    const epId = am[1].replace(/.*?\/v_play\//, "").replace(/\.html.*$/, "");
                    const epName = stripTags(am[2]) || ("第" + (eps.length + 1) + "集");
                    eps.push(epName.replace(/[$#]/g, " ") + "$" + epId);
                }
                if (eps.length) groups.push(eps);
            }

            // 兜底：若 class 名变更，直接扫描全页 /v_play/ 链接
            if (!groups.length) {
                const fallbackEps = [];
                const seenEp = {};
                const aRe = /<a[^>]+href=["']([^"']*\/v_play\/[^"']+?\.html)["'][^>]*>([\s\S]*?)<\/a>/gi;
                let am;
                while ((am = aRe.exec(html)) !== null) {
                    const epId = am[1].replace(/.*?\/v_play\//, "").replace(/\.html.*$/, "");
                    if (!epId || seenEp[epId]) continue;
                    seenEp[epId] = 1;
                    const epName = stripTags(am[2]) || ("第" + (fallbackEps.length + 1) + "集");
                    fallbackEps.push(epName.replace(/[$#]/g, " ") + "$" + epId);
                }
                if (fallbackEps.length) groups.push(fallbackEps);
            }

            if (!groups.length) throw new Error("详情无播放列表（可能需登录/会员）");
            vod.vod_play_from = groups.map((g, i) =>
                (tabNames[i] || ("线路" + (i + 1))).replace(/[$#]/g, " ")).join("$$$");
            vod.vod_play_url = groups.map(g => g.join("#")).join("$$$");
            return {list: [vod]};
        } catch (e) {
            const d = diagItem("详情", e);
            return {
                list: [{
                    vod_id: id, vod_name: d.vod_name,
                    vod_pic: "", vod_remarks: d.vod_remarks, vod_content: lastDiag,
                    vod_play_from: "诊断", vod_play_url: "失败$cz4k-diag"
                }]
            };
        }
    },
    async searchContent(wd, quick, pg) {
        const page = Math.max(1, parseInt(pg) || 1);
        const kw = encodeURIComponent(String(wd || "").trim());
        // 优先使用标准 WordPress 搜索与 xssearch，避免失效路径拖慢超时
        const paths = [
            (page > 1 ? "/page/" + page : "/") + "?s=" + kw,
            "/xssearch?q=" + kw + (page > 1 ? "&page=" + page : ""),
            "/nimasile/?q=" + kw + (page > 1 ? "&page=" + page : "")
        ];
        let lastErr = null;
        for (let i = 0; i < paths.length; i++) {
            try {
                const r = await fetchPage(paths[i]);
                const list = parseList(r.html, r.host);
                if (list.length) return pageResult(list, page, hasNext(r.html, page));
                lastErr = new Error("搜索无结果");
            } catch (e) { lastErr = e; }
        }
        if (page > 1) return {list: [], page: page, pagecount: page, limit: 20, total: 0};
        return diagPage("搜索", lastErr);
    },
    async playerContent(flag, id) {
        const epId = String(id || "");
        if (/^https?:\/\//.test(epId) && /\.(m3u8|mp4)(\?|$)/i.test(epId))
            return {parse: 0, url: epId, header: {"User-Agent": UA}};

        const r = await fetchPage("/v_play/" + encodeURIComponent(epId) + ".html");
        const html = r.html;
        const playPage = r.host + "/v_play/" + encodeURIComponent(epId) + ".html";

        // 1. 遍历所有 iframe，避免广告 iframe 截胡；单个失败继续尝试下一个或降级到 wp_nonce
        const iframeRe = /<iframe[^>]+src=["']([^"']+)["']/gi;
        let ifm;
        while ((ifm = iframeRe.exec(html)) !== null) {
            const src = absUrl(ifm[1], r.host);
            if (!src || /^about:/i.test(src)) continue;
            try {
                const ih = await http(src, {
                    headers: {"User-Agent": UA, "Referer": playPage, "Cookie": buildCookie(r.host)}
                });
                // 形态1：var url 反转 hex 解码或直链
                const um = ih.match(/var\s+url\s*=\s*['"]([^'"]+)['"]/);
                if (um) {
                    if (/^https?:\/\//i.test(um[1])) {
                        return {parse: 0, url: um[1], header: {"User-Agent": UA, "Referer": src}};
                    }
                    if (/^[0-9a-fA-F]{16,}$/.test(um[1])) {
                        const code = um[1].split("").reverse().join("");
                        let temp = "";
                        for (let i = 0; i + 1 < code.length; i += 2)
                            temp += String.fromCharCode(parseInt(code.substr(i, 2), 16));
                        const mid = Math.floor((temp.length - 7) / 2);
                        const url = temp.substring(0, mid) + temp.substring(mid + 7);
                        if (/^https?:\/\//i.test(url))
                            return {parse: 0, url: url, header: {"User-Agent": UA, "Referer": src}};
                    }
                }
                // 形态2：var player / rand AES 解密 JSON
                const pm = ih.match(/var\s+player\s*=\s*["']([^"']+)["']/);
                const rm = ih.match(/var\s+rand\s*=\s*["']([^"']+)["']/);
                if (pm && rm) {
                    const content = JSON.parse(aesCbcDecryptB64(pm[1], "VFBTzdujpR9FWBhe", rm[1]));
                    if (content && content.url)
                        return {parse: 0, url: content.url, header: {"User-Agent": UA, "Referer": src}};
                }
                const direct = ih.match(/url\s*[:=]\s*['"](https?:[^'"]+\.(?:m3u8|mp4)[^'"]*)['"]/i);
                if (direct) return {parse: 0, url: direct[1], header: {"User-Agent": UA, "Referer": src}};
            } catch (e) {
                // 当前 iframe 解析失败，继续尝试下一个或降级到页面内脚本
            }
        }

        // 2. 形态3：wp_nonce 混淆脚本（沙箱注入 window/md5/CryptoJS，避免严格模式报错）
        const script = html.match(/<script[^>]*>([\s\S]*?window\.wp_nonce[\s\S]*?)<\/script>/i);
        if (script) {
            try {
                let captured = "";
                const fakeWin = {};
                const shim = cryptoShim();
                const safeCode = script[1].replace(/\beval\s*\(/g, "__captureEval(");
                const runner = new Function("window", "self", "md5", "CryptoJS", "__captureEval", safeCode);
                runner(fakeWin, fakeWin, shim, shim, s => { captured = String(s); return captured; });
                const um = captured.match(/["']?url["']?\s*[:=]\s*['"]([^'"]+)['"]/i);
                if (um && /^https?:\/\//i.test(um[1])) {
                    return {parse: 0, url: um[1], header: {"User-Agent": UA, "Referer": playPage}};
                }
            } catch (e) {}
        }

        // 3. 页面直出 m3u8/mp4
        const direct = html.match(/['"](https?:[^'"]+\.(?:m3u8|mp4)[^'"]*)['"]/i);
        if (direct) return {parse: 0, url: direct[1], header: {"User-Agent": UA, "Referer": playPage}};

        // 4. 最终兜底：交给壳内置 WebView 嗅探播放页
        return {parse: 1, jx: 0, url: playPage, header: {"User-Agent": UA, "Referer": r.host + "/"}};
    }
};

export default dual(logic);
