// Shim for shells without a built-in "catvod" module: they resolve the
// import as a relative path and land here instead. Only Spider (base class)
// and net.req are needed by dual.js.
export class Spider {}

export const net = {
    async req(url, options) {
        const opts = Object.assign({async: true}, options || {});
        if (typeof http === "function") {
            return await http(url, opts);
        }
        if (typeof _http === "function") {
            return await new Promise(resolve => _http(url, Object.assign({complete: resolve}, opts)));
        }
        throw new Error("net.req unavailable");
    }
};
