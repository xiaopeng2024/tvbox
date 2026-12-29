// 用命名空间导入：FongMi 5.9.3 内置 catvod 模块，必须继承其 Spider；
// “影视”等壳没有内置模块，会把 "catvod" 当相对路径解析成空模块，这里再回退到本地垫片。
import * as BUILTIN from "catvod";
import * as SHIM from "./catvod.js";

const Spider = (BUILTIN && typeof BUILTIN.Spider === "function") ? BUILTIN.Spider : SHIM.Spider;
const net = (BUILTIN && BUILTIN.net && typeof BUILTIN.net.req === "function") ? BUILTIN.net : SHIM.net;

// 3.3.2 的 js/lib/http.js 用顶层 let 定义 req（不是 globalThis.req），
// 所以用 typeof 判断；5.9.3 没有全局 req。
const LEGACY = typeof req === "function";

export function isLegacy() {
    return LEGACY;
}

// 默认请求头。单个请求要换 UA/Referer 时不要整包替换：
//   getJSON(url, {headers: {"User-Agent": "xxx"}})
// 或简写：
//   getJSON(url, {ua: "xxx"})
// 其余默认头会保留；headers 里的同名键优先。
export const DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0 Safari/537.36";

function headers(extra) {
    return Object.assign({"User-Agent": DEFAULT_UA}, extra || {});
}

export async function http(url, options) {
    const opts = Object.assign({}, options || {});
    opts.headers = headers(opts.headers);
    if (opts.ua) {
        opts.headers["User-Agent"] = opts.ua;
        delete opts.ua;
    }
    // 响应形状容错（2026-12-29 真机排查后加）：个别壳 req 是异步的、
    // 直接返回字符串、或把正文放在 body 字段；HTTP 错误码抛出来，
    // 避免被上层吞成空列表无从定位。
    let res = LEGACY ? req(url, opts) : await net.req(url, opts);
    if (res && typeof res.then === "function") res = await res;
    if (typeof res === "string") return res;
    if (res && res.error) throw new Error(String(res.error));
    if (res && res.code != null && Number(res.code) >= 400)
        throw new Error("HTTP " + res.code);
    if (res && res.content != null) return String(res.content);
    if (res && res.body != null) return String(res.body);
    return "";
}

export async function getJSON(url, options) {
    return JSON.parse(await http(url, options));
}

// proxy 返回形状兜底：壳的 NanoHTTPD 本地代理直接拿 proxy 返回数组的
// 第 0 位当 HTTP 状态，返回 null/undefined/短数组/非 200 错误数组会让
// jun 等 TVBoxOSC fork 状态映射为 null、sendResponse FATAL 崩掉 app
// （2026-12-29 真机刷封面第 2 页实证）。包装层统一校验：任何不合法
// 返回（包括 logic.proxy 抛错、旧壳同步路径漏出 Promise）一律换成
// 200 + 1x1 透明 PNG，合法返回原样放行。
const PROXY_PLACEHOLDER_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
function proxyPlaceholder(legacyShape) {
    // 占位图禁缓存：否则一次失败会被图片加载器长期记成这张封面。
    const headers = {"Cache-Control": "no-store"};
    if (legacyShape)
        return [200, "image/png", PROXY_PLACEHOLDER_B64, headers, 1];
    // 占位 PNG 字节写死，不依赖壳是否提供 atob。
    return [200, "image/png", [137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,4,0,0,0,181,28,12,2,0,0,0,11,73,68,65,84,120,218,99,252,95,15,0,3,3,2,0,239,162,167,91,0,0,0,0,73,69,78,68,174,66,96,130], headers];
}
function validProxyResult(r, legacyShape) {
    if (!Array.isArray(r) || r.length < 3) return null;
    const code = Number(r[0]);
    if (!isFinite(code) || Math.floor(code) !== code || code !== 200) return null;
    if (typeof r[1] !== "string" || !r[1]) return null;
    const body = r[2];
    const bodyOk = (typeof body === "string" && body.length > 0) ||
        (Array.isArray(body) && body.length > 0) ||
        (body && typeof body === "object" && body.length > 0);
    if (!bodyOk) return null;
    const headers = (r[3] && typeof r[3] === "object" && !Array.isArray(r[3]))
        ? r[3] : {"Cache-Control": "public, max-age=86400"};
    if (legacyShape) {
        // 旧壳正文必须是 base64 字符串 + 第五位 1；字节数组正文转 base64。
        if (typeof body === "string") return [200, r[1], body, headers, 1];
        try {
            let bin = "";
            for (let i = 0; i < body.length; i += 8192)
                bin += String.fromCharCode.apply(null,
                    Array.prototype.slice.call(body, i, i + 8192));
            return [200, r[1], btoa(bin), headers, 1];
        } catch (e) { return null; }
    }
    return [200, r[1], body, headers];
}
function safeProxy(logic, params, legacyShape) {
    let r;
    try {
        r = logic.proxy ? logic.proxy(params) : null;
    } catch (e) {
        return proxyPlaceholder(legacyShape);
    }
    if (r && typeof r.then === "function") {
        // 旧壳同步取数组，Promise 漏进去会被壳当空结果、状态为 null 崩；
        // 新壳可 await，校验后放行，reject 换占位图。
        if (legacyShape) return proxyPlaceholder(true);
        return r.then(
            v => validProxyResult(v, false) || proxyPlaceholder(false),
            () => proxyPlaceholder(false));
    }
    return validProxyResult(r, legacyShape) || proxyPlaceholder(legacyShape);
}

