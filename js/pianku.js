// 片库 pianku.online TVBox JS 源 v1
// /show?kind&sub&genre&area&year&player&sort&page ; /rank?tab&page ; /work/{id} workData多线
// 播放: /play/{work}/{line}/{ep} 内嵌playback raw_url(自营m3u8直链/官方页解析/资源站embed嗅探)
// 搜索: /search有真人验证, 用 /api/suggest; 备用 pianku.online 自动测速选最快,线路原序原名
import {dual, httpFull, isLegacy} from "../lib/dual.js";
const HOSTS=["https://4k01.pianku.online","https://pianku.online"];
const UA="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0],lastAttempts="",lastPlayErr="";
const KINDS=["电影","电视剧","动漫","综艺","普通短剧","AI漫剧","漫剧","纪录片","体育赛事","影视解说","预告片"];
const SUBS={
"电影":["剧情片","喜剧片","动作片","恐怖片","动画电影","爱情片","科幻片","惊悚片","其他电影","战争片","犯罪片","悬疑片","奇幻片","冒险片","家庭片","音乐片","传记片","武侠片","历史片","西部片","运动片","歌舞片","古装片","灾难片"],
"电视剧":["内地剧","欧美剧","日剧","韩剧","香港剧","东南亚剧","台湾剧","其他剧集","拉美剧","印度剧"],
"动漫":["中国动漫","日本动漫","其他动漫","欧美动漫","少儿动漫","韩国动漫","东南亚动漫"],
"综艺":["大陆综艺","欧美综艺","中国综艺","韩国综艺","香港综艺","其他综艺","台湾综艺","演唱会","日本综艺","东南亚综艺"],
"普通短剧":["其他短剧","现代都市短剧","古装仙侠短剧","女频恋爱短剧","反转爽剧","年代穿越短剧","脑洞悬疑短剧"],
"AI漫剧":["AI漫剧","AI短剧","AI动态漫画"],"漫剧":["普通漫剧","动态漫画"],
"纪录片":["纪录电影","纪录剧集"],"体育赛事":["足球","篮球","台球","网球","其他赛事"],
"影视解说":["电影解说","其他解说","剧集解说","动漫解说"],"预告片":["电影预告","动漫预告","综艺预告","剧集预告"]};
const GENRE=["剧情","喜剧","爱情","动作","惊悚","动画","犯罪","悬疑","奇幻","恐怖","冒险","纪录","科幻","家庭","真人秀","战争","历史","搞笑","音乐","短片","传记","院线","古装","都市","热血","武侠","同性","运动","青春","日常","情感","玄幻","恋爱","原创","励志","晚会"];
const AREA=["中国大陆","美国","日本","中国香港","英国","韩国","法国","中国台湾","加拿大","德国","泰国","印度","意大利","西班牙","澳大利亚","俄罗斯","新加坡","墨西哥","菲律宾","印度尼西亚","瑞典","爱尔兰","波兰","丹麦"];
const YEAR=["2027","2026","2025","2024","2023","2022","2021","2020","2019","2018","2017","2016","2015","2014","2013","2012","2011","2010","2009","2008","2007","2006"];
const PLAYER=[["腾讯","qq"],["B站","bilibili"],["爱奇艺","qiyi"],["优酷","youku"],["芒果","mgtv"],["自营4K","mjzy"],["人人","rrmj"],["自营","jlm3u8"],["资源站","jlplayer"]];
const CLASSES=KINDS.map(function(k){return{type_id:k,type_name:k};}).concat([{type_id:"rank",type_name:"热播榜"}]);
function f(key,name,vals){return{key:key,name:name,value:[{n:"全部",v:""}].concat(vals.map(function(v){return Array.isArray(v)?{n:v[0],v:v[1]}:{n:v,v:v};}))};}
const FILTERS={};
KINDS.forEach(function(k){FILTERS[k]=[f("sub","子类",SUBS[k]||[]),f("genre","类型",GENRE),f("area","地区",AREA),f("year","年份",YEAR),f("player","线路",PLAYER),
 {key:"sort",name:"排序",value:[{n:"最新更新",v:"updated"},{n:"最新上映",v:"year"},{n:"线路最多",v:"lines"}]}];});
