// 奈菲影视 nfyingshi.com TVBox JS 源 v1
// 分类 电影/电视剧/动漫 + 类型/地区/年份/标签/排序筛选嵌套（站点 /filter 参数）
// 播放: 详情页 userlink+nb-st -> 纯JS wasm解释器跑站点 nbmovie_wasm build_play_url 签名
//       -> /video/play 取 quality_urls m3u8 直链（游客1080可用,分片无需特殊头）
// 规矩: 静态零请求home / pagecount=999 / 失败诊断项 / search≤5s / playerContent≤10s
import {dual, httpFull, isLegacy} from "../lib/dual.js";

const HOSTS = ["https://www.nfyingshi.com", "https://nfyingshi.com", "https://nfys.pro"];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";
const DOC_HEADERS = {
    "User-Agent": UA,
    "Accept-Encoding": "identity",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"
};
let goodHost = HOSTS[0];

const CLASSES = [
    {type_id: "1", type_name: "电影"},
    {type_id: "2", type_name: "电视剧"},
    {type_id: "3", type_name: "动漫"},
    {type_id: "4", type_name: "综艺"}
];
function fv(pairs) {
    const out = [{n: "全部", v: ""}];
    for (let i = 0; i < pairs.length; i++) out.push({n: pairs[i][0], v: String(pairs[i][1])});
    return out;
}
const SHARED_FILTERS = [
    {key: "types", name: "类型", value: fv([
        ["动画",1],["动作冒险",3],["剧情",4],["恐怖",5],["悬疑",6],["犯罪",7],["科幻",8],
        ["喜剧",9],["冒险",10],["动作",11],["奇幻",12],["惊悚",13],["短片",14],["历史",15],
        ["同性",16],["爱情",17],["古装",18],["灾难",19],["真人秀",21],["纪录片",22],
        ["传记",23],["情色",24],["运动",25],["西部",26],["战争",27],["音乐",28],["歌舞",29],
        ["家庭",30],["儿童",31],["脱口秀",32],["武侠",33],["纪录",38],["电视电影",39]] )},
    {key: "areas", name: "地区", value: fv([
        ["美国",3],["日本",5],["澳大利亚",6],["西班牙",7],["法国",8],["韩国",9],["泰国",10],
        ["印度",11],["加拿大",12],["英国",13],["俄罗斯",14],["德国",16],["意大利",17],
        ["中国香港",22],["中国台湾",25],["中国大陆",35]] )},
    {key: "years", name: "年份", value: fv([
        ["2026",2],["2025",31],["2024",24],["2023",21],["2022",17],["2021",1],["2020",3],
        ["2019",4],["2018",5],["2017",8],["2016",13],["2015",7],["2014",12],["2013",6],
        ["2012",18],["2011",15],["2010",27]] )},
    {key: "tags", name: "标签", value: fv([["4K",1]] )},
    {key: "sort_by", name: "排序", value: [
        {n: "最新上映", v: "update_time"},
        {n: "最受欢迎", v: "hits"},
        {n: "评分最高", v: "score"}]}
];

