// Azure Blob の、同期で使う部分だけの模擬。条件つき書き込み、一覧のページ分け、権限、CORS で見えるヘッダーを本物の仕様に合わせる
const esc = s => s.replace(/[<&>]/g, c => ({ "<": "&lt;", "&": "&amp;", ">": "&gt;" })[c]);
export class AzureMock {
  constructor({ page = 3 } = {}) { this.blobs = new Map(); this.n = 0; this.page = page; this.log = []; this.now = () => Date.now(); this.fault = null; }
  json(id) { const b = this.blobs.get(`items/${id}.json`); return b && JSON.parse(b.text); }
  put(name, text) { const etag = `0x8D${(++this.n).toString(16).toUpperCase().padStart(12, "0")}`; this.blobs.set(name, { text, body: new Blob([text]), etag, modified: this.now() }); return etag; }
  fetch = async (u, o = {}) => {
    const url = new URL(u), name = decodeURIComponent(url.pathname.split("/").slice(2).join("/")), h = new Headers(o.headers), m = o.method || "GET";
    const req = { method: m, name, query: url.searchParams, headers: h }; this.log.push(`${m} ${name || "(list)"}`);
    const reply = (status, body = "", headers = {}) => { const r = new Response([204, 304].includes(status) ? null : body, { status, headers: { Date: new Date(this.now()).toUTCString(), ...headers } }); return r; };
    const act = async () => {
      if (!/^https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net\/expiry-memo/.test(u)) return reply(404);
      if (h.get("Authorization") !== "Bearer T:https://storage.azure.com/user_impersonation") return reply(401);
      if (!h.get("x-ms-version")) return reply(400);
      if (this.denied) return reply(403);
      if (!name) {
        const all = [...this.blobs].filter(([k]) => k.startsWith(url.searchParams.get("prefix") || "")).sort(([a], [b]) => a < b ? -1 : 1), at = +(url.searchParams.get("marker") || 0), part = all.slice(at, at + this.page);
        return reply(200, `\ufeff<?xml version="1.0" encoding="utf-8"?><EnumerationResults><Blobs>${part.map(([k, b]) => `<Blob><Name>${esc(k)}</Name><Properties><Last-Modified>${new Date(b.modified).toUTCString()}</Last-Modified><Etag>${b.etag}</Etag></Properties></Blob>`).join("")}</Blobs><NextMarker>${at + this.page < all.length ? at + this.page : ""}</NextMarker></EnumerationResults>`);
      }
      const cur = this.blobs.get(name), tag = cur && `"${cur.etag}"`;
      if (m === "GET") return cur ? reply(200, cur.body, { ETag: tag }) : reply(404);
      if (m === "DELETE") return cur ? (this.blobs.delete(name), reply(202)) : reply(404);
      if (m !== "PUT" || h.get("x-ms-blob-type") !== "BlockBlob") return reply(400);
      if (h.get("If-None-Match") === "*" && cur) return reply(409);
      if (h.get("If-Match") && h.get("If-Match") !== tag) return reply(412);
      const body = o.body instanceof Blob ? o.body : new Blob([o.body]), etag = this.put(name, await body.text()); this.blobs.get(name).body = body;
      return reply(201, "", { ETag: `"${etag}"` });
    };
    return this.fault ? this.fault(req, act, reply) : act();
  };
}