FILTERS["rank"]=[{key:"tab",name:"榜单",value:[{n:"近7天",v:"7"},{n:"今日热播",v:"1"},{n:"近30天",v:"30"},{n:"综合推荐",v:"recommend"}]}];
function decode(s){return String(s||"").replace(/&#(\d+);/g,function(m,n){return String.fromCharCode(+n);}).replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").trim();}
function strip(s){return decode(String(s||"").replace(/<[^>]+>/g," ")).replace(/\s+/g," ");}
function errText(e){const s=String(e&&e.message||e||"未知错误").replace(/</g,"‹").replace(/>/g,"›");return(s.length>140?s.slice(0,140):s)+(lastAttempts?" ["+lastAttempts+"]":"");}
function diagItem(stage,e){return{vod_id:"pianku-diag",vod_name:"⚠ 片库请求失败（截图发我）",vod_pic:"",vod_remarks:stage+": "+errText(e)};}
function diagPage(pg,stage,e){return{list:[diagItem(stage,e)],page:1,pagecount:1,limit:30,total:1};}
function emptyPage(pg){const page=Math.max(1,parseInt(pg)||1);return{list:[],page:page,pagecount:page,limit:30,total:0};}
function parseExtend(x){if(!x)return{};if(typeof x==="string"){try{return JSON.parse(x)||{};}catch(e){return{};}}return x;}
function garbled(s){const h=String(s||"").slice(0,260);let b=0;for(let i=0;i<h.length;i++){const c=h.charCodeAt(i);if(c===0xFFFD||(c<32&&c!==10&&c!==13&&c!==9))b++;}return b>4;}
async function fetchUrl(url,budgetMs){
 const t0=Date.now();
 const headers={"User-Agent":UA,"Accept-Encoding":"identity","Accept":"text/html,application/json,*/*;q=0.8","Accept-Language":"zh-CN,zh;q=0.9","Referer":goodHost+"/"};
 const opts={headers:headers,timeout:budgetMs||8000};
 let r=await httpFull(url,opts);
 if(r.code<400&&garbled(r.content)){const h2=Object.assign({},headers);delete h2["Accept-Encoding"];r=await httpFull(url,Object.assign({},opts,{headers:h2}));}
 lastAttempts=url.replace(/^https?:\/\//,"").slice(0,60)+":"+r.code+"/"+(Date.now()-t0)+"ms";
 if(r.code>=400)throw new Error("HTTP "+r.code);
 if(!r.content||r.content.length<20)throw new Error("空响应 len="+(r.content||"").length);
 return r.content;
}
async function fetchPath(path,budgetMs){
 const budget=budgetMs||8000,deadline=Date.now()+budget;
 const hosts=[goodHost].concat(HOSTS.filter(function(h){return h!==goodHost;}));
 function attempt(h,ms){return fetchUrl(h+path,ms).then(function(html){return{html:html,host:h};});}
 // 备用域名自动测速选最快: 新壳并行竞速硬截止记住胜出,竞速全败串行兜底其余; 旧壳同步串行短超时
 if(!isLegacy()){
  const raceHosts=hosts.slice(0,3);
  const attempts=raceHosts.map(function(h){return attempt(h,budget);});
  const winner=await new Promise(function(resolve){
   let settled=0,lastErr=null,done=false;
   const timer=setTimeout(function(){if(!done){done=true;resolve({err:lastErr||new Error("竞速超时")});}},budget);
   attempts.forEach(function(p){p.then(function(r){if(!done){done=true;clearTimeout(timer);resolve(r);}},
    function(e){lastErr=e;settled++;if(settled>=attempts.length&&!done){done=true;clearTimeout(timer);resolve({err:lastErr});}});});
  });
  if(winner&&winner.html){goodHost=winner.host;return winner;}
  let lastErr=winner&&winner.err;
  for(let i=3;i<hosts.length;i++){const remain=deadline-Date.now();if(remain<700)break;
   try{const r=await attempt(hosts[i],Math.max(700,remain));goodHost=r.host;return r;}catch(e){lastErr=e;}}
  throw lastErr||new Error("请求失败");
 }
 let lastErr=null;
 for(let i=0;i<hosts.length;i++){const remain=deadline-Date.now();if(remain<700)break;
  try{const r=await attempt(hosts[i],Math.max(700,i===0?remain:Math.min(remain,3500)));goodHost=r.host;return r;}catch(e){lastErr=e;}}
 throw lastErr||new Error("请求失败");
}
function parseCards(html,host){
 const list=[],seen={};
 const re=/<a [^>]*href="\/work\/(\d+)"[^>]*title="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g;let m;
 while((m=re.exec(html))){
  const id=m[1];if(seen[id])continue;seen[id]=1;
  const body=m[3];
  const picM=/data-src="([^"]+)"/.exec(body)||/src="([^"]+)"/.exec(body);
  let pic=picM?decode(picM[1]):"";
  if(pic&&pic.charAt(0)==="/")pic=host+pic;
  if(pic.indexOf("http://")===0)pic="https://"+pic.slice(7);
  const remM=/class="remarks">([^<]*)</.exec(body);
  const subM=/class="subtitle">([^<]*)</.exec(body);
  list.push({vod_id:id,vod_name:decode(m[2]),vod_pic:pic,
   vod_remarks:((remM?decode(remM[1]):"")+" "+(subM?decode(subM[1]):"")).trim()});
 }
 return list;
}
const logic={
 async homeContent(){return{class:CLASSES,filters:FILTERS};},
 async homeVideoContent(){return{list:[]};},
 async categoryContent(tid,pg,filter,extend){
  const page=Math.max(1,parseInt(pg)||1);
  const ext=parseExtend(extend);
  try{
   let path;
   if(String(tid)==="rank"){path="/rank?tab="+encodeURIComponent(ext.tab||"7")+"&page="+page;}
   else{
    const qs=["kind="+encodeURIComponent(String(tid||"电影")),"page="+page,"sort="+encodeURIComponent(ext.sort||"updated")];
    ["sub","genre","area","year","player"].forEach(function(k){if(ext[k])qs.push(k+"="+encodeURIComponent(ext[k]));});
    path="/show?"+qs.join("&");
   }
   const r=await fetchPath(path,8000);
   if(r.html.indexOf("安全验证")>=0)throw new Error("站点安全验证拦截，稍后重试");
   const list=parseCards(r.html,r.host);
   if(!list.length)return page>1?emptyPage(page):diagPage(page,"分类",new Error("分类空列表"));
   return{list:list,page:page,pagecount:999,limit:30,total:999*30};
  }catch(e){return page>1?emptyPage(page):diagPage(page,"分类",e);}
 },
 async detailContent(ids){
  const vid=String(Array.isArray(ids)?ids[0]:ids||"").trim();
  try{
   if(!/^\d+$/.test(vid))throw new Error("详情id非法: "+vid);
   const r=await fetchPath("/work/"+vid,8000);
   const html=r.html;
   const wm=/id="workData"[^>]*>([\s\S]*?)<\/script>/.exec(html);
   if(!wm)throw new Error("详情无workData");
   const wd=JSON.parse(wm[1]);
   const titleM=/<title>([^<]*?)(?: \(\d{4}\))? - 片库<\/title>/.exec(html);
   const favM=/id="pkFavData"[^>]*>([\s\S]*?)<\/script>/.exec(html);
   let pic="",remarks="";
   if(favM){try{const fj=JSON.parse(favM[1]);pic=fj.cover_url||"";remarks=fj.remarks||"";}catch(e){}}
   if(pic.indexOf("http://")===0)pic="https://"+pic.slice(7);
   const descM=/detail-desc">[\s\S]*?<p>([\s\S]*?)<\/p>/.exec(html);
   const lines=wd.lines||[]; // 线路按网站原序原名展示,不重排(official不降后)
   const froms=[],urls=[];
   lines.forEach(function(l){
    const eps=[];let idx=0;
    (l.ep_runs||[]).forEach(function(run){
     if(Array.isArray(run)){
      const pre=run[0]||"",a=parseInt(run[1])||1,b=parseInt(run[2])||a,suf=run[3]||"";
      for(let n=a;n<=b;n++){idx++;eps.push((pre+n+suf).replace(/[$#]/g," ")+"$"+vid+"|"+l.line_id+"|"+idx);}
     }else{idx++;eps.push(String(run).replace(/[$#]/g," ")+"$"+vid+"|"+l.line_id+"|"+idx);}
    });
    if(eps.length){froms.push(l.label||l.base_name||"线路");urls.push(eps.join("#"));}
   });
   if(!froms.length)throw new Error("详情无播放选集");
   let content=descM?strip(descM[1]).slice(0,500):"";
   if(lastPlayErr)content="[上次播放失败: "+lastPlayErr+"] "+content;
   return{list:[{vod_id:vid,vod_name:titleM?decode(titleM[1]):("片库 "+vid),vod_pic:pic,
    vod_remarks:remarks,vod_content:content,
    vod_play_from:froms.join("$$$"),vod_play_url:urls.join("$$$")}]};
  }catch(e){
   const d=diagItem("详情",e);d.vod_content=d.vod_remarks;d.vod_play_from="诊断";d.vod_play_url="失败$pianku-diag";
   return{list:[d]};
  }
 },
 async searchContent(wd,quick,pg){
  const keyword=String(wd||"").trim();
  const page=Math.max(1,parseInt(pg)||1);
  if(!keyword||page>1)return emptyPage(page);
  const isQuick=quick===true||quick===1||quick==="1"||quick==="true";
  try{
   const r=await fetchPath("/api/suggest?q="+encodeURIComponent(keyword),4500);
   const j=JSON.parse(r.html);
   const list=(j.items||[]).map(function(v){return{vod_id:String(v.id),vod_name:v.title||"",vod_pic:"",
    vod_remarks:((v.kind||"")+" "+(v.year||"")+" "+(v.remarks||"")).trim()};});
   if(!list.length&&!isQuick)return diagPage(page,"搜索",new Error("无结果（站点搜索有真人验证，建议接口结果有限）"));
   return{list:list,page:1,pagecount:1,limit:30,total:list.length};
  }catch(e){return isQuick?emptyPage(page):diagPage(page,"搜索",e);}
 },
 async playerContent(flag,id){
  const parts=String(id||"").split("|");
  try{
   if(parts.length!==3)throw new Error("选集id非法");
   const r=await fetchPath("/play/"+parts[0]+"/"+parts[1]+"/"+parts[2],9000);
   const m=/"playback":(\{[\s\S]*?\}),"lx_scope"/.exec(r.html)||/"playback":(\{[\s\S]*?\})\}/.exec(r.html);
   if(!m)throw new Error("播放页无playback");
   const pb=JSON.parse(m[1]);
   const raw=pb.raw_url||"",play=pb.play_url||"";
   lastPlayErr="";
   if(/\.m3u8($|\?)/.test(raw))return{parse:0,jx:0,url:raw,header:{"User-Agent":UA}};
   if(play)return{parse:1,jx:0,url:play,header:{"User-Agent":UA,"Referer":r.host+"/"}};
   if(raw)return{parse:1,jx:0,url:raw,header:{"User-Agent":UA,"Referer":r.host+"/"}};
   throw new Error("无播放地址");
  }catch(e){
   lastPlayErr=errText(e);
   return{parse:0,jx:0,url:"",msg:"片库播放失败: "+lastPlayErr+"，请切其它线路/换源"};
  }
 },
 proxy(){return[200,"image/png","iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",{"Cache-Control":"no-store"},1];}
};
export default dual(logic);
