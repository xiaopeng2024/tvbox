# tvbox

TVBox / CatVod 配置仓库。

## 配置地址

```
https://raw.githubusercontent.com/xiaopeng2024/tvbox/main/config.json
```

在 TVBox 设置里填上面的地址即可。

## 目录

- `config.json` — 主配置（sites / lives / parses / doh / rules / ads）
- `js/` — drpy JS 源，配置里用 `./js/xxx.js` 引用
- `py/` — Python 源，配置里用 `./py/xxx.py` 引用
- `jar/` — spider.jar，配置里用 `./jar/spider.jar;md5;...` 引用

相对路径相对于 config.json 所在目录，不要单独拷走 config.json。
