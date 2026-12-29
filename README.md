# tvbox

TVBox / CatVod 配置仓库。

## 配置地址

```
https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
```

在 TVBox 设置里填上面的地址即可。

## 源列表（1 个，更新于 2026-12-29）

| 源 | 文件 | 说明 |
| --- | --- | --- |
| 苹果影视 | `js/aptv.js` | aptv8.com，大类：热门/电影/电视剧/动漫/短剧/综艺/漫剧/海外剧；大类下挂板块、地区、年份、标签、更新状态、排序筛选。封面为站点加密图片，壳内不显示封面 |

## 目录

- `config.json` — 主配置（sites / lives / parses / doh / rules / ads）
- `js/` — CatVod JS 源，配置里用 `./js/xxx.js` 引用
- `lib/` — JS 源共用垫片（dual/catvod，兼容新旧壳）
- `py/` — Python 源，配置里用 `./py/xxx.py` 引用
- `jar/` — 本地 jar 目录；当前 `spider` 引用 qist/tvbox 的 spider.jar（md5 校验），供 `csp_` 源使用

相对路径相对于 config.json 所在目录，不要单独拷走 config.json。
