// Integrity checks: plausibility never rejects legitimate play; signed-save tamper handling in jsdom; no game globals.
// Usage: JSDOM_PATH=... node test_integrity.js
const fs = require("fs"), assert = require("assert");
const C = require("./src/core.js"), I = require("./src/integrity.js");
let n = 0; const ok = m => { n++; console.log("ok -", m); };

// 1. A full bot playthrough must stay plausible at every checkpoint (a false positive would block saving).
{
  const S = C.newState(); let now = 0, bad = 0, checks = 0;
  const PRIORITY = ["hunger", "debt", "veil", "grip", "thrift", "siphon", "dowry", "lure", "cadence", "servant", "servant2", "dream", "vigil"];
  for (let t = 1; t <= 14 * 3600; t++) {
    now += 1000; C.tick(S, 1, now); S.queue.length = 0;
    for (let i = 0; i < 2; i++) C.reap(S, now);
    if (S.spirit) C.catchSpirit(S, now);
    if (C.unlocked(S, "rituals")) for (const r of C.RITUALS) C.useRitual(S, r.id, now);
    if (C.unlocked(S, "automation")) S.autoOn = true;
    if (t % 5 === 0) for (let g = 0; g < 40; g++) { let did = false; for (const gen of C.GENS) if (gen.minCycle <= S.cycle && C.buyGen(S, gen.id)) { did = true; break; } if (!did) break; }
    for (const id of PRIORITY) while (C.buyMemory(S, id)) { /* spend all essence */ }
    if (C.canAscend(S) && S.cycle < C.FINAL_CYCLE) { C.ascend(S); S.queue.length = 0; }
    if (t % 30 === 0) { checks++; const round = C.deserialize(C.serialize(S)); if (!I.plausible(S) || !I.plausible(round)) bad++; }
  }
  assert.strictEqual(bad, 0, bad + " of " + checks + " checkpoints judged implausible"); ok(`bot playthrough stays plausible at ${checks} checkpoints (cycle ${S.cycle} reached)`);
}
// 2. Obvious cheats are rejected.
{
  const S = C.newState(); S.lifetime = 1e6; S.run = 1e6; S.souls = 1e6;
  assert.ok(I.plausible(S));
  const t1 = Object.assign(C.newState(), { souls:1e30, lifetime:1e6, run:1e6 }); assert.ok(!I.plausible(t1));
  const t2 = C.newState(); t2.essence = 999; t2.totalEssence = 5; assert.ok(!I.plausible(t2));
  const t3 = C.newState(); t3.souls = NaN; assert.ok(!I.plausible(t3));
  const t4 = C.newState(); t4.souls = -5; assert.ok(!I.plausible(t4)); ok("impossible souls, essence, NaN and negatives are rejected");
  assert.strictEqual(I.sign("abc"), I.sign("abc")); assert.notStrictEqual(I.sign("abc"), I.sign("abd")); ok("signature is stable and sensitive");
}
// 3. Browser behaviour.
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
const sleep = ms => new Promise(r => setTimeout(r, ms));
function boot(setup) {
  const errors = []; const vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(e.message));
  return new JSDOM(fs.readFileSync("index.html", "utf8"), { runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
    beforeParse(w) {
      setup(w);
      const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
      w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
      w.prompt = () => null;
    } });
}
(async () => {
  const good = C.newState(); good.lifetime = 5e6; good.run = 5e6; good.souls = 5e6; good.seen.c1 = true;
  const raw = C.serialize(good), K = "soulHarvest_v2";

  let d = boot(w => { w.localStorage.setItem(K, raw); w.localStorage.setItem(K + ".sig", I.sign(raw)); }); await sleep(600);
  assert.ok(d.window.document.getElementById("modal").hidden); assert.ok(/5\.0\dM/.test(d.window.document.getElementById("souls").textContent)); ok("a correctly signed save loads silently");
  assert.strictEqual(d.window.Core, undefined); assert.strictEqual(d.window.World, undefined); assert.strictEqual(d.window.Story, undefined); assert.strictEqual(d.window.Integrity, undefined); ok("Core, World, Story and Integrity are not reachable as globals");
  d.window.close();

  const edited = raw.replace('"souls":5000000', '"souls":9999999999');
  assert.notStrictEqual(edited, raw, "test needs to find the souls field in the serialized save");
  d = boot(w => { w.localStorage.setItem(K, edited); w.localStorage.setItem(K + ".sig", I.sign(raw)); }); await sleep(600);
  const doc = d.window.document;
  assert.ok(!doc.getElementById("modal").hidden && /integrity/i.test(doc.getElementById("mtext").textContent)); assert.ok(!/9\.99B/.test(doc.getElementById("souls").textContent)); ok("an edited save is rejected and the player is told");
  assert.ok(d.window.localStorage.getItem(K + ".rejected")); ok("the rejected save is kept aside, not silently destroyed");
  d.window.close();

  const bak = C.newState(); bak.lifetime = 2e6; bak.run = 2e6; bak.souls = 2e6; bak.seen.c1 = true; const braw = C.serialize(bak);
  d = boot(w => { w.localStorage.setItem(K, edited); w.localStorage.setItem(K + ".sig", I.sign(raw)); w.localStorage.setItem(K + ".bak", braw); w.localStorage.setItem(K + ".bak.sig", I.sign(braw)); }); await sleep(600);
  assert.ok(/2\.0\dM/.test(d.window.document.getElementById("souls").textContent) && /restored/i.test(d.window.document.getElementById("mtext").textContent)); ok("a tampered save falls back to the last good backup");
  d.window.close();

  const cheat = C.newState(); cheat.souls = 1e30; cheat.lifetime = 10; cheat.run = 10; const craw = C.serialize(cheat);
  d = boot(w => { w.localStorage.setItem(K, craw); }); await sleep(600);
  assert.ok(!/1\.00e30|1e30/.test(d.window.document.getElementById("souls").textContent) && !d.window.document.getElementById("modal").hidden); ok("an unsigned save with impossible numbers is rejected too");
  d.window.close();
  console.log(n + " integrity checks passed"); process.exit(0);
})().catch(e => { console.error("FAIL:", e.message); process.exit(1); });