/* ---------------- 基础工具 ---------------- */
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function decode(s) {
    return String(s || "")
        .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
        .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCharCode(parseInt(n, 16)))
        .replace(/&quot;/g, "\"").replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
        .trim();
}
function attr(tag, name) {
    const m = new RegExp("(?:^|[\\s<])" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+))", "i").exec(tag || "");
    return m ? decode(m[1] != null ? m[1] : (m[2] != null ? m[2] : (m[3] || ""))) : "";
}
function errText(e) {
    const s = String(e && e.message || e || "未知错误");
    return s.length > 160 ? s.slice(0, 160) : s;
}
function diagItem(stage, e) {
    return {
        vod_id: "nfys-diag",
        vod_name: "⚠ 奈菲影视请求失败（截图发我）",
        vod_pic: "",
        vod_remarks: stage + ": " + errText(e)
    };
}
function diagPage(pg, stage, e) {
    return {list: [diagItem(stage, e)], page: 1, pagecount: 1, limit: 30, total: 1};
}
function emptyPage(pg) {
    const page = Math.max(1, parseInt(pg) || 1);
    return {list: [], page: page, pagecount: page, limit: 30, total: 0};
}
function parseExtend(extend) {
    if (!extend) return {};
    if (typeof extend === "string") {
        try { return JSON.parse(extend) || {}; } catch (e) { return {}; }
    }
    return extend;
}
function absUrl(u, host) {
    u = decode(u || "");
    if (!u) return "";
    if (/^https?:\/\//i.test(u)) return u;
    if (u.indexOf("//") === 0) return "https:" + u;
    if (u.charAt(0) === "/") return host + u;
    return host + "/" + u;
}

/* ---------------- 页面拉取（多域名自动测速, 总预算封顶） ---------------- */
// 备用域名自动测速: 新壳并行竞速(硬截止)取最快胜出并记住; 旧壳同步串行短超时逐个试,胜出记住
async function raceHosts(hosts, budgetMs, attempt) {
    const deadline = Date.now() + budgetMs;
    if (!isLegacy() && hosts.length > 1) {
        const race = hosts.slice(0, 3);
        const winner = await new Promise(function (resolve) {
            let settled = 0, lastErr = null, done = false;
            const timer = setTimeout(function () {
                if (!done) { done = true; resolve({err: lastErr || new Error("竞速超时")}); }
            }, budgetMs);
            race.forEach(function (h) {
                attempt(h, budgetMs).then(
                    function (r) { if (!done) { done = true; clearTimeout(timer); resolve(r); } },
                    function (e) {
                        lastErr = e; settled++;
                        if (settled >= race.length && !done) {
                            done = true; clearTimeout(timer); resolve({err: lastErr});
                        }
                    });
            });
        });
        if (winner && !winner.err) return winner;
        let lastErr = winner && winner.err;
        for (let i = 3; i < hosts.length; i++) {
            const remain = deadline - Date.now();
            if (remain < 700) break;
            try { return await attempt(hosts[i], remain); } catch (e) { lastErr = e; }
        }
        throw lastErr || new Error("请求失败");
    }
    let lastErr = null;
    for (let i = 0; i < hosts.length; i++) {
        const remain = deadline - Date.now();
        if (remain < 700) break;
        const perHost = i === hosts.length - 1 ? remain : Math.min(remain, 3500);
        try { return await attempt(hosts[i], Math.max(700, perHost)); }
        catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("请求失败");
}
async function fetchPage(path, timeoutMs, headers) {
    const hosts = [goodHost].concat(HOSTS.filter(function(h){return h!==goodHost;}));
    const out = await raceHosts(hosts, timeoutMs || 8000, async function (host, ms) {
        const r = await httpFull(host + path, {
            headers: Object.assign({}, DOC_HEADERS, headers || {}),
            timeout: ms
        });
        if (r.code >= 400) throw new Error("HTTP " + r.code);
        if (!r.content || r.content.length < 200) throw new Error("空响应 len=" + (r.content || "").length);
        return {html: r.content, host: host};
    });
    goodHost = out.host;
    return out;
}

/* ---------------- 列表解析 ---------------- */
function parseCards(html, host) {
    const list = [];
    const seen = {};
    const re = /<a\s+href="\/play\/([A-Za-z0-9]+)"/g;
    let m;
    while ((m = re.exec(html))) {
        const slug = m[1];
        if (seen[slug]) continue;
        const seg = html.slice(m.index, m.index + 1600);
        const imgM = /<img\b[^>]*>/i.exec(seg);
        if (!imgM) continue;
        const pic = absUrl(attr(imgM[0], "data-src") || attr(imgM[0], "src"), host);
        let name = attr(imgM[0], "alt");
        if (!name) {
            const h3 = /<h3\b[^>]*>([\s\S]*?)<\/h3>/i.exec(seg);
            if (h3) name = decode(h3[1].replace(/<[^>]+>/g, ""));
        }
        if (!name) continue;
        seen[slug] = 1;
        let remarks = "";
        const rm = /absolute bottom-0[^>]*>\s*([^<]{1,24}?)\s*</.exec(seg);
        if (rm) remarks = decode(rm[1]);
        if (!remarks) {
            const ym = /absolute top-2 left-2[^>]*>\s*(\d{4})\s*</.exec(seg);
            if (ym) remarks = ym[1];
        }
        if (/>\s*VIP\s*</.test(seg)) remarks = remarks ? ("VIP " + remarks) : "VIP";
        list.push({vod_id: slug, vod_name: name, vod_pic: pic, vod_remarks: remarks});
    }
    return list;
}
function pageResult(list, pg, fullSize) {
    const page = Math.max(1, parseInt(pg) || 1);
    const hasMore = list.length >= fullSize;
    return {
        list: list, page: page,
        pagecount: hasMore ? 999 : page,
        limit: fullSize,
        total: hasMore ? 999 * fullSize : (page - 1) * fullSize + list.length
    };
}

/* ---------------- 纯JS wasm解释器（移植自 novipnoad2, 补 f32/f64/批量内存/内存段） ---------------- */
function b64ToBytes(s) {
  const clean = String(s || "").replace(/[^A-Za-z0-9+/=]/g, "");
  const out = [];
  let buf = 0, bits = 0;
  for (let i = 0; i < clean.length; i++) {
  const ch = clean[i];
  if (ch === "=") break;
  const v = B64_CHARS.indexOf(ch);
  if (v < 0) continue;
  buf = (buf << 6) | v;
  bits += 6;
  if (bits >= 8) {
  bits -= 8;
  out.push((buf >> bits) & 0xff);
  buf &= (1 << bits) - 1;
  }
  }
  return out; // 普通数组，不依赖 Uint8Array（旧壳 QuickJS 兼容）
}
function utf8DecodeBytes(bytes) {
  let out = "";
  let i = 0;
  while (i < bytes.length) {
  const b = bytes[i];
  if (b < 0x80) { out += String.fromCharCode(b); i++; continue; }
  let cp = 0, extra = 0;
  if ((b & 0xe0) === 0xc0) { cp = b & 0x1f; extra = 1; }
  else if ((b & 0xf0) === 0xe0) { cp = b & 0x0f; extra = 2; }
  else if ((b & 0xf8) === 0xf0) { cp = b & 0x07; extra = 3; }
  else { out += "�"; i++; continue; }
  let ok = i + extra < bytes.length;
  for (let k = 1; ok && k <= extra; k++) {
  const cb = bytes[i + k];
  if ((cb & 0xc0) !== 0x80) ok = false;
  else cp = (cp << 6) | (cb & 0x3f);
  }
  if (!ok) { out += "�"; i++; continue; }
  i += extra + 1;
  if (cp > 0xffff) {
  cp -= 0x10000;
  out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
  } else {
  out += String.fromCharCode(cp);
  }
  }
  return out;
}
function latin1FromMemory(mem, ptr, len) {
  let out = "";
  for (let i = 0; i < len; i++) out += String.fromCharCode(mem[ptr + i] & 0xff);
  return out;
}

/* ---- wasm 二进制读取（LEB128） ---- */
function wasmReader(bytes, pos) {
  return {
  bytes: bytes,
  pos: pos || 0,
  u8: function () { return this.bytes[this.pos++] & 0xff; },
  u32: function () {
  let result = 0, shift = 0;
  while (true) {
  const b = this.u8();
  result |= (b & 0x7f) << shift;
  if ((b & 0x80) === 0) break;
  shift += 7;
  }
  return result;
  },
  s32: function () {
  let result = 0, shift = 0, b = 0;
  do {
  b = this.u8();
  result |= (b & 0x7f) << shift;
  shift += 7;
  } while ((b & 0x80) !== 0);
  if (shift < 32 && (b & 0x40) !== 0) result |= -1 << shift;
  return result | 0;
  },
  skip: function (n) { this.pos += n; },
  eof: function () { return this.pos >= this.bytes.length; }
  };
}

/* ---- wasm 模块解析（Type/Import/Function/Table/Export/Element/Code/Data） ---- */

/* v10 QuickJS 兼容:Math.imul 兜底 + i64 hi/lo 双字(不用 BigInt) */
function imul32(a,b){a=a|0;b=b|0;const ah=(a>>>16)&0xffff,al=a&0xffff,bh=(b>>>16)&0xffff,bl=b&0xffff;return ((al*bl)+(((ah*bl+al*bh)<<16)>>>0))|0;}
function I64(lo,hi){return {lo:lo|0,hi:hi|0};}
function i64FromI32(x){x=x|0;return I64(x,x<0?-1:0);}
function i64FromU32(x){return I64(x|0,0);}
function toI64v(x){if(x&&typeof x==="object")return I64(x.lo,x.hi);return i64FromI32(x|0);}
function i64Add(a,b){const lo=(a.lo>>>0)+(b.lo>>>0);const carry=lo>0xffffffff?1:0;return I64(lo|0,(a.hi+b.hi+carry)|0);}
function i64Neg(a){const lo=((~a.lo)+1)|0;return I64(lo,(~a.hi+(lo===0?1:0))|0);}
function i64Sub(a,b){return i64Add(a,i64Neg(b));}
function i64Mul(a,b){const a0=a.lo&0xffff,a1=(a.lo>>>16)&0xffff,a2=a.hi&0xffff,a3=(a.hi>>>16)&0xffff;const b0=b.lo&0xffff,b1=(b.lo>>>16)&0xffff,b2=b.hi&0xffff,b3=(b.hi>>>16)&0xffff;let r0=a0*b0;let r1=a0*b1+a1*b0+Math.floor(r0/65536);r0&=0xffff;let r2=a0*b2+a1*b1+a2*b0+Math.floor(r1/65536);r1&=0xffff;let r3=a0*b3+a1*b2+a2*b1+a3*b0+Math.floor(r2/65536);r2&=0xffff;r3&=0xffff;return I64((r0|(r1<<16))|0,(r2|(r3<<16))|0);}
function i64CmpU(a,b){const ah=a.hi>>>0,bh=b.hi>>>0;if(ah!==bh)return ah<bh?-1:1;const al=a.lo>>>0,bl=b.lo>>>0;return al===bl?0:(al<bl?-1:1);}
function i64DivModU(a,b){let q=I64(0,0),r=I64(0,0);for(let i=63;i>=0;i--){r=I64((r.lo<<1)|((r.hi>>>31)&1),(r.hi<<1)|0);const bit=i>=32?((a.hi>>>(i-32))&1):((a.lo>>>i)&1);r.lo=(r.lo|bit)|0;if(i64CmpU(r,b)>=0){r=i64Sub(r,b);if(i>=32)q.hi=(q.hi|(1<<(i-32)))|0;else q.lo=(q.lo|(1<<i))|0;}}return {q:q,r:r};}
function i64Shl(a,n){n&=63;if(n===0)return I64(a.lo,a.hi);if(n<32)return I64(a.lo<<n,(a.hi<<n)|(a.lo>>>(32-n)));return I64(0,a.lo<<(n-32));}
function i64ShrS(a,n){n&=63;if(n===0)return I64(a.lo,a.hi);if(n<32)return I64((a.lo>>>n)|(a.hi<<(32-n)),a.hi>>n);return I64(a.hi>>(n-32),a.hi<0?-1:0);}
function i64ShrU(a,n){n&=63;if(n===0)return I64(a.lo,a.hi);if(n<32)return I64((a.lo>>>n)|(a.hi<<(32-n)),(a.hi>>>n)|0);return I64((a.hi>>>(n-32))|0,0);}
function i64Rotl(a,n){n&=63;if(!n)return I64(a.lo,a.hi);const x=i64Shl(a,n),y=i64ShrU(a,64-n);return I64(x.lo|y.lo,x.hi|y.hi);}
function i64Rotr(a,n){n&=63;if(!n)return I64(a.lo,a.hi);const x=i64ShrU(a,n),y=i64Shl(a,64-n);return I64(x.lo|y.lo,x.hi|y.hi);}
function readI64Leb(r){let lo=0,hi=0,shift=0,bb;do{bb=r.u8();const v=bb&0x7f;if(shift<32){lo=(lo|(v<<shift))|0;if(shift>25)hi=(hi|(v>>>(32-shift)))|0;}else hi=(hi|(v<<(shift-32)))|0;shift+=7;}while(bb&0x80);if(shift<64&&(bb&0x40)){if(shift<32){lo=(lo|(-1<<shift))|0;hi=-1;}else hi=(hi|(-1<<(shift-32)))|0;}return I64(lo,hi);}
function parseWasmModule(input) {
  const mod = {
  memory: (function(){const a=[];for(let i=0;i<65536;i++)a.push(0);return a;})(),
  bodies: [],
  extraLocals: [],
  types: [],
  exports: {},
  funcTypeIdx: [],
  table: [],
  numImported: 0,
  imports: [],
  memoryExports: {},
  runIdx: -1,
  globals: [],
  startIdx: -1,
  started: false,
  decoded: [],
  dataSegs: []
  };
  const r = wasmReader(input, 0);
  if (!(r.u8() === 0x00 && r.u8() === 0x61 && r.u8() === 0x73 && r.u8() === 0x6d)) {
  throw new Error("wasm魔数非法");
  }
  r.skip(4); // version
  function readLimits() {
  const flags = r.u8();
  const min = r.u32();
  if (flags & 1) r.u32();
  return min;
  }
  function readTableType() {
  const elemType = r.u8();
  if (elemType !== 0x70) throw new Error("wasm表元素类型不支持");
  const min = readLimits();
  mod.table = [];
  for (let i = 0; i < min; i++) mod.table.push(-1);
  }
  function readOffsetExpr() {
  const op = r.u8();
  if (op !== 0x41) throw new Error("wasm偏移表达式不支持");
  const off = r.s32();
  if (r.u8() !== 0x0b) throw new Error("wasm偏移表达式缺end");
  return off;
  }
  while (!r.eof()) {
  const id = r.u8();
  const size = r.u32();
  const start = r.pos;
  if (id === 1) { // Type
  const n = r.u32();
  for (let i = 0; i < n; i++) {
  if (r.u8() !== 0x60) throw new Error("wasm类型定义不支持");
  const pc = r.u32(), params = [];
  for (let j = 0; j < pc; j++) params.push(r.u8());
  const rc = r.u32(), results = [];
  for (let j = 0; j < rc; j++) results.push(r.u8());
  mod.types.push({params: params, results: results});
  }
  } else if (id === 2) { // Import
  const n = r.u32();
  for (let i = 0; i < n; i++) {
  const mnl = r.u32(); let mname = "";
  for (let j = 0; j < mnl; j++) mname += String.fromCharCode(r.u8());
  const nnl = r.u32(); let iname = "";
  for (let j = 0; j < nnl; j++) iname += String.fromCharCode(r.u8());
  const kind = r.u8();
  if (kind === 0) { mod.funcTypeIdx.push(r.u32()); mod.numImported++; mod.imports.push({module: mname, name: iname}); }
  else if (kind === 1) readTableType();
  else if (kind === 2) readLimits();
  else if (kind === 3) { r.u8(); r.u8(); mod.globals.push(0); }
  else throw new Error("wasm导入种类不支持");
  }
  } else if (id === 3) { // Function
  const n = r.u32();
  for (let i = 0; i < n; i++) mod.funcTypeIdx.push(r.u32());
  } else if (id === 4) { // Table
  const n = r.u32();
  for (let i = 0; i < n; i++) readTableType();
  } else if (id === 5) { // Memory
  const n = r.u32();
  for (let i = 0; i < n; i++) {
  const minPages = readLimits();
  const need = Math.max(minPages, 1) * 65536;
  while (mod.memory.length < need) mod.memory.push(0);
  }
  } else if (id === 6) { // Global
  const n = r.u32();
  for (let i = 0; i < n; i++) {
  r.u8(); r.u8(); // valtype, mutability
  let val = 0;
  while (true) {
  const eop = r.u8();
  if (eop === 0x0b) break;
  else if (eop === 0x41) val = r.s32();
  else if (eop === 0x42) val = readI64Leb(r);
  else if (eop === 0x23) val = mod.globals[r.u32()] | 0;
  else throw new Error("wasm全局初始化不支持0x" + eop.toString(16));
  }
  mod.globals.push((val&&typeof val==='object')?val:(val|0));
  }
  } else if (id === 7) { // Export
  const n = r.u32();
  for (let i = 0; i < n; i++) {
  const nl = r.u32();
  let name = "";
  for (let j = 0; j < nl; j++) name += String.fromCharCode(r.u8());
  const kind = r.u8();
  const idx = r.u32();
  if (kind === 0) {
  mod.exports[name] = idx;
  if (name === "run") mod.runIdx = idx;
  } else if (kind === 2) {
  mod.memoryExports[name] = idx;
  }
  }
  } else if (id === 8) { // Start
  mod.startIdx = r.u32();
  } else if (id === 9) { // Element
  const n = r.u32();
  for (let i = 0; i < n; i++) {
  const flags = r.u32();
  let offset = -1;
  const exprForm = flags >= 4;
  if (flags === 0 || flags === 4) {
  offset = readOffsetExpr();
  } else if (flags === 2 || flags === 6) {
  if (r.u32() !== 0) throw new Error("wasm表索引不支持");
  offset = readOffsetExpr();
  if (r.u8() !== 0) throw new Error("wasm element种类不支持");
  } else if (flags === 1 || flags === 3 || flags === 5 || flags === 7) {
  if (flags >= 5) { if (r.u32() !== 0) throw new Error("wasm表索引不支持"); }
  if (r.u8() !== 0) throw new Error("wasm element种类不支持");
  } else {
  throw new Error("wasm element标志不支持" + flags);
  }
  const cnt = r.u32();
  for (let j = 0; j < cnt; j++) {
  let fidx;
  if (exprForm) {
  const eop = r.u8();
  if (eop === 0xd2) fidx = r.u32();
  else if (eop === 0xd0) { r.u8(); fidx = -1; }
  else throw new Error("wasm element表达式不支持");
  if (r.u8() !== 0x0b) throw new Error("wasm element表达式缺end");
  } else fidx = r.u32();
  if (offset >= 0) {
  if (offset + j < 0 || offset + j >= mod.table.length) {
  throw new Error("wasm element越界");
  }
  mod.table[offset + j] = fidx;
  }
  }
  }
  } else if (id === 10) { // Code
  const n = r.u32();
  for (let i = 0; i < n; i++) {
  const bodySize = r.u32();
  const bodyStart = r.pos;
  const decls = r.u32();
  let extra = 0;
  for (let j = 0; j < decls; j++) { extra += r.u32(); r.u8(); }
  mod.bodies.push(input.slice(r.pos, bodyStart + bodySize));
  mod.extraLocals.push(extra);
  r.pos = bodyStart + bodySize;
  }
  } else if (id === 11) { // Data
  const n = r.u32();
  for (let i = 0; i < n; i++) {
  const flags = r.u32();
  if (flags === 0 || flags === 2) {
  if (flags === 2) r.u32(); // memidx
  const off = readOffsetExpr();
  const len = r.u32();
  const seg = [];
  for (let j = 0; j < len; j++) {
  const b = r.u8(); seg.push(b);
  if (off + j >= 0 && off + j < mod.memory.length) mod.memory[off + j] = b;
  }
  mod.dataSegs.push(seg);
  } else if (flags === 1) {
  const plen = r.u32(); const seg = [];
  for (let j = 0; j < plen; j++) seg.push(r.u8());
  mod.dataSegs.push(seg);
  } else {
  throw new Error("wasm data标志不支持" + flags);
  }
  }
  }
  r.pos = start + size;
  }
  return mod;
}
function wasmFuncType(mod, funcIdx) {
  const ti = mod.funcTypeIdx[funcIdx];
  return ti == null ? null : (mod.types[ti] || null);
}
function wasmBlockArity(mod, blockType) {
  if (blockType === -64) return 0; // 0x40 空块
  if (blockType < 0) {
  const bt = blockType & 0x7f;
  if (bt !== 0x7f && bt !== 0x7e && bt !== 0x7d && bt !== 0x7c) throw new Error("wasm块返回类型不支持");
  return 1;
  }
  const t = mod.types[blockType];
  if (!t) throw new Error("wasm blocktype非法");
  if (t.params.length !== 0) throw new Error("wasm带参块不支持");
  if (t.results.length > 1) throw new Error("wasm多返回值块不支持");
  if (t.results.length === 1 && t.results[0] !== 0x7f && t.results[0] !== 0x7e && t.results[0] !== 0x7d && t.results[0] !== 0x7c) throw new Error("wasm块返回类型不支持");
  return t.results.length;
}
function decodeWasmFunc(mod, bodyIdx) {
  if (mod.decoded[bodyIdx]) return mod.decoded[bodyIdx];
  const body = mod.bodies[bodyIdx];
  const r = wasmReader(body, 0);
  const ops = [], imms = [], arities = [], brTables = {}, imms2 = {};
  while (!r.eof()) {
  const op = r.u8();
  let imm = 0, arity = 0;
  if (op === 0x41) imm = r.s32();
  else if (op === 0x43) { const b4 = [r.u8(), r.u8(), r.u8(), r.u8()]; imm = f32FromBytes(b4); }
  else if (op === 0x44) { const b8 = []; for (let bi = 0; bi < 8; bi++) b8.push(r.u8()); imm = f64FromBytes(b8); }
  else if (op === 0xfc) { imm = r.u32(); if (imm === 8) { imms2[ops.length] = r.u32(); r.u8(); } else if (imm === 9) { imms2[ops.length] = r.u32(); } else if (imm === 10 || imm === 11) { r.u8(); if (imm === 10) r.u8(); } else if (imm >= 12 && imm <= 17) { r.u32(); if (imm === 12 || imm === 14) r.u32(); } }
  else if (op === 0x1c) { const tc = r.u32(); for (let ti = 0; ti < tc; ti++) r.u8(); }
  else if (op === 0xd0) { r.u8(); imm = -1; }
  else if (op === 0xd2) imm = r.u32();
  else if (op === 0x3f || op === 0x40) { r.u8(); imm = 0; }
  else if (op === 0x20 || op === 0x21 || op === 0x22 || op === 0x23 || op === 0x24 || op === 0x10 || op === 0x0c || op === 0x0d) imm = r.u32();
  else if (op === 0x11) { imm = r.u32(); if (r.u32() !== 0) throw new Error("wasm间接表索引不支持"); }
  else if (op === 0x0e) { const cnt = r.u32(); const tg = []; for (let ti = 0; ti < cnt; ti++) tg.push(r.u32()); tg.push(r.u32()); brTables[ops.length] = tg; imm = 0; }
  else if (op === 0x02 || op === 0x03 || op === 0x04) { imm = r.s32(); arity = wasmBlockArity(mod, imm); }
  else if ((op >= 0x28 && op <= 0x3e)) { r.u32(); imm = r.u32(); }
  else if (op === 0x42) imm = readI64Leb(r);
  else if (op === 0x00 || op === 0x01 || op === 0x05 || op === 0x0b || op === 0x0f ||
  op === 0x1a || op === 0x1b || (op >= 0x45 && op <= 0x4f) ||
  (op >= 0x45 && op <= 0xbf) || (op >= 0xc0 && op <= 0xc4)) imm = 0;
  else throw new Error("wasm指令不支持0x" + op.toString(16));
  ops.push(op); imms.push(imm); arities.push(arity);
  }
  const matchEnd = [], matchElse = [];
  for (let i = 0; i < ops.length; i++) { matchEnd.push(-1); matchElse.push(-1); }
  const open = [];
  for (let i = 0; i < ops.length; i++) {
  const op = ops[i];
  if (op === 0x02 || op === 0x03 || op === 0x04) open.push(i);
  else if (op === 0x05) { if (open.length) matchElse[open[open.length - 1]] = i; }
  else if (op === 0x0b) { if (open.length) matchEnd[open.pop()] = i; }
  }
  const decoded = {ops: ops, imms: imms, arities: arities, matchEnd: matchEnd, matchElse: matchElse, brTables: brTables, imms2: imms2};
  mod.decoded[bodyIdx] = decoded;
  return decoded;
}

const _fbuf = (typeof ArrayBuffer !== "undefined") ? new ArrayBuffer(8) : null;
const _fdv = _fbuf ? new DataView(_fbuf) : null;
function f32FromBytes(b) { if (!_fdv) return 0; for (let i = 0; i < 4; i++) _fdv.setUint8(i, b[i]); return _fdv.getFloat32(0, true); }
function f64FromBytes(b) { if (!_fdv) return 0; for (let i = 0; i < 8; i++) _fdv.setUint8(i, b[i]); return _fdv.getFloat64(0, true); }
function f32ToBytes(v) { if (!_fdv) return [0,0,0,0]; _fdv.setFloat32(0, v, true); return [_fdv.getUint8(0), _fdv.getUint8(1), _fdv.getUint8(2), _fdv.getUint8(3)]; }
function f64ToBytes(v) { if (!_fdv) return [0,0,0,0,0,0,0,0]; _fdv.setFloat64(0, v, true); const o = []; for (let i = 0; i < 8; i++) o.push(_fdv.getUint8(i)); return o; }
function f32Bits(v) { const b = f32ToBytes(v); return (b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) | 0; }
function f64Bits(v) { const b = f64ToBytes(v); let lo = 0, hi = 0; for (let i = 0; i < 4; i++) lo |= b[i] << (i * 8); for (let i = 0; i < 4; i++) hi |= b[4 + i] << (i * 8); return I64(lo, hi); }
function clz32(x) {
  x = x >>> 0;
  if (x === 0) return 32;
  let n = 0;
  if (x <= 0x0000ffff) { n += 16; x <<= 16; }
  if (x <= 0x00ffffff) { n += 8; x <<= 8; }
  if (x <= 0x0fffffff) { n += 4; x <<= 4; }
  if (x <= 0x3fffffff) { n += 2; x <<= 2; }
  if (x <= 0x7fffffff) { n += 1; }
  return n;
}
function truncNum(x) { return x < 0 ? Math.ceil(x) : Math.floor(x); }

/* ---- wasm i32 迷你解释器（导入 env.auth(cp,cl,vp,vl) 与 env.step(i,state)->i32） ---- */
function wasmInvoke(mod, funcIdx, args, hostCb, stepCb, depth, state, importFns) {
  if (depth > 512) throw new Error("wasm trap: call stack exhausted");
  const bodyIdx = funcIdx - mod.numImported;
  if (bodyIdx < 0 || bodyIdx >= mod.bodies.length) throw new Error("wasm函数索引越界");
  const type = wasmFuncType(mod, funcIdx);
  const resultArity = type ? type.results.length : 0;
  const locals = [];
  for (let i = 0; i < args.length; i++) locals.push(args[i]);
  for (let i = 0; i < mod.extraLocals[bodyIdx]; i++) locals.push(0);
  const dec = decodeWasmFunc(mod, bodyIdx);
  const ops = dec.ops, imms = dec.imms, arities = dec.arities;
  const mem = mod.memory;
  const stack = [];
  const frames = [{kind: 3, start: -1, elseIdx: -1, end: ops.length, arity: resultArity, height: 0}];

  function normalize(height, arity) {
  if (stack.length === height + arity) return;
  const vals = stack.splice(stack.length - arity, arity);
  stack.length = height;
  for (let i = 0; i < vals.length; i++) stack.push(vals[i]);
  }
  function doBranch(depthN) {
  const targetIdx = frames.length - 1 - depthN;
  if (targetIdx < 0) throw new Error("wasm trap: 非法分支深度");
  const target = frames[targetIdx];
  const vals = stack.splice(stack.length - target.arity, target.arity);
  stack.length = target.height;
  for (let i = 0; i < vals.length; i++) stack.push(vals[i]);
  if (target.kind === 3) return ops.length;
  if (target.kind === 1) { frames.length = targetIdx + 1; return target.start + 1; }
  frames.length = targetIdx;
  return target.end + 1;
  }
  function callFunction(callee, expectedTypeIdx) {
  const calleeType = wasmFuncType(mod, callee);
  if (!calleeType) throw new Error("wasm缺少函数签名");
  if (expectedTypeIdx >= 0) {
  const exp = mod.types[expectedTypeIdx];
  if (!exp || exp.params.length !== calleeType.params.length ||
  exp.results.length !== calleeType.results.length) {
  throw new Error("wasm trap: indirect call type mismatch");
  }
  for (let i = 0; i < exp.params.length; i++) {
  if (exp.params[i] !== calleeType.params[i]) throw new Error("wasm trap: indirect call type mismatch");
  }
  for (let i = 0; i < exp.results.length; i++) {
  if (exp.results[i] !== calleeType.results[i]) throw new Error("wasm trap: indirect call type mismatch");
  }
  }
  if (callee < mod.numImported) {
  if (importFns && importFns[callee]) {
  const iargv = [];
  for (let i = calleeType.params.length - 1; i >= 0; i--) iargv[i] = stack.pop();
  const iret = importFns[callee].apply(null, iargv);
  if (calleeType.results.length === 1) stack.push(iret);
  return;
  }
  if (calleeType.params.length === 4 && calleeType.results.length === 0) {
  const vl = stack.pop(), vp = stack.pop(), cl = stack.pop(), cp = stack.pop();
  hostCb(cp, cl, vp, vl);
  return;
  }
  if (calleeType.params.length === 2 && calleeType.results.length === 1) {
  if (!stepCb) throw new Error("wasm需要env.step回调");
  const st = stack.pop(), idx = stack.pop();
  stack.push(stepCb(idx, st) | 0);
  return;
  }
  throw new Error("wasm导入函数不支持");
  }
  const argv = [];
  for (let i = calleeType.params.length - 1; i >= 0; i--) argv[i] = stack.pop();
  const rets = wasmInvoke(mod, callee, argv, hostCb, stepCb, depth + 1, state, importFns);
  for (let i = 0; i < rets.length; i++) stack.push(rets[i]);
  }
  function toI32(x) { return (x&&typeof x==="object") ? x.lo|0 : x | 0; }
  function toI64(x) { return toI64v(x); }
  function effAddr(base, offset) { return (toI32(base) >>> 0) + (offset >>> 0); }
  function checkRange(addr, len) {
  if (addr < 0 || addr + len > mem.length) throw new Error("wasm trap: out of bounds memory access");
  }

  let pc = 0;
  while (pc < ops.length) {
  const op = ops[pc];
  const imm = imms[pc];
  state.steps++;
  if (state.steps > 50000000) throw new Error("wasm trap: 执行步数超上限");
  let jumped = false;
  if (op === 0x00) throw new Error("wasm trap: unreachable");
  else if (op === 0x01) { /* nop */ }
  else if (op === 0x02) frames.push({kind: 0, start: pc, elseIdx: -1, end: dec.matchEnd[pc], arity: arities[pc], height: stack.length});
  else if (op === 0x03) frames.push({kind: 1, start: pc, elseIdx: -1, end: dec.matchEnd[pc], arity: 0, height: stack.length});
  else if (op === 0x04) {
  const cond = toI32(stack.pop());
  const height = stack.length;
  if (cond !== 0) {
  frames.push({kind: 2, start: pc, elseIdx: dec.matchElse[pc], end: dec.matchEnd[pc], arity: arities[pc], height: height});
  } else if (dec.matchElse[pc] >= 0) {
  frames.push({kind: 2, start: pc, elseIdx: dec.matchElse[pc], end: dec.matchEnd[pc], arity: arities[pc], height: height});
  pc = dec.matchElse[pc];
  } else {
  pc = dec.matchEnd[pc];
  }
  }
  else if (op === 0x05) {
  const frame = frames.pop();
  normalize(frame.height, frame.arity);
  pc = frame.end;
  }
  else if (op === 0x0b) {
  if (frames.length === 1) break;
  const frame = frames.pop();
  normalize(frame.height, frame.arity);
  }
  else if (op === 0x0c) { pc = doBranch(imm); jumped = true; }
  else if (op === 0x0d) { if (toI32(stack.pop()) !== 0) { pc = doBranch(imm); jumped = true; } }
  else if (op === 0x0e) { const tg = dec.brTables[pc] || [0]; const bi = toI32(stack.pop()) >>> 0; pc = doBranch(bi < tg.length - 1 ? tg[bi] : tg[tg.length - 1]); jumped = true; }
  else if (op === 0x0f) { pc = ops.length; jumped = true; }
  else if (op === 0x10) callFunction(imm, -1);
  else if (op === 0x11) {
  const idx = toI32(stack.pop());
  const callee = (idx >= 0 && idx < mod.table.length) ? mod.table[idx] : -1;
  if (callee < 0) throw new Error("wasm trap: undefined element");
  callFunction(callee, imm);
  }
  else if (op === 0x1a) stack.pop();
  else if (op === 0x1b) { const c = toI32(stack.pop()), b = stack.pop(), a = stack.pop(); stack.push(c !== 0 ? a : b); }
  else if (op === 0x20) stack.push(locals[imm]);
  else if (op === 0x21) locals[imm] = stack.pop();
  else if (op === 0x22) { const v = stack.pop(); locals[imm] = v; stack.push(v); }
  else if (op === 0x23) stack.push(mod.globals[imm]);
  else if (op === 0x24) mod.globals[imm] = stack.pop();
  else if (op === 0x28) { const a = effAddr(stack.pop(), imm); checkRange(a, 4);
  stack.push((mem[a] | (mem[a + 1] << 8) | (mem[a + 2] << 16) | (mem[a + 3] << 24)) | 0); }
  else if (op === 0x2c) { const a = effAddr(stack.pop(), imm); checkRange(a, 1);
  stack.push((mem[a] << 24) >> 24); }
  else if (op === 0x2d) { const a = effAddr(stack.pop(), imm); checkRange(a, 1);
  stack.push(mem[a]); }
  else if (op === 0x2e) { const a = effAddr(stack.pop(), imm); checkRange(a, 2);
  stack.push(((mem[a] | (mem[a + 1] << 8)) << 16) >> 16); }
  else if (op === 0x2f) { const a = effAddr(stack.pop(), imm); checkRange(a, 2);
  stack.push(mem[a] | (mem[a + 1] << 8)); }
  else if (op === 0x36) { const v = toI32(stack.pop()), a = effAddr(stack.pop(), imm); checkRange(a, 4);
  mem[a] = v & 0xff; mem[a + 1] = (v >> 8) & 0xff; mem[a + 2] = (v >> 16) & 0xff; mem[a + 3] = (v >> 24) & 0xff; }
  else if (op === 0x3a) { const v = toI32(stack.pop()), a = effAddr(stack.pop(), imm); checkRange(a, 1);
  mem[a] = v & 0xff; }
  else if (op === 0x3b) { const v = toI32(stack.pop()), a = effAddr(stack.pop(), imm); checkRange(a, 2);
  mem[a] = v & 0xff; mem[a + 1] = (v >> 8) & 0xff; }
  else if (op === 0x3f) stack.push((mem.length / 65536) | 0);
  else if (op === 0x40) { const delta = toI32(stack.pop()) >>> 0; const oldPages = (mem.length / 65536) | 0;
  if (delta > 0 && mem.length + delta * 65536 <= 268435456) { for (let gi = 0; gi < delta * 65536; gi++) mem.push(0); stack.push(oldPages); }
  else stack.push(delta === 0 ? oldPages : -1); }
  else if (op === 0x41) stack.push(imm | 0);
  else if (op >= 0x45 && op <= 0x4f) {
  if (op === 0x45) stack.push(toI32(stack.pop()) === 0 ? 1 : 0);
  else {
  const y = toI32(stack.pop()), x = toI32(stack.pop());
  let res = 0;
  if (op === 0x46) res = x === y;
  else if (op === 0x47) res = x !== y;
  else if (op === 0x48) res = x < y;
  else if (op === 0x49) res = (x >>> 0) < (y >>> 0);
  else if (op === 0x4a) res = x > y;
  else if (op === 0x4b) res = (x >>> 0) > (y >>> 0);
  else if (op === 0x4c) res = x <= y;
  else if (op === 0x4d) res = (x >>> 0) <= (y >>> 0);
  else if (op === 0x4e) res = x >= y;
  else if (op === 0x4f) res = (x >>> 0) >= (y >>> 0);
  stack.push(res ? 1 : 0);
  }
  }
  else if (op === 0x67) stack.push(clz32(toI32(stack.pop())));
  else if (op === 0x68) { const x = toI32(stack.pop()); stack.push(x === 0 ? 32 : 31 - clz32(x & -x)); }
  else if (op === 0x69) { let x = toI32(stack.pop()) >>> 0, c = 0; while (x) { c += x & 1; x >>>= 1; } stack.push(c); }
  else if (op >= 0x6a && op <= 0x78) {
  const y = toI32(stack.pop()), x = toI32(stack.pop());
  let res = 0;
  if (op === 0x6a) res = (x + y) | 0;
  else if (op === 0x6b) res = (x - y) | 0;
  else if (op === 0x6c) res = imul32(x, y);
  else if (op === 0x6d) {
  if (y === 0) throw new Error("wasm trap: integer divide by zero");
  if (x === -2147483648 && y === -1) throw new Error("wasm trap: integer overflow");
  res = truncNum(x / y) | 0;
  }
  else if (op === 0x6e) {
  if (y === 0) throw new Error("wasm trap: integer divide by zero");
  res = Math.floor((x >>> 0) / (y >>> 0)) | 0;
  }
  else if (op === 0x6f) {
  if (y === 0) throw new Error("wasm trap: integer divide by zero");
  res = (x % y) | 0;
  }
  else if (op === 0x70) {
  if (y === 0) throw new Error("wasm trap: integer divide by zero");
  res = ((x >>> 0) % (y >>> 0)) | 0;
  }
  else if (op === 0x71) res = x & y;
  else if (op === 0x72) res = x | y;
  else if (op === 0x73) res = x ^ y;
  else if (op === 0x74) res = x << (y & 31);
  else if (op === 0x75) res = x >> (y & 31);
  else if (op === 0x76) res = (x >>> (y & 31)) | 0;
  else if (op === 0x77) { const n = y & 31; res = n === 0 ? x : ((x << n) | (x >>> (32 - n))); }
  else if (op === 0x78) { const n = y & 31; res = n === 0 ? x : ((x >>> n) | (x << (32 - n))); }
  stack.push(res | 0);
  }
  else if (op === 0x42) stack.push(imm);
  else if (op >= 0x50 && op <= 0x5a) {
  if (op === 0x50) { const x = toI64(stack.pop()); stack.push((x.lo===0&&x.hi===0) ? 1 : 0); }
  else { const y = toI64(stack.pop()), x = toI64(stack.pop()); let res = 0;
  const eq = x.lo===y.lo && x.hi===y.hi;
  const ltS = x.hi!==y.hi ? x.hi<y.hi : (x.lo>>>0)<(y.lo>>>0);
  const ltU = i64CmpU(x,y)<0;
  if (op === 0x51) res = eq; else if (op === 0x52) res = !eq;
  else if (op === 0x53) res = ltS; else if (op === 0x54) res = ltU;
  else if (op === 0x55) res = !ltS && !eq; else if (op === 0x56) res = !ltU && !eq;
  else if (op === 0x57) res = ltS || eq; else if (op === 0x58) res = ltU || eq;
  else if (op === 0x59) res = !ltS; else if (op === 0x5a) res = !ltU;
  stack.push(res ? 1 : 0); }
  }
  else if (op >= 0x79 && op <= 0x8a) {
  if (op <= 0x7b) { const x = toI64(stack.pop());
  if (op === 0x79) stack.push(i64FromI32(x.hi!==0?clz32(x.hi):32+clz32(x.lo)));
  else if (op === 0x7a) { let c=0; if(x.lo===0){c=32;let v=x.hi>>>0;while(v&&!(v&1)){c++;v>>>=1;} if(x.hi===0)c=64;} else {let v=x.lo>>>0;while(!(v&1)){c++;v>>>=1;}} stack.push(i64FromI32(c)); }
  else { let c=0;let v=x.lo>>>0;while(v){c+=v&1;v>>>=1;} v=x.hi>>>0;while(v){c+=v&1;v>>>=1;} stack.push(i64FromI32(c)); } }
  else { const y = toI64(stack.pop()), x = toI64(stack.pop()); let res;
  if (op === 0x7c) res = i64Add(x,y); else if (op === 0x7d) res = i64Sub(x,y);
  else if (op === 0x7e) res = i64Mul(x,y);
  else if (op === 0x7f || op === 0x81) { if (y.lo===0&&y.hi===0) throw new Error("wasm trap: integer divide by zero");
  const sx=x.hi<0, sy=y.hi<0; const dm=i64DivModU(sx?i64Neg(x):x, sy?i64Neg(y):y);
  res = op===0x7f ? ((sx!==sy)?i64Neg(dm.q):dm.q) : (sx?i64Neg(dm.r):dm.r); }
  else if (op === 0x80 || op === 0x82) { if (y.lo===0&&y.hi===0) throw new Error("wasm trap: integer divide by zero");
  const dm=i64DivModU(x,y); res = op===0x80?dm.q:dm.r; }
  else if (op === 0x83) res = I64(x.lo&y.lo,x.hi&y.hi);
  else if (op === 0x84) res = I64(x.lo|y.lo,x.hi|y.hi);
  else if (op === 0x85) res = I64(x.lo^y.lo,x.hi^y.hi);
  else if (op === 0x86) res = i64Shl(x,y.lo&63);
  else if (op === 0x87) res = i64ShrS(x,y.lo&63);
  else if (op === 0x88) res = i64ShrU(x,y.lo&63);
  else if (op === 0x89) res = i64Rotl(x,y.lo&63);
  else res = i64Rotr(x,y.lo&63);
  stack.push(res); }
  }
  else if (op === 0x29 || (op >= 0x30 && op <= 0x35)) { const a = effAddr(stack.pop(), imm);
  const n = op === 0x29 ? 8 : (op <= 0x31 ? 1 : (op <= 0x33 ? 2 : 4)); checkRange(a, n);
  let lo=0,hi=0; for (let bi=0;bi<n;bi++){ if(bi<4) lo=(lo|(mem[a+bi]<<(bi*8)))|0; else hi=(hi|(mem[a+bi]<<((bi-4)*8)))|0; }
  if (op===0x30) stack.push(i64FromI32((lo<<24)>>24));
  else if (op===0x32) stack.push(i64FromI32((lo<<16)>>16));
  else if (op===0x34) stack.push(i64FromI32(lo));
  else stack.push(I64(lo,hi)); }
  else if (op === 0x37 || (op >= 0x3c && op <= 0x3e)) { const v = toI64(stack.pop()), a = effAddr(stack.pop(), imm);
  const n = op === 0x37 ? 8 : (op === 0x3c ? 1 : (op === 0x3d ? 2 : 4)); checkRange(a, n);
  for (let bi = 0; bi < n; bi++) mem[a + bi] = bi<4 ? ((v.lo>>>(bi*8))&0xff) : ((v.hi>>>((bi-4)*8))&0xff); }
  else if (op === 0xa7) stack.push(toI32(stack.pop()));
  else if (op === 0xac) stack.push(i64FromI32(toI32(stack.pop())));
  else if (op === 0xad) stack.push(i64FromU32(toI32(stack.pop())));
  else if (op === 0xc2) { const x=toI64(stack.pop()); stack.push(i64FromI32((x.lo<<24)>>24)); }
  else if (op === 0xc3) { const x=toI64(stack.pop()); stack.push(i64FromI32((x.lo<<16)>>16)); }
  else if (op === 0xc4) { const x=toI64(stack.pop()); stack.push(i64FromI32(x.lo)); }
  else if (op === 0xc0) { const x = toI32(stack.pop()); stack.push((x << 24) >> 24); }
  else if (op === 0xc1) { const x = toI32(stack.pop()); stack.push((x << 16) >> 16); }
  else if (op === 0x43 || op === 0x44) stack.push(imm);
  else if (op === 0x1c) { const c = toI32(stack.pop()), b = stack.pop(), a = stack.pop(); stack.push(c !== 0 ? a : b); }
  else if (op === 0xd0) stack.push(-1);
  else if (op === 0xd2) stack.push(imm | 0);
  else if (op === 0x2a) { const a = effAddr(stack.pop(), imm); checkRange(a, 4); stack.push(f32FromBytes([mem[a], mem[a+1], mem[a+2], mem[a+3]])); }
  else if (op === 0x2b) { const a = effAddr(stack.pop(), imm); checkRange(a, 8); const bb = []; for (let bi = 0; bi < 8; bi++) bb.push(mem[a + bi]); stack.push(f64FromBytes(bb)); }
  else if (op === 0x38) { const v = stack.pop(), a = effAddr(stack.pop(), imm); checkRange(a, 4); const bb = f32ToBytes(v); for (let bi = 0; bi < 4; bi++) mem[a + bi] = bb[bi]; }
  else if (op === 0x39) { const v = stack.pop(), a = effAddr(stack.pop(), imm); checkRange(a, 8); const bb = f64ToBytes(v); for (let bi = 0; bi < 8; bi++) mem[a + bi] = bb[bi]; }
  else if (op >= 0x5b && op <= 0x66) { const y = stack.pop(), x = stack.pop(); let res = 0;
  const o = op <= 0x60 ? op - 0x5b : op - 0x61;
  if (o === 0) res = x === y; else if (o === 1) res = x !== y; else if (o === 2) res = x < y;
  else if (o === 3) res = x > y; else if (o === 4) res = x <= y; else res = x >= y;
  stack.push(res ? 1 : 0); }
  else if (op >= 0x8b && op <= 0xa6) {
  if (op === 0x8b || op === 0x99) stack.push(Math.abs(stack.pop()));
  else if (op === 0x8c || op === 0x9a) stack.push(-stack.pop());
  else if (op === 0x8d || op === 0x9b) stack.push(Math.ceil(stack.pop()));
  else if (op === 0x8e || op === 0x9c) stack.push(Math.floor(stack.pop()));
  else if (op === 0x8f || op === 0x9d) stack.push(truncNum(stack.pop()));
  else if (op === 0x90 || op === 0x9e) stack.push(Math.round(stack.pop()));
  else if (op === 0x91 || op === 0x9f) stack.push(Math.sqrt(stack.pop()));
  else { const y = stack.pop(), x = stack.pop(); let res;
  const o = op <= 0x98 ? op - 0x92 : op - 0xa0;
  if (o === 0) res = x + y; else if (o === 1) res = x - y; else if (o === 2) res = x * y;
  else if (o === 3) res = x / y; else if (o === 4) res = Math.min(x, y);
  else if (o === 5) res = Math.max(x, y); else res = Math.abs(x) * (y < 0 || (y === 0 && 1 / y < 0) ? -1 : 1);
  stack.push(res); } }
  else if (op >= 0xa8 && op <= 0xc4) { const x = stack.pop(); let res;
  if (op === 0xa8) res = truncNum(x) | 0;
  else if (op === 0xa9) res = Math.floor(x) >>> 0 | 0;
  else if (op === 0xaa) res = truncNum(x) | 0;
  else if (op === 0xab) res = Math.floor(x) >>> 0 | 0;
  else if (op === 0xae || op === 0xb0) { const v = truncNum(x); res = I64((v % 4294967296) | 0, Math.floor(v / 4294967296) | 0); }
  else if (op === 0xaf || op === 0xb1) { const v = Math.floor(x); res = I64((v % 4294967296) | 0, Math.floor(v / 4294967296) | 0); }
  else if (op === 0xb2) res = toI32(x);
  else if (op === 0xb3) res = toI32(x) >>> 0;
  else if (op === 0xb4) { const v = toI64(x); res = v.hi * 4294967296 + (v.lo >>> 0); }
  else if (op === 0xb5) { const v = toI64(x); res = (v.hi >>> 0) * 4294967296 + (v.lo >>> 0); }
  else if (op === 0xb6) res = x;
  else if (op === 0xb7) res = toI32(x);
  else if (op === 0xb8) res = toI32(x) >>> 0;
  else if (op === 0xb9) { const v = toI64(x); res = v.hi * 4294967296 + (v.lo >>> 0); }
  else if (op === 0xba) { const v = toI64(x); res = (v.hi >>> 0) * 4294967296 + (v.lo >>> 0); }
  else if (op === 0xbb) res = x;
  else if (op === 0xbc) res = f32Bits(x);
  else if (op === 0xbd) res = f64Bits(x);
  else if (op === 0xbe) res = f32FromBytes([x & 0xff, (x >> 8) & 0xff, (x >> 16) & 0xff, (x >> 24) & 0xff]);
  else if (op === 0xbf) { const v = toI64(x); const bb = []; for (let bi = 0; bi < 4; bi++) bb.push((v.lo >>> (bi * 8)) & 0xff); for (let bi = 0; bi < 4; bi++) bb.push((v.hi >>> (bi * 8)) & 0xff); res = f64FromBytes(bb); }
  else res = x;
  stack.push(res); }
  else if (op === 0xfc) {
  if (imm <= 7) { const x = stack.pop(); let res;
  const sat = function (v, lo, hi) { if (v !== v) return 0; if (v <= lo) return lo; if (v >= hi) return hi; return truncNum(v); };
  if (imm === 0 || imm === 4) res = sat(x, -2147483648, 2147483647) | 0;
  else if (imm === 1 || imm === 5) res = sat(x, 0, 4294967295) >>> 0 | 0;
  else if (imm === 2 || imm === 6) { const v = (x !== x) ? 0 : truncNum(x); res = I64((v % 4294967296) | 0, Math.floor(v / 4294967296) | 0); }
  else { const v = (x !== x || x < 0) ? 0 : Math.floor(x); res = I64((v % 4294967296) | 0, Math.floor(v / 4294967296) | 0); }
  stack.push(res); }
  else if (imm === 8) { const n = toI32(stack.pop()) >>> 0, sOff = toI32(stack.pop()) >>> 0, d = toI32(stack.pop()) >>> 0;
  const seg = mod.dataSegs[dec.imms2[pc]] || []; checkRange(d, n);
  for (let bi = 0; bi < n; bi++) mem[d + bi] = seg[sOff + bi] || 0; }
  else if (imm === 9) { mod.dataSegs[dec.imms2[pc]] = []; }
  else if (imm === 10) { const n = toI32(stack.pop()) >>> 0, s = toI32(stack.pop()) >>> 0, d = toI32(stack.pop()) >>> 0;
  checkRange(s, n); checkRange(d, n);
  if (d < s) { for (let bi = 0; bi < n; bi++) mem[d + bi] = mem[s + bi]; }
  else { for (let bi = n - 1; bi >= 0; bi--) mem[d + bi] = mem[s + bi]; } }
  else if (imm === 11) { const n = toI32(stack.pop()) >>> 0, v = toI32(stack.pop()) & 0xff, d = toI32(stack.pop()) >>> 0;
  checkRange(d, n); for (let bi = 0; bi < n; bi++) mem[d + bi] = v; }
  else throw new Error("wasm 0xfc子指令不支持" + imm);
  }
  else throw new Error("wasm指令不支持0x" + op.toString(16));
  if (!jumped) pc++;
  }
  normalize(frames[0].height, frames[0].arity);
  const out = [];
  for (let i = 0; i < resultArity; i++) out.push(stack[i]);
  return out;
}

/* ---------------- 详情解析 ---------------- */
function metaField(html, label) {
    const re = new RegExp(">" + label + "</div>\\s*<div[^>]*>([\\s\\S]*?)</div>");
    const m = re.exec(html);
    return m ? decode(m[1].replace(/<[^>]+>/g, "")) : "";
}
function parseDetail(html, slug, host) {
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html) || /<h2[^>]*>([\s\S]*?)<\/h2>/i.exec(html);
    const name = h1 ? decode(h1[1].replace(/<[^>]+>/g, "")) : slug;
    const posterM = /data-poster="([^"]+)"/.exec(html);
    const pic = posterM ? absUrl(posterM[1], host) : "";
    const updM = /(更新至[^<]{1,16}|全\d+集)/.exec(html);
    const descM = /剧情简介\s*<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/.exec(html);
    const yearM = /(\d{4})/.exec(metaField(html, "上映"));
    // 线路: episodeManager(当前线, 当前集, [{lineName, episodeCount}, ...])
    const lineNames = [];
    const emM = /episodeManager\(\s*\d+\s*,\s*\d+\s*,\s*\[([\s\S]*?)\]\s*\)/.exec(html);
    if (emM) {
        const lnRe = /lineName:\s*'([^']*)'/g;
        let lm;
        while ((lm = lnRe.exec(emM[1]))) lineNames.push(decode(lm[1]) || ("线路" + (lineNames.length + 1)));
    }
    // 选集锚点: href=/play/{epSlug} handleEpisodeClick(href,'{dataid}',line,ep) data-line data-episode dataid
    const epsByLine = {};
    const epRe = /<a\s+href="\/play\/([A-Za-z0-9]+)"[^>]*?data-line="(\d+)"\s+data-episode="(\d+)"\s+dataid="(\d+)"/g;
    let m;
    while ((m = epRe.exec(html))) {
        const line = parseInt(m[2], 10);
        if (!epsByLine[line]) epsByLine[line] = [];
        epsByLine[line].push({epSlug: m[1], ep: parseInt(m[3], 10), dataid: m[4]});
    }
    const lineIdx = Object.keys(epsByLine).map(Number).sort((a, b) => a - b);
    const lines = [];
    lineIdx.forEach(function (li, i) {
        const eps = epsByLine[li].sort((a, b) => a.ep - b.ep);
        const seenEp = {};
        const parts = [];
        eps.forEach(function (e) {
            if (seenEp[e.ep]) return;
            seenEp[e.ep] = 1;
            const epName = eps.length === 1 ? "正片" : ("第" + e.ep + "集");
            parts.push(epName + "$" + e.dataid + "|" + e.epSlug);
        });
        if (parts.length) lines.push({name: lineNames[i] || ("线路" + li), url: parts.join("#")});
    });
    if (!lines.length) throw new Error("详情无选集 slug=" + slug + " len=" + html.length);
    // 线路名去重;不另造备用线,播放失败重试在 playerContent 内部(resolvePlayUrl 两次尝试)
    const nameSeen = {};
    lines.forEach(function (l) {
        if (nameSeen[l.name]) l.name = l.name + "(" + (++nameSeen[l.name]) + ")";
        else nameSeen[l.name] = 1;
    });
    return {
        vod_id: slug, vod_name: name, vod_pic: pic,
        type_name: metaField(html, "类型"),
        vod_year: yearM ? yearM[1] : "",
        vod_area: metaField(html, "地区"),
        vod_director: metaField(html, "导演"),
        vod_actor: metaField(html, "主演").replace(/\s*\/\s*/g, ","),
        vod_content: descM ? decode(descM[1].replace(/<[^>]+>/g, "")) : "",
        vod_remarks: updM ? decode(updM[1]) : "",
        vod_play_from: lines.map(l => l.name).join("$$$"),
        vod_play_url: lines.map(l => l.url).join("$$$")
    };
}