// 把一份 async 业务逻辑同时包装成 3.3.2 旧对象和 5.9.3 新类。
// logic 方法名用新式：init/homeContent/homeVideoContent/categoryContent/
// detailContent/searchContent/playerContent。
export function dual(logic) {
    const legacy = {
        init(ext) {
            return logic.init ? logic.init(ext) : undefined;
        },
        async home(filter) {
            return JSON.stringify(await logic.homeContent(filter));
        },
        async homeVod() {
            const data = logic.homeVideoContent ? await logic.homeVideoContent() : {list: []};
            return JSON.stringify(data);
        },
        async category(tid, pg, filter, extend) {
            return JSON.stringify(await logic.categoryContent(tid, pg, filter, extend));
        },
        async detail(id) {
            return JSON.stringify(await logic.detailContent([id]));
        },
        async search(wd, quick, pg) {
            return JSON.stringify(await logic.searchContent(wd, quick, pg || "1"));
        },
        async play(flag, id, flags) {
            return JSON.stringify(await logic.playerContent(flag, id, flags));
        },
        // proxy 不做 JSON 包装、也不强制 async：旧壳同步调用并直接取返回数组
        // [code, mime, base64, headers, 1]，logic.proxy 在旧壳下同步返回。
        // safeProxy 保证恒返回合法 200 数组，防 NanoHTTPD 状态为 null 崩 app。
        proxy(params) {
            return safeProxy(logic, params, true);
        }
    };

    if (LEGACY) {
        // 拼接键名，避免 3.3.2 对 __JS_SPIDER__ 的字符串替换
        globalThis["__JS" + "_SPIDER__"] = legacy;
    }

    class App extends Spider {
        constructor() {
            super();
            // 新壳 Spider.proxyUrl(params, local) 生成带 siteKey 路由的本地
            // 代理地址（封面等走 proxy 时用）；没有该方法的壳走 logic 内的
            // getProxy(true) / 127.0.0.1:9978 兜底。
            if (logic.setProxyUrl && typeof this.proxyUrl === "function") {
                try { logic.setProxyUrl(params => this.proxyUrl(params, true)); } catch (e) {}
            }
        }
        init(ext) {
            return logic.init ? logic.init(ext) : undefined;
        }
        homeContent(filter) {
            return logic.homeContent(filter);
        }
        homeVideoContent() {
            return logic.homeVideoContent ? logic.homeVideoContent() : {list: []};
        }
        categoryContent(tid, pg, filter, extend) {
            return logic.categoryContent(tid, pg, filter, extend);
        }
        detailContent(ids) {
            return logic.detailContent(ids);
        }
        searchContent(wd, quick, pg) {
            return logic.searchContent(wd, quick, pg);
        }
        playerContent(flag, id, vipFlags) {
            return logic.playerContent(flag, id, vipFlags);
        }
        proxy(params) {
            return safeProxy(logic, params, false);
        }
    }

    return App;
}
