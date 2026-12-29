// 低端影视 ddys.io TVBox JS 源 v7 二次抓包: app安卓画像仍CF403(多Referer/AE只有gzip/无cookie/TLS OkHttp), 网页同UA 200;
//   抓包只有ddys一条无镜像: 旧壳http()同步返回时失败在raceHosts forEach中途触发launchNext, launchers[1]未注册抛错镜像永不发。
//   v7: 直达去Referer+全Accept-Encoding, 全部host一开始并行竞速, 同步返回值当结果, 冷却不排除镜像, 硬截止+诊断
// v6 抓包对齐: TVBox旧Windows UA无sec-ch无cookie被CF403, 网页安卓Chrome159+sec-ch+Sec-Fetch+PHPSESSID为200; 全请求改安卓浏览器画像+cookie jar+403换画像重试
// v5 紧急防卡: homeVod零请求秒回, raceHosts JS硬截止, ddys独占后镜像竞速, 分类总封顶6s
// v4 (2026-12-30 用户网页 ddys.io 秒开, 镜像真机卡几分钟)
// v4: ddys.io 第一优先独占先发(浏览器头 UA/Referer/Accept-Language), 镜像只作延迟后备,
//     不再竞速抢带宽; 胜出 host 记住后续直走; 封面改 img.ddys.io(实测同图200);
//     本出口 ddys.io CF403 无法实测主域, 镜像后备链实测兜底
// v3: 镜像异步竞速(壳全局 http OkHttp 并行, 有 setTimeout 时 700ms 对冲启动第二镜像,
//     首个有效响应胜出, 按实测耗时记住最快镜像; 无异步 http 才串行短超时兜底);
//     详情解析只切 h1 后 12KB + 播放源区 80KB, 不再全页 stripTags(170KB);
//     详情返回后后台并行探活各线路首集(不阻塞), 点播优先返回已探活最快线路
//     (选中线路已失效自动切同集备用线路), 未探活时并行竞速探活封顶 1.5s,
//     探活不确定直接 parse:0 不再同步 req 堵死播放页; 中文路径百分号编码
// 大类 电影/剧集/综艺/动漫, 排序/分类/地区/年份筛选嵌套(站点单维路径, 组合时按 分类>地区>年份>排序 取一)
// 主域 ddys.io 对本出口 Cloudflare 403, 备用镜像 dduanys.lol/.homes/.beauty 实测 200 自动切换, ddys.io 放最后
// 播放: 详情页 switchSource 内嵌直链 m3u8(ep$ url#...), 多播放源全放, parse:0 + Referer
//   部分旧线路 CDN 403/404(站点自身失效), 切备用播放源; 封面 img.dduanys.* 直链 200 无防盗链
// 规矩: 静态零请求home / pagecount=999 / 失败诊断项 / search≤5s quick回空 / player≤10s
import {dual, httpFull, isLegacy} from "../lib/dual.js";

