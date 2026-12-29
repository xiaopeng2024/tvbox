// IFN (cn1.ifn.watch) CatVod JS 源。Next.js 站，列表/详情走 SSR HTML 解析，
// 播放需登录：POST /api/auth/login {email,password} -> auth.session.access_token，
// 再 POST /api/play/token {mediaId,episodeId:"<id>",quality:"normal",inline:true}
// -> playlistPath (/api/play/<token>.m3u8)，分片需 UA+Referer 头。
// 注意：1 积分解锁一集、24 小时内重看不扣。凭据只从 ext 读，禁止写死
// （仓库公开）。ext 格式：{"email":"...","password":"..."} 或 "email|password"。
import {dual, http, isLegacy} from "../lib/dual.js";
const HOST = "https://cn1.ifn.watch";
const UA = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36";
let creds = {email: "", password: ""};
let accessToken = "";
let loginPromise = null;
// 播放总预算 10s（用户规矩）：登录≤4s + 令牌≤4s，失败快速返回 msg，
// 有其它线路切线路、无线路切源由壳/用户完成，源内不死等。
const PLAY_BUDGET_MS = 9500;
function parseExt(ext) {
    if (!ext) return;
    if (typeof ext === "object") { creds.email = ext.email || ""; creds.password = ext.password || ""; return; }
    const s = String(ext).trim();
    try { const o = JSON.parse(s); if (o && (o.email || o.password)) { creds.email = o.email || ""; creds.password = o.password || ""; return; } } catch (e) {}
    const i = s.indexOf("|");
    if (i > 0) { creds.email = s.slice(0, i).trim(); creds.password = s.slice(i + 1).trim(); }
}
function errText(e) { const s = e && e.message ? String(e.message) : String(e || "未知错误"); return s.length > 140 ? s.slice(0, 140) : s; }
function diagPage(stage, e) {
    return {list: [{vod_id: "ifn-diag", vod_name: "⚠ IFN请求失败（截图发我）", vod_pic: "", vod_remarks: stage + ": " + errText(e)}], page: 1, pagecount: 1, limit: 30, total: 1};
}
function unescapeHtml(s) {
    return String(s || "").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
async function fetchHtml(path, timeoutMs) {
    const text = await http(HOST + path, {headers: {"User-Agent": UA, "Referer": HOST + "/"}, timeout: timeoutMs || 10000});
    if (!text || text.length < 500) throw new Error("页面为空 len=" + (text ? text.length : 0));
    return text;
}
function parseCards(html) {
    const list = []; const seen = {};
    const re = /<a href="\/detail\/([^"]+)" title="([^"]*)"[^>]*>/g;
    let m;
    while ((m = re.exec(html))) {
        const id = m[1]; if (seen[id]) continue; seen[id] = 1;
        const seg = html.slice(m.index, m.index + 4000);
        const pic = /src="(\/api\/image\/[^"]+)"/.exec(seg);
        const score = /([\d.]+)\s*分/.exec(seg.replace(/<[^>]+>/g, " "));
        list.push({vod_id: id, vod_name: unescapeHtml(m[2]), vod_pic: pic ? HOST + pic[1] : "", vod_remarks: score ? score[1] + "分" : ""});
    }
    return list;
}
function stageErr(stage, e) {
    const err = new Error("[" + stage + "] " + errText(e));
    err.stage = stage; return err;
}
function withTimeout(p, ms, stage) {
    // 壳若忽略 timeout 选项，异步壳靠 race 兜底；旧壳同步 req 阻塞时
    // race 不触发，靠 timeout 选项本身封顶。
    if (typeof Promise === "undefined" || !p || typeof p.then !== "function") return p;
    return Promise.race([p, new Promise(function (_, reject) {
        if (typeof setTimeout === "function")
            setTimeout(function () { reject(new Error(stage + "超时")); }, ms);
    })]);
}
async function login(timeoutMs) {
    if (accessToken) return accessToken;
    if (loginPromise) return loginPromise;
    if (!creds.email || !creds.password) throw stageErr("登录", new Error("未填账号 ext为空"));
    const ms = Math.max(1000, Math.min(4000, timeoutMs || 4000));
    loginPromise = (async function () {
        let text;
        try {
            text = await withTimeout(http(HOST + "/api/auth/login", {method: "POST", headers: {"User-Agent": UA, "Content-Type": "application/json", "Referer": HOST + "/"}, body: JSON.stringify({email: creds.email, password: creds.password}), timeout: ms}), ms + 500, "登录");
        } catch (e) { throw stageErr("登录", e); }
        let d; try { d = JSON.parse(text); } catch (e) { throw stageErr("登录", new Error("响应非JSON " + String(text).slice(0, 60))); }
        const tok = d && d.auth && d.auth.session && d.auth.session.access_token;
        if (!tok) throw stageErr("登录", new Error("失败 " + ((d && d.message) || String(text).slice(0, 80))));
        accessToken = tok; return tok;
    })();
    try { return await loginPromise; } finally { loginPromise = null; }
}
function prefetchLogin() {
    // 详情/init 时后台预登录，点播时 token 已缓存，只剩令牌一跳。
    if (!creds.email || !creds.password || accessToken || loginPromise) return;
    try {
        if (typeof setTimeout === "function") {
            setTimeout(function () { try { login(4000).catch(function () {}); } catch (e) {} }, 0);
        } else if (!isLegacy()) {
            login(4000).catch(function () {});
        }
    } catch (e) {}
}
const CLASSES = [
    {type_id: "3", type_name: "电影"}, {type_id: "4", type_name: "剧集"},
    {type_id: "5", type_name: "综艺"}, {type_id: "6", type_name: "动漫"},
    {type_id: "8", type_name: "短剧"}, {type_id: "7", type_name: "纪录片"},
    {type_id: "40", type_name: "4K"}];
