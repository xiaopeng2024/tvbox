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
async function fetchHtml(path) {
    const text = await http(HOST + path, {headers: {"User-Agent": UA, "Referer": HOST + "/"}, timeout: 15000});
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
async function login() {
    if (accessToken) return accessToken;
    if (!creds.email || !creds.password) throw new Error("未填账号：ext 需 {\"email\":\"...\",\"password\":\"...\"}");
    const text = await http(HOST + "/api/auth/login", {method: "POST", headers: {"User-Agent": UA, "Content-Type": "application/json", "Referer": HOST + "/"}, body: JSON.stringify({email: creds.email, password: creds.password}), timeout: 20000});
    const d = JSON.parse(text);
    const tok = d && d.auth && d.auth.session && d.auth.session.access_token;
    if (!tok) throw new Error("登录失败: " + text.slice(0, 100));
    accessToken = tok; return tok;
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
    if (!mediaId || !episodeId) throw new Error("播放参数无效");
    for (let attempt = 0; attempt < 2; attempt++) {
        const tok = await login();
        const text = await http(HOST + "/api/play/token", {method: "POST",
            headers: {"User-Agent": UA, "Content-Type": "application/json", "Referer": HOST + "/", "Authorization": "Bearer " + tok},
            body: JSON.stringify({mediaId: mediaId, episodeId: String(episodeId), title: "IFN", quality: "normal", inline: true, next: null}),
            timeout: 20000});
        const d = JSON.parse(text);
        if (d && d.success && d.playlistPath) {
            return {parse: 0, url: HOST + d.playlistPath, header: {"User-Agent": UA, "Referer": HOST + "/"}};
        }
        if (attempt === 0 && /授权|过期|登录/.test((d && d.message) || "")) { accessToken = ""; continue; }
        throw new Error("播放令牌失败: " + ((d && d.message) || text.slice(0, 100)));
    }
    throw new Error("播放失败");
}

let proxyUrlBuilder = null; const diagCache = {}; let diagSeq = 0;
function utf8ToB64(str){const bytes=[];for(let i=0;i<str.length;i++){let c=str.charCodeAt(i);if(c<128)bytes.push(c);else if(c<2048){bytes.push(192|(c>>6),128|(c&63));}else{bytes.push(224|(c>>12),128|((c>>6)&63),128|(c&63));}}const t="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";let o="";for(let i=0;i<bytes.length;i+=3){const a=bytes[i],b=i+1<bytes.length?bytes[i+1]:0,d=i+2<bytes.length?bytes[i+2]:0;o+=t[a>>2]+t[((a&3)<<4)|(b>>4)]+(i+1<bytes.length?t[((b&15)<<2)|(d>>6)]:"=")+(i+2<bytes.length?t[d&63]:"=");}return o;}
function diagPlayResult(msg){
    const html="<!DOCTYPE html><html><head><meta charset=utf-8></head><body style='background:#111;color:#fff;font-size:22px;padding:24px;white-space:pre-wrap'>IFN 播放失败\n\n"+String(msg).replace(/</g,"&lt;")+"\n\n播放需要登录账号：请使用本地配置（ext 已填 email/password），公开配置 ext 为空无法播放。</body></html>";
    const key="d"+(++diagSeq)+"_"+(Date.now()%100000); diagCache[key]=html;
    let url="";
    if(typeof proxyUrlBuilder==="function"){try{url=proxyUrlBuilder({k:key})||"";}catch(e){}}
    if(!/^https?:\/\//i.test(url)){let base="";try{if(typeof getProxy==="function")base=String(getProxy(true)||"");}catch(e){}if(!base)base="http://127.0.0.1:9978/proxy?do=js";url=base+(base.indexOf("?")>=0?"&":"?")+"k="+encodeURIComponent(key);}
    return {parse:1,jx:0,url:url,header:{"User-Agent":UA}};
}
dual({
    init(ext) { parseExt(ext); },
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
        try { return await detail(ids[0]); }
        catch (e) {
            return {list: [{vod_id: String(ids[0] || ""), vod_name: "⚠ IFN详情失败（截图发我）", vod_pic: "", vod_remarks: errText(e), vod_play_from: "在线播放", vod_play_url: "诊断$diag"}]};
        }
    },
    async searchContent(wd, quick, pg) {
        try {
            const list = parseCards(await fetchHtml("/search?q=" + encodeURIComponent(wd)));
            if (!list.length) throw new Error("搜索无结果");
            return {list: list, page: 1, pagecount: 1, limit: list.length, total: list.length};
        } catch (e) { return diagPage("搜索", e); }
    },
    setProxyUrl(fn) { proxyUrlBuilder = fn; },
    async playerContent(flag, id) {
        try { return await play(flag, id); }
        catch (e) { return diagPlayResult(errText(e)); }
    },
    proxy(params) {
        try {
            let p = params;
            if (typeof p === "string") { p = {}; params.split("&").forEach(function (pair) { const i = pair.indexOf("="); if (i > 0) p[pair.slice(0, i)] = pair.slice(i + 1); }); }
            let key = p && p.k != null ? String(Array.isArray(p.k) ? p.k[0] : p.k) : "";
            for (let i = 0; i < 3 && key.indexOf("%") >= 0; i++) { try { key = decodeURIComponent(key); } catch (e) { break; } }
            const html = diagCache[key];
            if (html) {
                const hdrs = {"Cache-Control": "no-store"};
                if (isLegacy()) return [200, "text/html; charset=utf-8", utf8ToB64(html), hdrs, 1];
                return [200, "text/html; charset=utf-8", html, hdrs];
            }
        } catch (e) {}
        return [200, "image/png", "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=", {"Cache-Control": "no-store"}, 1];
    }
});
