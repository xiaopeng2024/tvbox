// 爱追剧影视 azj66.com TVBox JS 源 v1
// MacCMS 站: 大类 电影/电视剧/综艺/动漫片/短剧, 类型/剧情/地区/语言/年份/排序筛选嵌套
// 播放: 详情选集 -> /vodplay/{id}-{sid}-{nid}.html player_aaaa 直链 m3u8
//   线路按网站 tab 原顺序+原名展示,不重排; Referer 按站点解析域名带
// 规矩: 静态零请求home / pagecount=999 / 失败诊断项 / search≤5s quick回空 / player≤10s
import {dual, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = ["https://www.azj66.com", "https://azj66.com"];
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
    {type_id: "4", type_name: "动漫片"},
    {type_id: "38", type_name: "短剧"}
];
const FILTERS = {"1": [{"key": "sub", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动作片", "v": "6"}, {"n": "喜剧片", "v": "7"}, {"n": "爱情片", "v": "8"}, {"n": "科幻片", "v": "9"}, {"n": "恐怖片", "v": "10"}, {"n": "剧情片", "v": "11"}, {"n": "战争片", "v": "12"}, {"n": "纪录片", "v": "20"}, {"n": "动画片", "v": "21"}, {"n": "伦理片", "v": "22"}]}, {"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "恐怖", "v": "恐怖"}, {"n": "动作", "v": "动作"}, {"n": "科幻", "v": "科幻"}, {"n": "剧情", "v": "剧情"}, {"n": "战争", "v": "战争"}, {"n": "警匪", "v": "警匪"}, {"n": "犯罪", "v": "犯罪"}, {"n": "动画", "v": "动画"}, {"n": "奇幻", "v": "奇幻"}, {"n": "武侠", "v": "武侠"}, {"n": "冒险", "v": "冒险"}, {"n": "枪战", "v": "枪战"}, {"n": "恐怖", "v": "恐怖"}, {"n": "悬疑", "v": "悬疑"}, {"n": "惊悚", "v": "惊悚"}, {"n": "经典", "v": "经典"}, {"n": "青春", "v": "青春"}, {"n": "文艺", "v": "文艺"}, {"n": "微电影", "v": "微电影"}, {"n": "古装", "v": "古装"}, {"n": "历史", "v": "历史"}, {"n": "运动", "v": "运动"}, {"n": "农村", "v": "农村"}, {"n": "儿童", "v": "儿童"}, {"n": "网络电影", "v": "网络电影"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "大陆"}, {"n": "香港", "v": "香港"}, {"n": "台湾", "v": "台湾"}, {"n": "美国", "v": "美国"}, {"n": "法国", "v": "法国"}, {"n": "英国", "v": "英国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "德国", "v": "德国"}, {"n": "泰国", "v": "泰国"}, {"n": "印度", "v": "印度"}, {"n": "意大利", "v": "意大利"}, {"n": "西班牙", "v": "西班牙"}, {"n": "加拿大", "v": "加拿大"}, {"n": "其他", "v": "其他"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "国语"}, {"n": "英语", "v": "英语"}, {"n": "粤语", "v": "粤语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "韩语", "v": "韩语"}, {"n": "日语", "v": "日语"}, {"n": "法语", "v": "法语"}, {"n": "德语", "v": "德语"}, {"n": "其它", "v": "其它"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}]}, {"key": "by", "name": "排序", "value": [{"n": "时间排序", "v": "time"}, {"n": "人气排序", "v": "hits"}, {"n": "评分排序", "v": "score"}]}], "2": [{"key": "sub", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "国产剧", "v": "13"}, {"n": "韩国剧", "v": "14"}, {"n": "欧美剧", "v": "15"}, {"n": "东南亚剧", "v": "16"}, {"n": "香港剧", "v": "23"}, {"n": "日本剧", "v": "24"}, {"n": "台湾剧", "v": "25"}, {"n": "海外剧", "v": "26"}, {"n": "记录剧", "v": "27"}]}, {"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "古装", "v": "古装"}, {"n": "战争", "v": "战争"}, {"n": "青春偶像", "v": "青春偶像"}, {"n": "喜剧", "v": "喜剧"}, {"n": "家庭", "v": "家庭"}, {"n": "犯罪", "v": "犯罪"}, {"n": "动作", "v": "动作"}, {"n": "奇幻", "v": "奇幻"}, {"n": "剧情", "v": "剧情"}, {"n": "历史", "v": "历史"}, {"n": "经典", "v": "经典"}, {"n": "乡村", "v": "乡村"}, {"n": "情景", "v": "情景"}, {"n": "商战", "v": "商战"}, {"n": "网剧", "v": "网剧"}, {"n": "其他", "v": "其他"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "内地", "v": "内地"}, {"n": "韩国", "v": "韩国"}, {"n": "香港", "v": "香港"}, {"n": "台湾", "v": "台湾"}, {"n": "日本", "v": "日本"}, {"n": "美国", "v": "美国"}, {"n": "泰国", "v": "泰国"}, {"n": "英国", "v": "英国"}, {"n": "新加坡", "v": "新加坡"}, {"n": "其他", "v": "其他"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "国语"}, {"n": "英语", "v": "英语"}, {"n": "粤语", "v": "粤语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "韩语", "v": "韩语"}, {"n": "日语", "v": "日语"}, {"n": "其它", "v": "其它"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}, {"n": "2009", "v": "2009"}, {"n": "2008", "v": "2008"}, {"n": "2006", "v": "2006"}, {"n": "2005", "v": "2005"}, {"n": "2004", "v": "2004"}]}, {"key": "by", "name": "排序", "value": [{"n": "时间排序", "v": "time"}, {"n": "人气排序", "v": "hits"}, {"n": "评分排序", "v": "score"}]}], "3": [{"key": "sub", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "大陆综艺", "v": "28"}, {"n": "日韩综艺", "v": "29"}, {"n": "欧美综艺", "v": "30"}, {"n": "港台综艺", "v": "31"}]}, {"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "选秀", "v": "选秀"}, {"n": "情感", "v": "情感"}, {"n": "访谈", "v": "访谈"}, {"n": "播报", "v": "播报"}, {"n": "旅游", "v": "旅游"}, {"n": "音乐", "v": "音乐"}, {"n": "美食", "v": "美食"}, {"n": "纪实", "v": "纪实"}, {"n": "曲艺", "v": "曲艺"}, {"n": "生活", "v": "生活"}, {"n": "游戏互动", "v": "游戏互动"}, {"n": "财经", "v": "财经"}, {"n": "求职", "v": "求职"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "内地", "v": "内地"}, {"n": "港台", "v": "港台"}, {"n": "日韩", "v": "日韩"}, {"n": "欧美", "v": "欧美"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "国语"}, {"n": "英语", "v": "英语"}, {"n": "粤语", "v": "粤语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "韩语", "v": "韩语"}, {"n": "日语", "v": "日语"}, {"n": "其它", "v": "其它"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}]}, {"key": "by", "name": "排序", "value": [{"n": "时间排序", "v": "time"}, {"n": "人气排序", "v": "hits"}, {"n": "评分排序", "v": "score"}]}], "4": [{"key": "sub", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "国产动漫", "v": "32"}, {"n": "日韩动漫", "v": "33"}, {"n": "欧美动漫", "v": "34"}, {"n": "港台动漫", "v": "35"}, {"n": "海外动漫", "v": "36"}]}, {"key": "class", "name": "剧情", "value": [{"n": "全部", "v": ""}, {"n": "情感", "v": "情感"}, {"n": "科幻", "v": "科幻"}, {"n": "热血", "v": "热血"}, {"n": "推理", "v": "推理"}, {"n": "搞笑", "v": "搞笑"}, {"n": "冒险", "v": "冒险"}, {"n": "萝莉", "v": "萝莉"}, {"n": "校园", "v": "校园"}, {"n": "动作", "v": "动作"}, {"n": "机战", "v": "机战"}, {"n": "运动", "v": "运动"}, {"n": "战争", "v": "战争"}, {"n": "少年", "v": "少年"}, {"n": "少女", "v": "少女"}, {"n": "社会", "v": "社会"}, {"n": "原创", "v": "原创"}, {"n": "亲子", "v": "亲子"}, {"n": "益智", "v": "益智"}, {"n": "励志", "v": "励志"}, {"n": "其他", "v": "其他"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "国产", "v": "国产"}, {"n": "日本", "v": "日本"}, {"n": "欧美", "v": "欧美"}, {"n": "其他", "v": "其他"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "国语"}, {"n": "英语", "v": "英语"}, {"n": "粤语", "v": "粤语"}, {"n": "闽南语", "v": "闽南语"}, {"n": "韩语", "v": "韩语"}, {"n": "日语", "v": "日语"}, {"n": "其它", "v": "其它"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}, {"n": "2015", "v": "2015"}, {"n": "2014", "v": "2014"}, {"n": "2013", "v": "2013"}, {"n": "2012", "v": "2012"}, {"n": "2011", "v": "2011"}, {"n": "2010", "v": "2010"}]}, {"key": "by", "name": "排序", "value": [{"n": "时间排序", "v": "time"}, {"n": "人气排序", "v": "hits"}, {"n": "评分排序", "v": "score"}]}], "38": [{"key": "sub", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "古装仙侠", "v": "51"}, {"n": "年代穿越", "v": "52"}, {"n": "脑洞悬疑", "v": "53"}, {"n": "现代都市", "v": "54"}, {"n": "女频恋爱", "v": "55"}, {"n": "反转爽剧", "v": "56"}, {"n": "其他短剧", "v": "57"}, {"n": "擦边短剧", "v": "58"}, {"n": "重生民国", "v": "60"}, {"n": "AI漫剧", "v": "59"}]}, {"key": "by", "name": "排序", "value": [{"n": "时间排序", "v": "time"}, {"n": "人气排序", "v": "hits"}, {"n": "评分排序", "v": "score"}]}]};
const PARSE_REFERER = {
    "dyttm3u8": "https://vod.dyttjiexi.com/",
    "changzhangm3u8": "https://svip.czzyplay.com/",
    "bfzym3u8": "https://vip.vipuuvip.com/",
    "lzm3u8": "https://lziplayer.com/"
};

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
    return {vod_id: "azj66-diag", vod_name: "⚠ 爱追剧影视请求失败（截图发我）",
        vod_pic: "", vod_remarks: stage + ": " + errText(e)};
}
function diagPage(pg, stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 72, total: 1};
}
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: 72, total: 0};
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
    return {list: list, page: page, pagecount: hasMore ? 999 : page,
        limit: fullSize, total: hasMore ? 999 * fullSize : (page - 1) * fullSize + list.length};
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
        const r = await httpFull(host + path, {headers: DOC_HEADERS, timeout: ms});
        if (r.code >= 400) throw new Error("HTTP " + r.code);
        if (!r.content || r.content.length < 200) throw new Error("空响应 len=" + (r.content || "").length);
        return {html: r.content, host: host};
    });
    goodHost = out.host;
    return out;
}