// 实测镜像速度 beauty .85s < homes .98s < lol 1.24s, 最快优先; ddys.io CF403 放最后短超时
const HOSTS = ["https://ddys.io", "https://dduanys.beauty", "https://dduanys.homes", "https://dduanys.lol"];
// 抓包实证(2026-12-30): TVBox Windows Chrome136 无 sec-ch 无 cookie -> ddys.io CF403;
// 网页 Android Chrome159 Mobile + sec-ch-ua/platform/mobile + Sec-Fetch navigate + 全 Accept + PHPSESSID -> 200。
// cookie 只有 PHPSESSID(无 cf_clearance), 由响应 Set-Cookie 现取存 jar, 不写死任何抓包值。
const UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";
const UA_WV = "Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/159.0.0.0 Mobile Safari/537.36";
const cookieJar = {}; // host -> "PHPSESSID=..." 运行时现取
function docHeaders(host, profile) {
    const h = {"User-Agent": profile === 1 ? UA_WV : UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/jxl,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
        "Accept-Language": "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7",
        "sec-ch-ua": "\"Not/A)Brand\";v=\"8\", \"Chromium\";v=\"159\"",
        "sec-ch-ua-mobile": "?1", "sec-ch-ua-platform": "\"Android\"",
        "Upgrade-Insecure-Requests": "1", "Connection": "keep-alive",
        "Accept-Encoding": profile === 1 ? "gzip, deflate" : "gzip, deflate, br, zstd"};
    if (profile === 1) { // 网页点进详情的画像: same-origin navigate
        h["Sec-Fetch-Site"] = "same-origin"; h["Sec-Fetch-Mode"] = "navigate";
        h["Sec-Fetch-Dest"] = "empty"; h["Referer"] = host + "/movie";
    } else { // 网页直达分类的画像: none navigate document
        h["Cache-Control"] = "max-age=0"; h["dnt"] = "1";
        h["Sec-Fetch-Site"] = "none"; h["Sec-Fetch-Mode"] = "navigate";
        h["Sec-Fetch-User"] = "?1"; h["Sec-Fetch-Dest"] = "document";
        // v7抓包: 网页直达无Referer, app带Referer被403, 直达画像不带Referer
    }
    if (cookieJar[host]) h["Cookie"] = cookieJar[host];
    return h;
}
function saveCookie(host, r) {
    try {
        const hdrs = (r && r.headers) || {};
        let sc = hdrs["set-cookie"] || hdrs["Set-Cookie"] || hdrs["SET-COOKIE"];
        if (!sc) for (const k in hdrs) if (/^set-cookie$/i.test(k)) { sc = hdrs[k]; break; }
        if (!sc) return;
        const arr = Array.isArray(sc) ? sc : [sc];
        const pairs = [];
        arr.forEach(function (v) {
            String(v).split(/,(?=\s*[A-Za-z0-9_\-]+=)/).forEach(function (part) {
                const m = /^\s*([A-Za-z0-9_\-]+)=([^;]*)/.exec(part);
                if (m) pairs.push(m[1] + "=" + m[2]);
            });
        });
        if (pairs.length) cookieJar[host] = pairs.join("; ");
    } catch (e) {}
}
let goodHost = HOSTS[0];
const badUntil = {}; // host -> 冷却到期时间, 失败镜像 30s 内跳过(全坏时才重试)
const hostMs = {}; // host -> 实测耗时 EMA, 按此排序优先最快镜像
const lineAlt = {}; // 播放 url -> 同集其它线路 url 列表(详情时登记)
const probeCache = {}; // 播放 url -> {t, ok, dead, ms} 探活结果
const pageCache = {}; // path -> {t, html, host} 列表页缓存 2 分钟, 主页/分类/搜索复用秒开
let lastAttempts = "";
const CLASSES = [
    {type_id: "movie", type_name: "电影"},
    {type_id: "series", type_name: "剧集"},
    {type_id: "variety", type_name: "综艺"},
    {type_id: "anime", type_name: "动漫"}
];
const FILTERS = {"movie": [{"key": "sort", "name": "排序", "value": [{"n": "最新更新", "v": ""}, {"n": "豆瓣评分", "v": "rating"}, {"n": "近期热门", "v": "popular"}]}, {"key": "genre", "name": "分类", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "action"}, {"n": "喜剧", "v": "comedy"}, {"n": "爱情", "v": "romance"}, {"n": "科幻", "v": "scifi"}, {"n": "悬疑", "v": "thriller"}, {"n": "剧情", "v": "drama"}, {"n": "恐怖", "v": "horror"}, {"n": "惊悚", "v": "suspense"}, {"n": "冒险", "v": "adventure"}, {"n": "战争", "v": "war"}, {"n": "历史", "v": "history"}, {"n": "传记", "v": "biography"}, {"n": "犯罪", "v": "crime"}, {"n": "西部", "v": "western"}, {"n": "奇幻", "v": "fantasy"}, {"n": "音乐", "v": "music"}, {"n": "歌舞", "v": "musical"}, {"n": "家庭", "v": "family"}, {"n": "运动", "v": "sport"}, {"n": "古装", "v": "costume"}, {"n": "武侠", "v": "martial"}, {"n": "都市", "v": "urban"}, {"n": "灾难", "v": "disaster"}, {"n": "纪录片", "v": "documentary"}, {"n": "动画", "v": "animation"}, {"n": "短片", "v": "short"}, {"n": "真人秀", "v": "realityshow"}, {"n": "脱口秀", "v": "talkshow"}, {"n": "黑色幽默", "v": "darkcomedy"}, {"n": "末日", "v": "apocalypse"}, {"n": "谍战", "v": "espionage"}, {"n": "职场", "v": "workplace"}, {"n": "校园", "v": "campus"}, {"n": "推理", "v": "mystery"}, {"n": "情色", "v": "erotic"}, {"n": "其他", "v": "other"}]}, {"key": "region", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国", "v": "china"}, {"n": "美国", "v": "usa"}, {"n": "日本", "v": "japan"}, {"n": "韩国", "v": "korea"}, {"n": "英国", "v": "uk"}, {"n": "法国", "v": "france"}, {"n": "德国", "v": "germany"}, {"n": "印度", "v": "india"}, {"n": "意大利", "v": "italy"}, {"n": "西班牙", "v": "spain"}, {"n": "加拿大", "v": "canada"}, {"n": "澳大利亚", "v": "australia"}, {"n": "俄罗斯", "v": "russia"}, {"n": "泰国", "v": "thailand"}, {"n": "中国香港", "v": "hongkong"}, {"n": "中国台湾", "v": "taiwan"}, {"n": "中国澳门", "v": "macau"}, {"n": "巴西", "v": "brazil"}, {"n": "墨西哥", "v": "mexico"}, {"n": "土耳其", "v": "turkey"}, {"n": "瑞典", "v": "sweden"}, {"n": "丹麦", "v": "denmark"}, {"n": "挪威", "v": "norway"}, {"n": "荷兰", "v": "netherlands"}, {"n": "伊朗", "v": "iran"}, {"n": "波兰", "v": "poland"}, {"n": "新加坡", "v": "singapore"}, {"n": "马来西亚", "v": "malaysia"}, {"n": "越南", "v": "vietnam"}, {"n": "菲律宾", "v": "philippines"}, {"n": "印度尼西亚", "v": "indonesia"}, {"n": "阿根廷", "v": "argentina"}, {"n": "南非", "v": "southafrica"}, {"n": "其他", "v": "other"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2030", "v": "2030"}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}]}], "series": [{"key": "sort", "name": "排序", "value": [{"n": "最新更新", "v": ""}, {"n": "豆瓣评分", "v": "rating"}, {"n": "近期热门", "v": "popular"}]}, {"key": "genre", "name": "分类", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "action"}, {"n": "喜剧", "v": "comedy"}, {"n": "爱情", "v": "romance"}, {"n": "科幻", "v": "scifi"}, {"n": "悬疑", "v": "thriller"}, {"n": "剧情", "v": "drama"}, {"n": "恐怖", "v": "horror"}, {"n": "惊悚", "v": "suspense"}, {"n": "冒险", "v": "adventure"}, {"n": "战争", "v": "war"}, {"n": "历史", "v": "history"}, {"n": "传记", "v": "biography"}, {"n": "犯罪", "v": "crime"}, {"n": "西部", "v": "western"}, {"n": "奇幻", "v": "fantasy"}, {"n": "音乐", "v": "music"}, {"n": "歌舞", "v": "musical"}, {"n": "家庭", "v": "family"}, {"n": "运动", "v": "sport"}, {"n": "古装", "v": "costume"}, {"n": "武侠", "v": "martial"}, {"n": "都市", "v": "urban"}, {"n": "灾难", "v": "disaster"}, {"n": "纪录片", "v": "documentary"}, {"n": "动画", "v": "animation"}, {"n": "短片", "v": "short"}, {"n": "真人秀", "v": "realityshow"}, {"n": "脱口秀", "v": "talkshow"}, {"n": "黑色幽默", "v": "darkcomedy"}, {"n": "末日", "v": "apocalypse"}, {"n": "谍战", "v": "espionage"}, {"n": "职场", "v": "workplace"}, {"n": "校园", "v": "campus"}, {"n": "推理", "v": "mystery"}, {"n": "情色", "v": "erotic"}, {"n": "其他", "v": "other"}]}, {"key": "region", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国", "v": "china"}, {"n": "美国", "v": "usa"}, {"n": "日本", "v": "japan"}, {"n": "韩国", "v": "korea"}, {"n": "英国", "v": "uk"}, {"n": "法国", "v": "france"}, {"n": "德国", "v": "germany"}, {"n": "印度", "v": "india"}, {"n": "意大利", "v": "italy"}, {"n": "西班牙", "v": "spain"}, {"n": "加拿大", "v": "canada"}, {"n": "澳大利亚", "v": "australia"}, {"n": "俄罗斯", "v": "russia"}, {"n": "泰国", "v": "thailand"}, {"n": "中国香港", "v": "hongkong"}, {"n": "中国台湾", "v": "taiwan"}, {"n": "中国澳门", "v": "macau"}, {"n": "巴西", "v": "brazil"}, {"n": "墨西哥", "v": "mexico"}, {"n": "土耳其", "v": "turkey"}, {"n": "瑞典", "v": "sweden"}, {"n": "丹麦", "v": "denmark"}, {"n": "挪威", "v": "norway"}, {"n": "荷兰", "v": "netherlands"}, {"n": "伊朗", "v": "iran"}, {"n": "波兰", "v": "poland"}, {"n": "新加坡", "v": "singapore"}, {"n": "马来西亚", "v": "malaysia"}, {"n": "越南", "v": "vietnam"}, {"n": "菲律宾", "v": "philippines"}, {"n": "印度尼西亚", "v": "indonesia"}, {"n": "阿根廷", "v": "argentina"}, {"n": "南非", "v": "southafrica"}, {"n": "其他", "v": "other"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2030", "v": "2030"}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}]}], "variety": [{"key": "sort", "name": "排序", "value": [{"n": "最新更新", "v": ""}, {"n": "豆瓣评分", "v": "rating"}, {"n": "近期热门", "v": "popular"}]}, {"key": "genre", "name": "分类", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "action"}, {"n": "喜剧", "v": "comedy"}, {"n": "爱情", "v": "romance"}, {"n": "科幻", "v": "scifi"}, {"n": "悬疑", "v": "thriller"}, {"n": "剧情", "v": "drama"}, {"n": "恐怖", "v": "horror"}, {"n": "惊悚", "v": "suspense"}, {"n": "冒险", "v": "adventure"}, {"n": "战争", "v": "war"}, {"n": "历史", "v": "history"}, {"n": "传记", "v": "biography"}, {"n": "犯罪", "v": "crime"}, {"n": "西部", "v": "western"}, {"n": "奇幻", "v": "fantasy"}, {"n": "音乐", "v": "music"}, {"n": "歌舞", "v": "musical"}, {"n": "家庭", "v": "family"}, {"n": "运动", "v": "sport"}, {"n": "古装", "v": "costume"}, {"n": "武侠", "v": "martial"}, {"n": "都市", "v": "urban"}, {"n": "灾难", "v": "disaster"}, {"n": "纪录片", "v": "documentary"}, {"n": "动画", "v": "animation"}, {"n": "短片", "v": "short"}, {"n": "真人秀", "v": "realityshow"}, {"n": "脱口秀", "v": "talkshow"}, {"n": "黑色幽默", "v": "darkcomedy"}, {"n": "末日", "v": "apocalypse"}, {"n": "谍战", "v": "espionage"}, {"n": "职场", "v": "workplace"}, {"n": "校园", "v": "campus"}, {"n": "推理", "v": "mystery"}, {"n": "情色", "v": "erotic"}, {"n": "其他", "v": "other"}]}, {"key": "region", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国", "v": "china"}, {"n": "美国", "v": "usa"}, {"n": "日本", "v": "japan"}, {"n": "韩国", "v": "korea"}, {"n": "英国", "v": "uk"}, {"n": "法国", "v": "france"}, {"n": "德国", "v": "germany"}, {"n": "印度", "v": "india"}, {"n": "意大利", "v": "italy"}, {"n": "西班牙", "v": "spain"}, {"n": "加拿大", "v": "canada"}, {"n": "澳大利亚", "v": "australia"}, {"n": "俄罗斯", "v": "russia"}, {"n": "泰国", "v": "thailand"}, {"n": "中国香港", "v": "hongkong"}, {"n": "中国台湾", "v": "taiwan"}, {"n": "中国澳门", "v": "macau"}, {"n": "巴西", "v": "brazil"}, {"n": "墨西哥", "v": "mexico"}, {"n": "土耳其", "v": "turkey"}, {"n": "瑞典", "v": "sweden"}, {"n": "丹麦", "v": "denmark"}, {"n": "挪威", "v": "norway"}, {"n": "荷兰", "v": "netherlands"}, {"n": "伊朗", "v": "iran"}, {"n": "波兰", "v": "poland"}, {"n": "新加坡", "v": "singapore"}, {"n": "马来西亚", "v": "malaysia"}, {"n": "越南", "v": "vietnam"}, {"n": "菲律宾", "v": "philippines"}, {"n": "印度尼西亚", "v": "indonesia"}, {"n": "阿根廷", "v": "argentina"}, {"n": "南非", "v": "southafrica"}, {"n": "其他", "v": "other"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2030", "v": "2030"}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}]}], "anime": [{"key": "sort", "name": "排序", "value": [{"n": "最新更新", "v": ""}, {"n": "豆瓣评分", "v": "rating"}, {"n": "近期热门", "v": "popular"}]}, {"key": "genre", "name": "分类", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "action"}, {"n": "喜剧", "v": "comedy"}, {"n": "爱情", "v": "romance"}, {"n": "科幻", "v": "scifi"}, {"n": "悬疑", "v": "thriller"}, {"n": "剧情", "v": "drama"}, {"n": "恐怖", "v": "horror"}, {"n": "惊悚", "v": "suspense"}, {"n": "冒险", "v": "adventure"}, {"n": "战争", "v": "war"}, {"n": "历史", "v": "history"}, {"n": "传记", "v": "biography"}, {"n": "犯罪", "v": "crime"}, {"n": "西部", "v": "western"}, {"n": "奇幻", "v": "fantasy"}, {"n": "音乐", "v": "music"}, {"n": "歌舞", "v": "musical"}, {"n": "家庭", "v": "family"}, {"n": "运动", "v": "sport"}, {"n": "古装", "v": "costume"}, {"n": "武侠", "v": "martial"}, {"n": "都市", "v": "urban"}, {"n": "灾难", "v": "disaster"}, {"n": "纪录片", "v": "documentary"}, {"n": "动画", "v": "animation"}, {"n": "短片", "v": "short"}, {"n": "真人秀", "v": "realityshow"}, {"n": "脱口秀", "v": "talkshow"}, {"n": "黑色幽默", "v": "darkcomedy"}, {"n": "末日", "v": "apocalypse"}, {"n": "谍战", "v": "espionage"}, {"n": "职场", "v": "workplace"}, {"n": "校园", "v": "campus"}, {"n": "推理", "v": "mystery"}, {"n": "情色", "v": "erotic"}, {"n": "其他", "v": "other"}]}, {"key": "region", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国", "v": "china"}, {"n": "美国", "v": "usa"}, {"n": "日本", "v": "japan"}, {"n": "韩国", "v": "korea"}, {"n": "英国", "v": "uk"}, {"n": "法国", "v": "france"}, {"n": "德国", "v": "germany"}, {"n": "印度", "v": "india"}, {"n": "意大利", "v": "italy"}, {"n": "西班牙", "v": "spain"}, {"n": "加拿大", "v": "canada"}, {"n": "澳大利亚", "v": "australia"}, {"n": "俄罗斯", "v": "russia"}, {"n": "泰国", "v": "thailand"}, {"n": "中国香港", "v": "hongkong"}, {"n": "中国台湾", "v": "taiwan"}, {"n": "中国澳门", "v": "macau"}, {"n": "巴西", "v": "brazil"}, {"n": "墨西哥", "v": "mexico"}, {"n": "土耳其", "v": "turkey"}, {"n": "瑞典", "v": "sweden"}, {"n": "丹麦", "v": "denmark"}, {"n": "挪威", "v": "norway"}, {"n": "荷兰", "v": "netherlands"}, {"n": "伊朗", "v": "iran"}, {"n": "波兰", "v": "poland"}, {"n": "新加坡", "v": "singapore"}, {"n": "马来西亚", "v": "malaysia"}, {"n": "越南", "v": "vietnam"}, {"n": "菲律宾", "v": "philippines"}, {"n": "印度尼西亚", "v": "indonesia"}, {"n": "阿根廷", "v": "argentina"}, {"n": "南非", "v": "southafrica"}, {"n": "其他", "v": "other"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2030", "v": "2030"}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}]}]};

