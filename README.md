# tvbox

TVBox / CatVod 配置仓库。

## 配置地址（任选其一，优先用镜像）

```
https://cdn.jsdelivr.net/gh/xiaopeng2024/tvbox@01fa3950153617b85ac7cb41f62deeee374853bc/config.json
https://gh-proxy.com/https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
```

在 TVBox 设置里填上面的地址即可，优先第一条（锁定提交号，内容确定）。`raw.githubusercontent.com` 在国内经常连不上或很慢，会导致「配置解析失败」；jsDelivr 的 `@main` 分支地址和 gh-proxy 都有缓存延迟（2026-12-29 实测 config.json 一度仍是旧版），gh-proxy 会自动跟随更新、缓存约几分钟。相对路径 `./js/aptv.js` 会在同一镜像下解析。

配置只带 `spider` + `sites`，不带空的 lives/parses/wallpaper/doh 等字段。厂长资源 jar 双挂：全局 `spider`（ghproxy.net，与上游 tv.json 同款写法）+ 站点级 `jar`（gh-proxy.com 备用托管，同一 jar 同一 md5）。2026-12-29 真机实测只挂站点级 jar 时厂长无分类（壳回退豆瓣热播主页），Czzy 的 homeContent 先请求站点、失败返回空分类，无法区分 jar 未加载与 WAF 拦截；双挂覆盖「旧版壳不认站点 jar」与「单一 jar 托管不可达」两种情况。注意全局 jar 下载失败会让整个配置加载失败，此时回退上一版锁定地址。

## 源列表（2 个，更新于 2026-12-29）

| 源 | 文件 | 说明 |
| --- | --- | --- |
| 苹果影视 | `js/aptv.js` | aptv8.com，CatVod JS 源（经 lib/dual.js 兼容新旧壳）；home 静态返回零请求，分类/搜索/详情/播放串行容错；大类：热门/电影/电视剧/动漫/短剧/综艺/漫剧/海外剧；大类下挂板块、地区、年份、标签、更新状态、排序筛选。封面为站点加密 .tvi 图片，vod_pic 走壳本地代理、源内 proxy 解密（TVIMAGE1，T 表 AES-CTR 跳过 GHASH 校验，解密提速约 27 倍）后返回，列表/搜索/详情均显示封面；proxy 失败一律返回 200 占位图（不返回 404/502 错误数组，防 jun 壳 NanoHTTPD 状态为 null 崩溃）；分类/搜索时经壳异步 http 并行预取本页+下一页封面入缓存（壳 JS 单线程、proxy 串行，预取走 OkHttp 线程池），真图长缓存、占位图禁缓存。分页为无状态分片（一次拉 90 条切片，第 1~3 页各 1 次请求，pagecount 给足防壳误判末页）。播放线路按站点前端同法判定可用性：线路目录 catalog 有线路2 + VIP1（requires_vip=true），游客身份 items 只有线路2 能播，强行请求 VIP1 播放返回 503、站点前端点 VIP 直接跳开通页，故详情只放能播的线路、不放死线路；服务端若开放 VIP 试用（VIP 线路进 items）会自动带上。接口失败时列表会显示一条「⚠ 苹果影视请求失败（截图发我）」诊断条目，备注里带失败阶段和错误信息（诊断用，成功时不出现） |
| 厂长资源 | `csp_Czzy`（全局 spider + 站点级 jar 双挂） | 2026-12-29 起改 Java jar 源：JS 源路线真机实测被站前雷池 WAF 拦死（关 VPN 亦然，分类列表为空），WAF 按 TLS 指纹拦截、Java 指纹可过，故改用 gongchuang1089/CatVodSpider-standalone 的 Czzy 爬虫（默认域名 www.4kcz.com，homeContent 先请求 /movie_bt 解析分类、失败返回空，分类/筛选/线路由 jar 本身提供）。jar 锁定提交 503309d，md5 28e898c69cca007195b0de5c09a30429、85380 字节，已验含 com/github/catvod/spider/Czzy.class；托管 ghproxy.net（全局）+ gh-proxy.com（站点级）双路实测 200 且 md5 一致（jsDelivr 对 jar 返回 403、ghfast.top/mirror.ghproxy.com 不可达，均不可用；qist 的 spider.jar 不含 Czzy）。只挂站点级 jar 时真机无分类，故改双挂。旧 JS 源 `js/cz4k.js` 保留在仓库但配置不再引用。jar 在真机上的分类/播放待实测；若配置加载失败，回退上一版锁定地址 |

## 目录

- `config.json` — 主配置（仅 sites）
- `js/` — CatVod JS 源，配置里用 `./js/xxx.js` 引用
- `lib/` — dual.js/catvod.js 共用适配层（与 qist/tvbox 已验证源同结构），JS 源经 `../lib/dual.js` 引用，不要删
- `py/` — Python 源，配置里用 `./py/xxx.py` 引用
- `jar/` — 本地 jar 目录（当前未使用）

相对路径相对于 config.json 所在目录，不要单独拷走 config.json。