/* 列表: 分类 module-poster-item / 搜索 module-card-item, 统一按详情链接锚点解析 */
function parseCards(html, host) {
    const list = [], seen = {};
    const re = /<a\b[^>]*href="\/voddetail\/(\d+)\.html"[^>]*>/gi;
    let m;
    while ((m = re.exec(html))) {
        if (seen[m[1]]) continue;
        const seg = html.slice(m.index, m.index + 1600);
        let name = attr(m[0], "title");
        const imgM = /<img\b[^>]*>/i.exec(seg);
        let pic = "";
        if (imgM) {
            pic = absUrl(attr(imgM[0], "data-original") || attr(imgM[0], "data-src") || attr(imgM[0], "src"), host);
            if (pic.indexOf("load.gif") >= 0 || pic.indexOf("errorpic") >= 0) pic = "";
            if (!name) name = attr(imgM[0], "alt");
        }
        if (!name) {
            const tM = /module-(?:poster|card)-item-title[^>]*>(?:<a[^>]*>)?(?:<strong>)?([^<]+)/.exec(seg);
            if (tM) name = decode(tM[1]);
        }
        if (!name || !pic) continue;
        seen[m[1]] = 1;
        let remarks = "";
        const note = /module-item-note[^>]*>\s*([^<]{1,30}?)\s*</.exec(seg);
        if (note) remarks = decode(note[1]);
        list.push({vod_id: m[1], vod_name: name, vod_pic: pic, vod_remarks: remarks});
    }
    return list;
}