const FILTERS = {"3": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "喜剧", "v": "19"}, {"n": "爱情", "v": "20"}, {"n": "动作", "v": "21"}, {"n": "犯罪", "v": "22"}, {"n": "科幻", "v": "23"}, {"n": "奇幻", "v": "24"}, {"n": "冒险", "v": "25"}, {"n": "灾难", "v": "26"}, {"n": "惊悚", "v": "27"}, {"n": "恐怖", "v": "123"}, {"n": "剧情", "v": "28"}, {"n": "战争", "v": "29"}, {"n": "歌舞", "v": "30"}, {"n": "经典", "v": "31"}, {"n": "悬疑", "v": "32"}, {"n": "动画", "v": "113"}, {"n": "同性", "v": "124"}, {"n": "网络电影", "v": "125"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "4": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "偶像", "v": "129"}, {"n": "言情", "v": "127"}, {"n": "爱情", "v": "146"}, {"n": "古装", "v": "126"}, {"n": "历史", "v": "141"}, {"n": "玄幻", "v": "142"}, {"n": "谍战", "v": "136"}, {"n": "都市", "v": "132"}, {"n": "历险", "v": "143"}, {"n": "科幻", "v": "144"}, {"n": "军旅", "v": "135"}, {"n": "喜剧", "v": "133"}, {"n": "武侠", "v": "128"}, {"n": "江湖", "v": "145"}, {"n": "青春", "v": "131"}, {"n": "罪案", "v": "138"}, {"n": "家庭", "v": "130"}, {"n": "战争", "v": "134"}, {"n": "悬疑", "v": "137"}, {"n": "穿越", "v": "139"}, {"n": "宫廷", "v": "140"}, {"n": "神话", "v": "147"}, {"n": "商战", "v": "148"}, {"n": "警匪", "v": "149"}, {"n": "动作", "v": "150"}, {"n": "惊悚", "v": "151"}, {"n": "剧情", "v": "152"}, {"n": "同性", "v": "153"}, {"n": "奇幻", "v": "154"}, {"n": "短剧", "v": "155"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "5": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "真人秀", "v": "39"}, {"n": "选秀", "v": "38"}, {"n": "网综", "v": "94"}, {"n": "脱口秀", "v": "43"}, {"n": "搞笑", "v": "40"}, {"n": "竞技", "v": "91"}, {"n": "情感", "v": "33"}, {"n": "访谈", "v": "34"}, {"n": "演唱会", "v": "44"}, {"n": "晚会", "v": "92"}, {"n": "其它", "v": "45"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "6": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "热血", "v": "46"}, {"n": "格斗", "v": "47"}, {"n": "机战", "v": "48"}, {"n": "少女", "v": "49"}, {"n": "竞技", "v": "51"}, {"n": "科幻", "v": "52"}, {"n": "魔幻", "v": "53"}, {"n": "爆笑", "v": "54"}, {"n": "推理", "v": "55"}, {"n": "灵异", "v": "56"}, {"n": "穿越", "v": "116"}, {"n": "泡面", "v": "117"}, {"n": "治愈", "v": "118"}, {"n": "校园", "v": "119"}, {"n": "恋爱", "v": "120"}, {"n": "冒险", "v": "121"}, {"n": "剧场", "v": "57"}, {"n": "耽美", "v": "122"}, {"n": "其它", "v": "58"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "8": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "偶像", "v": "68"}, {"n": "爱情", "v": "69"}, {"n": "言情", "v": "72"}, {"n": "古装", "v": "70"}, {"n": "历史", "v": "71"}, {"n": "玄幻", "v": "73"}, {"n": "谍战", "v": "74"}, {"n": "都市", "v": "158"}, {"n": "历险", "v": "159"}, {"n": "科幻", "v": "160"}, {"n": "军旅", "v": "161"}, {"n": "喜剧", "v": "162"}, {"n": "武侠", "v": "163"}, {"n": "江湖", "v": "164"}, {"n": "罪案", "v": "165"}, {"n": "青春", "v": "166"}, {"n": "家庭", "v": "167"}, {"n": "战争", "v": "168"}, {"n": "悬疑", "v": "169"}, {"n": "穿越", "v": "170"}, {"n": "宫廷", "v": "171"}, {"n": "神话", "v": "172"}, {"n": "商战", "v": "175"}, {"n": "警匪", "v": "176"}, {"n": "动作", "v": "177"}, {"n": "惊悚", "v": "178"}, {"n": "剧情", "v": "179"}, {"n": "同性", "v": "180"}, {"n": "奇幻", "v": "181"}, {"n": "女性", "v": "182"}, {"n": "系统", "v": "183"}, {"n": "逆袭", "v": "185"}, {"n": "无敌", "v": "184"}, {"n": "乡村", "v": "186"}, {"n": "古风", "v": "187"}, {"n": "赘婿", "v": "188"}, {"n": "萌宝", "v": "189"}, {"n": "种田", "v": "190"}, {"n": "犯罪", "v": "191"}, {"n": "年代", "v": "192"}, {"n": "志怪", "v": "193"}, {"n": "战神", "v": "194"}, {"n": "婚姻", "v": "195"}, {"n": "现言", "v": "196"}, {"n": "宫斗", "v": "197"}, {"n": "友情", "v": "198"}, {"n": "职场", "v": "199"}, {"n": "民国", "v": "200"}, {"n": "法律", "v": "201"}, {"n": "抗战", "v": "202"}, {"n": "时空", "v": "203"}, {"n": "反转", "v": "204"}, {"n": "仙侠", "v": "205"}, {"n": "末世", "v": "206"}, {"n": "体育", "v": "207"}, {"n": "刑侦", "v": "208"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "7": [{"key": "subCategory", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "文化", "v": "50"}, {"n": "探索", "v": "59"}, {"n": "军事", "v": "60"}, {"n": "解密", "v": "61"}, {"n": "科技", "v": "62"}, {"n": "历史", "v": "63"}, {"n": "人物", "v": "64"}, {"n": "自然", "v": "66"}, {"n": "其它", "v": "67"}]}, {"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}], "40": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": ""}, {"n": "最近更新", "v": "1_2"}, {"n": "人气", "v": "1_1"}, {"n": "评分", "v": "1_3"}]}, {"key": "resolution", "name": "分辨率", "value": [{"n": "全部", "v": ""}, {"n": "4K", "v": "8_1"}, {"n": "1080P", "v": "8_3"}, {"n": "720P", "v": "8_4"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "1"}, {"n": "香港", "v": "2"}, {"n": "台湾", "v": "3"}, {"n": "日本", "v": "4"}, {"n": "韩国", "v": "5"}, {"n": "欧美", "v": "6"}, {"n": "英国", "v": "7"}, {"n": "泰国", "v": "8"}, {"n": "其它", "v": "9"}]}, {"key": "language", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "1"}, {"n": "粤语", "v": "2"}, {"n": "英语", "v": "3"}, {"n": "韩语", "v": "4"}, {"n": "日语", "v": "5"}, {"n": "法语", "v": "7"}, {"n": "德语", "v": "8"}, {"n": "泰语", "v": "10"}, {"n": "意大利语", "v": "9"}, {"n": "西班牙语", "v": "6"}, {"n": "其它", "v": "11"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "今年", "v": "1"}, {"n": "去年", "v": "2"}, {"n": "较早", "v": "3"}, {"n": "90年代", "v": "4"}, {"n": "80年代", "v": "5"}, {"n": "更早", "v": "6"}]}, {"key": "status", "name": "连载状态", "value": [{"n": "全部", "v": ""}, {"n": "连载", "v": "7_1"}, {"n": "完结", "v": "7_2"}]}]};
function field(s, name) {
    const m = new RegExp('"' + name + '":"((?:\\\\.|[^"\\\\])*)"').exec(s);
    if (!m) return "";
    try { return JSON.parse('"' + m[1] + '"'); } catch (e) { return m[1]; }
}
async function detail(id) {
    const html = await fetchHtml("/detail/" + id);
    const s = html.replace(/\\"/g, '"');
    const mediaId = field(s, "mediaId");
    if (!mediaId) throw new Error("详情无 mediaId");
    const eps = [];
    const epSeg = /"episodes":\[([^\]]*)\]/.exec(s);
    if (epSeg) {
        const re = /\{"id":(\d+),"title":"((?:\\.|[^"\\])*)"\}/g; let m;
        while ((m = re.exec(epSeg[1]))) {
            let t = m[2]; try { t = JSON.parse('"' + t + '"'); } catch (e) {}
            eps.push(t.replace(/[$#]/g, " ") + "$" + String(mediaId).replace(/[$#|]/g, "") + "|" + m[1]);
        }
    }
    if (!eps.length) throw new Error("详情无选集");
    const year = (field(s, "date") || "").slice(0, 4);
    return {list: [{
        vod_id: id, vod_name: field(s, "title"),
        vod_pic: HOST + field(s, "coverImgUrl"),
        vod_remarks: (field(s, "updateStatus") || "") + " · 1积分/集",
        vod_year: year, vod_area: field(s, "regional"), vod_lang: field(s, "lang"),
        vod_actor: field(s, "actor"), vod_director: field(s, "director"),
        vod_content: field(s, "description"),
        vod_play_from: "在线播放", vod_play_url: eps.join("#")
    }]};
}
async function play(flag, id) {
    const parts = String(id).split("|");
    let mediaId = parts[0] || ""; try { mediaId = decodeURIComponent(mediaId); } catch (e) {}
    const episodeId = parts[1] || "";
    if (!mediaId || !episodeId) throw stageErr("参数", new Error("播放参数无效"));
    const deadline = Date.now() + PLAY_BUDGET_MS;
    for (let attempt = 0; attempt < 2; attempt++) {
        const remain1 = deadline - Date.now();
        if (remain1 < 1500) throw stageErr("超时", new Error("10s预算耗尽，请切线路/换源"));
        const tok = await login(Math.min(4000, remain1 - 1000));
        const remain2 = deadline - Date.now();
        if (remain2 < 1000) throw stageErr("超时", new Error("登录后预算不足，请切线路/换源"));
        const ms = Math.min(4000, remain2);
        let text;
        try {
            text = await withTimeout(http(HOST + "/api/play/token", {method: "POST",
                headers: {"User-Agent": UA, "Content-Type": "application/json", "Referer": HOST + "/", "Authorization": "Bearer " + tok},
                body: JSON.stringify({mediaId: mediaId, episodeId: String(episodeId), title: "IFN", quality: "normal", inline: true, next: null}),
                timeout: ms}), ms + 500, "令牌");
        } catch (e) { throw stageErr("令牌", e); }
        let d; try { d = JSON.parse(text); } catch (e) { throw stageErr("令牌", new Error("响应非JSON " + String(text).slice(0, 60))); }
        if (d && d.success && d.playlistPath) {
            return {parse: 0, url: HOST + d.playlistPath, header: {"User-Agent": UA, "Referer": HOST + "/"}};
        }
        if (attempt === 0 && /授权|过期|登录|unauthor|expired/i.test((d && d.message) || "") && deadline - Date.now() > 3000) { accessToken = ""; continue; }
        throw stageErr("令牌", new Error("失败 " + ((d && d.message) || String(text).slice(0, 80))));
    }
    throw stageErr("令牌", new Error("播放失败"));
}

function diagPlayResult(msg){
    return {parse:0,jx:0,url:"",msg:"IFN播放失败: "+String(msg)+" [ext="+(creds.email?"已填":"空")+"]（播放需登录账号，请用本地配置 ext 已填 email/password）"};
}
const logic = {
    init(ext) { parseExt(ext); prefetchLogin(); },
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
            const ext = (extend && typeof extend === "object") ? extend : {};
            const qs = ["page=" + page];
            ["subCategory", "sort", "resolution", "area", "language", "year", "status"].forEach(function (k) {
                if (ext[k]) qs.push(k + "=" + encodeURIComponent(ext[k]));
            });
            const list = parseCards(await fetchHtml("/category/" + tid + "?" + qs.join("&")));
            if (!list.length) throw new Error("列表为空");
            return {list: list, page: page, pagecount: 999, limit: list.length, total: 99999};
        } catch (e) { return diagPage("分类", e); }
    },
    async detailContent(ids) {
        prefetchLogin();
        try { return await detail(ids[0]); }
        catch (e) {
            return {list: [{vod_id: String(ids[0] || ""), vod_name: "⚠ IFN详情失败（截图发我）", vod_pic: "", vod_remarks: errText(e), vod_play_from: "在线播放", vod_play_url: "诊断$diag"}]};
        }
    },
    async searchContent(wd, quick, pg) {
        // 切源走 quickSearch: 总预算5s, 失败回空列表让面板先打开, 不回诊断条目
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
    proxy(params) {
        return [200, "image/png", "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=", {"Cache-Control": "no-store"}, 1];
    }
};
export default dual(logic);
