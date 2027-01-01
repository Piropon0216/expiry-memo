// 1つの模擬 Azure に、スマホとPCの2台（別々の端末内データベース）をつないで同期を確かめる
import { boot, wait, dump } from "./harness.mjs"; import { AzureMock } from "./azure-mock.mjs"; import { IDBFactory } from "fake-indexeddb"; import assert from "assert";
const F = new URL(process.env.APP || "../index.html", import.meta.url); let n = 0; const ok = (t, c) => { assert(c, t); n++; console.log("ok", t); };
const CFG = { tenant: "11111111-2222-3333-4444-555555555555", client: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", endpoint: "https://mihon.openai.azure.com", model: "demo-mini", storage: "https://mihonstore.blob.core.windows.net/fridge-1" };
const iso = k => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);

export async function device(az, { idb = new IDBFactory(), cfg = CFG, ...o } = {}) {
  const x = await boot(F, idb, { fetch: az.fetch, store: { cfg: JSON.stringify(cfg) }, tag: Math.random().toString(36).slice(2), ...o }); x.idb = idb;
  x.status = () => x.$("btnSync").textContent;
  x.idle = async () => { for (let k = 0; k < 200; k++) { await wait(15); if (!x.status().startsWith("同期中")) return x; } throw new Error("同期が終わらない"); };
  x.sync = async () => { x.$("btnSync").click(); await x.idle(); return x; };
  x.card = name => [...x.$("list").querySelectorAll(".item")].find(e => e.querySelector(".name").textContent === name);
  x.names = () => [...x.$("list").querySelectorAll(".name")].map(e => e.textContent).sort().join();
  x.press = async (name, t) => { [...x.card(name).querySelectorAll("button")].find(b => b.textContent === t).click(); await wait(); };
  x.open = async name => { x.card(name).click(); await wait(); };
  x.save = async v => { for (const [k, t] of Object.entries(v)) x.$(k).value = t; x.$("btnSave").click(); await wait(80); };
  x.add = async (name, v = {}) => { x.$("btnManual").click(); await wait(); await x.save({ fName: name, fDate: iso(5), ...v }); };
  x.edit = async (name, v) => { await x.open(name); await x.save(v); };
  x.photo = async name => { await x.open(name); await x.$("fileAdd").onchange({ target: { files: [{}], value: "" } }); await wait(); await x.save({}); };
  x.items = async () => dump(idb, "items"); x.hist = async () => dump(idb, "history"); x.photos = async () => dump(idb, "photos");
  await x.idle(); return x;
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  // 空のPCが先につながっても、スマホの品は消えない
  let az = new AzureMock(), pc = await device(az); ok("空の端末だけなら何も書かない", az.blobs.size === 0 && pc.status().startsWith("同期済み"));
  const old = new IDBFactory(); await new Promise(x => { const r = old.open("expiry", 1); r.onupgradeneeded = () => r.result.createObjectStore("items", { keyPath: "id" }); r.onsuccess = () => { const t = r.result.transaction("items", "readwrite"); t.objectStore("items").put({ id: "milk-1", name: "見本牛乳", date: iso(2), type: "best", place: "冷蔵", code: "4900000000000", added: "2026-12-31T01:00:00.000Z" }); t.oncomplete = () => { r.result.close(); x(); }; }; });
  const ph = await device(az, { idb: old }); ok("スマホの品がAzureに入り、端末にも残る", az.json("milk-1").name === "見本牛乳" && ph.names() === "見本牛乳");
  await pc.sync(); ok("PCに届く（バーコードの値も残る）", pc.names() === "見本牛乳" && (await pc.items())[0].code === "4900000000000");
  const before = az.log.length; await pc.sync(); ok("変わりがなければ一覧を1回見るだけ", az.log.slice(before).every(l => l === "GET (list)"));
  // 写真
  await ph.photo("見本牛乳"); await ph.sync(); await pc.sync(); const pp = (await pc.photos())[0]; ok("写真が届き、小画像も作られる", pp.shots[0]?.size > 0 && pp.thumb && pc.card("見本牛乳").querySelector("img"));
  // 別々の項目の変更は両方残る
  await ph.edit("見本牛乳", { fMaker: "見本乳業" }); await pc.edit("見本牛乳", { fAmount: "1000ml", fTags: "朝食" }); await ph.sync(); await pc.sync(); await ph.sync();
  for (const d of [ph, pc]) { const i = (await d.items())[0]; ok("別々の項目の変更は両方残る", i.maker === "見本乳業" && i.amount === "1000ml" && i.tags.join() === "朝食"); }
  // 同じ項目の変更は先に届いた方、もう一方に知らせる
  await ph.edit("見本牛乳", { fName: "牛乳A" }); await pc.edit("見本牛乳", { fName: "牛乳B" }); await ph.sync(); await pc.sync(); ok("同じ項目は先に届いた方を残し、捨てた値を知らせる", pc.names() === "牛乳A" && pc.toast().includes("「牛乳A」を残し、「牛乳B」"));
  // 片方で食べた、片方で編集
  await ph.press("牛乳A", "食べた"); await pc.edit("牛乳A", { fMaker: "新しい乳業" }); await pc.sync(); await ph.sync(); await pc.sync(); const h1 = (await pc.hist())[0], h2 = (await ph.hist())[0]; ok("食べた＋編集は両方残る", h1.status === "eaten" && h1.maker === "新しい乳業" && h2.maker === "新しい乳業" && h2.closed && pc.names() === "");
  // 削除が伝わり、戻ってこない
  await ph.add("消す品"); await ph.sync(); await pc.sync(); await ph.open("消す品"); ph.$("btnDelete").click(); await wait(); await ph.sync(); await pc.sync(); await ph.sync(); ok("削除が伝わる", pc.names() === "" && ph.names() === "");
  // 片方が削除、片方が編集 → 編集を残す
  await ph.add("争う品"); await ph.photo("争う品"); await ph.sync(); await pc.sync(); await ph.open("争う品"); ph.$("btnDelete").click(); await wait(); await pc.edit("争う品", { fMaker: "残して" }); await ph.sync(); await pc.sync(); await ph.sync(); ok("削除と編集がぶつかったら編集を残す（写真も）", ph.names() === "争う品" && (await ph.photos()).some(p => p.shots[0]?.size > 0 && p.thumb));
  // つながらない間の変更
  az.fault = () => { throw new TypeError("Failed to fetch"); }; await ph.add("電波なしで登録"); await ph.sync(); ok("つながらなくても登録でき、知らせる", ph.names().includes("電波なしで登録") && ph.status().includes("つながりませんでした")); az.fault = null; await ph.sync(); await pc.sync(); ok("つながると届く", pc.names().includes("電波なしで登録"));
  // 端末内のデータが丸ごと消えても、Azureからは消えない
  const size = az.blobs.size, fresh = await device(az); ok("データを消した端末は、消さずに受け取るだけ", az.blobs.size === size && fresh.names() === pc.names());
  // 編集画面を開いている間に同期が来ても、ほかの端末の変更を戻さない
  await pc.open("争う品"); await ph.edit("争う品", { fAmount: "3個" }); await ph.sync(); await pc.sync(); await pc.save({ fMaker: "開いたまま編集" }); await pc.sync(); await ph.sync(); const o1 = (await ph.items()).find(i => i.name === "争う品"); ok("開いたままの編集は、変えた項目だけを重ねる", o1.amount === "3個" && o1.maker === "開いたまま編集");
  // 古い削除の写真の片付け（Azureの時計で7日）
  await ph.add("片付け"); await ph.photo("片付け"); await ph.sync(); const pid = (await ph.items()).find(i => i.name === "片付け").id, pics = () => [...az.blobs.keys()].filter(k => k.startsWith(`photos/${pid}/`)).length; await ph.open("片付け"); ph.$("btnDelete").click(); await wait(); await ph.sync(); await ph.sync(); ok("消した直後は写真を残す", pics() === 1); const t0 = az.now; az.now = () => Date.now() + 8 * 864e5; await ph.sync(); ok("7日たつと写真を消す", pics() === 0); az.now = t0;
  // 読めないもの、新しい版のもの
  az.put("items/broken.json", "{oops"); az.put("items/newer.json", JSON.stringify({ v: 2, id: "newer", state: "live", name: "未来", date: iso(1) })); await pc.sync(); ok("読めない品は触らずに残す", az.blobs.get("items/broken.json").text === "{oops" && pc.status().includes("読めない品が2件"));
  // 許可
  const un = await device(az, { signedOut: true }); ok("サインアウト中は知らせるだけ", un.status().includes("サインイン")); az.denied = true; await pc.sync(); ok("権限なしは知らせて、端末の品は残す", pc.status().includes("権限がありません") && pc.names().includes("争う品"));
  console.log("PASS sync", n); process.exit(0);
}