function infoItem(html, label) {
    const re = new RegExp("module-info-item-title\">" + label + "：</span>([\\s\\S]*?)</div>");
    const m = re.exec(html);
    return m ? stripTags(m[1]).replace(/\s*\/\s*$/, "") : "";
}
function parseDetail(html, vid, host) {
    const nameM = /<h1>([^<]+)<\/h1>/.exec(html);
    const name = nameM ? decode(nameM[1]) : ("爱追剧 " + vid);
    let pic = "";
    const picM = /module-info-poster[\s\S]{0,600}?<img\b[^>]*>/i.exec(html);
    if (picM) pic = absUrl(attr(picM[0], "data-original") || attr(picM[0], "src"), host);
    let content = "";
    const plotM = /module-info-introduction-content[^>]*>([\s\S]*?)<\/div>/.exec(html);
    if (plotM) content = stripTags(plotM[1]);
    const yearM = /module-info-tag-link"><a title="(\d{4})"/.exec(html);
    const areaM = /module-info-tag-link"><a title="([^"]+)" href="\/vodshow\/\d+-[^"]*\.html"/g;
    let area = "", am;
    while ((am = areaM.exec(html))) { if (!/^\d{4}$/.test(am[1])) { area = decode(am[1]); break; } }

    const tabs = [];
    const tabRe = /data-dropdown-value="([^"]+)"/g;
    let tm;
    while ((tm = tabRe.exec(html))) tabs.push(decode(tm[1]));
    const boxes = html.split("module-play-list-content").slice(1);
    const lines = [];
    for (let i = 0; i < boxes.length; i++) {
        const eps = [], seenEp = {};
        const epRe = new RegExp('href="/vodplay/' + vid + '-(\\d+)-(\\d+)\\.html"[^>]*>(?:<span>)?([^<]*)', "g");
        let em;
        while ((em = epRe.exec(boxes[i]))) {
            const key = em[1] + "|" + em[2];
            if (seenEp[key]) continue;
            seenEp[key] = 1;
            const epName = decode(em[3]).replace(/[$#]/g, " ") || ("第" + em[2] + "集");
            eps.push(epName + "$" + vid + "|" + em[1] + "|" + em[2]);
        }
        if (!eps.length) continue;
        lines.push({name: tabs[i] || ("线路" + (i + 1)), eps: eps});
    }
    if (!lines.length) throw new Error("详情无选集 vid=" + vid);
    // 线路保持网站 tab 原顺序,不按优先级重排
    const seenName = {};
    lines.forEach(function (l) {
        if (seenName[l.name]) l.name = l.name + "·备";
        seenName[l.name] = 1;
    });
    return {
        vod_id: vid, vod_name: name, vod_pic: pic,
        vod_remarks: infoItem(html, "集数"),
        vod_year: yearM ? yearM[1] : "", vod_area: area,
        vod_director: infoItem(html, "导演"), vod_actor: infoItem(html, "主演"),
        vod_content: content,
        vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
        vod_play_url: lines.map(function (l) { return l.eps.join("#"); }).join("$$$")
    };
}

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
function b64decode(s) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "", buf = 0, bits = 0;
    for (let i = 0; i < s.length; i++) {
        const v = chars.indexOf(s[i]);
        if (v < 0) continue;
        buf = (buf << 6) | v; bits += 6;
        if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 255); }
    }
    return out;
}
async function resolveOnce(vid, sid, nid, deadline) {
    const remain = deadline - Date.now();
    const page = await fetchPage("/vodplay/" + vid + "-" + sid + "-" + nid + ".html",
        Math.min(6000, remain));
    const j = parsePlayerAaaa(page.html);
    let url = String(j.url || "");
    if (j.encrypt === 1) url = unescape(url);
    else if (j.encrypt === 2) url = unescape(b64decode(url));
    if (!/^https?:\/\//i.test(url)) throw new Error("播放地址异常 from=" + (j.from || "") + " url=" + url.slice(0, 40));
    return {url: url, referer: PARSE_REFERER[j.from] || (page.host + "/")};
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

const logic = {
    async homeContent() {
        return {class: CLASSES, filters: FILTERS};
    },
    async homeVideoContent() {
        try {
            const page = await fetchPage("/vodshow/1-----------.html", 6000);
            return {list: parseCards(page.html, page.host)};
        } catch (e) { return {list: [diagItem("主页", e)]}; }
    },
    async categoryContent(tid, pg, filter, extend) {
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        const id = ext.sub ? String(ext.sub) : String(tid || "1");
        // /vodshow/{id}-{area}-{by}-{class}-{lang}----{page}---{year}.html (12段)
        const seg = [id, ext.area || "", ext.by || "", ext["class"] || "", ext.lang || "",
            "", "", "", page > 1 ? String(page) : "", "", "", ext.year || ""];
        const path = "/vodshow/" + seg.map(function (s) { return encodeURIComponent(s); }).join("-") + ".html";
        try {
            const r = await fetchPage(path, 8000);
            const list = parseCards(r.html, r.host);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            return pageResult(list, page, 72);
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (!/^\d+$/.test(vid)) throw new Error("详情id非法: " + vid);
            const r = await fetchPage("/voddetail/" + vid + ".html", 8000);
            return {list: [parseDetail(r.html, vid, r.host)]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$azj66-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        // /vodsearch/{wd}----------{page}---.html (14段, 页码第11段)
        const seg = [keyword, "", "", "", "", "", "", "", "", "",
            page > 1 ? String(page) : "", "", "", ""];
        const path = "/vodsearch/" + seg.map(function (s) { return encodeURIComponent(s); }).join("-") + ".html";
        try {
            const r = await fetchPage(path, 4500);
            return pageResult(parseCards(r.html, r.host), page, 16);
        } catch (e) { return isQuick ? emptyPage(page) : diagPage(page, "搜索", e); }
    },
    async playerContent(flag, id) {
        try {
            const parts = String(id || "").split("|");
            if (parts.length !== 3 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1]) || !/^\d+$/.test(parts[2]))
                throw new Error("选集id非法: " + id);
            const res = await resolvePlay(parts[0], parts[1], parts[2], Date.now() + 9500);
            return {parse: 0, jx: 0, url: res.url,
                header: {"User-Agent": UA, "Referer": res.referer}};
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "爱追剧影视播放失败(10s内): " + errText(e) + "，请切备用线路/换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};

export default dual(logic);