/* ---------------- wasm 签名（站点 nbmovie_wasm, 纯JS解释器执行） ---------------- */
let wasmCache = null; // {path, mod}
function utf8EncodeBytes(s) {
    const out = [];
    s = String(s || "");
    for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i);
        if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
            const c2 = s.charCodeAt(i + 1);
            if (c2 >= 0xdc00 && c2 <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00); i++; }
        }
        if (c < 0x80) out.push(c);
        else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
        else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
        else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return out;
}
async function loadWasmModule(host, wasmPath, timeoutMs) {
    if (wasmCache && wasmCache.path === wasmPath) return wasmCache.mod;
    const r = await httpFull(host + wasmPath, {
        headers: Object.assign({}, DOC_HEADERS, {"Referer": host + "/", "Accept": "*/*"}),
        timeout: timeoutMs, buffer: 2
    });
    if (r.code >= 400) throw new Error("wasm HTTP " + r.code);
    const content = String(r.content || "");
    let bytes = null;
    try { const b = b64ToBytes(content.replace(/\s+/g, "")); if (b.length > 8 && b[0] === 0 && b[1] === 0x61 && b[2] === 0x73 && b[3] === 0x6d) bytes = b; } catch (e) {}
    if (!bytes) {
        const raw = [];
        for (let i = 0; i < content.length; i++) raw.push(content.charCodeAt(i) & 0xff);
        if (raw.length > 8 && raw[0] === 0 && raw[1] === 0x61) bytes = raw;
    }
    if (!bytes) throw new Error("wasm内容非法 len=" + content.length);
    const mod = parseWasmModule(bytes);
    if (mod.exports.build_play_url == null) throw new Error("wasm无build_play_url导出");
    wasmCache = {path: wasmPath, mod: mod};
    return mod;
}
function buildPlayPath(mod, dataid, slug, quality, userlink, nbSt) {
    // wasm-bindgen 堆 + 假 window/document（nb-st 服务器时间 meta）
    const heap = new Array(1024).fill(undefined);
    heap.push(undefined, null, true, false);
    let heapNext = heap.length;
    function addHeapObject(o) {
        if (heapNext === heap.length) heap.push(heap.length + 1);
        const idx = heapNext; heapNext = heap[idx]; heap[idx] = o; return idx;
    }
    function takeObject(idx) {
        const r = heap[idx];
        if (idx >= 1028) { heap[idx] = heapNext; heapNext = idx; }
        return r;
    }
    function WinObj() {}
    function MetaObj() {}
    const meta = new MetaObj(); meta.content = String(nbSt || "");
    const win = new WinObj();
    win.document = {getElementById: function (id) { return id === "nb-st" ? meta : null; }};
    function memStr(ptr, len) { return utf8DecodeBytes(mod.memory.slice(ptr, ptr + len)); }
    let importFns = null;
    function callExport(name, args) {
        return wasmInvoke(mod, mod.exports[name], args, null, null, 0, {steps: 0}, importFns);
    }
    function passStr(s) {
        const buf = utf8EncodeBytes(s);
        const ptr = callExport("__wbindgen_export", [buf.length, 1])[0] >>> 0;
        for (let i = 0; i < buf.length; i++) mod.memory[ptr + i] = buf[i];
        return [ptr, buf.length];
    }
    importFns = mod.imports.map(function (imp) {
        const n = imp.name;
        if (n.indexOf("is_undefined") >= 0) return function (a) { return heap[a] === undefined ? 1 : 0; };
        if (n.indexOf("object_drop") >= 0) return function (a) { takeObject(a); };
        if (n.indexOf("object_clone") >= 0) return function (a) { return addHeapObject(heap[a]); };
        if (n.indexOf("GLOBAL_THIS") >= 0 || n.indexOf("WINDOW") >= 0 || n.indexOf("SELF") >= 0)
            return function () { return addHeapObject(win); };
        if (n.indexOf("GLOBAL") >= 0) return function () { return 0; };
        if (n.indexOf("instanceof_Window") >= 0) return function (a) { return heap[a] instanceof WinObj ? 1 : 0; };
        if (n.indexOf("instanceof_HtmlMetaElement") >= 0) return function (a) { return heap[a] instanceof MetaObj ? 1 : 0; };
        if (n.indexOf("__wbg_document") >= 0) return function (a) {
            const d = heap[a] && heap[a].document;
            return d == null ? 0 : addHeapObject(d);
        };
        if (n.indexOf("getElementById") >= 0) return function (a, p, l) {
            const el = heap[a] && heap[a].getElementById ? heap[a].getElementById(memStr(p, l)) : null;
            return el == null ? 0 : addHeapObject(el);
        };
        if (n.indexOf("__wbg_content") >= 0) return function (ret, a) {
            const pl = passStr(heap[a] ? String(heap[a].content || "") : "");
            for (let k = 0; k < 2; k++)
                for (let i = 0; i < 4; i++) mod.memory[ret + k * 4 + i] = (pl[k] >>> (i * 8)) & 0xff;
        };
        if (n.indexOf("__wbg_now") >= 0) return function () { return Date.now(); };
        if (n.indexOf("throw") >= 0) return function (p, l) { throw new Error(memStr(p, l)); };
        return function () { return 0; };
    });
    const retptr = callExport("__wbindgen_add_to_stack_pointer", [-16])[0];
    const a0 = passStr(dataid), a1 = passStr(slug), a2 = passStr(quality), a3 = passStr(userlink);
    callExport("build_play_url", [retptr, a0[0], a0[1], a1[0], a1[1], a2[0], a2[1], a3[0], a3[1]]);
    function rd32(off) {
        const a = retptr + off;
        return (mod.memory[a] | (mod.memory[a + 1] << 8) | (mod.memory[a + 2] << 16) | (mod.memory[a + 3] << 24)) >>> 0;
    }
    const r0 = rd32(0), r1 = rd32(4);
    const out = memStr(r0, r1);
    try {
        callExport("__wbindgen_add_to_stack_pointer", [16]);
        callExport("__wbindgen_export3", [r0, r1, 1]);
    } catch (e) {}
    if (out.indexOf("/video/play?") !== 0) throw new Error("签名URL异常: " + out.slice(0, 80));
    return out;
}
function randomHex32() {
    let s = "";
    for (let i = 0; i < 32; i++) s += "0123456789abcdef".charAt(Math.floor(Math.random() * 16));
    return s;
}
async function resolvePlayUrl(dataid, slug, deadline) {
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        const remain = deadline - Date.now();
        if (remain < 1500) break;
        try {
            const page = await fetchPage("/play/" + slug, Math.min(4000, remain));
            const html = page.html, host = page.host;
            const ulM = /userlink\s*:\s*'([^']+)'/.exec(html) || /userlink\s*:\s*"([^"]+)"/.exec(html);
            if (!ulM) throw new Error("详情无userlink");
            const stM = /id="nb-st"\s+content="([^"]*)"/.exec(html);
            const bgM = /id="wasm-cfg"[^>]*data-bg="([^"]+)"/.exec(html) ||
                        /data-bg="([^"]+\.wasm)"/.exec(html);
            const wasmPath = bgM ? bgM[1] : "/static/wasm/nbmovie_wasm_bg.d5d51939.wasm";
            const mod = await loadWasmModule(host, wasmPath,
                Math.max(1000, Math.min(4000, deadline - Date.now())));
            const path = buildPlayPath(mod, dataid, slug, "480", ulM[1], stM ? stM[1] : "");
            const apiUrl = host + path + "&session_id=" + randomHex32() + "&switches=0";
            const r = await httpFull(apiUrl, {
                headers: Object.assign({}, DOC_HEADERS, {
                    "Referer": host + "/play/" + slug,
                    "Accept": "application/json, text/plain, */*",
                    "X-Requested-With": "XMLHttpRequest"
                }),
                timeout: Math.max(1000, Math.min(4000, deadline - Date.now()))
            });
            if (r.code >= 400) throw new Error("播放接口 HTTP " + r.code);
            let j = null;
            try { j = JSON.parse(r.content); } catch (e) { throw new Error("播放接口非JSON: " + String(r.content).slice(0, 80)); }
            const urls = j && j.data && j.data.quality_urls;
            if (!j || j.code !== 200 || !urls || !urls.length) {
                if (j && j.code === 401) throw new Error("该片需VIP会员(游客不可播)");
                throw new Error("播放接口 code=" + (j && j.code) + " " + (j && j.message || ""));
            }
            const usable = urls.filter(function (u) { return u && /^https?:\/\//.test(u.url || "") && !u.locked && !u.is_vip; });
            const pick = (usable.length ? usable : urls).slice()
                .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
            if (!pick || !pick.url) throw new Error("播放接口无可用线路");
            return {url: pick.url, host: host};
        } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error("播放解析超时");
}