function decode(s) {
    return String(s || "").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
        .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(+n); })
        .replace(/&amp;/g, "&").trim();
}
function stripTags(s) { return decode(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(); }
function errText(e) { return String((e && e.message) || e || "未知错误").slice(0, 300); }
function diagItem(stage, e) {
    return {vod_id: "ddys-diag",
        vod_name: "⚠ 低端影视" + stage + "失败 " + errText(e).slice(0, 60) + "（截图发我）",
        vod_pic: "", vod_remarks: stage + ": " + errText(e) + (lastAttempts ? " | " + lastAttempts : "")};
}
function diagPage(pg, stage, e) {
    return {page: pg, pagecount: 1, limit: 24, total: 1, list: [diagItem(stage, e)]};
}
function emptyPage(pg) { return {page: pg, pagecount: 1, limit: 24, total: 0, list: []}; }
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") { try { return JSON.parse(extend); } catch (e) { return {}; } }
    return extend;
}
function pageResult(list, pg) {
    const full = list.length >= 24;
    return {page: pg, pagecount: full ? 999 : pg, limit: 24, total: full ? 999 * 24 : (pg - 1) * 24 + list.length, list: list};
}
function rankedHosts() {
    const now = Date.now();
    let hosts = HOSTS.slice();
    // 胜出 host 记住直走第一; 首次 ddys.io 第一(用户网页秒开)
    if (hostMs[goodHost] != null && !(badUntil[goodHost] > now))
        hosts = [goodHost].concat(hosts.filter(function (h) { return h !== goodHost; }));
    // v7: 冷却只影响排序不排除, 全部host都参与竞速(此前镜像冷却时只剩ddys一条)
    hosts.sort(function (a, b) {
        const ba = badUntil[a] > now ? 1 : 0, bb = badUntil[b] > now ? 1 : 0;
        if (ba !== bb) return ba - bb;
        return hosts.indexOf(a) - hosts.indexOf(b);
    });
    return hosts;
}
function noteHost(host, ms, ok) {
    if (ok) {
        hostMs[host] = hostMs[host] != null ? Math.round(hostMs[host] * 0.5 + ms * 0.5) : ms;
        delete badUntil[host];
    } else {
        hostMs[host] = Math.max(hostMs[host] || 0, 4000);
        badUntil[host] = Date.now() + 30000;
    }
}
// 异步请求: 旧壳用全局 http()(OkHttp 线程池并行, 不堵 QuickJS executor),
// 新壳用 dual httpFull(net.req 异步)。无异步通道返回 null, 调用方串行兜底。
function asyncHttp(url, options) {
    // v7: 旧壳全局 http() 可能是同步返回(字符串/对象)或同步抛错(403), 不是 Promise。
    // 此前非 Promise 一律当"无异步"丢弃, 且失败在竞速初始化中途触发导致镜像永不发。
    // 现在同步结果直接包装成已结算 Promise, 同步异常包装成 reject, 竞速照常走完所有 host。
    try {
        if (isLegacy()) {
            const g = globalThis.http;
            if (typeof g !== "function") return null;
            const norm = function (res) {
                if (typeof res === "string") return {code: 200, headers: {}, content: res};
                return {code: res && res.code != null ? Number(res.code) : 200,
                    headers: (res && (res.headers || res.header)) || {},
                    content: res && res.content != null ? String(res.content)
                        : (res && res.body != null ? String(res.body) : "")};
            };
            let p;
            try { p = g(url, options); } catch (e) { return Promise.reject(e); }
            if (!p || typeof p.then !== "function") return Promise.resolve(norm(p));
            return p.then(norm);
        }
        return httpFull(url, options);
    } catch (e) { return Promise.reject(e); }
}
function validPage(r, path) {
    if (!r) return "无响应";
    if (r.code >= 400) return "HTTP " + r.code;
    if (!r.content || r.content.length < 500) return "空响应 len=" + (r.content || "").length;
    if (r.content.indexOf("movie-card") < 0 && r.content.indexOf("switchSource") < 0 &&
        path.indexOf("/search") !== 0) return "无内容标记";
    return "";
}
// v7 全并行竞速: ddys+全部镜像一开始同时发, 首个有效响应胜出, 硬截止强制结算。
// 不再对冲延迟(抓包证镜像根本没发出去), 不再 launchNext 串行接力。
function raceHosts(hosts, path, timeoutMs, attempts) {
    return new Promise(function (resolve, reject) {
        let settled = false, failed = 0, lastErr = null;
        let hardTimer = null;
        function finish(fn, v) {
            if (settled) return; settled = true;
            if (hardTimer) { try { clearTimeout(hardTimer); } catch (e) {} }
            fn(v);
        }
        if (typeof setTimeout === "function") {
            hardTimer = setTimeout(function () {
                attempts.push("硬截止" + timeoutMs + "ms");
                finish(reject, lastErr || new Error("超时" + timeoutMs + "ms"));
            }, timeoutMs);
        }
        if (!hosts.length) { finish(reject, new Error("无可用host")); return; }
        hosts.forEach(function (host) {
            const t0 = Date.now();
            const attempt = function (profile, aeGzip) {
                const hdrs = docHeaders(host, profile);
                if (aeGzip) hdrs["Accept-Encoding"] = "gzip, deflate";
                const q = asyncHttp(host + path, {headers: hdrs, timeout: timeoutMs});
                if (!q) return null;
                return q.then(function (r) {
                    saveCookie(host, r);
                    if (r && r.code === 403 && profile === 0 && host === HOSTS[0]) {
                        attempts.push(host.replace("https://", "") + " 403p0/" + (Date.now() - t0) + "ms换画像");
                        return attempt(1, true) || r;
                    }
                    // 全AE下壳若不解br/zstd会拿到乱码(200但无标记): 同host换gzip重试一次
                    if (r && r.code < 400 && !aeGzip && profile === 0 && validPage(r, path)) {
                        attempts.push(host.replace("https://", "") + " 乱码/" + (Date.now() - t0) + "ms换gzip");
                        return attempt(0, true) || r;
                    }
                    return r;
                });
            };
            let p = null;
            try { p = attempt(0, false); } catch (e) { p = Promise.reject(e); }
            if (!p) {
                attempts.push(host.replace("https://", "") + " 无异步");
                failed++; lastErr = new Error("无异步http");
                if (failed >= hosts.length) finish(reject, lastErr);
                return;
            }
            p.then(function (r) {
                const ms = Date.now() - t0;
                const bad = validPage(r, path);
                attempts.push(host.replace("https://", "") + " " + (bad || r.code) + "/" + ms + "ms");
                if (bad) {
                    noteHost(host, ms, false); failed++;
                    lastErr = new Error(bad + " " + host);
                    if (failed >= hosts.length) finish(reject, lastErr);
                    return;
                }
                noteHost(host, ms, true);
                finish(resolve, {html: r.content, host: host, t: Date.now(), ms: ms});
            }, function (e) {
                const ms = Date.now() - t0;
                attempts.push(host.replace("https://", "") + " ERR/" + ms + "ms");
                noteHost(host, ms, false); failed++;
                lastErr = e;
                if (failed >= hosts.length) finish(reject, lastErr);
            });
        });
    });
}
async function fetchPage(path, budgetMs, useCache) {
    if (useCache) {
        const c = pageCache[path];
        if (c && Date.now() - c.t < 120000) { lastAttempts = "cache " + c.host; return c; }
    }
    const deadline = Date.now() + (budgetMs || 6000);
    const hosts = rankedHosts();
    const attempts = [];
    let lastErr = null, asyncOk = true;
    // v7: ddys+镜像全并行竞速首个有效胜出; 总硬截止 budgetMs, 壳不认 timeout 也绝不挂。
    try {
        const out = await raceHosts(hosts, path, Math.max(800, deadline - Date.now()), attempts);
        goodHost = out.host;
        lastAttempts = attempts.join(" > ") + " 胜出" + out.host.replace("https://", "") + "/" + out.ms + "ms";
        if (useCache) pageCache[path] = out;
        return out;
    } catch (e) {
        lastErr = e;
        if (/无异步http/.test(errText(e))) asyncOk = false;
    }
    if (!asyncOk) { // 串行兜底(无异步 http 的壳): 单镜像短超时 1.8s
        for (let i = 0; i < hosts.length; i++) {
            const remain = deadline - Date.now();
            if (remain < 600) break;
            const t0 = Date.now();
            try {
                const r = await httpFull(hosts[i] + path,
                    {headers: docHeaders(hosts[i], 0), timeout: Math.max(600, Math.min(remain, 1800))});
                saveCookie(hosts[i], r);
                const ms = Date.now() - t0;
                const bad = validPage(r, path);
                attempts.push(hosts[i].replace("https://", "") + " " + (bad || r.code) + "/" + ms + "ms");
                if (bad) throw new Error(bad + " " + hosts[i]);
                noteHost(hosts[i], ms, true);
                goodHost = hosts[i];
                lastAttempts = attempts.join(" > ");
                const out = {html: r.content, host: hosts[i], t: Date.now(), ms: ms};
                if (useCache) pageCache[path] = out;
                return out;
            } catch (e) {
                if (attempts.length <= i) attempts.push(hosts[i].replace("https://", "") + " ERR/" + (Date.now() - t0) + "ms");
                noteHost(hosts[i], Date.now() - t0, false);
                lastErr = e;
            }
        }
    }
    lastAttempts = attempts.join(" > ");
    throw lastErr || new Error("请求失败");
}
function parseCards(html) {
    const list = [], seen = {};
    const re = /<a\s+href="\/(movie|series|variety|anime)\/([a-z0-9][a-z0-9\-]*)"[^>]*class="block relative overflow-hidden/g;
    let m;
    while ((m = re.exec(html))) {
        const id = m[1] + "/" + m[2];
        if (seen[id]) continue;
        const seg = html.slice(m.index, m.index + 2600);
        const img = /<img\s+src="([^"]+)"\s+alt="([^"]*)"/.exec(seg);
        const title = /<h3[^>]*>\s*<a[^>]*>\s*([^<]+)/.exec(seg);
        const name = decode(title ? title[1] : (img ? img[2] : ""));
        if (!name) continue;
        seen[id] = 1;
        const meta = /text-xs text-gray-500[^>]*>\s*([^<]+)/.exec(seg);
        const online = /在线：(\d+)/.exec(seg);
        const score = /poster-badge badge-top-right">\s*([\d.]+)/.exec(seg);
        let remarks = meta ? decode(meta[1]) : "";
        if (score) remarks += (remarks ? " · " : "") + "★" + score[1];
        if (online) remarks += (remarks ? " · " : "") + "在线" + online[1];
        list.push({vod_id: id, vod_name: name, vod_pic: img ? picDirect(img[1]) : "", vod_remarks: remarks});
    }
    return list;
}
function parseDetail(html, vid) {
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
    let name = h1 ? stripTags(h1[1].split("<span")[0]) : vid;
    const cover = /<img[^>]+src="(https:\/\/img\.[^"]+)"[^>]*alt="[^"]*"/.exec(html);
    // 只切 h1 后 12KB 解析元信息, 不全页 stripTags(详情页约 170KB, QuickJS 上卡)
    const h1Idx = h1 ? h1.index : 0;
    const text = stripTags(html.slice(h1Idx, h1Idx + 12000));
    const meta = /(\d{4})\s*·\s*([^·]{1,20}?)\s*·\s*([^\s]{1,30}?)(?:\s|豆瓣)/.exec(text);
    const director = /导演：\s*([^\s]+(?:\s*\/\s*[^\s]+)*?)\s+主演：/.exec(text);
    const actor = /主演：\s*(.+?)\s+(?:分享|剧情介绍)/.exec(text);
    const intro = /剧情介绍<\/h2>[\s\S]*?<div class="prose[^"]*">([\s\S]*?)<\/div>/.exec(html);
    // 播放源: switchSource(id, "ep$url#...", "m3u8") 按钮, 按 url 去重
    const lines = [], seenUrl = {};
    const swIdx = html.indexOf("switchSource(");
    const swHtml = swIdx >= 0 ? html.slice(swIdx, swIdx + 80000) : html;
    const re = /switchSource\(\d+,\s*(?:&quot;|")((?:\\.|[^"\\])*)(?:&quot;|"),\s*(?:&quot;|")([^"&]*)(?:&quot;|")\)'[^>]*>\s*([^<]+)/g;
    let m;
    while ((m = re.exec(swHtml))) {
        let raw = "";
        try { raw = JSON.parse('"' + m[1] + '"'); } catch (e) { continue; }
        if (!raw || seenUrl[raw]) continue;
        seenUrl[raw] = 1;
        const label = decode(m[3]) || ("播放源" + (lines.length + 1));
        const eps = [], rawEps = [];
        raw.split("#").forEach(function (part) {
            const i = part.indexOf("$");
            if (i > 0) {
                eps.push(part.slice(0, i).trim() + "$" + encodeURIComponent(part.slice(i + 1).trim()));
                rawEps.push({name: part.slice(0, i).trim(), url: part.slice(i + 1).trim()});
            } else if (/^https?:\/\//.test(part.trim())) {
                eps.push("播放$" + encodeURIComponent(part.trim()));
                rawEps.push({name: "播放", url: part.trim()});
            }
        });
        if (eps.length) lines.push({name: label, url: eps.join("#"), rawEps: rawEps});
    }
    if (!lines.length) throw new Error("详情无在线播放源(可能只有网盘)");
    registerLines(lines); // 登记同集备用线路 + 后台并行探活各线首集(不阻塞详情)
    return {
        vod_id: vid, vod_name: name, vod_pic: cover ? picDirect(cover[1]) : "",
        vod_year: meta ? meta[1] : "", vod_area: meta ? meta[2].trim() : "",
        vod_class: meta ? meta[3].trim() : "",
        vod_director: director ? director[1].trim() : "",
        vod_actor: actor ? actor[1].trim().slice(0, 300) : "",
        vod_content: intro ? stripTags(intro[1]).slice(0, 2000) : "",
        vod_remarks: lines.length + "条线路" + (lastAttempts ? " · " + lastAttempts.slice(0, 80) : ""),
        vod_play_from: lines.map(function (l) { return l.name; }).join("$$$"),
        vod_play_url: lines.map(function (l) { return l.url; }).join("$$$")
    };
}

