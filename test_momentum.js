// Momentum (reap combo) and Hollow raiders.
const C = require("./src/core.js");
let n = 0;
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } n++; };
const t = 1e12;

let S = C.newState();
const base = C.clickPower(S, t);
ok(Math.abs(C.reap(S, t) - base) < 1e-9, "first reap has no bonus");
ok(Math.abs(C.reap(S, t + 100) - base * 1.01) < 1e-9, "second reap builds momentum");
for (let i = 2; i < 150; i++) C.reap(S, t + i * 100);
ok(Math.abs(C.comboMult(C.comboAt(S, t + 15000)) - 2) < 1e-9, "capped at x2");
ok(S.stats.bestCombo >= 100, "best combo tracked");
ok(C.comboAt(S, t + 60000) === 0, "momentum lapses after a pause");
ok(Math.abs(C.reap(S, t + 60000) - C.clickPower(S, t + 60000)) < 1e-9, "restarts from nothing");

S = C.newState();
C.tickHollow(S, t); ok(!S.hollow && !S.nextHollow, "no raiders before 2000 lifetime souls");
S.lifetime = S.run = S.souls = 5000; S.owned = { acolyte:10 };
C.tickHollow(S, t); ok(S.nextHollow > t && !S.hollow, "first raid is scheduled");
const free = C.sps(S, t);
C.tickHollow(S, S.nextHollow); const at = S.nextHollow;
ok(S.hollow && S.hollow.hp === 10 + 2 * S.cycle, "raider appears with health");
ok(Math.abs(C.sps(S, at) - free * 0.75) < 1e-9, "raider slows passive income");
ok(Math.abs(C.sps(S, S.hollow.until + 1) - free) < 1e-9, "slow ends when it leaves");
const before = S.souls, hp = S.hollow.hp;
for (let i = 0; i < hp - 1; i++) C.strikeHollow(S, at);
ok(S.hollow.hp === 1 && S.souls === before, "no payout until the last strike");
const r = C.strikeHollow(S, at);
ok(r.hp === 0 && r.souls > 0 && !S.hollow && S.souls === before + r.souls, "last strike pays");
ok(S.stats.repelled === 1 && S.queue.some(e => e.type === "repelled"), "counted and announced");
ok(C.strikeHollow(S, at) === null, "nothing to strike");
C.tickHollow(S, S.nextHollow); const gone = S.hollow.until + 1, held = S.souls;
ok(C.strikeHollow(S, gone) === null, "cannot strike after it left");
C.tickHollow(S, gone); ok(!S.hollow && S.souls === held, "ignoring it takes nothing");

C.tickHollow(S, S.nextHollow);
let R = C.deserialize(C.serialize(S));
ok(JSON.stringify(R.hollow) === JSON.stringify(S.hollow), "raider survives save and load");
const raw = JSON.parse(C.serialize(S)); raw.hollow = { hp:-4, until:"x" }; raw.combo = 9e9;
R = C.deserialize(JSON.stringify(raw)); ok(R.hollow === null && R.combo <= C.COMBO_MAX + 1, "bad values dropped");
const old = JSON.parse(C.serialize(C.newState())); delete old.combo; delete old.hollow; delete old.stats.repelled;
R = C.deserialize(JSON.stringify(old)); ok(R.combo === 0 && R.stats.repelled === 0, "older saves load");
console.log(n + " momentum checks passed");
