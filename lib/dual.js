// Dual-shell adapter for CatVod JS spiders.
// New shells (FongMi 5.x) provide a built-in "catvod" module and expect a
// Spider subclass; legacy shells (TVBoxOSC 3.3.2 style) expose a global
// synchronous req() and expect a plain object on globalThis.__JS_SPIDER__.
// Business logic is written once with the new method names and wrapped here.
import * as BUILTIN from "catvod";
import * as SHIM from "./catvod.js";

const Spider = (BUILTIN && typeof BUILTIN.Spider === "function") ? BUILTIN.Spider : SHIM.Spider;
const net = (BUILTIN && BUILTIN.net && typeof BUILTIN.net.req === "function") ? BUILTIN.net : SHIM.net;
const LEGACY = typeof req === "function";

export const DEFAULT_UA = "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

// Returns response body as string. options: {method, headers, data, timeout}
export async function http(url, options) {
    const opts = Object.assign({}, options || {});
    opts.headers = Object.assign({"User-Agent": DEFAULT_UA}, opts.headers || {});
    if (opts.data != null && opts.body == null) opts.body = opts.data;
    if (LEGACY) {
        const res = req(url, opts);
        return res && res.content != null ? String(res.content) : "";
    }
    const res = await net.req(url, opts);
    if (res && res.error) throw new Error(String(res.error));
    return res && res.content != null ? String(res.content) : "";
}

export function dual(logic) {
    if (LEGACY) {
        globalThis["__JS" + "_SPIDER__"] = {
            init(ext) { return logic.init ? logic.init(ext) : undefined; },
            async home(filter) { return JSON.stringify(await logic.homeContent(filter)); },
            async homeVod() {
                const data = logic.homeVideoContent ? await logic.homeVideoContent() : {list: []};
                return JSON.stringify(data);
            },
            async category(tid, pg, filter, extend) {
                return JSON.stringify(await logic.categoryContent(tid, pg, filter, extend));
            },
            async detail(id) { return JSON.stringify(await logic.detailContent([id])); },
            async search(wd, quick, pg) {
                return JSON.stringify(await logic.searchContent(wd, quick, pg || "1"));
            },
            async play(flag, id, flags) {
                return JSON.stringify(await logic.playerContent(flag, id, flags));
            }
        };
    }
    class App extends Spider {
        init(ext) { return logic.init ? logic.init(ext) : undefined; }
        homeContent(filter) { return logic.homeContent(filter); }
        homeVideoContent() { return logic.homeVideoContent ? logic.homeVideoContent() : {list: []}; }
        categoryContent(tid, pg, filter, extend) { return logic.categoryContent(tid, pg, filter, extend); }
        detailContent(ids) { return logic.detailContent(ids); }
        searchContent(wd, quick, pg) { return logic.searchContent(wd, quick, pg); }
        playerContent(flag, id, vipFlags) { return logic.playerContent(flag, id, vipFlags); }
    }
    return App;
}