// 播放线路探活: 只用异步 http 并行竞速, 绝不用同步 req 堵播放页。
function probeUrl(url, timeoutMs) {
    const cached = probeCache[url];
    if (cached && Date.now() - cached.t < 300000) return Promise.resolve(cached);
    const p = asyncHttp(url, {headers: {"User-Agent": UA, "Referer": goodHost + "/", "Accept": "*/*", "sec-ch-ua": "\"Not/A)Brand\";v=\"8\", \"Chromium\";v=\"159\"", "sec-ch-ua-mobile": "?1", "sec-ch-ua-platform": "\"Android\"", "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Dest": "video"}, timeout: timeoutMs || 3000});
    if (!p) return Promise.resolve(null); // 无异步通道: 不探活, 直接播
    const t0 = Date.now();
    const capped = (typeof setTimeout === "function") ? Promise.race([p,
        new Promise(function (res) { setTimeout(function () { res({code: 0, content: ""}); }, timeoutMs || 3000); })]) : p;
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
        // 后台并行探活每条线首集(判 CDN 死活/速度), 点播时直接用结果
        lines.slice(0, 4).forEach(function (l) {
            const first = l.rawEps && l.rawEps[0];
            if (first && /\.m3u8(\?|$)/i.test(first.url)) probeUrl(first.url, 3000);
        });
    } catch (e) {}
}
function encodePlayUrl(u) {
    // 中文等非 ASCII 路径百分号编码, 防播放器卡死/请求失败
    return String(u).replace(/[^\x00-\x7F]/g, function (c) { return encodeURIComponent(c); });
}
// 封面直链(实测 img.dduanys.beauty 最快 .64s, 代理预取反而抢带宽更慢, 不走代理);
// 统一改写到最快封面域名, Glide 并行加载+磁盘缓存
function picDirect(u) {
    return u ? u.replace(/^https:\/\/img\.[^/]+/, "https://img.ddys.io") : "";
}
const logic = {
    async homeContent() { return {class: CLASSES, filters: FILTERS}; },
    async homeVideoContent() {
        // 零请求秒回: 本源排第一, 进 app 就调 homeVod, 任何网络等待都会卡首页几分钟。
        // 只回缓存(有才给), 没缓存回空, 用户点分类再拉。
        const c = pageCache["/movie"];
        if (c && Date.now() - c.t < 120000) return {list: parseCards(c.html)};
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
            const r = await fetchPage(path, 6000, true);
            const list = parseCards(r.html);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            return pageResult(list, page);
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const vid = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (vid === "ddys-diag") throw new Error("诊断条目: 上一页请求失败, 见备注");
            if (!/^(movie|series|variety|anime)\/[a-z0-9][a-z0-9\-]*$/.test(vid)) throw new Error("详情id非法: " + vid);
            const r = await fetchPage("/" + vid, 6000, true);
            return {list: [parseDetail(r.html, vid)]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks + (lastAttempts ? " | 尝试: " + lastAttempts : "");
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
            const r = await fetchPage("/search?q=" + encodeURIComponent(keyword), isQuick ? 3000 : 4000, true);
            const list = parseCards(r.html);
            return {page: 1, pagecount: 1, limit: 24, total: list.length, list: list};
        } catch (e) { return isQuick ? emptyPage(page) : diagPage(page, "搜索", e); }
    },
    async playerContent(flag, id) {
        try {
            const url = decodeURIComponent(String(id || ""));
            if (!/^https?:\/\/[^\s#]+\.(m3u8|mp4)(\?[^\s#]*)?$/i.test(url))
                throw new Error("播放地址非法: " + url.slice(0, 120));
            const header = {"User-Agent": UA, "Referer": goodHost + "/", "sec-ch-ua": "\"Not/A)Brand\";v=\"8\", \"Chromium\";v=\"159\"", "sec-ch-ua-mobile": "?1", "sec-ch-ua-platform": "\"Android\""};
            const play = function (u) { return {parse: 0, jx: 0, url: encodePlayUrl(u), header: header}; };
            if (!/\.m3u8(\?|$)/i.test(url)) return play(url);
            const cands = [url].concat(lineAlt[url] || []);
            // 已探活: 直接返回最快活线(选中线已失效自动切同集备用), 零等待
            const knownOk = cands.filter(function (u) {
                const c = probeCache[u]; return c && c.ok && Date.now() - c.t < 300000;
            }).sort(function (a, b) { return probeCache[a].ms - probeCache[b].ms; });
            if (knownOk.length) return play(knownOk[0]);
            const chosenDead = probeCache[url] && probeCache[url].dead;
            const unknown = cands.filter(function (u) { return !probeCache[u]; });
            if (!unknown.length) {
                if (chosenDead) throw new Error("各播放源均已失效");
                return play(url);
            }
            // 未探活: 并行竞速探活, 首个活线胜出, 封顶约 1.5s 不卡播放页;
            // 全部明确失效才报错, 探活不确定(超时/无异步)直接播选中线
            const results = await new Promise(function (resolve) {
                let done = false, settled = 0; const acc = [];
                unknown.forEach(function (u) {
                    probeUrl(u, 1500).then(function (r) {
                        if (done) return;
                        if (r && r.ok) { done = true; resolve([r]); return; }
                        acc.push(r); settled++;
                        if (settled >= unknown.length) { done = true; resolve(acc); }
                    });
                });
            });
            const alive = results.filter(function (r) { return r && r.ok; })
                .sort(function (a, b) { return a.ms - b.ms; });
            if (alive.length) return play(alive[0].url);
            const allDead = cands.every(function (u) {
                const c = probeCache[u]; return c && c.dead;
            });
            if (allDead) throw new Error("各播放源均已失效(403/404)");
            return play(url);
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "低端影视播放失败: " + errText(e) + "，请切备用播放源/换源"};
        }
    },
    proxy() {
        return [200, "image/png",
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            {"Cache-Control": "no-store"}, 1];
    }
};
export default dual(logic);
