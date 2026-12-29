# tvbox

TVBox / CatVod 配置仓库。

## 配置地址（任选其一，优先用镜像）

```
https://cdn.jsdelivr.net/gh/xiaopeng2024/tvbox@9d0b4df9e5868295028bac0e4a7ef0180f4d503d/config.json
https://gh-proxy.com/https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
```

在 TVBox 设置里填上面的地址即可，优先第一条（锁定提交号，内容确定）。`raw.githubusercontent.com` 在国内经常连不上或很慢，会导致「配置解析失败」；jsDelivr 的 `@main` 分支地址和 gh-proxy 都有缓存延迟（2026-12-29 实测 config.json 一度仍是旧版），gh-proxy 会自动跟随更新、缓存约几分钟。相对路径 `./js/aptv.js` 会在同一镜像下解析。

配置已精简到只剩 `sites`：不带 `spider` jar（苹果影视是 JS 源，靠壳内置 JS 引擎运行，不需要 jar；jar 下载失败会让整个配置解析失败），不带空的 lives/parses/wallpaper/doh 等字段。

## 源列表（1 个，更新于 2026-12-29）

| 源 | 文件 | 说明 |
| --- | --- | --- |
| 苹果影视 | `js/aptv.js` | aptv8.com，自包含单文件（只依赖壳提供的 catvod 模块）；大类：热门/电影/电视剧/动漫/短剧/综艺/漫剧/海外剧；大类下挂板块、地区、年份、标签、更新状态、排序筛选。封面为站点加密图片，壳内不显示封面 |

## 目录

- `config.json` — 主配置（仅 sites）
- `js/` — CatVod JS 源，配置里用 `./js/xxx.js` 引用
- `lib/` — 旧版共用垫片，当前源已内联，不再引用
- `py/` — Python 源，配置里用 `./py/xxx.py` 引用
- `jar/` — 本地 jar 目录（当前未使用）

相对路径相对于 config.json 所在目录，不要单独拷走 config.json。
