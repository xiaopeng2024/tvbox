// 毒舌电影 dushe02.com TVBox JS 源 v1
// 分类 /channel/{1电影,2连续剧,3动漫,4综艺纪录,6短剧}.html 三板块(最新上线/热门推荐/最近更新)切片分页
// 今日更新 /label/new.html 排行榜 /ranking/index.html; 搜索 /search?k=&t=(令牌取自页面隐藏域)
// 详情多线路 episode-list 与 source-item-label 同序; 播放页内嵌 src 直链 m3u8(4K线网页为空,降级末位)
// 封面相对路径走资源域名 vres.crw279.com
import {dual, httpFull} from "../lib/dual.js";
const HOSTS=["https://www.dushe02.com","https://dushe02.com"];
const IMG="https://vres.crw279.com";
const UA="Mozilla/5.0 (Linux; Android 14; REDMI K90) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
let goodHost=HOSTS[0],lastAttempts="",lastPlayErr="",searchToken="";
const CATS=[["1","电影"],["2","连续剧"],["3","动漫"],["4","综艺纪录"],["6","短剧"],["new","今日更新"],["rank","排行榜"]];
const CLASSES=CATS.map(function(c){return{type_id:c[0],type_name:c[1]};});
const SEC={key:"sec",name:"板块",value:[{n:"全部",v:""},{n:"最新上线",v:"最新上线"},{n:"热门推荐",v:"热门推荐"},{n:"最近更新",v:"最近更新"}]};
const FILTERS={};CATS.forEach(function(c){if(/^\d+$/.test(c[0]))FILTERS[c[0]]=[SEC];});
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
function picUrl(p){
 p=decode(p);if(!p||p.indexOf("placeholder")>=0)return"";
 if(/^https?:\/\//.test(p))return p.replace(/^http:/,"https:");
 if(p.charAt(0)==="/")return IMG+p;
 return IMG+"/"+p;
}
function parseCards(html,sec){
 // 按板块切分: section-header-title 后跟 module-item 卡片
 let chunks=[html];
 if(sec){
  const parts=html.split(/section-header-title">/);
  chunks=[];
  for(let i=1;i<parts.length;i++){if(parts[i].indexOf(sec)===0)chunks.push(parts[i]);}
  if(!chunks.length)chunks=[html];
 }
 const list=[],seen={};
 chunks.forEach(function(chunk){
  const re=/<a href="\/detail\/(\d+)\.html" class="v-item">([\s\S]*?)<\/a>/g;let m;
  while((m=re.exec(chunk))){
   if(seen[m[1]])continue;seen[m[1]]=1;
   const body=m[2];
   const pics=[];const pre=/data-original="([^"]+)"/g;let pm;
   while((pm=pre.exec(body)))pics.push(pm[1]);
   let pic="";for(let i=0;i<pics.length;i++){pic=picUrl(pics[i]);if(pic)break;}
   const titles=[];const tre=/class="v-item-title"(?:\s+style="display: none")?>([^<]+)</g;let tm;
   while((tm=tre.exec(body))){const t=decode(tm[1]);if(t&&!/kekys|可可影视/i.test(t))titles.push(t);}
   const remM=/class="v-item-bottom">([\s\S]*?)<\/div>/.exec(body);
   if(titles.length)list.push({vod_id:m[1],vod_name:titles[0],vod_pic:pic,vod_remarks:remM?strip(remM[1]):""});
  }
 });
 if(!list.length){
  const re2=/<a href="\/detail\/(\d+)\.html" class="search-result-item">([\s\S]*?)<\/a>/g;let m2;
  while((m2=re2.exec(html))){
   if(seen[m2[1]])continue;seen[m2[1]]=1;
   const altM=/alt="([^"]+)"/.exec(m2[2]);
   const pics=[];const pre=/data-original="([^"]+)"/g;let pm;
   while((pm=pre.exec(m2[2])))pics.push(pm[1]);
   let pic="";for(let i=0;i<pics.length;i++){pic=picUrl(pics[i]);if(pic)break;}
   if(altM)list.push({vod_id:m2[1],vod_name:decode(altM[1]),vod_pic:pic,vod_remarks:""});
  }
 }
 return list;
}
function pageSlice(all,page,stage){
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
  const id=String(tid||"1");
  try{
   let path,sec="";
   if(id==="new")path="/label/new.html";
   else if(id==="rank")path="/ranking/index.html";
   else{path="/channel/"+id+".html";sec=ext.sec||"";}
   const r=await fetchPath(path,8000);
   return pageSlice(parseCards(r.html,sec),page,"分类");
  }catch(e){return page>1?emptyPage(page):diagPage("分类",e);}
 },
 async detailContent(ids){
  const vid=String(Array.isArray(ids)?ids[0]:ids||"").trim();
  try{
   if(!/^\d+$/.test(vid))throw new Error("详情id非法: "+vid);
   const r=await fetchPath("/detail/"+vid+".html",8000);
   const html=r.html;
   const titleM=/<title>([^-<]+)-/.exec(html);
   const pics=[];const pre=/data-original="([^"]+)"/g;let pm;
   while((pm=pre.exec(html)))pics.push(pm[1]);
   let pic="";for(let i=0;i<pics.length;i++){pic=picUrl(pics[i]);if(pic)break;}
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
   // 4K线网页端为空(APP专线),降到末位保留
   lines.sort(function(a,b){return(/4K/i.test(a.name)?1:0)-(/4K/i.test(b.name)?1:0);});
   const meta=[];const mre=/(导演|主演|类型|地区|年份)[:：]\s*([^<]{1,60})/g;let mm;
   while((mm=mre.exec(html))&&meta.length<5)meta.push(mm[1]+": "+decode(mm[2]));
   let content=meta.join(" ").slice(0,600);
   if(lastPlayErr)content="[上次播放失败: "+lastPlayErr+"] "+content;
   return{list:[{vod_id:vid,vod_name:titleM?decode(titleM[1]):("毒舌电影 "+vid),vod_pic:pic,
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
   const budget=isQuick?3500:8000;
   if(!searchToken){
    const home=await fetchPath("/",Math.min(4000,budget));
    const tm=/name="t" value="([^"]+)"/.exec(home.html);
    if(tm)searchToken=tm[1];
   }
   const r=await fetchPath("/search?k="+encodeURIComponent(keyword)+"&t="+encodeURIComponent(searchToken),budget);
   const all=parseCards(r.html,"");
   if(!all.length){searchToken="";return isQuick?emptyPage(page):diagPage("搜索",new Error("无结果"));}
   return{list:all.slice(0,60),page:1,pagecount:1,limit:60,total:all.length};
  }catch(e){searchToken="";return isQuick?emptyPage(page):diagPage("搜索",e);}
 },
 async playerContent(flag,id){
  const path=String(id||"").trim();
  try{
   if(!/^\/play\/[\d-]+\.html$/.test(path))throw new Error("选集id非法: "+path.slice(0,60));
   const r=await fetchPath(path,9000);
   const m=/src:\s*"(https?:\/\/[^"]+)"/.exec(r.html);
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
