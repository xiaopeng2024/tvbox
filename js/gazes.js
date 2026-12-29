// 注视影视 gazes.store TVBox JS 源 v1
// 站点: /filter?mform=1电影/2电视剧/bangumi动漫, sort=grade高分, /filter?search=搜索, /play/{32hex}详情
// 注: /filter 对部分出口IP触发Cap验证(用户国内浏览器无验证); 被拦时回退首页SSR卡片按类型过滤
// 播放: 播放页嗅探(parse:1), 站点线路数据为签名接口下发, 嗅探走壳WebView同浏览器链路
import {dual, httpFull} from "../lib/dual.js";
const HOSTS=["https://gazes.store","https://gaze.host","https://gazes.host","https://gaze.show","https://gazes.top","https://gaze.red"];
const UA="Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0],lastAttempts="",lastPlayErr="",homeCache=null,homeCacheAt=0;
const CATS=[["all","全部影视",""],["1","电影","电影"],["2","电视剧","电视剧"],["bangumi","动漫","动漫"]];
const CLASSES=CATS.map(function(c){return{type_id:c[0],type_name:c[1]};});
const SORT={key:"sort",name:"排序",value:[{n:"最近更新",v:""},{n:"高分",v:"grade"}]};
const FILTERS={};CATS.forEach(function(c){FILTERS[c[0]]=[SORT];});
function decode(s){return String(s||"").replace(/&#(\d+);/g,function(m,n){return String.fromCharCode(+n);}).replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").trim();}
function errText(e){const s=String(e&&e.message||e||"未知错误").replace(/</g,"‹").replace(/>/g,"›");return(s.length>140?s.slice(0,140):s)+(lastAttempts?" ["+lastAttempts+"]":"");}
function diagItem(stage,e){return{vod_id:"gazes-diag",vod_name:"⚠ 注视影视请求失败（截图发我）",vod_pic:"",vod_remarks:stage+": "+errText(e)};}
function diagPage(stage,e){return{list:[diagItem(stage,e)],page:1,pagecount:1,limit:30,total:1};}
function emptyPage(pg){const p=Math.max(1,parseInt(pg)||1);return{list:[],page:p,pagecount:p,limit:30,total:0};}
function parseExtend(x){if(!x)return{};if(typeof x==="string"){try{return JSON.parse(x)||{};}catch(e){return{};}}return x;}
function garbled(s){const h=String(s||"").slice(0,260);let b=0;for(let i=0;i<h.length;i++){const c=h.charCodeAt(i);if(c===0xFFFD||(c<32&&c!==10&&c!==13&&c!==9))b++;}return b>4;}
async function fetchUrl(url,budgetMs){
 const t0=Date.now();
 const headers={"User-Agent":UA,"Accept-Encoding":"identity","Accept":"text/html,application/xhtml+xml,*/*;q=0.8","Accept-Language":"zh-CN,zh;q=0.9","Referer":goodHost+"/"};
 const opts={headers:headers,timeout:budgetMs||8000};
 let r=await httpFull(url,opts);
 if(r.code<400&&garbled(r.content)){const h2=Object.assign({},headers);delete h2["Accept-Encoding"];r=await httpFull(url,Object.assign({},opts,{headers:h2}));}
 lastAttempts=url.replace(/^https?:\/\//,"").slice(0,50)+":"+r.code+"/"+(Date.now()-t0)+"ms";
 if(r.code>=400)throw new Error("HTTP "+r.code);
 if(!r.content||r.content.length<200)throw new Error("空响应 len="+(r.content||"").length);
 return r.content;
}
async function fetchPath(path,budgetMs){
 const deadline=Date.now()+(budgetMs||8000);
 const hosts=[goodHost].concat(HOSTS.filter(function(h){return h!==goodHost;}));
 let lastErr=null;
 for(let i=0;i<hosts.length;i++){
  const remain=deadline-Date.now();if(remain<700)break;
  try{const html=await fetchUrl(hosts[i]+path,Math.max(700,remain));goodHost=hosts[i];return{html:html,host:hosts[i]};}
  catch(e){lastErr=e;}
 }
 throw lastErr||new Error("请求失败");
}
function isCap(html){return html.indexOf("cap-widget")>=0||html.indexOf("访问验证")>=0&&html.indexOf("play/")<0;}
function parseCards(html){
 const list=[],seen={};
 const blocks=html.split(/<article[\s>]/);
 for(let i=1;i<blocks.length;i++){
  const b=blocks[i];
  const idM=/(?:href=["']?\/?play\/)([0-9a-f]{32})/.exec(b);
  if(!idM||seen[idM[1]])continue;
  let name="";
  const altM=/aria-label=["']播放\s*([^"']+)["']/.exec(b)||/<h3[^>]*>.*?<span[^>]*>([^<]+)<\/span>/.exec(b)||/alt=["']([^"']+)["']/.exec(b);
  if(altM)name=decode(altM[1]);
  if(!name)continue;
  let pic="";
  const picM=/data-src=["']([^"']+)["']/.exec(b);
  if(picM&&picM[1].indexOf("colorful.svg")<0)pic=decode(picM[1]);
  const badges=[];
  const bre=/badge[^>]*>([^<]+)</g;let bm;
  while((bm=bre.exec(b)))badges.push(decode(bm[1]));
  seen[idM[1]]=1;
  list.push({vod_id:idM[1],vod_name:name,vod_pic:pic,vod_remarks:badges.join(" "),_type:badges.join(" ")});
 }
 return list;
}
async function homeCards(budgetMs){
 if(homeCache&&Date.now()-homeCacheAt<180000)return homeCache;
 const r=await fetchPath("/",budgetMs||8000);
 const html=r.html;
 const sec=function(name,next){
  const i=html.indexOf(name,30000);if(i<0)return[];
  const j=next?html.indexOf(next,i+name.length):html.length;
  return parseCards(html.slice(i,j>0?j:html.length));
 };
 const data={all:parseCards(html),sections:{
  "1":sec("高分电影","高分动漫"),"2":sec("高分剧集","高分电影"),"bangumi":sec("高分动漫",null)}};
 if(data.all.length){homeCache=data;homeCacheAt=Date.now();}
 return data;
}
function strip(list){return list.map(function(v){return{vod_id:v.vod_id,vod_name:v.vod_name,vod_pic:v.vod_pic,vod_remarks:v.vod_remarks};});}
const logic={
 async homeContent(){return{class:CLASSES,filters:FILTERS};},
 async homeVideoContent(){return{list:[]};},
 async categoryContent(tid,pg,filter,extend){
  const page=Math.max(1,parseInt(pg)||1);
  const ext=parseExtend(extend);
  const cat=CATS.filter(function(c){return c[0]===String(tid);})[0]||CATS[0];
  const qs=[];
  if(cat[0]!=="all")qs.push("mform="+encodeURIComponent(cat[0]));
  if(ext.sort)qs.push("sort="+encodeURIComponent(ext.sort));
  if(page>1)qs.push("page="+page);
  try{
   const r=await fetchPath("/filter"+(qs.length?"?"+qs.join("&"):""),7000);
   if(!isCap(r.html)){
    const list=parseCards(r.html);
    if(list.length)return{list:strip(list),page:page,pagecount:999,limit:30,total:999*30};
    if(page>1)return emptyPage(page);
   }
   // Cap/空: 回退首页卡片
   const home=await homeCards(6000);
   let cards=(cat[0]!=="all"&&home.sections[cat[0]]&&home.sections[cat[0]].length)?home.sections[cat[0]]:home.all;
   if(ext.sort==="grade")cards=cards.slice().sort(function(a,b){
    const ga=parseFloat((/豆瓣\s*([\d.]+)/.exec(a.vod_remarks)||[])[1]||0);
    const gb=parseFloat((/豆瓣\s*([\d.]+)/.exec(b.vod_remarks)||[])[1]||0);return gb-ga;});
   const slice=cards.slice((page-1)*30,page*30);
   if(!slice.length)return page>1?emptyPage(page):diagPage("分类",new Error("首页回退也无卡片"));
   return{list:strip(slice),page:page,pagecount:Math.max(page,Math.ceil(cards.length/30)),limit:30,total:cards.length};
  }catch(e){return page>1?emptyPage(page):diagPage("分类",e);}
 },
 async detailContent(ids){
  const vid=String(Array.isArray(ids)?ids[0]:ids||"").trim();
  try{
   if(vid==="gazes-diag")throw new Error("诊断条目");
   if(!/^[0-9a-f]{32}$/.test(vid))throw new Error("详情id非法: "+vid);
   const r=await fetchPath("/play/"+vid,8000);
   const html=r.html;
   const og=function(p){const m=new RegExp('property="og:'+p+'" content="([^"]*)"').exec(html);return m?decode(m[1]):"";};
   let name=og("title").replace(/\s*-\s*IMDb.*$/,"").replace(/在线播放.*$/,"").trim()||("注视影视 "+vid.slice(0,8));
   let content=og("description");
   if(lastPlayErr)content="[上次播放失败: "+lastPlayErr+"] "+content;
   return{list:[{vod_id:vid,vod_name:name,vod_pic:og("image"),vod_remarks:"",vod_content:content.slice(0,600),
    vod_play_from:"注视影视",vod_play_url:"播放$"+vid}]};
  }catch(e){
   const d=diagItem("详情",e);d.vod_content=d.vod_remarks;d.vod_play_from="诊断";d.vod_play_url="失败$gazes-diag";
   return{list:[d]};
  }
 },
 async searchContent(wd,quick,pg){
  const keyword=String(wd||"").trim();
  const page=Math.max(1,parseInt(pg)||1);
  if(!keyword||page>1)return emptyPage(page);
  const isQuick=quick===true||quick===1||quick==="1"||quick==="true";
  try{
   const r=await fetchPath("/filter?search="+encodeURIComponent(keyword),4500);
   if(!isCap(r.html)){
    const list=parseCards(r.html);
    return{list:strip(list),page:1,pagecount:1,limit:30,total:list.length};
   }
   const home=await homeCards(4000);
   const list=home.all.filter(function(v){return v.vod_name.indexOf(keyword)>=0;});
   return{list:strip(list),page:1,pagecount:1,limit:30,total:list.length};
  }catch(e){return isQuick?emptyPage(page):diagPage("搜索",e);}
 },
 async playerContent(flag,id){
  const vid=String(id||"").trim();
  if(/^[0-9a-f]{32}$/.test(vid)){
   lastPlayErr="";
   return{parse:1,jx:0,url:goodHost+"/play/"+vid,header:{"User-Agent":UA,"Referer":goodHost+"/"}};
  }
  lastPlayErr="选集id非法: "+vid.slice(0,60);
  return{parse:0,jx:0,url:"",msg:"注视影视播放失败: "+lastPlayErr+"，请换源"};
 },
 proxy(){return[200,"image/png","iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",{"Cache-Control":"no-store"},1];}
};
export default dual(logic);
