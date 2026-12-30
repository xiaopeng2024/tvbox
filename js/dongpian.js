// 懂片帝 dongpian9.com TVBox JS 源 (2026-12-30)
// 大类照站: 大家都在看/电影/电视剧/短剧/动漫/综艺/纪录片/体育; 筛选 排序3/地区11/年份13/类型21
// 同源 /v1 API + HMAC-SHA256 签名(密钥运行时从 bundle 提取缓存); 备用 dongpian6/8/10/7 自动测速选最快
// 注: CloudFront 按国家拦助手出口(403), 真实列表/播放未在此实测, 待真机
const HOSTS=["https://dongpian9.com","https://dongpian6.com","https://dongpian8.com","https://dongpian10.com","https://dongpian7.com","https://www.dongpian9.com"];
const NAME="懂片帝",DIAG="dongpian-diag";
const TREE={"classes": [{"type_id": "trend", "type_name": "大家都在看"}, {"type_id": "movie", "type_name": "电影"}, {"type_id": "series", "type_name": "电视剧"}, {"type_id": "short_drama", "type_name": "短剧"}, {"type_id": "anime", "type_name": "动漫"}, {"type_id": "variety", "type_name": "综艺"}, {"type_id": "documentary", "type_name": "纪录片"}, {"type_id": "sports", "type_name": "体育"}], "filters": {"trend": [{"key": "window", "name": "周期", "value": [{"n": "今日", "v": "day"}, {"n": "本周", "v": "week"}]}], "movie": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": "latest"}, {"n": "日榜", "v": "trending_day"}, {"n": "周榜", "v": "trending_week"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国大陆", "v": "中国大陆"}, {"n": "美国", "v": "美国"}, {"n": "韩国", "v": "韩国"}, {"n": "日本", "v": "日本"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "英国", "v": "英国"}, {"n": "泰国", "v": "泰国"}, {"n": "法国", "v": "法国"}, {"n": "印度", "v": "印度"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}]}, {"key": "genre", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "悬疑", "v": "悬疑"}, {"n": "科幻", "v": "科幻"}, {"n": "恐怖", "v": "恐怖"}, {"n": "剧情", "v": "剧情"}, {"n": "战争", "v": "战争"}, {"n": "犯罪", "v": "犯罪"}, {"n": "奇幻", "v": "奇幻"}, {"n": "冒险", "v": "冒险"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "历史", "v": "历史"}, {"n": "音乐", "v": "音乐"}, {"n": "运动", "v": "运动"}, {"n": "灾难", "v": "灾难"}, {"n": "青春", "v": "青春"}, {"n": "古装", "v": "古装"}, {"n": "惊悚", "v": "惊悚"}]}], "series": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": "latest"}, {"n": "日榜", "v": "trending_day"}, {"n": "周榜", "v": "trending_week"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国大陆", "v": "中国大陆"}, {"n": "美国", "v": "美国"}, {"n": "韩国", "v": "韩国"}, {"n": "日本", "v": "日本"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "英国", "v": "英国"}, {"n": "泰国", "v": "泰国"}, {"n": "法国", "v": "法国"}, {"n": "印度", "v": "印度"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}]}, {"key": "genre", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "悬疑", "v": "悬疑"}, {"n": "科幻", "v": "科幻"}, {"n": "恐怖", "v": "恐怖"}, {"n": "剧情", "v": "剧情"}, {"n": "战争", "v": "战争"}, {"n": "犯罪", "v": "犯罪"}, {"n": "奇幻", "v": "奇幻"}, {"n": "冒险", "v": "冒险"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "历史", "v": "历史"}, {"n": "音乐", "v": "音乐"}, {"n": "运动", "v": "运动"}, {"n": "灾难", "v": "灾难"}, {"n": "青春", "v": "青春"}, {"n": "古装", "v": "古装"}, {"n": "惊悚", "v": "惊悚"}]}], "short_drama": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": "latest"}, {"n": "日榜", "v": "trending_day"}, {"n": "周榜", "v": "trending_week"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国大陆", "v": "中国大陆"}, {"n": "美国", "v": "美国"}, {"n": "韩国", "v": "韩国"}, {"n": "日本", "v": "日本"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "英国", "v": "英国"}, {"n": "泰国", "v": "泰国"}, {"n": "法国", "v": "法国"}, {"n": "印度", "v": "印度"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}]}, {"key": "genre", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "悬疑", "v": "悬疑"}, {"n": "科幻", "v": "科幻"}, {"n": "恐怖", "v": "恐怖"}, {"n": "剧情", "v": "剧情"}, {"n": "战争", "v": "战争"}, {"n": "犯罪", "v": "犯罪"}, {"n": "奇幻", "v": "奇幻"}, {"n": "冒险", "v": "冒险"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "历史", "v": "历史"}, {"n": "音乐", "v": "音乐"}, {"n": "运动", "v": "运动"}, {"n": "灾难", "v": "灾难"}, {"n": "青春", "v": "青春"}, {"n": "古装", "v": "古装"}, {"n": "惊悚", "v": "惊悚"}]}], "anime": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": "latest"}, {"n": "日榜", "v": "trending_day"}, {"n": "周榜", "v": "trending_week"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国大陆", "v": "中国大陆"}, {"n": "美国", "v": "美国"}, {"n": "韩国", "v": "韩国"}, {"n": "日本", "v": "日本"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "英国", "v": "英国"}, {"n": "泰国", "v": "泰国"}, {"n": "法国", "v": "法国"}, {"n": "印度", "v": "印度"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}]}, {"key": "genre", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "悬疑", "v": "悬疑"}, {"n": "科幻", "v": "科幻"}, {"n": "恐怖", "v": "恐怖"}, {"n": "剧情", "v": "剧情"}, {"n": "战争", "v": "战争"}, {"n": "犯罪", "v": "犯罪"}, {"n": "奇幻", "v": "奇幻"}, {"n": "冒险", "v": "冒险"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "历史", "v": "历史"}, {"n": "音乐", "v": "音乐"}, {"n": "运动", "v": "运动"}, {"n": "灾难", "v": "灾难"}, {"n": "青春", "v": "青春"}, {"n": "古装", "v": "古装"}, {"n": "惊悚", "v": "惊悚"}]}], "variety": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": "latest"}, {"n": "日榜", "v": "trending_day"}, {"n": "周榜", "v": "trending_week"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国大陆", "v": "中国大陆"}, {"n": "美国", "v": "美国"}, {"n": "韩国", "v": "韩国"}, {"n": "日本", "v": "日本"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "英国", "v": "英国"}, {"n": "泰国", "v": "泰国"}, {"n": "法国", "v": "法国"}, {"n": "印度", "v": "印度"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}]}, {"key": "genre", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "悬疑", "v": "悬疑"}, {"n": "科幻", "v": "科幻"}, {"n": "恐怖", "v": "恐怖"}, {"n": "剧情", "v": "剧情"}, {"n": "战争", "v": "战争"}, {"n": "犯罪", "v": "犯罪"}, {"n": "奇幻", "v": "奇幻"}, {"n": "冒险", "v": "冒险"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "历史", "v": "历史"}, {"n": "音乐", "v": "音乐"}, {"n": "运动", "v": "运动"}, {"n": "灾难", "v": "灾难"}, {"n": "青春", "v": "青春"}, {"n": "古装", "v": "古装"}, {"n": "惊悚", "v": "惊悚"}]}], "documentary": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": "latest"}, {"n": "日榜", "v": "trending_day"}, {"n": "周榜", "v": "trending_week"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国大陆", "v": "中国大陆"}, {"n": "美国", "v": "美国"}, {"n": "韩国", "v": "韩国"}, {"n": "日本", "v": "日本"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "英国", "v": "英国"}, {"n": "泰国", "v": "泰国"}, {"n": "法国", "v": "法国"}, {"n": "印度", "v": "印度"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}]}, {"key": "genre", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "悬疑", "v": "悬疑"}, {"n": "科幻", "v": "科幻"}, {"n": "恐怖", "v": "恐怖"}, {"n": "剧情", "v": "剧情"}, {"n": "战争", "v": "战争"}, {"n": "犯罪", "v": "犯罪"}, {"n": "奇幻", "v": "奇幻"}, {"n": "冒险", "v": "冒险"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "历史", "v": "历史"}, {"n": "音乐", "v": "音乐"}, {"n": "运动", "v": "运动"}, {"n": "灾难", "v": "灾难"}, {"n": "青春", "v": "青春"}, {"n": "古装", "v": "古装"}, {"n": "惊悚", "v": "惊悚"}]}], "sports": [{"key": "sort", "name": "排序", "value": [{"n": "最新", "v": "latest"}, {"n": "日榜", "v": "trending_day"}, {"n": "周榜", "v": "trending_week"}]}, {"key": "area", "name": "地区", "value": [{"n": "全部", "v": ""}, {"n": "中国大陆", "v": "中国大陆"}, {"n": "美国", "v": "美国"}, {"n": "韩国", "v": "韩国"}, {"n": "日本", "v": "日本"}, {"n": "中国香港", "v": "中国香港"}, {"n": "中国台湾", "v": "中国台湾"}, {"n": "英国", "v": "英国"}, {"n": "泰国", "v": "泰国"}, {"n": "法国", "v": "法国"}, {"n": "印度", "v": "印度"}]}, {"key": "year", "name": "年份", "value": [{"n": "全部", "v": ""}, {"n": "2027", "v": "2027"}, {"n": "2026", "v": "2026"}, {"n": "2025", "v": "2025"}, {"n": "2024", "v": "2024"}, {"n": "2023", "v": "2023"}, {"n": "2022", "v": "2022"}, {"n": "2021", "v": "2021"}, {"n": "2020", "v": "2020"}, {"n": "2019", "v": "2019"}, {"n": "2018", "v": "2018"}, {"n": "2017", "v": "2017"}, {"n": "2016", "v": "2016"}]}, {"key": "genre", "name": "类型", "value": [{"n": "全部", "v": ""}, {"n": "动作", "v": "动作"}, {"n": "喜剧", "v": "喜剧"}, {"n": "爱情", "v": "爱情"}, {"n": "悬疑", "v": "悬疑"}, {"n": "科幻", "v": "科幻"}, {"n": "恐怖", "v": "恐怖"}, {"n": "剧情", "v": "剧情"}, {"n": "战争", "v": "战争"}, {"n": "犯罪", "v": "犯罪"}, {"n": "奇幻", "v": "奇幻"}, {"n": "冒险", "v": "冒险"}, {"n": "武侠", "v": "武侠"}, {"n": "家庭", "v": "家庭"}, {"n": "历史", "v": "历史"}, {"n": "音乐", "v": "音乐"}, {"n": "运动", "v": "运动"}, {"n": "灾难", "v": "灾难"}, {"n": "青春", "v": "青春"}, {"n": "古装", "v": "古装"}, {"n": "惊悚", "v": "惊悚"}]}]}};
const CLASSES=TREE.classes,FILTERS=TREE.filters;
const KIND={movie:"电影",series:"电视剧",short_drama:"短剧",anime:"动漫",variety:"综艺",documentary:"纪录片",sports:"体育"};
let signKey="";

