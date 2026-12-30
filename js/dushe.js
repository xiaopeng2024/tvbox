// 毒舌电影 dushe02.com TVBox JS 源 v2 分类按网站原排版重做
// 大类=网站导航: 首页/电影/连续剧/动漫/综艺纪录/短剧/今日更新/推荐专题/排行榜
// 首页板块11个(抖音推荐/近期热门电影/专题列表/近期热门剧集/最近更新/日韩/欧美/港台/国产/动漫/综艺)
// 频道页板块+{电影/剧集/动漫/综艺纪录/短剧}库: /show/{id}-{类型}-{地区}-{语言}-{年份}-{排序}-{页}.html 子分类全量照站
// 今日更新 /label/new.html + /new/{页}.html; 推荐专题 /topic/home.html 9分组186专题; 排行榜 总/周/日 x 5分组
// 专题详情=本专题包含的影片作选集; 播放页内嵌 src 直链 m3u8(4K线网页为空降末位); 封面走 vres.crw279.com
import {dual, httpFull, isLegacy} from "../lib/dual.js";
const HOSTS=["https://www.dushe02.com","https://www.dushe03.com","https://www.dushe04.com","https://dushe02.com","https://dushe03.com","https://dushe04.com"];
const IMG="https://vres.crw279.com";
const UA="Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0],lastAttempts="",lastPlayErr="",searchToken="";
const TREE={"classes": [{"type_id": "home", "type_name": "首页"}, {"type_id": "1", "type_name": "电影"}, {"type_id": "2", "type_name": "连续剧"}, {"type_id": "3", "type_name": "动漫"}, {"type_id": "4", "type_name": "综艺纪录"}, {"type_id": "6", "type_name": "短剧"}, {"type_id": "new", "type_name": "今日更新"}, {"type_id": "topic", "type_name": "推荐专题"}, {"type_id": "rank", "type_name": "排行榜"}], "filters": {"home": [{"key": "sec", "name": "板块", "value": [{"n": "全部", "v": ""}, {"n": "抖音《毒舌电影》推荐", "v": "抖音《毒舌电影》推荐"}, {"n": "近期热门电影", "v": "近期热门电影"}, {"n": "专题列表", "v": "专题列表"}, {"n": "近期热门剧集", "v": "近期热门剧集"}, {"n": "最近更新", "v": "最近更新"}, {"n": "近期热门日韩剧", "v": "近期热门日韩剧"}, {"n": "近期热门欧美剧", "v": "近期热门欧美剧"}, {"n": "近期热门港台剧", "v": "近期热门港台剧"}, {"n": "近期热播国产剧", "v": "近期热播国产剧"}, {"n": "热播动漫", "v": "热播动漫"}, {"n": "热播综艺纪录", "v": "热播综艺纪录"}]}], "1": [{"key": "sec", "name": "板块", "value": [{"n": "电影首页", "v": ""}, {"n": "最新上线", "v": "最新上线"}, {"n": "热门推荐", "v": "热门推荐"}, {"n": "最近更新", "v": "最近更新"}, {"n": "电影库", "v": "lib"}]}, {"key": "type", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "剧情", "v": "剧情"}, {"n": "喜剧", "v": "喜剧"}, {"n": "动作", "v": "动作"}, {"n": "爱情", "v": "爱情"}, {"n": "恐怖", "v": "恐怖"}, {"n": "惊悚", "v": "惊悚"}, {"n": "犯罪", "v": "犯罪"}, {"n": "科幻", "v": "科幻"}, {"n": "悬疑", "v": "悬疑"}, {"n": "奇幻", "v": "奇幻"}, {"n": "冒险", "v": "冒险"}, {"n": "战争", "v": "战争"}, {"n": "历史", "v": "历史"}, {"n": "古装", "v": "古装"}, {"n": "家庭", "v": "家庭"}, {"n": "传记", "v": "传记"}, {"n": "武侠", "v": "武侠"}, {"n": "歌舞", "v": "歌舞"}, {"n": "短片", "v": "短片"}, {"n": "动画", "v": "动画"}, {"n": "儿童", "v": "儿童"}, {"n": "职场", "v": "职场"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "中国大陆"}, {"n": "香港", "v": "中国香港"}, {"n": "台湾", "v": "中国台湾"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "英国", "v": "英国"}, {"n": "法国", "v": "法国"}, {"n": "德国", "v": "德国"}, {"n": "印度", "v": "印度"}, {"n": "泰国", "v": "泰国"}, {"n": "丹麦", "v": "丹麦"}, {"n": "瑞典", "v": "瑞典"}, {"n": "巴西", "v": "巴西"}, {"n": "加拿大", "v": "加拿大"}, {"n": "俄罗斯", "v": "俄罗斯"}, {"n": "意大利", "v": "意大利"}, {"n": "比利时", "v": "比利时"}, {"n": "爱尔兰", "v": "爱尔兰"}, {"n": "西班牙", "v": "西班牙"}, {"n": "澳大利亚", "v": "澳大利亚"}, {"n": "其他", "v": "其他"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "英语", "v": "英语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "法语", "v": "法语"}, {"n": "其他", "v": "其他"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "10年代", "v": "2010_2019"}, {"n": "00年代", "v": "2000_2009"}, {"n": "90年代", "v": "1990_1999"}, {"n": "80年代", "v": "1980_1989"}, {"n": "更早", "v": "0_1979"}]}, {"key": "sort", "name": "排序", "value": [{"n": "综合", "v": "1"}, {"n": "最新", "v": "2"}, {"n": "最热", "v": "3"}, {"n": "评分", "v": "4"}]}], "2": [{"key": "sec", "name": "板块", "value": [{"n": "剧集首页", "v": ""}, {"n": "最新上线", "v": "最新上线"}, {"n": "热门推荐", "v": "热门推荐"}, {"n": "最近更新", "v": "最近更新"}, {"n": "剧集库", "v": "lib"}]}, {"key": "type", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "剧情", "v": "剧情"}, {"n": "爱情", "v": "爱情"}, {"n": "喜剧", "v": "喜剧"}, {"n": "犯罪", "v": "犯罪"}, {"n": "悬疑", "v": "悬疑"}, {"n": "古装", "v": "古装"}, {"n": "动作", "v": "动作"}, {"n": "家庭", "v": "家庭"}, {"n": "惊悚", "v": "惊悚"}, {"n": "奇幻", "v": "奇幻"}, {"n": "美剧", "v": "美剧"}, {"n": "科幻", "v": "科幻"}, {"n": "历史", "v": "历史"}, {"n": "战争", "v": "战争"}, {"n": "韩剧", "v": "韩剧"}, {"n": "武侠", "v": "武侠"}, {"n": "言情", "v": "言情"}, {"n": "恐怖", "v": "恐怖"}, {"n": "冒险", "v": "冒险"}, {"n": "都市", "v": "都市"}, {"n": "职场", "v": "职场"}]}, {"key": "area", "name": "地区", "value": [{"n": "地区", "v": ""}, {"n": "大陆", "v": "中国大陆"}, {"n": "香港", "v": "中国香港"}, {"n": "韩国", "v": "韩国"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "法国", "v": "法国"}, {"n": "英国", "v": "英国"}, {"n": "德国", "v": "德国"}, {"n": "台湾", "v": "中国台湾"}, {"n": "泰国", "v": "泰国"}, {"n": "印度", "v": "印度"}, {"n": "其他", "v": "其他"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "英语", "v": "英语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "法语", "v": "法语"}, {"n": "其他", "v": "其他"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "10年代", "v": "2010_2019"}, {"n": "00年代", "v": "2000_2009"}, {"n": "90年代", "v": "1990_1999"}, {"n": "80年代", "v": "1980_1989"}, {"n": "更早", "v": "0_1979"}]}, {"key": "sort", "name": "排序", "value": [{"n": "综合", "v": "1"}, {"n": "最新", "v": "2"}, {"n": "最热", "v": "3"}, {"n": "评分", "v": "4"}]}], "3": [{"key": "sec", "name": "板块", "value": [{"n": "动漫首页", "v": ""}, {"n": "大陆动漫", "v": "大陆动漫"}, {"n": "日本动漫", "v": "日本动漫"}, {"n": "港台动漫", "v": "港台动漫"}, {"n": "动态漫画", "v": "动态漫画"}, {"n": "动漫库", "v": "lib"}]}, {"key": "type", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动态漫画", "v": "动态漫画"}, {"n": "剧情", "v": "剧情"}, {"n": "动画", "v": "动画"}, {"n": "喜剧", "v": "喜剧"}, {"n": "冒险", "v": "冒险"}, {"n": "动作", "v": "动作"}, {"n": "奇幻", "v": "奇幻"}, {"n": "科幻", "v": "科幻"}, {"n": "儿童", "v": "儿童"}, {"n": "搞笑", "v": "搞笑"}, {"n": "爱情", "v": "爱情"}, {"n": "家庭", "v": "家庭"}, {"n": "短片", "v": "短片"}, {"n": "热血", "v": "热血"}, {"n": "益智", "v": "益智"}, {"n": "悬疑", "v": "悬疑"}, {"n": "经典", "v": "经典"}, {"n": "校园", "v": "校园"}, {"n": "Anime", "v": "Anime"}, {"n": "运动", "v": "运动"}, {"n": "亲子", "v": "亲子"}, {"n": "青春", "v": "青春"}, {"n": "恋爱", "v": "恋爱"}, {"n": "武侠", "v": "武侠"}, {"n": "惊悚", "v": "惊悚"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "日本", "v": "日本"}, {"n": "大陆", "v": "中国大陆"}, {"n": "台湾", "v": "中国台湾"}, {"n": "美国", "v": "美国"}, {"n": "香港", "v": "中国香港"}, {"n": "韩国", "v": "韩国"}, {"n": "英国", "v": "英国"}, {"n": "法国", "v": "法国"}, {"n": "德国", "v": "德国"}, {"n": "印度", "v": "印度"}, {"n": "泰国", "v": "泰国"}, {"n": "丹麦", "v": "丹麦"}, {"n": "瑞典", "v": "瑞典"}, {"n": "巴西", "v": "巴西"}, {"n": "加拿大", "v": "加拿大"}, {"n": "俄罗斯", "v": "俄罗斯"}, {"n": "意大利", "v": "意大利"}, {"n": "比利时", "v": "比利时"}, {"n": "爱尔兰", "v": "爱尔兰"}, {"n": "西班牙", "v": "西班牙"}, {"n": "澳大利亚", "v": "澳大利亚"}, {"n": "其他", "v": "其他"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "英语", "v": "英语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "法语", "v": "法语"}, {"n": "其他", "v": "其他"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "10年代", "v": "2010_2019"}, {"n": "00年代", "v": "2000_2009"}, {"n": "90年代", "v": "1990_1999"}, {"n": "80年代", "v": "1980_1989"}, {"n": "更早", "v": "0_1979"}]}, {"key": "sort", "name": "排序", "value": [{"n": "综合", "v": "1"}, {"n": "最新", "v": "2"}, {"n": "最热", "v": "3"}, {"n": "评分", "v": "4"}]}], "4": [{"key": "sec", "name": "板块", "value": [{"n": "综艺纪录首页", "v": ""}, {"n": "大陆综艺", "v": "大陆综艺"}, {"n": "韩国综艺", "v": "韩国综艺"}, {"n": "台湾综艺", "v": "台湾综艺"}, {"n": "香港综艺", "v": "香港综艺"}, {"n": "综艺纪录库", "v": "lib"}]}, {"key": "type", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "纪录", "v": "纪录"}, {"n": "真人秀", "v": "真人秀"}, {"n": "记录", "v": "记录"}, {"n": "脱口秀", "v": "脱口秀"}, {"n": "剧情", "v": "剧情"}, {"n": "历史", "v": "历史"}, {"n": "喜剧", "v": "喜剧"}, {"n": "传记", "v": "传记"}, {"n": "相声", "v": "相声"}, {"n": "节目", "v": "节目"}, {"n": "歌舞", "v": "歌舞"}, {"n": "冒险", "v": "冒险"}, {"n": "运动", "v": "运动"}, {"n": "Season", "v": "Season"}, {"n": "犯罪", "v": "犯罪"}, {"n": "短片", "v": "短片"}, {"n": "搞笑", "v": "搞笑"}, {"n": "晚会", "v": "晚会"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "大陆", "v": "中国大陆"}, {"n": "香港", "v": "中国香港"}, {"n": "台湾", "v": "中国台湾"}, {"n": "美国", "v": "美国"}, {"n": "日本", "v": "日本"}, {"n": "韩国", "v": "韩国"}, {"n": "其他", "v": "其他"}]}, {"key": "lang", "name": "语言", "value": [{"n": "全部", "v": ""}, {"n": "国语", "v": "国语"}, {"n": "粤语", "v": "粤语"}, {"n": "英语", "v": "英语"}, {"n": "日语", "v": "日语"}, {"n": "韩语", "v": "韩语"}, {"n": "法语", "v": "法语"}, {"n": "其他", "v": "其他"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "10年代", "v": "2010_2019"}, {"n": "00年代", "v": "2000_2009"}, {"n": "90年代", "v": "1990_1999"}, {"n": "80年代", "v": "1980_1989"}, {"n": "更早", "v": "0_1979"}]}, {"key": "sort", "name": "排序", "value": [{"n": "综合", "v": "1"}, {"n": "最新", "v": "2"}, {"n": "最热", "v": "3"}, {"n": "评分", "v": "4"}]}], "6": [{"key": "sec", "name": "板块", "value": [{"n": "短剧首页", "v": ""}, {"n": "最新上线", "v": "最新上线"}, {"n": "排行榜", "v": "排行榜"}, {"n": "最近更新", "v": "最近更新"}, {"n": "短剧库", "v": "lib"}]}, {"key": "type", "name": "类型", "value": [{"n": "类型", "v": ""}, {"n": "王爷太子", "v": "王爷太子"}, {"n": "霸道总裁", "v": "霸道总裁"}, {"n": "屌丝逆袭", "v": "屌丝逆袭"}, {"n": "赘婿系列", "v": "赘婿系列"}, {"n": "重生系列", "v": "重生系列"}, {"n": "穿越短剧", "v": "穿越短剧"}, {"n": "美女总裁", "v": "美女总裁"}, {"n": "娇妻系列", "v": "娇妻系列"}, {"n": "龙王系列", "v": "龙王系列"}, {"n": "都市言情", "v": "都市言情"}, {"n": "逆袭", "v": "逆袭"}, {"n": "甜宠", "v": "甜宠"}, {"n": "虐恋", "v": "虐恋"}, {"n": "穿越", "v": "穿越"}, {"n": "重生", "v": "重生"}, {"n": "剧情", "v": "剧情"}, {"n": "科幻", "v": "科幻"}, {"n": "武侠", "v": "武侠"}, {"n": "爱情", "v": "爱情"}, {"n": "动作", "v": "动作"}, {"n": "战争", "v": "战争"}, {"n": "冒险", "v": "冒险"}, {"n": "其它", "v": "其它"}]}, {"key": "sort", "name": "排序", "value": [{"n": "综合", "v": "1"}, {"n": "最新", "v": "2"}, {"n": "最热", "v": "3"}]}], "topic": [{"key": "grp", "name": "分组", "value": [{"n": "全部", "v": ""}, {"n": "剧集排行", "v": "剧集排行"}, {"n": "豆瓣", "v": "豆瓣"}, {"n": "票房冠军", "v": "票房冠军"}, {"n": "电影排行", "v": "电影排行"}, {"n": "奥斯卡金像奖", "v": "奥斯卡金像奖"}, {"n": "年度剧集", "v": "年度剧集"}, {"n": "高分剧集", "v": "高分剧集"}, {"n": "老片剧集", "v": "老片剧集"}, {"n": "日漫新番", "v": "日漫新番"}]}], "rank": [{"key": "tab", "name": "榜单", "value": [{"n": "总榜单", "v": "index"}, {"n": "周榜单", "v": "week"}, {"n": "日榜单", "v": "day"}]}, {"key": "grp", "name": "分组", "value": [{"n": "全部", "v": ""}, {"n": "电影总榜", "v": "0"}, {"n": "剧集总榜", "v": "1"}, {"n": "动漫总榜", "v": "2"}, {"n": "综艺纪录总榜", "v": "3"}, {"n": "短剧总榜", "v": "4"}]}]}};
const CLASSES=TREE.classes,FILTERS=TREE.filters;
const cache={};
function decode(s){return String(s||"").replace(/&#(\d+);/g,function(m,n){return String.fromCharCode(+n);}).replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").trim();}
function strip(s){return decode(String(s||"").replace(/<[^>]+>/g," ").replace(/\s+/g," "));}
function errText(e){const s=String(e&&e.message||e||"未知错误").replace(/</g,"‹").replace(/>/g,"›");return(s.length>140?s.slice(0,140):s)+(lastAttempts?" ["+lastAttempts+"]":"");}
function diagItem(stage,e){return{vod_id:"dushe-diag",vod_name:"⚠ 毒舌电影请求失败（截图发我）",vod_pic:"",vod_remarks:stage+": "+errText(e)};}
function diagPage(stage,e){return{list:[diagItem(stage,e)],page:1,pagecount:1,limit:24,total:1};}
function emptyPage(pg){const p=Math.max(1,parseInt(pg)||1);return{list:[],page:p,pagecount:p,limit:24,total:0};}
function parseExtend(x){if(!x)return{};if(typeof x==="string"){try{return JSON.parse(x)||{};}catch(e){return{};}}return x;}
function garbled(s){const h=String(s||"").slice(0,260);let b=0;for(let i=0;i<h.length;i++){const c=h.charCodeAt(i);if(c===0xFFFD||(c<32&&c!==10&&c!==13&&c!==9))b++;}return b>4;}
async function fetchUrl(url,budgetMs){
 const t0=Date.now();
 const headers={"User-Agent":UA,"Accept-Encoding":"identity","Accept":"text/html,*/*;q=0.8","Accept-Language":"zh-CN,zh;q=0.9","Referer":goodHost+"/"};
 const opts={headers:headers,timeout:budgetMs||9000};
 let r=await httpFull(url,opts);
 if(r.code<400&&garbled(r.content)){const h2=Object.assign({},headers);delete h2["Accept-Encoding"];r=await httpFull(url,Object.assign({},opts,{headers:h2}));}
 lastAttempts=url.replace(/^https?:\/\//,"").slice(0,50)+":"+r.code+"/"+(Date.now()-t0)+"ms";
 if(r.code>=400)throw new Error("HTTP "+r.code);
 if(!r.content||r.content.length<200)throw new Error("空响应 len="+(r.content||"").length);
 return r.content;
}
async function fetchPath(path,budgetMs,useCache){
 if(useCache&&cache[path]&&Date.now()-cache[path].t<180000)return cache[path].html;
 const budget=budgetMs||9000,deadline=Date.now()+budget;
 const hosts=[goodHost].concat(HOSTS.filter(function(h){return h!==goodHost;}));
 // 备用域名自动测速: 新壳并行竞速(硬截止)取最快胜出并记住; 旧壳同步串行短超时逐个试,胜出记住
 if(!isLegacy()){
  const raceHosts=hosts.slice(0,3);
  const attempts=raceHosts.map(function(h){
   return fetchUrl(h+path,budget).then(function(html){return{host:h,html:html};});
  });
  const winner=await new Promise(function(resolve){
   let settled=0,lastErr=null,done=false;
   const timer=setTimeout(function(){if(!done){done=true;resolve({err:lastErr||new Error("竞速超时")});}},budget);
   attempts.forEach(function(p){
    p.then(function(r){if(!done){done=true;clearTimeout(timer);resolve(r);}},
     function(e){lastErr=e;settled++;if(settled>=attempts.length&&!done){done=true;clearTimeout(timer);resolve({err:lastErr});}});
   });
  });
  if(winner&&winner.html){goodHost=winner.host;if(useCache)cache[path]={t:Date.now(),html:winner.html};return winner.html;}
  // 竞速全败再串行兜底其余域名
  let lastErr=winner&&winner.err;
  for(let i=3;i<hosts.length;i++){
   const remain=deadline-Date.now();if(remain<700)break;
   try{const html=await fetchUrl(hosts[i]+path,Math.max(700,remain));goodHost=hosts[i];if(useCache)cache[path]={t:Date.now(),html:html};return html;}
   catch(e){lastErr=e;}
  }
  throw lastErr||new Error("请求失败");
 }
 let lastErr=null;
 for(let i=0;i<hosts.length;i++){
  const remain=deadline-Date.now();if(remain<700)break;
  const perHost=i===0?remain:Math.min(remain,3500);
  try{const html=await fetchUrl(hosts[i]+path,Math.max(700,perHost));goodHost=hosts[i];if(useCache)cache[path]={t:Date.now(),html:html};return html;}
  catch(e){lastErr=e;}
 }
 throw lastErr||new Error("请求失败");
}
function picUrl(p){
 p=decode(p);if(!p||p.indexOf("placeholder")>=0)return"";
 if(/^https?:\/\//.test(p))return p.replace(/^http:/,"https:");
 if(p.charAt(0)==="/")return IMG+p;
 return IMG+"/"+p;
}
function firstPic(body){
 const pre=/data-original="([^"]+)"/g;let pm;
 while((pm=pre.exec(body))){const pic=picUrl(pm[1]);if(pic)return pic;}
 return"";
}
function parseCards(html){
 const list=[],seen={};
 const re=/<a href="\/detail\/(\d+)\.html" class="v-item">([\s\S]*?)<\/a>/g;let m;
 while((m=re.exec(html))){
  if(seen[m[1]])continue;seen[m[1]]=1;
  const titles=[];const tre=/class="v-item-title"(?:\s+style="display: none")?>([^<]+)</g;let tm;
  while((tm=tre.exec(m[2]))){const t=decode(tm[1]);if(t&&!/kekys|可可影视/i.test(t))titles.push(t);}
  const remM=/class="v-item-bottom">([\s\S]*?)<\/div>/.exec(m[2]);
  if(titles.length)list.push({vod_id:m[1],vod_name:titles[0],vod_pic:firstPic(m[2]),vod_remarks:remM?strip(remM[1]):""});
 }
 if(!list.length){
  const re2=/<a href="\/detail\/(\d+)\.html" class="search-result-item">([\s\S]*?)<\/a>/g;let m2;
  while((m2=re2.exec(html))){
   if(seen[m2[1]])continue;seen[m2[1]]=1;
   const altM=/alt="([^"]+)"/.exec(m2[2]);
   if(altM)list.push({vod_id:m2[1],vod_name:decode(altM[1]),vod_pic:firstPic(m2[2]),vod_remarks:""});
  }
 }
 return list;
}
function parseTopicCards(html){
 const list=[],seen={};
 const re=/<a[^>]+href="(\/topic\/(?:detail|timeline)\/[^"]+)"[^>]*class="h-item">([\s\S]*?)<\/a>/g;let m;
 while((m=re.exec(html))){
  if(seen[m[1]])continue;seen[m[1]]=1;
  const tM=/class="h-item-title"[^>]*>([^<]+)</.exec(m[2]);
  const name=tM?decode(tM[1]):"";
  if(name)list.push({vod_id:"t:"+m[1],vod_name:name.replace(/^最新\s+/,""),vod_pic:firstPic(m[2]),vod_remarks:"专题"});
 }
 return list;
}
function sectionChunk(html,sec){
 const parts=html.split(/section-header-title">/);
 for(let i=1;i<parts.length;i++){if(parts[i].indexOf(sec)===0)return parts[i];}
 return "";
}
function pageSlice(all,page,stage){
 const slice=all.slice((page-1)*24,page*24);
 if(!slice.length)return page>1?emptyPage(page):diagPage(stage,new Error("无结果"));
 return{list:slice,page:page,pagecount:Math.max(page,Math.ceil(all.length/24)),limit:24,total:all.length};
}
function parseRank(html,grp){
 const groups=html.split(/rank-item-header-title">/).slice(1);
 const list=[];
 groups.forEach(function(g,gi){
  if(grp!==""&&String(gi)!==String(grp))return;
  const head=strip(g.slice(0,g.indexOf("</div>")));
  const re=/<a href="\/detail\/(\d+)\.html" class="rank-row">([\s\S]*?)<\/a>/g;let m;
  while((m=re.exec(g))){
   const tM=/rank-row-title">([^<]+)</.exec(m[2]);
   const sM=/rank-row-sub-title">([^<]+)</.exec(m[2]);
   const nM=/rank-row-num">(\d+)</.exec(m[2]);
   if(tM)list.push({vod_id:m[1],vod_name:decode(tM[1]),vod_pic:"",vod_remarks:(head?head+" ":"")+(nM?"第"+nM[1]+"名 ":"")+(sM?decode(sM[1]):"")});
  }
 });
 return list;
}
function parseTopicGroups(html,grp){
 // tab-item-label 分组名 后跟 h-item 专题卡,按出现顺序切分
 const events=[];let m;
 const gre=/tab-item-label">([^<]+)</g;
 while((m=gre.exec(html)))events.push({pos:m.index,grp:decode(m[1])});
 if(!grp)return parseTopicCards(html);
 for(let i=0;i<events.length;i++){
  if(events[i].grp===grp){
   const end=i+1<events.length?events[i+1].pos:html.length;
   return parseTopicCards(html.slice(events[i].pos,end));
  }
 }
 return[];
}
const logic={
 async homeContent(){return{class:CLASSES,filters:FILTERS};},
 async homeVideoContent(){return{list:[]};},
 async categoryContent(tid,pg,filter,extend){
  const page=Math.max(1,parseInt(pg)||1);
  const ext=parseExtend(extend);
  const id=String(tid||"home");
  try{
   if(id==="home"){
    const html=await fetchPath("/",9000,true);
    const sec=ext.sec||"";
    if(sec==="专题列表")return pageSlice(parseTopicCards(sectionChunk(html,sec)),page,"首页");
    if(sec)return pageSlice(parseCards(sectionChunk(html,sec)),page,"首页");
    const all=parseCards(html);
    return pageSlice(all,page,"首页");
   }
   if(id==="new"){
    const path=page<=1?"/label/new.html":"/new/"+page+".html";
    const html=await fetchPath(path,9000,true);
    const list=parseCards(html);
    if(!list.length)return page>1?emptyPage(page):diagPage("今日更新",new Error("无结果"));
    return{list:list,page:page,pagecount:999,limit:24,total:9999};
   }
   if(id==="topic"){
    const html=await fetchPath("/topic/home.html",9000,true);
    return pageSlice(parseTopicGroups(html,ext.grp||""),page,"推荐专题");
   }
   if(id==="rank"){
    const tab=/^(index|week|day)$/.test(ext.tab||"")?ext.tab:"index";
    const html=await fetchPath("/ranking/"+tab+".html",9000,true);
    return pageSlice(parseRank(html,ext.grp||""),page,"排行榜");
   }
   // 频道 1/2/3/4/6
   const sec=ext.sec||"";
   const hasShow=!!(ext.type||ext.area||ext.lang||ext.year)||(ext.sort&&ext.sort!=="1");
   if(sec==="lib"||(!sec&&hasShow)){
    const enc=function(v){return encodeURIComponent(v||"");};
    const path="/show/"+id+"-"+enc(ext.type)+"-"+enc(ext.area)+"-"+enc(ext.lang)+"-"+enc(ext.year)+"-"+(ext.sort||"3")+"-"+page+".html";
    const html=await fetchPath(path,9000,true);
    const list=parseCards(html);
    if(!list.length)return page>1?emptyPage(page):diagPage("分类",new Error("无结果"));
    return{list:list,page:page,pagecount:999,limit:list.length,total:9999};
   }
   const html=await fetchPath("/channel/"+id+".html",9000,true);
   if(sec)return pageSlice(parseCards(sectionChunk(html,sec)),page,"分类");
   return pageSlice(parseCards(html),page,"分类");
  }catch(e){return page>1?emptyPage(page):diagPage("分类",e);}
 },
 async detailContent(ids){
  const vid=String(Array.isArray(ids)?ids[0]:ids||"").trim();
  try{
   if(vid.indexOf("t:")===0){
    const path=vid.slice(2);
    if(!/^\/topic\/(detail|timeline)\/[\d-]+\.html$/.test(path))throw new Error("专题id非法");
    const html=await fetchPath(path,9000,true);
    const films=parseCards(html);
    if(!films.length)throw new Error("专题无影片");
    const tM=/class="[^"]*topic[^"]*title[^"]*"[^>]*>([^<]+)</.exec(html);
    return{list:[{vod_id:vid,vod_name:tM?decode(tM[1]):"专题",vod_pic:films[0].vod_pic,
     vod_remarks:films.length+"部影片",vod_content:"本专题包含的影片",
     vod_play_from:"本专题包含的影片",
     vod_play_url:films.map(function(f){return f.vod_name.replace(/[$#]/g," ")+"$d:"+f.vod_id;}).join("#")}]};
   }
   if(!/^\d+$/.test(vid))throw new Error("详情id非法: "+vid);
   const html=await fetchPath("/detail/"+vid+".html",9000);
   const titleM=/<title>([^-<]+)-/.exec(html);
   const labels=[];const lre=/source-item-label">([^<]+)</g;let lm;
   while((lm=lre.exec(html)))labels.push(decode(lm[1]));
   const lists=[];const parts=html.split(/<div class="episode-list"/);
   for(let i=1;i<parts.length;i++){
    const eps=[];const ere=/<a\s+href="(\/play\/[^"]+)"\s+class="episode-item"[^>]*>\s*<span>([^<]*)<\/span>/g;let em;
    while((em=ere.exec(parts[i])))eps.push(decode(em[2]).replace(/[$#]/g," ")+"$"+em[1]);
    if(eps.length)lists.push(eps);
   }
   if(!lists.length)throw new Error("详情无选集");
   let lines=lists.map(function(eps,i){return{name:labels[i]||("线路"+(i+1)),eps:eps};});
   lines.sort(function(a,b){return(/4K/i.test(a.name)?1:0)-(/4K/i.test(b.name)?1:0);});
   const meta=[];const mre=/(导演|主演|类型|地区|年份)[:：]\s*([^<]{1,60})/g;let mm;
   while((mm=mre.exec(html))&&meta.length<5)meta.push(mm[1]+": "+decode(mm[2]));
   let content=meta.join(" ").slice(0,600);
   if(lastPlayErr)content="[上次播放失败: "+lastPlayErr+"] "+content;
   return{list:[{vod_id:vid,vod_name:titleM?decode(titleM[1]):("毒舌电影 "+vid),vod_pic:firstPic(html),
    vod_remarks:lines.length+"条线路",vod_content:content,
    vod_play_from:lines.map(function(l){return l.name;}).join("$$$"),
    vod_play_url:lines.map(function(l){return l.eps.join("#");}).join("$$$")}]};
  }catch(e){
   const d=diagItem("详情",e);d.vod_content=d.vod_remarks;d.vod_play_from="诊断";d.vod_play_url="失败$dushe-diag";
   return{list:[d]};
  }
 },
 async searchContent(wd,quick,pg){
  const keyword=String(wd||"").trim();
  const page=Math.max(1,parseInt(pg)||1);
  if(!keyword||page>1)return emptyPage(page);
  const isQuick=quick===true||quick===1||quick==="1"||quick==="true";
  try{
   const budget=isQuick?4500:9000;
   if(!searchToken){
    const home=await fetchPath("/",Math.min(4500,budget),true);
    const tm=/name="t" value="([^"]+)"/.exec(home);
    if(tm)searchToken=tm[1];
   }
   const html=await fetchPath("/search?k="+encodeURIComponent(keyword)+"&t="+encodeURIComponent(searchToken),budget);
   const all=parseCards(html);
   if(!all.length){searchToken="";return isQuick?emptyPage(page):diagPage("搜索",new Error("无结果"));}
   return{list:all.slice(0,60),page:1,pagecount:1,limit:60,total:all.length};
  }catch(e){searchToken="";return isQuick?emptyPage(page):diagPage("搜索",e);}
 },
 async playerContent(flag,id){
  let path=String(id||"").trim();
  try{
   if(path.indexOf("d:")===0){
    const vid=path.slice(2);
    if(!/^\d+$/.test(vid))throw new Error("影片id非法");
    const dhtml=await fetchPath("/detail/"+vid+".html",4500);
    const labels=[];const lre=/source-item-label">([^<]+)</g;let lm;
    while((lm=lre.exec(dhtml)))labels.push(decode(lm[1]));
    const parts=dhtml.split(/<div class="episode-list"/);
    let chosen="";
    for(let i=1;i<parts.length;i++){
     const em=/<a\s+href="(\/play\/[^"]+)"\s+class="episode-item"/.exec(parts[i]);
     if(em&&!/4K/i.test(labels[i-1]||"")){chosen=em[1];break;}
     if(em&&!chosen)chosen=em[1];
    }
    if(!chosen)throw new Error("该影片无选集");
    path=chosen;
   }
   if(!/^\/play\/[\d-]+\.html$/.test(path))throw new Error("选集id非法: "+path.slice(0,60));
   const html=await fetchPath(path,9000);
   const m=/src:\s*"(https?:\/\/[^"]+)"/.exec(html);
   if(!m)throw new Error("该线路网页端无直链(APP专线),请切换其它线路");
   lastPlayErr="";
   return{parse:0,jx:0,url:m[1],header:{"User-Agent":UA,"Referer":goodHost+"/"}};
  }catch(e){
   lastPlayErr=errText(e);
   return{parse:0,jx:0,url:"",msg:"毒舌电影播放失败: "+lastPlayErr};
  }
 },
 proxy(){return[200,"image/png","iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",{"Cache-Control":"no-store"},1];}
};
export default dual(logic);
