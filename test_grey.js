// Empty the Grey: engine and server rules.
const C = require("./src/core.js");
let n = 0;
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } n++; };
const t = 1e12, mid = 12 * C.GREY_W + 9;
let S = C.newState();
ok(S.grey === null, "nothing until the mode is used");
C.sweep(S, [mid], t);
ok(S.grey.ash === 5 && S.souls === 0 && S.lifetime === 0, "a small scythe clears five cells for ash, never souls");
C.sweep(S, [mid], t); ok(S.grey.ash === 5, "cleared cells pay once");
C.sweep(S, [-1, 9999, 1.5, "3"], t); ok(S.grey.ash === 5, "junk points ignored");
for (let i = 0; i < C.GREY_N && S.grey.field === 1; i++) C.sweep(S, [i], t);
ok(S.grey.field === 2 && S.stats.greyFields === 1, "emptying the field opens the next");
ok(S.queue.some(e => e.type === "greyfield" && e.field === 1 && e.memory && e.ash === 100), "memory revealed, ash bonus");
ok(S.souls === 0 && C.globalMult(S) === 1 && !C.ACH.some(a => a.id === "a_grey"), "a whole field gives the idle game nothing");
{ const rich = C.newState(); rich.totalEssence = 1000; rich.clickLevel = 50; C.sweep(rich, [mid], t); ok(rich.grey.ash === 5 && rich.souls === 0, "idle-game upgrades do not change the Grey"); }
ok(C.greyProgress(S) < 0.05, "new field starts full");
ok(C.greyDepth(1) === 1 && C.greyDepth(3) === 2 && C.greyDepth(99) === 4, "fog deepens and is capped");
S.grey.ash = 149; ok(!C.greyBuy(S, "reach"), "cannot overspend");
S.grey.ash = 400; ok(C.greyBuy(S, "reach") && S.grey.ash === 250 && S.grey.reach === 1, "scythe upgrade");
ok(!C.greyBuy(S, "toString") && !C.greyBuy(S, "nope"), "unknown upgrade");
ok(C.greyBrush(1, mid).length === 9 && C.greyBrush(3, mid).length > 20 && C.greyBrush(3, 0).every(i => i >= 0 && i < C.GREY_N), "brush sizes stay inside the field");
ok(C.greyBuy(S, "lantern"), "lantern bought");
const before = C.greyProgress(S); C.tickGrey(S, 40, t); ok(C.greyProgress(S) > before, "lanterns clear on their own");
let R = C.deserialize(C.serialize(S)); ok(JSON.stringify(R.grey) === JSON.stringify(S.grey), "saved");
const raw = JSON.parse(C.serialize(S)); raw.grey = { field:2, cells:"9".repeat(C.GREY_N), ash:-5, reach:99, lantern:99 };
R = C.deserialize(JSON.stringify(raw)); ok(/^1+$/.test(R.grey.cells) && R.grey.ash === 0 && R.grey.reach === 3 && R.grey.lantern === 5, "bad save sanitised");
raw.grey.cells = "0".repeat(C.GREY_N); ok(/^1+$/.test(C.deserialize(JSON.stringify(raw)).grey.cells), "an already-empty field cannot be loaded");
ok(C.newGamePlus(S).grey === S.grey, "kept through New Game+");

(async () => {
  const fs = require("fs"), os = require("os"), path = require("path");
  const { createServer } = require("./server/server.js");
  let now = t;
  const srv = createServer({ dataDir:fs.mkdtempSync(path.join(os.tmpdir(), "grey-")), clock:() => now });
  await new Promise(r => srv.listen(0, r));
  const base = "http://127.0.0.1:" + srv.address().port;
  const reg = await (await fetch(base + "/api/register", { method:"POST" })).json();
  const act = async body => (await (await fetch(base + "/api/action", { method:"POST", headers:{ Authorization:"Bearer " + reg.token, "Content-Type":"application/json" }, body:JSON.stringify(body) })).json());
  let r = await act({ a:"sweep", pts:[mid] }); ok(r.ok && C.deserialize(r.state).grey.ash === 5, "server sweeps");
  ok((await act({ a:"sweep", pts:[99999] })).error === "bad_request" && (await act({ a:"sweep", pts:Array(31).fill(0) })).error === "bad_request", "server rejects bad strokes");
  const many = Array.from({ length:30 }, (_, i) => i);
  await act({ a:"sweep", pts:many }); await act({ a:"sweep", pts:many });
  ok((await act({ a:"sweep", pts:many })).error === "too_fast", "server rate limits strokes");
  now += 1000; ok((await act({ a:"sweep", pts:[mid] })).ok, "strokes refill");
  ok((await act({ a:"greyup", id:"reach" })).error === "cannot_afford", "server checks upgrade price");
  console.log(n + " grey checks passed"); srv.close(); process.exit(0);
})().catch(e => { console.error("FAIL:", e); process.exit(1); });