/* ---------------- logic ---------------- */
const logic = {
    async homeContent() {
        // 静态零请求: 分类+筛选字典直接返回
        const filters = {};
        CLASSES.forEach(function (c) { filters[c.type_id] = SHARED_FILTERS; });
        return {class: CLASSES, filters: filters};
    },
    async homeVideoContent() {
        try {
            const page = await fetchPage("/filter?classify=1&page=1", 6000);
            return {list: parseCards(page.html, page.host)};
        } catch (e) { return {list: [diagItem("主页", e)]}; }
    },
    async categoryContent(tid, pg, filter, extend) {
        const classify = ["1", "2", "3", "4"].indexOf(String(tid)) >= 0 ? String(tid) : "1";
        const page = Math.max(1, parseInt(pg) || 1);
        const ext = parseExtend(extend);
        let path = "/filter?classify=" + classify;
        ["types", "areas", "years", "tags"].forEach(function (k) {
            if (ext[k]) path += "&" + k + "=" + encodeURIComponent(ext[k]);
        });
        if (ext.sort_by) path += "&sort_by=" + encodeURIComponent(ext.sort_by) + "&order=desc";
        path += "&page=" + page;
        try {
            const r = await fetchPage(path, 8000);
            const list = parseCards(r.html, r.host);
            if (!list.length && page === 1) throw new Error("分类空列表 " + path);
            return pageResult(list, page, 24);
        } catch (e) { return diagPage(page, "分类", e); }
    },
    async detailContent(ids) {
        const slug = String(Array.isArray(ids) ? ids[0] : ids || "").trim();
        try {
            if (!/^[A-Za-z0-9]+$/.test(slug)) throw new Error("详情id非法: " + slug);
            const r = await fetchPage("/play/" + slug, 8000);
            return {list: [parseDetail(r.html, slug, r.host)]};
        } catch (e) {
            const d = diagItem("详情", e);
            d.vod_content = d.vod_remarks;
            d.vod_play_from = "诊断";
            d.vod_play_url = "失败$nfys-diag";
            return {list: [d]};
        }
    },
    async searchContent(wd, quick, pg) {
        const keyword = String(wd || "").trim();
        const page = Math.max(1, parseInt(pg) || 1);
        if (!keyword) return emptyPage(page);
        const isQuick = quick === true || quick === 1 || quick === "1" || quick === "true";
        try {
            // search 总预算5s封顶
            const r = await fetchPage("/search?q=" + encodeURIComponent(keyword) + "&page=" + page, 4500);
            return pageResult(parseCards(r.html, r.host), page, 20);
        } catch (e) { return isQuick ? emptyPage(page) : diagPage(page, "搜索", e); }
    },
    async playerContent(flag, id) {
        try {
            const parts = String(id || "").split("|");
            if (parts.length < 2 || !/^\d+$/.test(parts[0]) || !/^[A-Za-z0-9]+$/.test(parts[1]))
                throw new Error("选集id非法: " + id);
            const res = await resolvePlayUrl(parts[0], parts[1], Date.now() + 9500);
            return {
                parse: 0, jx: 0, url: res.url,
                header: {"User-Agent": UA, "Referer": res.host + "/"}
            };
        } catch (e) {
            return {parse: 0, jx: 0, url: "",
                msg: "奈菲影视播放失败(10s内): " + errText(e) + "，请切备用线路/换源"};
        }
    }
};

export default dual(logic);
