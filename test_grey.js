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
ok(C.greyDepth(1) === 1 && C.greyDepth(4) === 2 && C.greyDepth(99) === 8, "fog deepens and is capped");
S.grey.ash = 299; ok(!C.greyBuy(S, "reach"), "cannot overspend");
S.grey.ash = 550; ok(C.greyBuy(S, "reach") && S.grey.ash === 250 && S.grey.reach === 1, "scythe upgrade");
ok(!C.greyBuy(S, "toString") && !C.greyBuy(S, "nope"), "unknown upgrade");
ok(C.greyBrush(1, mid).length === 9 && C.greyBrush(3, mid).length > 20 && C.greyBrush(3, 0).every(i => i >= 0 && i < C.GREY_N), "brush sizes stay inside the field");
S.grey.ash = 900; ok(C.greyBuy(S, "lantern"), "lantern bought");
const before = C.greyProgress(S); C.tickGrey(S, 40, t); ok(C.greyProgress(S) > before, "lanterns clear on their own");
let R = C.deserialize(C.serialize(S)); ok(require("util").isDeepStrictEqual(R.grey, S.grey), "saved");
const raw = JSON.parse(C.serialize(S)); raw.grey = { field:1, cells:"9".repeat(C.GREY_N), ash:-5, reach:99, lantern:99 };
R = C.deserialize(JSON.stringify(raw)); ok(/^1+$/.test(R.grey.cells) && R.grey.ash === 0 && R.grey.reach === 3 && R.grey.lantern === 5, "bad save sanitised");
raw.grey.cells = "0".repeat(C.GREY_N); ok(/^1+$/.test(C.deserialize(JSON.stringify(raw)).grey.cells), "an already-empty field cannot be loaded");
ok(C.newGamePlus(S).grey === S.grey, "kept through New Game+");

// new upgrades, shapes, finds and trophies
{ const q = C.newState(); C.greyState(q).power = 0; q.grey.field = 3; q.grey.cells = "2".repeat(C.GREY_N); C.sweep(q, [mid], t); ok(q.grey.cleared === 0, "deep fog takes two strokes");
  q.grey.power = 1; q.grey.cells = "2".repeat(C.GREY_N); C.sweep(q, [mid], t); ok(q.grey.cleared === 5, "Keen Edge cuts both at once"); }
{ const q = C.newState(); C.greyState(q).sifter = 4; const before = q.grey.ash; let got = 0; C.sweep(q, [mid], t); got = q.grey.ash - before;
  const finds = q.queue.filter(e => e.type === "greyfind").reduce((a, e) => a + e.ash, 0); ok(got - finds === 10, "Ash Sifter doubles cell ash at full level"); }
for (let f = 1; f <= 10; f++) { const b = C.greyBuried(f), keys = Object.keys(b); ok(keys.length === 5 && keys.every(k => C.greyInside(f, +k)) && JSON.stringify(C.greyBuried(f)) === JSON.stringify(b), "field " + f + " buries five things inside its shape, the same every time"); }
{ const q = C.newState(); C.greyState(q).spade = 3; const key = +Object.keys(C.greyBuried(1))[0], f = C.greyBuried(1)[key]; C.sweep(q, [key], t);
  const e = q.queue.find(x => x.type === "greyfind" && x.id === f.id); ok(e && e.ash === Math.round(f.ash * 2.5) && q.grey.found[f.id] >= 1, "digging up pays, more with the spade"); }
{ const q = C.newState(); C.greyState(q); q.grey.field = 2; q.grey.cells = "1".repeat(C.GREY_N); const L = C.deserialize(C.serialize(q)); ok(L.grey.cells[0] === "0" && L.grey.cells[mid] === "1", "cells outside the shape are dropped on load"); }
{ const q = C.newState(); C.greyState(q); q.grey.field = 2; q.grey.cells = Array.from({ length:C.GREY_N }, (_, i) => C.greyInside(2, i) ? "1" : "0").join(""); ok(C.greyProgress(q) === 0, "a shaped field starts at zero"); }
ok(C.GREY_TROPHIES.filter(x => x.check(C.greyState(C.newState()))).length === 0, "no trophies at the start");
{ const q = C.newState(), g = C.greyState(q);
  g.ash = 1e6; ok(!C.greyBuy(q, "burst") && C.greyBuy(q, "reach"), "deeper upgrades stay shut until that field");
  g.field = 7; g.best = 7; ok(C.greyEmbers(g) === 0 && C.greyRebirth(q) === 0 && C.greyBuy(q, "burst"), "no rebirth before field 8");
  g.field = 20; g.best = 20; g.found.ring = 3; const gain = C.greyEmbers(g);
  ok(gain > 0 && C.greyRebirth(q) === gain, "rebirth pays embers");
  const n = q.grey; ok(n.field === 1 && n.ash === 0 && n.reach === 0 && n.burst === 0 && n.embers === gain && n.rebirths === 1 && n.best === 20 && n.found.ring === 3, "it resets the life and keeps what was earned");
  n.embers = 1000; ok(!C.greyPerm(q, "toString") && C.greyPerm(q, "memory") && n.lantern === 1 && C.greyPerm(q, "finds") && Object.keys(C.greyFindsFor(n)).length === 6 && C.greyPerm(q, "dowry"), "embers buy lasting things");
  const L = C.deserialize(C.serialize(q)); ok(L.grey.embers === n.embers && L.grey.rebirths === 1 && L.grey.memory === 1 && L.grey.best === 20, "rebirth is saved");
  n.field = 9; ok(C.greyRebirth(q) > 0 && q.grey.memory === 1 && q.grey.lantern === 1 && q.grey.ash === 1500, "the next life starts with them"); }
{ const q = C.newState(), g = C.greyState(q); g.burst = 3; const all = Array.from({ length:C.GREY_N }, (_, i) => i);
  let cell = all.find(i => ((i * 3571 + 1237) % 991) % 100 < 15 && i % C.GREY_W > 0 && i % C.GREY_W < C.GREY_W - 1); C.sweep(q, [cell], t); ok(q.grey.cleared > 5, "a burst clears past the brush"); }
{ const q = C.newState(), g = C.greyState(q); g.cells = Array.from({ length:C.GREY_N }, (_, i) => i < 5 || i === 100 ? "1" : "0").join(""); C.sweep(q, [100], t); ok(q.grey.field === 2, "the last few wisps go on their own"); }
{ const q = C.newState(), g = C.greyState(q); g.ghost = 2; C.tickGrey(q, 5, t); ok(q.grey.cleared > 0, "the Pale Reaper sweeps on its own"); }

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
  ok((await act({ a:"greyrebirth" })).error === "too_early" && (await act({ a:"greyperm", id:"kindle" })).error === "cannot_afford", "server checks rebirth and embers");
  await fetch(base + "/api/account", { method:"POST", headers:{ Authorization:"Bearer " + reg.token, "Content-Type":"application/json" }, body:JSON.stringify({ username:"Sweeper", password:"long enough pw" }) });
  now += 60000;
  const lb = await (await fetch(base + "/api/leaderboard/grey")).json(); ok(lb.ok && lb.top[0].name === "Sweeper" && lb.top[0].cleared > 0, "the Grey has its own leaderboard");
  console.log(n + " grey checks passed"); srv.close(); process.exit(0);
})().catch(e => { console.error("FAIL:", e); process.exit(1); });
