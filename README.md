# tvbox

TVBox / CatVod 配置仓库。

## 配置地址（任选其一，优先用镜像）

```
https://cdn.jsdelivr.net/gh/xiaopeng2024/tvbox@cf0455f9c315672b937849a55ce4f12fb52b79bb/config.json
https://gh-proxy.com/https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
```

在 TVBox 设置里填上面的地址即可，优先第一条（锁定提交号，内容确定）。`raw.githubusercontent.com` 在国内经常连不上或很慢，会导致「配置解析失败」；jsDelivr 的 `@main` 分支地址和 gh-proxy 都有缓存延迟，gh-proxy 会自动跟随更新、缓存约几分钟。相对路径 `./js/aptv.js`、`./js/cz4k.js` 会在同一镜像下解析。

配置只带 `sites`，不带 spider/lives/parses/wallpaper/doh 等字段。

## 源列表（3 个，更新于 2026-12-29）

加载顺序：NO视频第一，厂长资源第二，苹果影视第三（新源默认优先显示）。

| 源 | 文件 | 说明 |
| --- | --- | --- |
| NO视频 | `js/novipnoad2.js` | novipnoad.cc，CatVod JS 源；分类对齐站点导航：剧集（港/台/欧美/日/韩/泰/土耳其剧筛选）/电影/动画/综艺/音乐/短片/其他 + 排序筛选；镜像 cc/uk/net/us/xyz/com/ca 自动切换；搜索 `/?s=`，详情选集走 playInfo vid/pkey 拼播放器页嗅探。2026-12-29 新增：归档首页实测解析 30 条、模拟分类第1/2页/搜索/详情/播放链通过；真实站点在此被 Cloudflare 验证页拦（出口 IP），待真机验证；2026-12-29 真机分类空列表后修复：uk 镜像优先（维护插件同款 host）、三套请求头画像、Cookie 持久化、30x 跳转跟踪、分类路径对齐插件 /{cat}/page/{pg}/?orderby=、双通道列表解析、失败诊断带各镜像状态码/标题预览、单请求超时 8s 防串行超时空列表，待真机复测；2026-12-29 多集播放修复（基于用户手动版 263ef5f）：playInfo 为 JSON 键名带引号，旧正则取不到 pkey 致多集每集掉进单集详情页嗅探分支（多集详情页初始不加载任何一集）播不了，单集走该分支故正常；已修键名引号容错、ref 传完整详情 URL、player.php 只带 id+device（对齐维护插件）、proxy 参数 query 字符串容错、预拉取失败兜底走该集 v1 页；模拟 harness 多集选集/每集播放/单集回归通过，真实站点在此仍被 Cloudflare 拦，待真机验证；2026-12-29 多集嗅探再修复：真机单集能播多集卡嗅探，vid 本体为 lftn-...|token%2F... 自带编码（截图 Slftn/Mlftn 的 S/M 是源内 mode 前缀），多集拼 v1 URL 时对 vid 二次编码成 %252F 致服务端解码后 vid 对不上、校验不过；改拼 query 只编码一次（先解一层再编码，服务端解码结果与维护插件原样拼接一致），player.php id 同改；双壳 harness 多集详情→播放→proxy 链/兜底 v1/单集 S 回归/aptv home 回归通过，真实站点仍被 Cloudflare 拦，待真机验证；2026-12-29 多集改直解（真机仍卡嗅探）：按维护插件 muedsa/novipnoad-plugin 路线，拉 v1 页取浏览器完整性检查 JS，纯 JS wasm 迷你解释器（i32 子集，v4 DJB2/v5 FNV-1a+env.step 指纹）派生 ckey/vkey，player.php 取 jsapi，资源式请求头带 ckey/ref/ip/time 请求 jsapi，RC4 解密 videoUrl 出直链 parse:0 起播（播放域名先试插件同款 http），直解失败回退原 proxy 嗅探/v1 页嗅探，单集 S 路径不变；双壳 harness 合成 v4/v5/指令覆盖 wasm 夹具直解、jsapi 403 回退、单集零请求、aptv home 回归通过，真实站点仍被 Cloudflare 拦，待真机验证；2026-12-29 多集按真机浏览器成功网络日志再对齐：日志 v1 请求 url=ftn-<digits>、ref 只传详情路径、https 播放域名，而详情 data-vid/playInfo.vid 是 lftn-<digits>|token 形态，旧版整串当 vid 拼 v1/player.php 对不上；改 vid 归一为 ftn-<digits>（选集与播放双处，旧缓存集 id 也兼容）、ref 只传路径、https 播放域名优先 http 兜底、pkey 单次编码 %3D 与日志一致；双壳 harness 真实链夹具（ftn- vid/路径 ref/enc-vod jsapi 形态）多集 v1+player.php 请求与日志逐项一致、直解失败回退 proxy 嗅探、单集 S 零请求不变、aptv home 8 类回归通过，真实站点仍被 Cloudflare 拦，待真机验证；2026-12-29 多集按用户 view-source 真实详情源码纠正：playInfo 只有 pkey 无 vid，选集按钮 data-vid 无引号 ftn-<10位>（E01=ftn-1798438679/E02=ftn-1798438682），此前 lftn-|token 为误判、app 截图 Mlftn 是旧缓存集 id；提取逐字对齐 data-vid、normalize 只剥旧缓存 l/|token 兼容，直解 Referer 按浏览器链逐跳对齐（详情→v1→player.php→jsapi）；真实详情 HTML 双壳 harness 选集/v1+player.php 请求/回退嗅探/单集 S 零请求/aptv home 8 类全过，真实站点仍被 Cloudflare 拦，待真机验证；2026-12-29 真机换 pin 后播放地址仍 Mlftn- 开头（壳按 key/路径缓存旧 JS），改名 js/novipnoad2.js + key novipnoad2 破缓存（旧文件保留），normalizeVid 强化兼容镜像 lftn-<digits>|token 变体（选集三条构造路径全归一），详情备注带 v2 标记确认新 JS 已加载；真实详情 HTML + lftn 变体双壳 harness 选集 M|ftn-…/v1 请求逐字/单集 S 零请求/aptv home 8 类全过，待真机验证；2026-12-29 真机清数据换 pin 后仍 Mlftn-（非缓存，分类锁定 goodHost=uk 后详情走 uk 形态与 cc 源码不一致），v3：详情强制 cc 域名优先（其余镜像兜底）、直解先试 https://player.novipnoad.cc 再试集内 playerHost、集 id mode 改 M3 且集名/备注带 v3 标记证明新 JS（播放地址应显示 M3ftn-…，若仍 Mlftn- 即配置未加载新版）；双壳 harness 五变体（cc 无引号 ftn/pkey-only、uk 带引号 lftn|token、uk 无引号 lftn|token、playInfo vid lftn|token、单集 S）全产出 M3|ftn-1798420041 且详情首请求 cc、直解 v1 请求 player.novipnoad.cc 逐字、单集 S 零请求、aptv home 8 类回归全过，真实站点仍被 Cloudflare 拦，待真机验证；2026-12-29 v5：v4 真机诊断实证 v1 页拉取成功（12845B）、完整性 JS 8129B 但无 atob wasm，真实载体形态不同；改通用提取（扫全部 script+外部脚本，atob 单/拼、裸 base64 字面量、Uint8Array 数组、data:wasm、\x00asm 转义，验魔数），device 多形态，诊断带脚本列表/最长字面量/关键词，集 mode M5·v5、诊断 D5，v1 嗅探回退与单集 S 不变；五载体变体+双壳 harness+aptv home 8 类回归通过，真实站点仍被 Cloudflare 拦，待真机验证；2026-12-29 v6：v5 真机诊断 integrityLen=8379、combinedLen=174892、外链仅 jquery/player-rtc（无 wasm），载体在内联完整性 JS 混淆里；改抓完整性 JS 中 fetch 的 .wasm/integrity/auth 候选 URL（buffer:2 验魔数）、字符串数组拼装与 XOR 载体提取，诊断只报完整性 JS 内 atob/fetch/WebAssembly/Uint8Array/fromCharCode 上下文片段+URL 字面量，集 mode M6·v6、诊断 D6；双壳 harness fetch 候选/字符串数组/诊断上下文/单集 S/aptv home 8 类通过，真实站点仍被 Cloudflare 拦，待真机验证；2026-12-29 v4：v3 真机集名 E07·v3/地址 M3|ftn-1798331744 证明新 JS 已加载且 vid 正确（截图「l」是分隔符 | 渲染像小写 L），真失败是直解失败后本地 proxy 预拉取嗅探卡死（proxy HTML origin/integrity JS 在 WebView 跑不通）；删 proxy 嗅探回退，改直走浏览器成功链 v1 页嗅探 https://player.novipnoad.cc/v1/?url=ftn-…&pkey=…&ref=/详情路径（UA+Referer 详情完整 URL）；详情加第二条「诊断」线路（集名 E07诊断·v4、mode D3，只跑直解、失败原因大字页显示并写入详情简介尾部/分类诊断条目）；集 id mode 改 M4、集名/备注 v4（兼容旧 M/M3/S）；QuickJS 硬化：Uint8Array/subarray 改普通数组、Math.clz32/trunc 纯 JS 兜底、atob 分段拼接容错、直解错误分阶段标注 [device]/[wasm]/[player.php]/[jsapi]/[decrypt]；双壳 harness 真实详情 HTML+合成直解成功夹具 47 项全过（直解 parse:0、失败回退 v1 嗅探逐字、D3 诊断页、单集 S 零请求、aptv home 8 类），真实站点仍被 Cloudflare 拦，待真机验证；2026-12-29 v7：v6诊断视频实证 wasm base64 拆变量拼接 Jy.atob(M2+uIZ+Ut3Q+Vx) 后滚动 XOR 变换（E8N=(211+idx*13)&255、步进+29）；改变量解析器（字符串/拼接/数组索引/atob 表达式求值）+ 滚动算术密钥流变换求解（xor/add/sub 由魔数反解 seed/step）+ 单字节 XOR，诊断带 atobExprs 解析长度，集 mode M7·v7、诊断 D7；夹具（拆变量+滚动 XOR step13/29、数组索引）提取验魔数通过，详情选集 M7/D7、单集 S、aptv home 8 类回归通过，真实站点仍被 Cloudflare 拦，待真机验证 |
| 厂长资源 | `js/cz4k.js` | cz4k.com，CatVod JS 源；home 静态返回 20 个大类 + 29 个类型标签筛选（真机分类可加载）；三域名（cz4k.com/4kcz.com/czzy.top）× 三套请求头画像轮换，搜索走 `/nimasile/?q=`，详情多线路，封面明文直连，播放页三种已知形态解码。2026-12-29 采用用户提供的 Gemini 修复版：dual.js 新增 httpFull（返回状态码/响应头），源内加 Cookie 持久化（esc_search_captcha + Set-Cookie 回存）、30x/btwaf JS 跳转跟踪、WAF 页检测与内容校验、浏览器请求头补齐、首页拉最新列表、搜索路径调整；双壳 harness 回归通过（苹果影视分类/搜索/详情/播放/封面正常，厂长模拟列表/搜索/详情/播放正常），真实站点在此仍被雷池 WAF 403 拦、只出诊断条目，待真机验证；不带 jar/全局 spider，无「By 共创已加载」提示。2026-12-29 再采用 Gemini 第二版修复（仅替换 js/cz4k.js，lib/dual.js 未动）：新增前端动态加密页解包（内联脚本沙箱执行 + 纯 JS AES-CBC/CTR/GCM + forge/CryptoJS/crypto.subtle shim + document.write/JS Cookie/跳转捕获），诊断条目带页面预览（状态码/长度/标题/脚本/片段）；双壳 harness 回归通过（苹果影视热门推荐第1/2页、搜索、详情、播放 m3u8 200、封面 proxy JPEG/占位图；厂长模拟分类第1/2页、搜索、详情、播放及解包页均正常），真实站点在此仍被雷池 WAF 403 拦（诊断正常），待真机验证。2026-12-29 再采用 Gemini 第三版修复（仅替换 js/cz4k.js，lib/dual.js 未动）：新增 czzy.site 镜像（共四域名）、分类按站点实测导航改为 18 大类（全部/最新电影/豆瓣Top250/高分影视/国产剧/美剧/韩剧/日剧/海外剧/番剧/剧场版/华语/欧美/韩国/日本/印度/俄罗斯/加拿大电影）+ 类型标签筛选、分类真实路径与系列兜底路径、干净 PC/Android 请求头优先（cookie 仅兜底画像）、雷池动态加密页先解包再判 WAF（剥离内联 forge 走内置 shim、逐段执行脚本、URL/DOM 垫片）、搜索改 /nimasile?q= 优先、播放优先 viframe 并还原 &amp;、诊断预览转义防详情页吞字；双壳 harness 回归通过（苹果影视热门推荐第1/2页、搜索、详情、播放 m3u8 200、封面 proxy JPEG/占位图；厂长模拟分类第1/2页、搜索、详情、播放及解包页均正常），真实站点在此仍被雷池 WAF 403 拦（诊断正常），待真机验证 |
| 苹果影视 | `js/aptv.js` | aptv8.com，CatVod JS 源（经 lib/dual.js 兼容新旧壳）；home 静态返回零请求，分类/搜索/详情/播放串行容错；大类：热门/电影/电视剧/动漫/短剧/综艺/漫剧/海外剧；大类下挂板块、地区、年份、标签、更新状态、排序筛选。封面为站点加密 .tvi 图片，vod_pic 走壳本地代理、源内 proxy 解密后返回；proxy 失败一律返回 200 占位图；分类/搜索时并行预取本页+下一页封面入缓存。分页为无状态分片。播放只放游客能播的线路（线路2），VIP1 需付费不放死线路，服务端开放试用会自动带上。接口失败时列表显示诊断条目 |

## 目录

- `config.json` — 主配置（仅 sites）
- `js/` — CatVod JS 源，配置里用 `./js/xxx.js` 引用
- `lib/` — dual.js/catvod.js 共用适配层，JS 源经 `../lib/dual.js` 引用，不要删
- `py/` — Python 源
- `jar/` — 本地 jar 目录（当前未使用）

相对路径相对于 config.json 所在目录，不要单独拷走 config.json。
