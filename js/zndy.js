// 宅男搜索 zndy.top TVBox JS 源 v1 (显示名按用户指定)
// 搜索聚合站: index.php?wd=&source=r0..r4(资源1-5), play.php?id=&source= 选集内嵌
// 选集url为解析器 zngg.top/player/?url= ; 内层m3u8直链直接播, 官方页走嗅探; 备用 znys.top 自动测速选最快
import {dual, httpFull, isLegacy} from "../lib/dual.js";
const HOSTS=["https://zndy.top","https://znys.top"];
const UA="Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0],lastAttempts="",lastPlayErr="";
const CATS=[["电影","电影"],["电视剧","电视剧"],["动漫","动漫"],["综艺","综艺"]];
const CLASSES=CATS.map(function(c){return{type_id:c[0],type_name:c[1]};});
const SRC={key:"source",name:"资源",value:[{n:"全部资源",v:""},{n:"资源1",v:"r0"},{n:"资源2",v:"r1"},{n:"资源3",v:"r2"},{n:"资源4",v:"r3"},{n:"资源5",v:"r4"}]};
const FILTERS={};CATS.forEach(function(c){FILTERS[c[0]]=[SRC];});
function decode(s){return String(s||"").replace(/&#(\d+);/g,function(m,n){return String.fromCharCode(+n);}).replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").trim();}
function errText(e){const s=String(e&&e.message||e||"未知错误").replace(/</g,"‹").replace(/>/g,"›");return(s.length>140?s.slice(0,140):s)+(lastAttempts?" ["+lastAttempts+"]":"");}
function diagItem(stage,e){return{vod_id:"zndy-diag",vod_name:"⚠ 宅男搜索请求失败（截图发我）",vod_pic:"",vod_remarks:stage+": "+errText(e)};}
function diagPage(stage,e){return{list:[diagItem(stage,e)],page:1,pagecount:1,limit:30,total:1};}
function emptyPage(pg){const p=Math.max(1,parseInt(pg)||1);return{list:[],page:p,pagecount:p,limit:30,total:0};}
function parseExtend(x){if(!x)return{};if(typeof x==="string"){try{return JSON.parse(x)||{};}catch(e){return{};}}return x;}
function garbled(s){const h=String(s||"").slice(0,260);let b=0;for(let i=0;i<h.length;i++){const c=h.charCodeAt(i);if(c===0xFFFD||(c<32&&c!==10&&c!==13&&c!==9))b++;}return b>4;}
async function fetchUrl(url,budgetMs){
 const t0=Date.now();
 const headers={"User-Agent":UA,"Accept-Encoding":"identity","Accept":"text/html,*/*;q=0.8","Accept-Language":"zh-CN,zh;q=0.9","Referer":goodHost+"/"};
 const opts={headers:headers,timeout:budgetMs||8000};
 let r=await httpFull(url,opts);
 if(r.code<400&&garbled(r.content)){const h2=Object.assign({},headers);delete h2["Accept-Encoding"];r=await httpFull(url,Object.assign({},opts,{headers:h2}));}
 lastAttempts=url.replace(/^https?:\/\//,"").slice(0,50)+":"+r.code+"/"+(Date.now()-t0)+"ms";
 if(r.code>=400)throw new Error("HTTP "+r.code);
 if(!r.content||r.content.length<200)throw new Error("空响应 len="+(r.content||"").length);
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
function parseCards(html){
 const list=[],seen={};
 const re=/<a href="play\.php\?id=(\d+)&(?:amp;)?source=(r\d)" class="card" title="播放《([^》]+)》">([\s\S]*?)<\/a>/g;
 let m;
 while((m=re.exec(html))){
  const key=m[2]+":"+m[1];if(seen[key])continue;seen[key]=1;
  const picM=/<img src="([^"]+)"/.exec(m[4]);
  const tags=[];const tre=/class="tag[^"]*">([^<]+)</g;let tm;
  while((tm=tre.exec(m[4])))tags.push(decode(tm[1]));
  const metaM=/card-meta[^>]*>([\s\S]*?)<\/div>/.exec(m[4]);
  const meta=metaM?decode(metaM[1].replace(/<[^>]+>/g," ")):"";
  list.push({vod_id:key,vod_name:decode(m[3]),vod_pic:picM?decode(picM[1]).replace(/^http:/,"https:"):"",
   vod_remarks:("资源"+(parseInt(m[2].slice(1))+1)+" "+tags.join(" ")+" "+meta).trim()});
 }
 return list;
}
async function searchSource(wd,source,budgetMs){
 const r=await fetchPath("/index.php?wd="+encodeURIComponent(wd)+"&source="+source,budgetMs);
 return parseCards(r.html);
}
async function aggregate(wd,source,budgetMs){
 const sources=source?[source]:["r0","r1","r2","r3"];
 const deadline=Date.now()+budgetMs;
 const all=[],seen={};let lastErr=null;
 for(let i=0;i<sources.length;i++){
  const remain=deadline-Date.now();if(remain<800)break;
  try{
   const list=await searchSource(wd,sources[i],Math.min(6000,remain));
   list.forEach(function(v){if(!seen[v.vod_id]){seen[v.vod_id]=1;all.push(v);}});
  }catch(e){lastErr=e;}
 }
 if(!all.length&&lastErr)throw lastErr;
 return all;
}
const logic={
 async homeContent(){return{class:CLASSES,filters:FILTERS};},
 async homeVideoContent(){return{list:[]};},
 async categoryContent(tid,pg,filter,extend){
  const page=Math.max(1,parseInt(pg)||1);
  const ext=parseExtend(extend);
  try{
   const all=await aggregate(String(tid||"电影"),ext.source||"",8000);
   const slice=all.slice((page-1)*30,page*30);
   if(!slice.length)return page>1?emptyPage(page):diagPage("分类",new Error("无结果"));
   return{list:slice,page:page,pagecount:Math.max(page,Math.ceil(all.length/30)),limit:30,total:all.length};
  }catch(e){return page>1?emptyPage(page):diagPage("分类",e);}
 },
 async detailContent(ids){
  const vid=String(Array.isArray(ids)?ids[0]:ids||"").trim();
  try{
   const m=/^(r\d):(\d+)$/.exec(vid);
   if(!m)throw new Error("详情id非法: "+vid);
   const r=await fetchPath("/play.php?id="+m[2]+"&source="+m[1],8000);
   const html=r.html;
   const titleM=/<h1 class="info-title">\s*([^<\n]+)/.exec(html);
   const picM=/class="poster"><img src="([^"]+)"/.exec(html);
   const descM=/id="vod-description"[^>]*>([^<]+)</.exec(html);
   const meta=[];const mre=/<p[^>]*>(分类|年份|主演): <span>([^<]+)<\/span>/g;let mm;
   while((mm=mre.exec(html)))meta.push(mm[1]+": "+decode(mm[2]));
   let eps=[];
   const epM=/const episodes = (\[[\s\S]*?\]);/.exec(html);
   if(epM){try{eps=JSON.parse(epM[1]);}catch(e){}}
   if(!eps.length)throw new Error("详情无选集");
   const urls=eps.map(function(ep,i){
    const name=String(ep.name||("第"+(i+1)+"集")).replace(/[$#]/g," ");
    return name+"$"+String(ep.url||"");
   }).join("#");
   let content=(meta.join(" ")+" "+(descM?decode(descM[1]):"")).slice(0,600);
   if(lastPlayErr)content="[上次播放失败: "+lastPlayErr+"] "+content;
   return{list:[{vod_id:vid,vod_name:titleM?decode(titleM[1]):("宅男搜索 "+vid),
    vod_pic:picM?decode(picM[1]).replace(/^http:/,"https:"):"",vod_remarks:"资源"+(parseInt(m[1].slice(1))+1),
    vod_content:content,vod_play_from:"宅男搜索",vod_play_url:urls}]};
  }catch(e){
   const d=diagItem("详情",e);d.vod_content=d.vod_remarks;d.vod_play_from="诊断";d.vod_play_url="失败$zndy-diag";
   return{list:[d]};
  }
 },
 async searchContent(wd,quick,pg){
  const keyword=String(wd||"").trim();
  const page=Math.max(1,parseInt(pg)||1);
  if(!keyword||page>1)return emptyPage(page);
  const isQuick=quick===true||quick===1||quick==="1"||quick==="true";
  try{
   const all=await aggregate(keyword,"",isQuick?3500:8000);
   return{list:all.slice(0,60),page:1,pagecount:1,limit:60,total:all.length};
  }catch(e){return isQuick?emptyPage(page):diagPage("搜索",e);}
 },
 async playerContent(flag,id){
  const url=String(id||"").trim();
  if(/^https?:\/\//.test(url)){
   lastPlayErr="";
   const inner=/[?&]url=([^&]+)/.exec(url);
   if(inner){
    let dec="";try{dec=decodeURIComponent(inner[1]);}catch(e){}
    if(/\.m3u8(\?|$)/.test(dec))return{parse:0,jx:0,url:dec,header:{"User-Agent":UA,"Referer":goodHost+"/"}};
   }
   if(/\.m3u8(\?|$)/.test(url))return{parse:0,jx:0,url:url,header:{"User-Agent":UA,"Referer":goodHost+"/"}};
   return{parse:1,jx:0,url:url,header:{"User-Agent":UA,"Referer":goodHost+"/"}};
  }
  lastPlayErr="选集id非法: "+url.slice(0,60);
  return{parse:0,jx:0,url:"",msg:"宅男搜索播放失败: "+lastPlayErr+"，请换源"};
 },
 proxy(){return[200,"image/png","iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",{"Cache-Control":"no-store"},1];}
};
export default dual(logic);
