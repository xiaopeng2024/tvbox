// 人人视频 mh.yichengwlkj.com TVBox JS 源
// 分类照网站排版: 频道 精选/电影/美剧/韩剧/动漫/日剧/英剧(板块全量) + 分类(/sort 筛选全量) + 排行榜(9榜62分组)
// API api.yichengwlkj.com 签名 HMAC-SHA256(x-ca-sign)+响应 AES-ECB 解密, 密钥取自站点前端 JS 公开下发
// 播放 /m-station/drama/play/with-progress quality=SD 游客标清, url AES-CBC 解密(newSign[4:20]为key), 需 Referer
import {dual, httpFull} from "../lib/dual.js";
const API="https://api.yichengwlkj.com";
const UA="Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const DEV="12345678-1234-4234-8234-123456789abc";
let lastAttempts="",lastPlayErr="";
const TREE={"classes": [{"type_id": "CHANNEL_INDEX", "type_name": "精选"}, {"type_id": "CHANNEL_MOVIE", "type_name": "电影"}, {"type_id": "CHANNEL_USK", "type_name": "美剧"}, {"type_id": "CHANNEL_KR", "type_name": "韩剧"}, {"type_id": "CHANNEL_CHN", "type_name": "动漫"}, {"type_id": "CHANNEL_JP", "type_name": "日剧"}, {"type_id": "CHANNEL_UK", "type_name": "英剧"}, {"type_id": "sort", "type_name": "分类"}, {"type_id": "rank", "type_name": "排行榜"}], "filters": {"CHANNEL_INDEX": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "为你推荐", "v": "为你推荐"}, {"n": "排行榜", "v": "排行榜"}, {"n": "近期开播新剧⭐️", "v": "近期开播新剧⭐️"}, {"n": "上新精品短剧", "v": "上新精品短剧"}, {"n": "即将上线", "v": "即将上线"}, {"n": "2026光影年鉴｜年度佳片", "v": "2026光影年鉴｜年度佳片"}, {"n": "娱乐圈浮沉录", "v": "娱乐圈浮沉录"}, {"n": "首页经典榜", "v": "首页经典榜"}, {"n": "甜爱剧场", "v": "甜爱剧场"}, {"n": "精彩推荐", "v": "精彩推荐"}]}], "CHANNEL_MOVIE": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "电影排行榜", "v": "电影排行榜"}, {"n": "近期上线电影⭐️", "v": "近期上线电影⭐️"}, {"n": "电影经典榜", "v": "电影经典榜"}, {"n": "欧美院线", "v": "欧美院线"}, {"n": "日韩院线", "v": "日韩院线"}, {"n": "猜你喜欢", "v": "猜你喜欢"}]}], "CHANNEL_USK": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "美剧排行榜", "v": "美剧排行榜"}, {"n": "近期开播美剧⭐️", "v": "近期开播美剧⭐️"}, {"n": "美剧经典榜", "v": "美剧经典榜"}, {"n": "经典情景喜剧", "v": "经典情景喜剧"}, {"n": "猜你喜欢", "v": "猜你喜欢"}]}], "CHANNEL_KR": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "韩剧排行榜", "v": "韩剧排行榜"}, {"n": "第二个信号", "v": "第二个信号"}, {"n": "近期开播韩剧⭐️", "v": "近期开播韩剧⭐️"}, {"n": "好搭档2", "v": "好搭档2"}, {"n": "韩剧经典榜", "v": "韩剧经典榜"}, {"n": "综艺节目🔥", "v": "综艺节目🔥"}, {"n": "猜你喜欢", "v": "猜你喜欢"}]}], "CHANNEL_CHN": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "热播动漫🔥", "v": "热播动漫🔥"}, {"n": "二次元异世界大冒险", "v": "二次元异世界大冒险"}, {"n": "回忆杀！神级经典动画", "v": "回忆杀！神级经典动画"}, {"n": "找回童心！动画专场", "v": "找回童心！动画专场"}, {"n": "猜你喜欢-动漫", "v": "猜你喜欢-动漫"}]}], "CHANNEL_JP": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "日剧排行榜", "v": "日剧排行榜"}, {"n": "近期开播日剧⭐️", "v": "近期开播日剧⭐️"}, {"n": "日剧经典榜", "v": "日剧经典榜"}, {"n": "热播动漫🔥", "v": "热播动漫🔥"}, {"n": "猜你喜欢", "v": "猜你喜欢"}]}], "CHANNEL_UK": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "英剧排行榜", "v": "英剧排行榜"}, {"n": "近期开播英剧⭐️", "v": "近期开播英剧⭐️"}, {"n": "BBC 高分纪录片", "v": "BBC 高分纪录片"}, {"n": "Discovery 高分纪录片", "v": "Discovery 高分纪录片"}, {"n": "英剧经典榜", "v": "英剧经典榜"}, {"n": "英式探案推理剧", "v": "英式探案推理剧"}, {"n": "猜你喜欢", "v": "猜你喜欢"}]}], "sort": [{"key": "dramaType", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "电视剧", "v": "TV"}, {"n": "电影", "v": "MOVIE"}, {"n": "短剧", "v": "PLAYLET"}, {"n": "动漫", "v": "COMIC"}, {"n": "综艺", "v": "VARIETY"}, {"n": "纪录片", "v": "DOCUMENTARY"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最热", "v": "hot"}, {"n": "最新", "v": "new"}, {"n": "好评", "v": "score"}, {"n": "讨论最多", "v": "discuss"}, {"n": "即将上线", "v": "season_new"}]}, {"key": "area", "name": "地区", "value": [{"n": "地区", "v": ""}, {"n": "美国", "v": "美国"}, {"n": "英国", "v": "英国"}, {"n": "韩国", "v": "韩国"}, {"n": "日本", "v": "日本"}, {"n": "泰国", "v": "泰国"}, {"n": "内地", "v": "中国大陆"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "其他", "v": "其他"}]}, {"key": "plotType", "name": "类型", "value": [{"n": "类型", "v": ""}, {"n": "剧情", "v": "剧情"}, {"n": "喜剧", "v": "喜剧"}, {"n": "动作", "v": "动作"}, {"n": "冒险", "v": "冒险"}, {"n": "爱情", "v": "爱情"}, {"n": "动画", "v": "动画"}, {"n": "歌舞", "v": "歌舞"}, {"n": "医疗", "v": "医疗"}, {"n": "科幻", "v": "科幻"}, {"n": "奇幻", "v": "奇幻"}, {"n": "悬疑", "v": "悬疑"}, {"n": "惊悚", "v": "惊悚"}, {"n": "犯罪", "v": "犯罪"}, {"n": "传记", "v": "传记"}, {"n": "历史", "v": "历史"}, {"n": "战争", "v": "战争"}, {"n": "灾难", "v": "灾难"}, {"n": "美食", "v": "美食"}, {"n": "真人秀", "v": "真人秀"}, {"n": "脱口秀", "v": "脱口秀"}]}, {"key": "year", "name": "年份", "value": [{"n": "年份", "v": ""}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2011—2020", "v": "2011-2020"}, {"n": "2000—2010", "v": "2000-2010"}, {"n": "90年代", "v": "90年代"}, {"n": "80年代", "v": "80年代"}]}, {"key": "contentLabel", "name": "标签", "value": [{"n": "完结", "v": "serializedStatus1"}, {"n": "外冷内热", "v": "14723"}, {"n": "剧情", "v": "2679"}, {"n": "奇幻", "v": "2878"}, {"n": "豪门恩怨", "v": "2670"}, {"n": "漫改", "v": "2498"}, {"n": "治愈", "v": "2133"}, {"n": "喜剧", "v": "2936"}, {"n": "完美主义", "v": "15077"}, {"n": "权谋", "v": "2615"}, {"n": "娱乐圈", "v": "2581"}]}, {"key": "audience", "name": "短剧偏好", "value": [{"n": "偏好", "v": ""}, {"n": "男频", "v": "男频"}, {"n": "女频", "v": "女频"}]}, {"key": "splot", "name": "短剧类型", "value": [{"n": "类型", "v": ""}, {"n": "真人短剧", "v": "真人短剧"}, {"n": "漫剧", "v": "漫剧"}, {"n": "AI短剧", "v": "AI短剧"}]}, {"key": "eraBackground", "name": "短剧背景", "value": [{"n": "背景", "v": ""}, {"n": "现代", "v": "现代"}, {"n": "都市", "v": "都市"}, {"n": "古代", "v": "古代"}, {"n": "乡村", "v": "乡村"}, {"n": "年代", "v": "年代"}, {"n": "架空", "v": "架空"}, {"n": "职场", "v": "职场"}, {"n": "民国", "v": "民国"}, {"n": "校园", "v": "校园"}, {"n": "宫廷", "v": "宫廷"}, {"n": "荒岛", "v": "荒岛"}]}, {"key": "theme", "name": "短剧主题", "value": [{"n": "主题", "v": ""}, {"n": "现言", "v": "现言"}, {"n": "女性成长", "v": "女性成长"}, {"n": "脑洞", "v": "脑洞"}, {"n": "奇幻", "v": "奇幻"}, {"n": "玄幻", "v": "玄幻"}, {"n": "古言", "v": "古言"}, {"n": "战神", "v": "战神"}, {"n": "宫斗", "v": "宫斗"}, {"n": "仙侠", "v": "仙侠"}, {"n": "权谋", "v": "权谋"}, {"n": "种田", "v": "种田"}, {"n": "年代爱情", "v": "年代爱情"}, {"n": "悬疑", "v": "悬疑"}, {"n": "喜剧", "v": "喜剧"}, {"n": "志怪", "v": "志怪"}, {"n": "民国爱情", "v": "民国爱情"}, {"n": "青春", "v": "青春"}, {"n": "灵异", "v": "灵异"}, {"n": "家国情怀", "v": "家国情怀"}, {"n": "法律", "v": "法律"}, {"n": "刑侦", "v": "刑侦"}, {"n": "抗战", "v": "抗战"}, {"n": "武侠", "v": "武侠"}, {"n": "民国传奇", "v": "民国传奇"}, {"n": "求生", "v": "求生"}, {"n": "动作", "v": "动作"}, {"n": "科幻", "v": "科幻"}, {"n": "恐怖", "v": "恐怖"}, {"n": "商战", "v": "商战"}]}, {"key": "settingTags", "name": "短剧设定", "value": [{"n": "设定", "v": ""}, {"n": "现言甜宠", "v": "现言甜宠"}, {"n": "豪门恩怨", "v": "豪门恩怨"}, {"n": "强强联合", "v": "强强联合"}, {"n": "虐恋", "v": "虐恋"}, {"n": "双向救赎", "v": "双向救赎"}, {"n": "追妻火葬场", "v": "追妻火葬场"}, {"n": "大男主", "v": "大男主"}, {"n": "复仇", "v": "复仇"}, {"n": "校园暗恋", "v": "校园暗恋"}, {"n": "刑侦犯罪", "v": "刑侦犯罪"}]}], "rank": [{"key": "board", "name": "榜单", "value": [{"n": "热播榜", "v": "热播榜"}, {"n": "热搜榜", "v": "热搜榜"}, {"n": "飙升榜", "v": "飙升榜"}, {"n": "期待榜", "v": "期待榜"}, {"n": "经典榜", "v": "经典榜"}, {"n": "短剧榜", "v": "短剧榜"}, {"n": "季度榜", "v": "季度榜"}, {"n": "高分榜", "v": "高分榜"}, {"n": "冷门佳作榜", "v": "冷门佳作榜"}]}, {"key": "sub", "name": "分组", "value": [{"n": "全部", "v": ""}, {"n": "热播榜·全部", "v": "9"}, {"n": "热播榜·美剧", "v": "16"}, {"n": "热播榜·英剧", "v": "15"}, {"n": "热播榜·韩剧", "v": "12"}, {"n": "热播榜·日剧", "v": "11"}, {"n": "热播榜·电影", "v": "13"}, {"n": "热播榜·泰剧", "v": "14"}, {"n": "热搜榜·全部", "v": "156"}, {"n": "热搜榜·电影", "v": "169"}, {"n": "热搜榜·美剧", "v": "157"}, {"n": "热搜榜·韩剧", "v": "158"}, {"n": "热搜榜·日剧", "v": "159"}, {"n": "热搜榜·泰剧", "v": "160"}, {"n": "热搜榜·英剧", "v": "161"}, {"n": "飙升榜·全部", "v": "213"}, {"n": "飙升榜·电影", "v": "214"}, {"n": "飙升榜·美剧", "v": "215"}, {"n": "飙升榜·韩剧", "v": "216"}, {"n": "飙升榜·泰剧", "v": "217"}, {"n": "飙升榜·日剧", "v": "218"}, {"n": "飙升榜·英剧", "v": "219"}, {"n": "期待榜·全部", "v": "254"}, {"n": "期待榜·电影", "v": "255"}, {"n": "期待榜·美剧", "v": "258"}, {"n": "期待榜·韩剧", "v": "257"}, {"n": "期待榜·日剧", "v": "256"}, {"n": "经典榜·全部", "v": "278"}, {"n": "经典榜·美剧", "v": "279"}, {"n": "经典榜·电影", "v": "280"}, {"n": "经典榜·韩剧", "v": "281"}, {"n": "经典榜·日剧", "v": "282"}, {"n": "经典榜·泰剧", "v": "283"}, {"n": "经典榜·英剧", "v": "284"}, {"n": "短剧榜·总榜", "v": "313"}, {"n": "短剧榜·真人", "v": "314"}, {"n": "短剧榜·AI短剧", "v": "315"}, {"n": "短剧榜·漫剧", "v": "316"}, {"n": "季度榜·26年Q2", "v": "310"}, {"n": "季度榜·26年Q1", "v": "309"}, {"n": "季度榜·25年Q4", "v": "298"}, {"n": "季度榜·25年Q3", "v": "293"}, {"n": "季度榜·25年Q2", "v": "277"}, {"n": "季度榜·25年Q1", "v": "266"}, {"n": "季度榜·24年Q4", "v": "253"}, {"n": "季度榜·24年Q3", "v": "234"}, {"n": "季度榜·24年Q2", "v": "203"}, {"n": "季度榜·24年Q1", "v": "204"}, {"n": "季度榜·23年Q4", "v": "205"}, {"n": "季度榜·23年Q3", "v": "206"}, {"n": "高分榜·全部", "v": "1"}, {"n": "高分榜·美剧", "v": "8"}, {"n": "高分榜·英剧", "v": "7"}, {"n": "高分榜·韩剧", "v": "4"}, {"n": "高分榜·电影", "v": "5"}, {"n": "高分榜·日剧", "v": "3"}, {"n": "冷门佳作榜·全部", "v": "220"}, {"n": "冷门佳作榜·电影", "v": "222"}, {"n": "冷门佳作榜·美剧", "v": "221"}, {"n": "冷门佳作榜·韩剧", "v": "223"}, {"n": "冷门佳作榜·日剧", "v": "224"}, {"n": "冷门佳作榜·泰剧", "v": "225"}, {"n": "冷门佳作榜·英剧", "v": "226"}]}]}};
const BOARD_FIRST={"热播榜": "9", "热搜榜": "156", "飙升榜": "213", "期待榜": "254", "经典榜": "278", "短剧榜": "313", "季度榜": "310", "高分榜": "1", "冷门佳作榜": "220"};
const CLASSES=TREE.classes,FILTERS=TREE.filters;
function utf8Encode(s) {
    const b = [];
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c < 0x80) b.push(c);
        else if (c < 0x800) b.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
            const c2 = s.charCodeAt(++i);
            c = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
            b.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        } else b.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return b;
}
function utf8Decode(b) {
    let s = "";
    for (let i = 0; i < b.length;) {
        const c = b[i++];
        if (c < 0x80) s += String.fromCharCode(c);
        else if (c < 0xe0) s += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
        else if (c < 0xf0) s += String.fromCharCode(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
        else {
            const cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
            const v = cp - 0x10000;
            s += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
        }
    }
    return s;
}
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_REV = new Int16Array(128).fill(-1);
for (let i = 0; i < 64; i++) B64_REV[B64.charCodeAt(i)] = i;
const B64_PAIR = new Array(4096);
for (let i = 0; i < 4096; i++) B64_PAIR[i] = B64[i >> 6] + B64[i & 63];
function b64Encode(b) {
    const n = b.length;
    const parts = [];
    let chunk = "";
    let i = 0;
    for (; i + 3 <= n; i += 3) {
        const v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
        chunk += B64_PAIR[v >> 12] + B64_PAIR[v & 4095];
        if (chunk.length >= 8192) { parts.push(chunk); chunk = ""; }
    }
    if (i < n) {
        const a = b[i], c = i + 1 < n ? b[i + 1] : 0;
        chunk += B64[a >> 2] + B64[((a & 3) << 4) | (c >> 4)];
        chunk += i + 1 < n ? B64[((c & 15) << 2)] + "=" : "==";
    }
    parts.push(chunk);
    return parts.join("");
}
function b64Decode(s) {
    s = String(s || "");
    const out = new Uint8Array((s.length * 3) >> 2);
    let o = 0, acc = 0, bits = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c === 61) break;
        if (c >= 128) continue;
        const v = B64_REV[c];
        if (v < 0) continue;
        acc = (acc << 6) | v;
        bits += 6;
        if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
    }
    return o === out.length ? out : out.subarray(0, o);
}
function b64UrlDecode(s) {
    return b64Decode(String(s || "").replace(/-/g, "+").replace(/_/g, "/"));
}
function sha256(bytes) {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    let h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const msg = Array.prototype.slice.call(bytes);
    const bitLen = bytes.length * 8;
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    for (let i = 7; i >= 0; i--) msg.push(Math.floor(bitLen / Math.pow(2, i * 8)) & 255);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < msg.length; off += 64) {
        const w = new Array(64);
        for (let i = 0; i < 16; i++)
            w[i] = (msg[off + i * 4] << 24) | (msg[off + i * 4 + 1] << 16) | (msg[off + i * 4 + 2] << 8) | msg[off + i * 4 + 3];
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
            const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        let [a, b, c, d, e, f, g, hh] = h;
        for (let i = 0; i < 64; i++) {
            const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            const ch = (e & f) ^ (~e & g);
            const t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
            const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const t2 = (S0 + maj) | 0;
            hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        h = h.map((v, i) => (v + [a, b, c, d, e, f, g, hh][i]) | 0);
    }
    const out = [];
    for (const v of h) out.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
    return out;
}
function hmacSha256(key, bytes) {
    let k = Array.prototype.slice.call(key);
    if (k.length > 64) k = sha256(k);
    while (k.length < 64) k.push(0);
    const ipad = k.map(x => x ^ 0x36), opad = k.map(x => x ^ 0x5c);
    return sha256(opad.concat(sha256(ipad.concat(bytes))));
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

function strBytes(s){const b=[];for(let i=0;i<s.length;i++)b.push(s.charCodeAt(i)&255);return b;}
function aesDecryptBytes(data,key,iv){
 const rk=aesRoundKeys(key);const out=[];let prev=iv?iv.slice():null;
 for(let i=0;i+16<=data.length;i+=16){
  const block=Array.prototype.slice.call(data,i,i+16);
  const dec=aesBlock(block,rk,true);
  for(let j=0;j<16;j++)out.push(prev?dec[j]^prev[j]:dec[j]);
  if(iv)prev=block;
 }
 const pad=out[out.length-1];
 if(pad>=1&&pad<=16)out.length-=pad;
 return out;
}
function errText(e){const s=String(e&&e.message||e||"未知错误").replace(/</g,"‹").replace(/>/g,"›");return(s.length>140?s.slice(0,140):s)+(lastAttempts?" ["+lastAttempts+"]":"");}
function diagPage(stage,e){return{list:[{vod_id:"renren-diag",vod_name:"⚠ 人人视频请求失败（截图发我）",vod_pic:"",vod_remarks:stage+": "+errText(e)}],page:1,pagecount:1,limit:24,total:1};}
function emptyPage(pg){const p=Math.max(1,parseInt(pg)||1);return{list:[],page:p,pagecount:p,limit:24,total:0};}
function parseExtend(x){if(!x)return{};if(typeof x==="string"){try{return JSON.parse(x)||{};}catch(e){return{};}}return x;}
async function api(path,params,bodyObj,budgetMs){
 const qs=params?Object.keys(params).sort().map(function(k){return encodeURIComponent(k)+"="+encodeURIComponent(String(params[k]));}).join("&"):"";
 const urlpath=path+(qs?"?"+qs:"");
 const t=Date.now();
 const msg=(bodyObj?"POST":"GET")+"\naliId:"+DEV+"\nct:web_applet\ncv:1.0.0\nt:"+t+"\n"+urlpath;
 const sign=b64Encode(hmacSha256(strBytes("ES513W0B1CsdUrR13Qk5EgDAKPeeKZY"),utf8Encode(msg)));
 const headers={"User-Agent":UA,"Referer":"https://mh.yichengwlkj.com/","Accept-Encoding":"identity",
  "clientVersion":"1.0.0","clientType":"web_applet","cv":"1.0.0","ct":"web_applet",
  "deviceId":DEV,"umid":DEV,"aliId":DEV,"uet":"9","x-ca-sign":sign,"t":String(t)};
 const opts={headers:headers,timeout:budgetMs||9000};
 if(bodyObj){opts.method="post";opts.body=JSON.stringify(bodyObj);headers["Content-Type"]="application/json";}
 const t0=Date.now();
 const r=await httpFull(API+urlpath,opts);
 lastAttempts=path+":"+r.code+"/"+(Date.now()-t0)+"ms";
 if(r.code>=400)throw new Error("HTTP "+r.code+" "+String(r.content||"").slice(0,80));
 let txt=String(r.content||"").trim();
 if(!txt)throw new Error("空响应");
 if(txt.charAt(0)!=="{"){
  txt=utf8Decode(aesDecryptBytes(b64Decode(txt),strBytes("3b744389882a4067"),null));
 }
 const j=JSON.parse(txt);
 if(j.code&&j.code!=="0000")throw new Error(j.msg||("code "+j.code));
 return j.data;
}
function pic(p){p=String(p||"");return p?p.replace(/^http:/,"https:")+"@Referer=https://mh.yichengwlkj.com/":"";}
function card(x){
 if(!x)return null;
 const id=x.dramaId||x.id;const title=x.title||x.dramaTitle||x.name;
 if(!id||!title)return null;
 const rem=[x.cornerMark,x.score?("评分"+x.score):"",x.episodeCount?("全"+x.episodeCount+"集"):"",x.onlineTime?("上线"+x.onlineTime):"",x.subTitle||x.subtitle||""].filter(Boolean).join(" ");
 return{vod_id:String(id),vod_name:String(title),vod_pic:pic(x.coverUrl||x.cover||x.verticalCover||x.cover3Url),vod_remarks:rem.slice(0,60)};
}
function cards(arr){const out=[],seen={};(arr||[]).forEach(function(x){const c=card(x);if(c&&!seen[c.vod_id]){seen[c.vod_id]=1;out.push(c);}});return out;}
function sectionItems(sec){
 if(!sec)return[];
 const cs=sec.sectionContents||[];
 if(sec.sectionType==="TOP"){let all=[];cs.forEach(function(g){all=all.concat(g.series||[]);});return cards(all);}
 return cards(cs);
}
const chanCache={};
async function channelSections(ch){
 if(chanCache[ch]&&Date.now()-chanCache[ch].t<300000)return chanCache[ch].secs;
 let secs=[];
 for(let pg=1;pg<=2;pg++){
  const d=await api("/m-station/app/page",{position:ch,pageNum:pg,personalRecommend:0},null,9000);
  (d&&d.sections||[]).forEach(function(s){if(!secs.some(function(x){return x.name===s.name;}))secs.push(s);});
  if(!d||d.isEnd)break;
 }
 chanCache[ch]={t:Date.now(),secs:secs};
 return secs;
}
function slicePage(all,page,stage){
 const slice=all.slice((page-1)*24,page*24);
 if(!slice.length)return page>1?emptyPage(page):diagPage(stage,new Error("无结果"));
 return{list:slice,page:page,pagecount:Math.max(page,Math.ceil(all.length/24)),limit:24,total:all.length};
}
const logic={
 async homeContent(){return{class:CLASSES,filters:FILTERS};},
 async homeVideoContent(){return{list:[]};},
 async categoryContent(tid,pg,filter,extend){
  const page=Math.max(1,parseInt(pg)||1);
  const ext=parseExtend(extend);
  const id=String(tid||"CHANNEL_INDEX");
  try{
   if(id==="sort"){
    const body={page:page,rows:30,dramaType:ext.dramaType||"",sort:ext.sort||"hot"};
    if(ext.dramaType==="PLAYLET"){
     if(ext.audience)body.audience=ext.audience;
     if(ext.splot)body.plotType=ext.splot;
     if(ext.eraBackground)body.eraBackground=ext.eraBackground;
     if(ext.theme)body.theme=ext.theme;
     if(ext.settingTags)body.settingTags=ext.settingTags;
    }else{
     if(ext.area)body.area=ext.area;
     if(ext.plotType)body.plotType=ext.plotType;
     if(ext.year)body.year=ext.year;
     if(ext.contentLabel)body.contentLabel=ext.contentLabel;
    }
    const d=await api("/drama/app/drama_filter_search",null,body,9000);
    const list=cards(d);
    if(!list.length)return page>1?emptyPage(page):diagPage("分类",new Error("无结果"));
    return{list:list,page:page,pagecount:999,limit:list.length,total:9999};
   }
   if(id==="rank"){
    const topId=ext.sub||BOARD_FIRST[ext.board||"热播榜"]||"9";
    const d=await api("/m-station/top/drama/list",{topId:topId,pageNum:page,pageSize:30},null,9000);
    const list=cards(d&&d.content);
    if(!list.length)return page>1?emptyPage(page):diagPage("排行榜",new Error("无结果"));
    return{list:list,page:page,pagecount:Math.max(page,Math.ceil(((d&&d.total)||list.length)/30)),limit:list.length,total:(d&&d.total)||list.length};
   }
   const secs=await channelSections(id);
   const secName=ext.sec||"";
   if(secName){
    const sec=secs.filter(function(s){return s.name===secName;})[0];
    if(sec&&sec.sectionType==="INFO_FLOW"){
     const d=await api("/m-station/group/recommend",{sectionId:sec.id,pageNum:page},null,9000);
     const list=cards((d&&d.content||[]).map(function(x){return x.recommendContent||x;}));
     if(!list.length)return page>1?emptyPage(page):diagPage(secName,new Error("无结果"));
     return{list:list,page:page,pagecount:999,limit:list.length,total:9999};
    }
    return slicePage(sectionItems(sec),page,secName);
   }
   let all=[];secs.forEach(function(s){if(s.sectionType!=="INFO_FLOW")all=all.concat(sectionItems(s));});
   const seen={},dedup=[];
   all.forEach(function(c){if(!seen[c.vod_id]){seen[c.vod_id]=1;dedup.push(c);}});
   return slicePage(dedup,page,"频道");
  }catch(e){return page>1?emptyPage(page):diagPage("分类",e);}
 },
 async detailContent(ids){
  const vid=String(Array.isArray(ids)?ids[0]:ids||"").trim();
  try{
   if(!/^\d+$/.test(vid))throw new Error("详情id非法: "+vid);
   const d=await api("/m-station/drama/page/with-progress",{dramaId:vid,isAgeLimit:0,hsdrOpen:0},null,9000);
   const info=(d&&d.dramaInfo)||{};
   const eps=(d&&d.episodeList)||[];
   if(!eps.length)throw new Error("详情无选集");
   let intro="";
   try{const ij=await api("/m-station/drama/intro",{dramaId:vid},null,6000);intro=(ij&&ij.intro)||"";}catch(e){}
   const playUrl=eps.map(function(e){
    const name=(e.title||("第"+(e.episodeNo||"")+"集")).replace(/[$#]/g," ");
    return name+"$"+vid+"|"+(e.sid||e.id);
   }).join("#");
   const actors=intro?"":"";
   return{list:[{vod_id:vid,vod_name:info.title||vid,vod_pic:pic(info.cover||info.cover3Url),
    vod_remarks:info.playStatus||"",vod_year:info.year||"",vod_area:info.area||"",
    vod_actor:actors,vod_content:(lastPlayErr?("[上次播放失败] "+lastPlayErr+" "):"")+intro,
    vod_play_from:"人人视频",vod_play_url:playUrl}]};
  }catch(e){
   return{list:[{vod_id:vid||"renren-diag",vod_name:"⚠ 人人视频详情失败（截图发我）",vod_pic:"",vod_remarks:errText(e),vod_content:errText(e),vod_play_from:"人人视频",vod_play_url:"重试$"+(vid||"0")}]};
  }
 },
 async searchContent(wd,quick,pg){
  try{
   const d=await api("/m-station/search/drama",{keywords:String(wd||"")},null,quick?3500:6000);
   const list=cards(d&&d.searchDramaList);
   return{list:list,page:1,pagecount:1,limit:list.length,total:list.length};
  }catch(e){return quick?{list:[]}:diagPage("搜索",e);}
 },
 async playerContent(flag,id){
  const parts=String(id||"").split("|");
  try{
   if(parts.length<2)throw new Error("播放id非法");
   const d=await api("/m-station/drama/play/with-progress",{dramaId:parts[0],episodeSid:parts[1],hsdrOpen:0,quality:"SD"},null,9500);
   if(!d||!d.m3u8||!d.m3u8.url||!d.newSign)throw new Error((d&&d.accessReason)||"无播放地址(可能需VIP/未上线)");
   const key=strBytes(String(d.newSign).substring(4,20));
   const url=utf8Decode(aesDecryptBytes(b64Decode(d.m3u8.url),key,strBytes("b1da7878016e4e2b")));
   if(!/^https?:\/\//.test(url))throw new Error("播放地址解密失败");
   lastPlayErr="";
   return{parse:0,url:url,header:{"User-Agent":UA,"Referer":"https://mh.yichengwlkj.com/"}};
  }catch(e){
   lastPlayErr=errText(e);
   return{parse:0,url:"",msg:"播放失败: "+lastPlayErr};
  }
 },
 proxy(){return[200,"image/png","iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",{"Cache-Control":"no-store"},1];}
};
export default dual(logic);