import {dual, httpFull, isLegacy} from "../lib/dual.js";
const UA="Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0],lastAttempts="",lastPlayErr="";
const cache={};
function decode(s){return String(s||"").replace(/&#(\d+);/g,function(m,n){return String.fromCharCode(+n);}).replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").trim();}
function strip(s){return decode(String(s||"").replace(/<[^>]+>/g," ").replace(/\s+/g," "));}
function errText(e){const s=String(e&&e.message||e||"未知错误").replace(/</g,"‹").replace(/>/g,"›");return(s.length>140?s.slice(0,140):s)+(lastAttempts?" ["+lastAttempts+"]":"");}
function diagItem(stage,e){return{vod_id:DIAG,vod_name:"⚠ "+NAME+"请求失败（截图发我）",vod_pic:"",vod_remarks:stage+": "+errText(e)};}
function diagPage(pg,stage,e){return{list:[diagItem(stage,e)],page:pg||1,pagecount:pg||1,limit:24,total:1};}
function emptyPage(pg){const p=Math.max(1,parseInt(pg)||1);return{list:[],page:p,pagecount:p,limit:24,total:0};}
function parseExtend(x){if(!x)return{};if(typeof x==="string"){try{return JSON.parse(x)||{};}catch(e){return{};}}return x;}
function garbled(s){const h=String(s||"").slice(0,260);let b=0;for(let i=0;i<h.length;i++){const c=h.charCodeAt(i);if(c===0xFFFD||(c<32&&c!==10&&c!==13&&c!==9))b++;}return b>4;}
async function fetchUrl(url,budgetMs,opts){
 const t0=Date.now();opts=opts||{};
 const headers=Object.assign({"User-Agent":UA,"Accept-Encoding":"identity","Accept-Language":"zh-CN,zh;q=0.9"},opts.headers||{});
 const o={headers:headers,timeout:budgetMs||9000};
 if(opts.method)o.method=opts.method;
 if(opts.body!==undefined)o.body=opts.body;
 let r=await httpFull(url,o);
 if(r.code<400&&garbled(r.content)){const h2=Object.assign({},headers);delete h2["Accept-Encoding"];r=await httpFull(url,Object.assign({},o,{headers:h2}));}
 lastAttempts=url.replace(/^https?:\/\//,"").slice(0,60)+":"+r.code+"/"+(Date.now()-t0)+"ms";
 if(r.code>=400)throw new Error("HTTP "+r.code+" "+String(r.content||"").slice(0,80));
 if(!r.content||r.content.length<20)throw new Error("空响应 len="+(r.content||"").length);
 return r.content;
}
// 备用域名自动测速选最快: 新壳并行竞速硬截止记住胜出; 旧壳串行短超时
async function fetchPath(path,budgetMs,useCache,optsFn){
 if(useCache&&cache[path]&&Date.now()-cache[path].t<180000)return cache[path].html;
 const budget=budgetMs||9000,deadline=Date.now()+budget;
 const hosts=[goodHost].concat(HOSTS.filter(function(h){return h!==goodHost;}));
 function attempt(h,ms){return fetchUrl(h+path,ms,optsFn?optsFn(h):null).then(function(html){return{host:h,html:html};});}
 if(!isLegacy()){
  const raceHosts=hosts.slice(0,3);
  const attempts=raceHosts.map(function(h){return attempt(h,budget);});
  const winner=await new Promise(function(resolve){
   let settled=0,lastErr=null,done=false;
   const timer=setTimeout(function(){if(!done){done=true;resolve({err:lastErr||new Error("竞速超时")});}},budget);
   attempts.forEach(function(p){p.then(function(r){if(!done){done=true;clearTimeout(timer);resolve(r);}},
    function(e){lastErr=e;settled++;if(settled>=attempts.length&&!done){done=true;clearTimeout(timer);resolve({err:lastErr});}});});
  });
  if(winner&&winner.html){goodHost=winner.host;if(useCache)cache[path]={t:Date.now(),html:winner.html};return winner.html;}
  let lastErr=winner&&winner.err;
  for(let i=3;i<hosts.length;i++){const remain=deadline-Date.now();if(remain<700)break;
   try{const r=await attempt(hosts[i],Math.max(700,remain));goodHost=r.host;if(useCache)cache[path]={t:Date.now(),html:r.html};return r.html;}catch(e){lastErr=e;}}
  throw lastErr||new Error("请求失败");
 }
 let lastErr=null;
 for(let i=0;i<hosts.length;i++){const remain=deadline-Date.now();if(remain<700)break;
  try{const r=await attempt(hosts[i],Math.max(700,i===0?remain:Math.min(remain,3500)));goodHost=r.host;if(useCache)cache[path]={t:Date.now(),html:r.html};return r.html;}catch(e){lastErr=e;}}
 throw lastErr||new Error("请求失败");
}
function pageSlice(all,page,stage){
 const slice=all.slice((page-1)*24,page*24);
 if(!slice.length)return page>1?emptyPage(page):diagPage(page,stage,new Error("无结果"));
 return{list:slice,page:page,pagecount:page<Math.ceil(all.length/24)?999:page,limit:24,total:all.length};
}
const PROXY_PNG="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
var SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

function utf8Bytes(str) {
  var s = String(str == null ? "" : str);
  var out = [];
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      var c2 = s.charCodeAt(++i);
      var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return out;
}

function bytesToHex(bytes) {
  var s = "";
  for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
  return s;
}

function sha256Bytes(bytes) {
  var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  var msg = bytes.slice();
  var bitLen = msg.length * 8;
  msg.push(0x80);
  while (msg.length % 64 !== 56) msg.push(0);
  msg.push(0, 0, 0, 0, (bitLen >>> 24) & 0xff, (bitLen >>> 16) & 0xff, (bitLen >>> 8) & 0xff, bitLen & 0xff);

  var w = new Array(64);
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  for (var off = 0; off < msg.length; off += 64) {
    for (var i = 0; i < 16; i++) {
      var j = off + i * 4;
      w[i] = ((msg[j] << 24) | (msg[j + 1] << 16) | (msg[j + 2] << 8) | msg[j + 3]) >>> 0;
    }
    for (i = 16; i < 64; i++) {
      var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 64; i++) {
      var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      var ch = (e & f) ^ (~e & g);
      var t1 = (h + S1 + ch + SHA_K[i] + w[i]) >>> 0;
      var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      var maj = (a & b) ^ (a & c) ^ (b & c);
      var t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  var out = new Array(32);
  for (i = 0; i < 8; i++) {
    out[i * 4] = (H[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (H[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (H[i] >>> 8) & 0xff;
    out[i * 4 + 3] = H[i] & 0xff;
  }
  return out;
}

function hmacSha256Hex(key, msg) {
  var block = 64;
  var k = utf8Bytes(key);
  if (k.length > block) k = sha256Bytes(k);
  while (k.length < block) k.push(0);
  var ipad = [], opad = [];
  for (var i = 0; i < block; i++) { ipad.push(k[i] ^ 0x36); opad.push(k[i] ^ 0x5c); }
  return bytesToHex(sha256Bytes(opad.concat(sha256Bytes(ipad.concat(utf8Bytes(msg))))));
}


function qs(params){const p=[];for(const k in params){const v=params[k];if(v===undefined||v===null||v==="")continue;p.push(encodeURIComponent(k)+"="+encodeURIComponent(String(v)));}return p.join("&");}
function randomHex(n){let s="";while(s.length<n*2)s+=Math.floor(Math.random()*0x100000000).toString(16);return s.slice(0,n*2);}
async function ensureKey(budget){
 if(signKey)return signKey;
 const html=await fetchPath("/",budget||8000,true);
 const urls=[];const re=/(?:href|src)\s*=\s*["']([^"']*\/assets\/[A-Za-z0-9._\-\/]+\.js)["']/g;let m;
 while((m=re.exec(html))){let u=m[1];if(u.indexOf("//")===0)u="https:"+u;else if(u.charAt(0)==="/")u=goodHost+u;if(urls.indexOf(u)<0)urls.push(u);}
 urls.sort(function(a,b){function r(x){return /movie-card-runtime/i.test(x)?0:/runtime/i.test(x)?1:/\/main-/i.test(x)?2:3;}return r(a)-r(b);});
 for(let i=0;i<Math.min(6,urls.length);i++){
  try{const js=await fetchUrl(urls[i],8000);
   const mm=js.match(/"([0-9a-f]{64})"\.trim\(\)/)||js.match(/"([0-9a-f]{64})"/);
   if(mm){signKey=mm[1];return signKey;}}catch(e){}
 }
 throw new Error("未能从 bundle 提取签名密钥");
}
function signOpts(host,method,path,body){
 const ts=String(Date.now()),nonce=randomHex(16);
 const sig=hmacSha256Hex(signKey,method.toUpperCase()+"\n"+path+"\n"+ts+"\n"+nonce);
 const h={"Accept":"application/json","Origin":host,"Referer":host+"/",
  "X-AI-Movie-Site-Host":host.replace(/^https?:\/\//,""),
  "x-ai-movie-timestamp":ts,"x-ai-movie-nonce":nonce,"x-ai-movie-signature":sig};
 const o={headers:h};
 if(method==="POST"){o.method="post";o.body=JSON.stringify(body||{});h["Content-Type"]="application/json";}
 return o;
}
async function api(method,path,body,budget){
 await ensureKey(budget);
 const txt=await fetchPath(path,budget||8000,false,function(h){return signOpts(h,method,path,body);});
 try{return JSON.parse(txt);}catch(e){throw new Error("响应不是JSON: "+txt.slice(0,80));}
}
function toList(cards){
 const out=[],seen={};
 (cards||[]).forEach(function(c){
  if(!c||!c.id||seen[c.id])return;seen[c.id]=1;
  out.push({vod_id:String(c.id),vod_name:String(c.title||c.name||""),
   vod_pic:String(c.poster_url||c.poster||c.carousel_url||c.backdrop_url||""),
   vod_remarks:String(c.remarks||""),vod_year:c.year?String(c.year):"",vod_area:String(c.area||""),
   type_name:KIND[c.content_kind]||String(c.content_kind||"")});
 });
 return out;
}
function pageOf(j,page,limit){
 const p=(j&&j.pagination)||{},total=Number(p.total)||0;
 let pc=total>0?Math.ceil(total/limit):(p.has_more?page+1:page);
 return{page:page,pagecount:Math.max(page,pc),limit:limit,total:total||99999};
}
function epList(j){
 const out=[],seen={};
 ((j&&j.episodes)||[]).forEach(function(e){
  const tok=String(e.token||e.id||"");if(!tok||seen[tok])return;seen[tok]=1;
  out.push({name:String(e.title||e.display_name||e.key||("第"+(e.number||out.length+1)+"集")).replace(/[$#~]/g," "),token:tok});
 });
 return out;
}
async function getEpisodes(vid,first){
 let eps=epList(first);
 const total=Number(first.episode_count||first.total_episode_count)||eps.length;
 let guard=0;
 while(eps.length&&eps.length<total&&guard<6){
  guard++;
  const more=await api("GET","/v1/catalog/"+encodeURIComponent(vid)+"/episodes?"+qs({limit:120,offset:eps.length,fallback:"default"}),null,7000);
  const batch=epList(more);if(!batch.length)break;
  const seen={};eps.forEach(function(e){seen[e.token]=1;});
  let added=0;batch.forEach(function(e){if(!seen[e.token]){eps.push(e);added++;}});
  if(!added)break;
 }
 if(!eps.length){
  // qist 路径兜底
  let offset=0;
  for(let i=0;i<10;i++){
   const ed=await api("GET","/v1/catalog/"+encodeURIComponent(vid)+"/episodes?"+qs({limit:48,offset:offset,fallback:"default"}),null,7000);
   const batch=epList(ed);if(!batch.length)break;
   const seen={};eps.forEach(function(e){seen[e.token]=1;});
   batch.forEach(function(e){if(!seen[e.token])eps.push(e);});
   const pag=ed.episode_pagination||{};if(!pag.has_more)break;
   offset=Number(pag.next_offset!=null?pag.next_offset:offset+batch.length);
  }
 }
 return eps;
}
function officialOpts(j){
 return ((j&&j.line_options)||[]).filter(function(o){
  return o.url_kind==="resolve_ticket"||String(o.url||"").indexOf("resolve://")===0||/^https?:\/\//.test(String(o.url||""));
 }).filter(function(o){return !(Number(o.minimum_user_level)>0);});
}

// 播放探活: 解析 master 选含视频轨变体(优先H264), 避开纯音频/HEVC无画; API直链恒parse:0不嗅探
function absUrl(u,base){if(/^https?:\/\//i.test(u))return u;if(u.indexOf("//")===0)return "https:"+u;
 const m=/^(https?:\/\/[^\/]+)(\/[^?#]*)?/.exec(base);if(!m)return u;
 if(u.charAt(0)==="/")return m[1]+u;const dir=(m[2]||"/").replace(/[^\/]*$/,"");return m[1]+dir+u;}
async function probeStream(url,ms){
 try{
  const r=await httpFull(url,{headers:{"User-Agent":UA,"Referer":goodHost+"/","Accept-Encoding":"identity"},timeout:ms||2500});
  const c=String(r.content||"");
  if(r.code>=400)return{url:url,score:1,note:"probe"+r.code};
  if(c.indexOf("#EXTM3U")<0){
   const m3=/https?:\/\/[^"'\\ ]+\.m3u8[^"'\\ ]*/.exec(c);
   if(m3)return probeStream(m3[0].replace(/\\u0026/g,"&"),ms);
   return{url:url,score:2,note:"nonm3u8"};
  }
  if(c.indexOf("#EXT-X-STREAM-INF")<0)return{url:url,score:5,note:"media"};
  const lines=c.split(/\r?\n/),vars=[];
  for(let i=0;i<lines.length;i++){
   if(lines[i].indexOf("#EXT-X-STREAM-INF")===0){
    let u="";for(let k=i+1;k<lines.length;k++){if(lines[k]&&lines[k].charAt(0)!=="#"){u=lines[k].trim();break;}}
    if(!u)continue;
    const inf=lines[i],res=/RESOLUTION=(\d+)x(\d+)/.exec(inf),cod=(/CODECS="([^"]+)"/.exec(inf)||[])[1]||"";
    const h=res?Number(res[2]):0;
    const isAudio=!res&&!/avc1|hev1|hvc1|vp09|av01/i.test(cod);
    let score=0;
    if(!isAudio)score+=10;
    if(/avc1/i.test(cod))score+=20;else if(/hev1|hvc1/i.test(cod))score+=4;else if(res)score+=12;
    if(h>=720&&h<=1080)score+=6;else if(h>1080)score+=2;else if(h>0)score+=3;
    if(/mp4a/i.test(cod))score+=2;
    vars.push({url:absUrl(u,url),score:score,h:h,cod:cod,audio:isAudio});
   }
  }
  if(!vars.length)return{url:url,score:3,note:"master-novar"};
  vars.sort(function(a,b){return b.score-a.score;});
  const best=vars[0];
  if(best.audio)return{url:url,score:1,note:"audio-only-master"};
  // 有独立音频轨时回 master 让播放器混流, 但变体已含mp4a则直给变体
  if(c.indexOf('#EXT-X-MEDIA:TYPE=AUDIO')>=0&&!/mp4a/i.test(best.cod))return{url:url,score:best.score,note:"master-sepaudio"};
  return{url:best.url,score:best.score,note:"variant "+best.h+"p "+best.cod};
 }catch(e){return{url:url,score:1,note:"probe-err"};}
}
function pickUrl(o){
 if(!o)return"";
 const cand=[o.url,o.play_url,o.playUrl,o.m3u8,o.hls_url,o.hlsUrl,o.stream_url,o.streamUrl,o.src,o.file];
 for(let i=0;i<cand.length;i++){const u=String(cand[i]||"");if(u)return u;}
 return "";
}
const logic={
 async homeContent(){return{class:CLASSES,filters:FILTERS};},
 async homeVideoContent(){return{list:[]};},
 async categoryContent(tid,pg,filter,extend){
  const page=Math.max(1,parseInt(pg)||1),ext=parseExtend(extend);
  try{
   const params={page:page,limit:24};
   if(tid==="trend"){params.sort="trending";params.window=ext.window==="week"?"week":"day";}
   else{
    params.kind=tid;
    if(ext.sort==="trending_day"){params.sort="trending";params.window="day";}
    else if(ext.sort==="trending_week"){params.sort="trending";params.window="week";}
    else params.intent="latest_catalog";
    if(ext.area)params.area=ext.area;
    if(ext.year)params.year=ext.year;
    if(ext.genre)params.genre=ext.genre;
   }
   const j=await api("GET","/v1/browse/catalog?"+qs(params),null,8000);
   const list=toList(j.cards);
   if(!list.length&&page===1)throw new Error("分类空列表");
   const p=pageOf(j,page,24);p.list=list;return p;
  }catch(e){return diagPage(page,"分类",e);}
 },
 async detailContent(ids){
  const vid=String(Array.isArray(ids)?ids[0]:ids||"").trim();
  try{
   let j;
   try{j=await api("GET","/v1/catalog/"+encodeURIComponent(vid)+"?"+qs({episode_limit:120,episode_offset:0}),null,8000);}
   catch(e){j=await api("GET","/v1/catalog/"+encodeURIComponent(vid)+"/detail",null,8000);}
   const eps=await getEpisodes(vid,j);
   if(!eps.length)throw new Error("详情无剧集");
   // 首集探线路标签, 多线路分组
   let lines=[];
   try{
    const first=await api("GET","/v1/playback/resolve/"+encodeURIComponent(eps[0].token)+"?view=compact",null,6000);
    lines=officialOpts(first);lines.sort(function(a,b){function r(o){const n=String(o.label||o.display_label||"");return /无水印|新浪|芒果|资源/.test(n)?0:/官方/.test(n)?2:1;}return r(a)-r(b);});
   }catch(e){}
   let playFrom,playUrl;
   if(lines.length>1){
    const used={};
    playFrom=lines.map(function(o,i){
     let n=String(o.label||o.display_label||o.provider_id||("官方"+(i+1))).replace(/[$#~]/g," ");
     if(used[n])n+="·备";used[n]=1;return n;
    }).join("$$$");
    playUrl=lines.map(function(o,idx){
     return eps.map(function(e){return e.name+"$"+idx+"~"+e.token;}).join("#");
    }).join("$$$");
   }else{
    playFrom="懂片帝";
    playUrl=eps.map(function(e){return e.name+"$"+e.token;}).join("#");
   }
   return{list:[{vod_id:vid,vod_name:String(j.title||j.name||""),
    vod_pic:String(j.poster_url||j.backdrop_url||""),
    vod_remarks:String(j.remarks||j.episode_progress_text||""),
    vod_year:j.year?String(j.year):"",vod_area:String(j.area||""),
    type_name:KIND[j.content_kind]||String(j.content_kind||""),
    vod_actor:(j.actors||[]).join(" / "),vod_director:(j.directors||[]).join(" / "),
    vod_content:(lastPlayErr?"[上次播放失败 "+lastPlayErr+"] ":"")+String(j.description||""),
    vod_play_from:playFrom,vod_play_url:playUrl}]};
  }catch(e){const d=diagItem("详情",e);d.vod_content=d.vod_remarks;d.vod_play_from="诊断";d.vod_play_url="失败$dongpian-diag";return{list:[d]};}
 },
 async searchContent(wd,quick,pg){
  const kw=String(wd||"").trim(),page=Math.max(1,parseInt(pg)||1);
  if(!kw)return emptyPage(page);
  const isQuick=quick===true||quick===1||quick==="1"||quick==="true";
  try{
   const j=await api("GET","/v1/browse/catalog?"+qs({q:kw,page:page,limit:24,intent:"catalog_search"}),null,4500);
   const p=pageOf(j,page,24);p.list=toList(j.cards);return p;
  }catch(e){return isQuick?emptyPage(page):diagPage(page,"搜索",e);}
 },
 async playerContent(flag,id){
  const deadline=Date.now()+9500;
  try{
   let raw=String(id||"").trim(),idx=null;
   if(raw.indexOf("~")>0){const p=raw.split("~");if(/^\d+$/.test(p[0])){idx=Number(p[0]);raw=p.slice(1).join("~");}}
   const j=await api("GET","/v1/playback/resolve/"+encodeURIComponent(raw)+"?view=compact",null,5000);
   const opts=officialOpts(j);
   const ordered=idx!=null&&opts[idx]?[opts[idx]].concat(opts.filter(function(o,i){return i!==idx;})):opts;
   let lastErr=null,best=null;
   for(let i=0;i<ordered.length&&Date.now()<deadline-600;i++){
    let url=pickUrl(ordered[i]);
    try{
     if(url.indexOf("resolve://")===0||ordered[i].url_kind==="resolve_ticket"){
      const ticket=url.indexOf("resolve://")===0?url.slice(10):url;
      const r=await api("POST","/v1/playback/resolve-line?view=compact",{ticket:ticket},Math.min(4000,Math.max(800,deadline-Date.now()-800)));
      url=pickUrl(r.line||r)||pickUrl(r);
     }
     if(!/^https?:\/\//i.test(url)){lastErr=new Error("线路地址异常 "+url.slice(0,40));continue;}
     url=url.replace(/\\\//g,"/");
     const remain=deadline-Date.now();
     const pr=await probeStream(url,Math.min(2500,Math.max(600,remain-500)));
     const cand={parse:0,jx:0,url:pr.url,header:{"User-Agent":UA,"Referer":goodHost+"/"},score:pr.score};
     if(!best||cand.score>best.score)best=cand;
     if(pr.score>=15)break; // H264视频轨确认, 直接播
     if(i>=5&&best&&best.score>=5)break;
    }catch(e){lastErr=e;}
   }
   if(best){lastPlayErr="";delete best.score;return best;}
   throw lastErr||new Error("无可用线路(可能需登录/付费)");
  }catch(e){lastPlayErr=errText(e);
   return{parse:0,jx:0,url:"",msg:"懂片帝播放失败(10s内): "+lastPlayErr+"，请切备用线路/换源"};}
 },
 proxy(){return[200,"image/png",PROXY_PNG,{"Cache-Control":"no-store"},1];}
};
export default dual(logic);
