// index.html の実コードを jsdom で動かす。カメラ・canvas・サインイン・Foundry・外部ライブラリの読み込みだけ模擬
import { readFileSync } from "fs"; import { JSDOM } from "jsdom"; import { createRequire } from "module";
const qrcode = createRequire(import.meta.url)("qrcode-generator");
export const wait = (ms = 60) => new Promise(r => setTimeout(r, ms));
export async function boot(file, idb, o = {}) {
  const src = readFileSync(file, "utf8"), m = src.match(/<script type="module">([\s\S]*)<\/script>/);
  const dom = new JSDOM(src.replace(m[0], ""), { url: "https://example.test/expiry-memo/" + (o.hash || ""), pretendToBeVisual: true }), w = dom.window, seen = o.onWindow?.(w), sent = [], rects = [];
  for (const [k, v] of Object.entries(o.store || {})) w.localStorage.setItem(k, v);
  const P = w.HTMLDialogElement.prototype; P.showModal = function () { this.open = true; }; P.close = function () { if (!this.open) return; this.open = false; setTimeout(() => this.dispatchEvent(new w.Event("close")), 0); }; // 本物と同じく、close は後から届く
  const mt = w.Element.prototype.matches; w.Element.prototype.matches = function (s) { return s === ":popover-open" ? false : mt.call(this, s); };
  w.HTMLElement.prototype.showPopover = w.HTMLElement.prototype.hidePopover = () => {};
  const C = w.HTMLCanvasElement.prototype;
  let shot = 0; C.getContext = function () { const c = this; return ({ drawImage(img) { c.shot = img.shot; }, fillRect(...a) { rects.push([this.fillStyle, ...a]); } }); }; C.toDataURL = function () { return `data:image/jpeg;base64,${this.width}x${this.height}`; };
  C.toBlob = function (cb) { cb(new Blob([`${o.tag || ""}#${this.shot}:${this.width}x${this.height}`], { type: "image/jpeg" })); };
  class Img { set src(v) { this.shot = ++shot; this.width = 3000; this.height = 4000; setTimeout(() => o.badPhoto?.(this.shot) ? this.onerror() : this.onload(), o.slowPhoto?.(this.shot) || 0); } }
  const url = Object.assign(Object.create(URL), { createObjectURL: () => "blob:x", revokeObjectURL() {} }); const U = new Proxy(URL, { get: (t, k) => url[k] ?? t[k] });
  const fetch = o.fetch || (async (u, x) => { sent.push({ u, o: x }); return { ok: true, json: async () => ({ output: [{ content: [{ type: "output_text", text: o.reply }] }] }) }; });
  const msal = { PublicClientApplication: class { async initialize() {} async handleRedirectPromise() { return null; } getAllAccounts() { return o.signedOut ? [] : [{ username: "demo", name: o.who || "見本" }]; } async acquireTokenSilent(r) { return { accessToken: "T:" + r.scopes[0] }; } async acquireTokenRedirect(r) { o.redirects?.push(r); } loginRedirect(r) { o.redirects?.push(r); } } };
  const blobs = []; class B extends Blob { constructor(a, b) { super(a, b); blobs.push(a); } }
  const clip = []; const nav = { onLine: true, storage: { persisted: async () => o.persisted || false, persist: async () => { o.persistCalls = (o.persistCalls || 0) + 1; return true; } }, clipboard: { writeText: async t => { clip.push(t); } }, ...(o.nav || {}) };
  const loc = new Proxy({}, { get: (_, k) => k === "reload" ? () => { o.reloaded = true; } : typeof w.location[k] === "function" ? w.location[k].bind(w.location) : w.location[k] });
  const AF = Object.getPrototypeOf(async () => {}).constructor, g = { window: w, document: w.document, localStorage: w.localStorage, location: loc, history: w.history, navigator: nav, indexedDB: idb, Image: Img, URL: U, fetch, crypto, confirm: () => o.confirm ?? true, Option: w.Option, scrollTo() {}, Blob: B, DOMParser: w.DOMParser, __import: async u => u.includes("qrcode-generator") ? { default: qrcode } : msal, ...(o.globals || {}) };
  await new AF(...Object.keys(g), m[1].replace(/await import\(/g, "await __import("))(...Object.values(g));
  await wait(); const $ = id => w.document.getElementById(id);
  return { $, w, d: w.document, sent, blobs, clip, rects, o, toast: () => $("toastMsg").textContent };
}
export const dump = (idb, n) => new Promise(ok => { const r = idb.open("expiry"); r.onsuccess = () => { const q = r.result.transaction(n).objectStore(n).getAll(); q.onsuccess = () => { r.result.close(); ok(q.result); }; }; });
