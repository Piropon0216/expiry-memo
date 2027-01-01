import { boot, wait, dump } from "./harness.mjs"; import { IDBFactory } from "fake-indexeddb"; import assert from "assert";
const NEW = new URL("../index.html", import.meta.url), iso = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
let n = 0; const ok = (t, c) => { assert(c, t); n++; console.log("ok", t); };

// 1. version 1 のデータベースに1件ある端末で新しい版を開く
const before = [{ id: "a1", name: "見本牛乳", date: iso(2), type: "best", place: "冷蔵", code: "4900000000000", added: "2026-12-31T01:00:00.000Z" }];
const idb2 = new IDBFactory(); await new Promise(x => { const r = idb2.open("expiry", 1); r.onupgradeneeded = () => r.result.createObjectStore("items", { keyPath: "id" }); r.onsuccess = () => { const t = r.result.transaction("items", "readwrite"); before.forEach(i => t.objectStore("items").put(i)); t.oncomplete = () => { r.result.close(); x(); }; }; });
const cfg = { cfg: JSON.stringify({ tenant: "t", client: "c", endpoint: "https://demo.test", model: "m" }) };
const reply = '```json\n{"name":"見本ヨーグルト","date":"' + iso(5) + '","type":"best","place":"冷蔵","category":"乳製品・卵","tags":["低脂肪","乳製品・卵","#朝食用","<img src=x>","5つめ"],"maker":"見本乳業","amount":null,"note":""}\n```';
let b = await boot(NEW, idb2, { reply, store: cfg });
assert.deepStrictEqual(await dump(idb2, "items"), before); ok("更新後も登録済みデータが完全に同じ", true);
ok("一覧に出る", b.$("list").textContent.includes("見本牛乳") && b.$("cAll").textContent === "1" && b.$("cSoon").textContent === "1");
b.d.querySelector(".item").click(); await wait(); ok("バーコード欄なし", !b.$("fCode")); b.$("fTags").value = "朝食、 定番"; b.$("fCat").value = "乳製品・卵"; b.$("btnSave").click(); await wait();
let it = (await dump(idb2, "items"))[0]; ok("編集してもバーコード値と登録日時が残る", it.code === "4900000000000" && it.added === before[0].added && it.tags.join() === "朝食,定番");

// 2. 写真 → 模擬Foundry → 保存
Object.defineProperty(b.$("file"), "files", { value: [{}, {}], configurable: true }); Object.defineProperty(b.$("file"), "value", { set() {}, get: () => "" });
await b.$("file").onchange({ target: b.$("file") }); await wait();
const body = JSON.parse(b.sent[0].o.body);
ok("呼び先・認証・モデルは従来どおり", b.sent[0].u === "https://demo.test/openai/v1/responses" && b.sent[0].o.headers.Authorization === "Bearer T:https://ai.azure.com/.default" && body.model === "m");
ok("画像2枚を長辺1600で送る", body.input[0].content.filter(c => c.type === "input_image").length === 2 && body.input[0].content[1].image_url.includes("1200x1600"));
ok("指示文にバーコードなし", !/バーコード|"code"/.test(body.input[0].content[0].text));
ok("読み取り結果が確認画面に入る", b.$("fName").value === "見本ヨーグルト" && b.$("fMaker").value === "見本乳業" && b.$("fAmount").value === "" && b.$("fCat").value === "乳製品・卵" && b.$("fTags").value === "低脂肪、朝食用、<img src=x>");
b.$("btnSave").click(); await wait();
const ph = await dump(idb2, "photos"); ok("写真2枚と小画像を端末内に保存", ph.length === 1 && ph[0].shots.length === 2 && ph[0].thumb);
ok("タグのHTMLは文字として出る", !b.$("list").querySelector('.tags img') && b.$("list").textContent.includes("<img src=x>"));
// 3. 検索
const names = () => [...b.$("list").querySelectorAll(".name")].map(e => e.textContent).join();
const q = v => { b.$("q").value = v; b.$("q").oninput(); return names(); };
ok("カナ・かなの違いを無視", q("よーぐると") === "見本ヨーグルト"); ok("タグ検索", q("定番") === "見本牛乳"); ok("メーカー検索", q("見本乳業") === "見本ヨーグルト"); ok("該当なし", q("zzz") === "");
b.$("btnClear").click(); const chip = t => [...b.$("chips").querySelectorAll(".chip")].find(c => c.textContent === t); chip("朝食").click(); ok("タグで絞る", names() === "見本牛乳"); chip("朝食").click(); chip("冷蔵").click(); ok("場所で絞る", names().split(",").length === 2); chip("冷蔵").click();
// 4. 食べた・捨てた
const press = async (name, t) => { const c = [...b.$("list").querySelectorAll(".item")].find(e => e.textContent.includes(name)); [...c.querySelectorAll("button")].find(x => x.textContent === t).click(); await wait(); };
await press("見本牛乳", "食べた"); ok("履歴へ移る", (await dump(idb2, "history"))[0].status === "eaten" && b.$("cAll").textContent === "1");
b.$("toastAct").click(); await wait(); assert.deepStrictEqual((await dump(idb2, "items")).find(x => x.code), it); ok("元に戻すで完全に復元", (await dump(idb2, "history")).length === 0);
await press("見本ヨーグルト", "捨てた"); b.$("tabStats").click(); await wait(); const st = b.$("viewStats").textContent;
ok("少件数では割合を出さない", !/%|食べきった割合は、食べた・捨てたが合わせて10件になると出ます（いま1件）/.test(st.replace(/食べきった割合は.*?）。/, "")) && st.includes("いま1件")); ok("分類別の内訳", st.includes("捨てた1・今ある1"));
b.$("btnExport").click(); await wait(); const js = JSON.parse(b.blobs.at(-1)[0]); ok("JSON書き出しに現在と履歴", js.length === 2 && js.some(x => x.status === "tossed") && js.some(x => x.code));
console.log("PASS app", n); process.exit(0);
