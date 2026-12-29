# tvbox

TVBox / CatVod 配置仓库。

## 配置地址（任选其一，优先用镜像）

```
https://cdn.jsdelivr.net/gh/xiaopeng2024/tvbox@e9084cc48e445c04e92c230e044da09d545d1d7c/config.json
https://gh-proxy.com/https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
```

在 TVBox 设置里填上面的地址即可，优先第一条（锁定提交号，内容确定）。`raw.githubusercontent.com` 在国内经常连不上或很慢，会导致「配置解析失败」；jsDelivr 的 `@main` 分支地址和 gh-proxy 都有缓存延迟（2026-12-29 实测 config.json 一度仍是旧版），gh-proxy 会自动跟随更新、缓存约几分钟。相对路径 `./js/aptv.js`、`./js/cz4k.js` 会在同一镜像下解析。

配置已精简到只剩 `sites`：不带 `spider` jar（苹果影视是 JS 源，靠壳内置 JS 引擎运行，不需要 jar；jar 下载失败会让整个配置解析失败），不带空的 lives/parses/wallpaper/doh 等字段。

## 源列表（2 个，更新于 2026-12-29）

| 源 | 文件 | 说明 |
| --- | --- | --- |
| 苹果影视 | `js/aptv.js` | aptv8.com，CatVod JS 源（经 lib/dual.js 兼容新旧壳）；home 静态返回零请求，分类/搜索/详情/播放串行容错；大类：热门/电影/电视剧/动漫/短剧/综艺/漫剧/海外剧；大类下挂板块、地区、年份、标签、更新状态、排序筛选。封面为站点加密 .tvi 图片，vod_pic 走壳本地代理、源内 proxy 解密（TVIMAGE1，T 表 AES-CTR 跳过 GHASH 校验，解密提速约 27 倍）后返回，列表/搜索/详情均显示封面；proxy 失败一律返回 200 占位图（不返回 404/502 错误数组，防 jun 壳 NanoHTTPD 状态为 null 崩溃）；分类/搜索时经壳异步 http 并行预取本页+下一页封面入缓存（壳 JS 单线程、proxy 串行，预取走 OkHttp 线程池），真图长缓存、占位图禁缓存。分页为无状态分片（一次拉 90 条切片，第 1~3 页各 1 次请求，pagecount 给足防壳误判末页）。播放线路按站点前端同法判定可用性：线路目录 catalog 有线路2 + VIP1（requires_vip=true），游客身份 items 只有线路2 能播，强行请求 VIP1 播放返回 503、站点前端点 VIP 直接跳开通页，故详情只放能播的线路、不放死线路；服务端若开放 VIP 试用（VIP 线路进 items）会自动带上。接口失败时列表会显示一条「⚠ 苹果影视请求失败（截图发我）」诊断条目，备注里带失败阶段和错误信息（诊断用，成功时不出现） |
| 厂长资源 | `js/cz4k.js` | cz4k.com（官方镜像 www.4kcz.com / czzy.top 自动兜底），WordPress 站；home 静态零请求，大类：全部/站长推荐/电影/电视剧/动画/国产剧/美剧/韩剧/日剧/海外剧（其他）/华语电影/欧美电影/日本电影/韩国电影/英国电影/法国电影/印度电影/俄罗斯电影/加拿大电影/会员专区，每类下挂类型标签筛选（剧情/动作/喜剧等 29 个）；详情多线路全放（paly_list_btn 分组，组名取站点 tab）；播放页三种形态全处理（Cloud iframe 反转 hex、player/rand AES 解密、wp_nonce 混淆脚本）；封面明文图直连。内容站前有雷池 WAF 按 TLS 指纹/IP 拦截（curl/OpenSSL 指纹全 403、Java 指纹可过，见 gongchuang Czzy.java 实证）；源内三域名×三套请求头画像（PC/Java 爬虫画像、移动 UA+esc cookie、iPhone UA）轮换兜底，搜索走 /nimasile/?q=。2026-12-29 真机（开 VPN）三域名全被拦，诊断条目改为短标题「⚠ 厂长403·WAF拦截」+ 点开详情看完整错误与关 VPN 提示；本机出口同样被拦，真实站点仍未能在此实测，模拟 harness 验证画像轮换/诊断/搜索路径 |

## 目录

- `config.json` — 主配置（仅 sites）
- `js/` — CatVod JS 源，配置里用 `./js/xxx.js` 引用
- `lib/` — dual.js/catvod.js 共用适配层（与 qist/tvbox 已验证源同结构），JS 源经 `../lib/dual.js` 引用，不要删
- `py/` — Python 源，配置里用 `./py/xxx.py` 引用
- `jar/` — 本地 jar 目录（当前未使用）

相对路径相对于 config.json 所在目录，不要单独拷走 config.json。
