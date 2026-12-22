// Vows: optional per-life goals paying Essence.
const C = require("./src/core.js");
let n = 0;
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } n++; };
const now = Date.now();

let S = C.newState();
ok(S.vows === null, "no vows in cycle 1");
S.cycle = 2; S.run = 1e12; S.lifetime = 1e12; S.souls = 1e12;
C.ascend(Object.assign(S, { cycle:1 }));          // real rebirth path
ok(S.cycle === 2 && S.vows && S.vows.list.length >= 2, "rebirth swears vows");
const kinds = S.vows.list.map(e => C.VOW_BY_ID[e.id].kind);
ok(new Set(kinds).size === kinds.length, "one vow per kind");
ok(S.vows.list.every(e => e.p === 0 && !e.done), "fresh vows start at zero");

// force a known set and keep them
S.vows = { list:[{ id:"reap_a", p:0, done:false }, { id:"buy_a", p:0, done:false }, { id:"spirit_a", p:0, done:false }], bonus:false };
const e0 = S.essence, s0 = S.run;
for (let i = 0; i < 149; i++) C.reap(S, now);
ok(!S.vows.list[0].done && S.vows.list[0].p === 149, "reap vow progresses");
C.reap(S, now);
ok(S.vows.list[0].done && S.queue.filter(e => e.type === "vow").length === 1 && S.essence === e0, "reap vow pays souls once, never Essence");
C.reap(S, now);
ok(S.queue.filter(e => e.type === "vow").length === 1 && S.vows.list[0].p === 150, "no double pay, progress capped");
ok(S.queue.some(e => e.type === "vow"), "vow event emitted");

S.souls = 1e12;
for (let i = 0; i < 40; i++) C.buyGen(S, "wisp");
ok(S.vows.list[1].done, "buy vow completes");
S.stats.spirits = 0;
for (let i = 0; i < 3; i++) { S.spirit = { x:1, y:1, until:now + 5000 }; C.catchSpirit(S, now); }
ok(S.vows.list[2].done, "spirit vow completes");
ok(S.vows.bonus && S.queue.filter(e => e.type === "vowall").length === 1 && S.essence === e0, "all-three bonus paid exactly once");
const before = S.queue.length;
for (let i = 0; i < 5; i++) C.reap(S, now);
ok(S.queue.length === before, "no more events from finished vows");
ok(C.vowPurse(S, 5) >= 200 * S.cycle * S.cycle, "purse has a floor for the very first minutes");

// persistence + sanitising
const R = C.deserialize(C.serialize(S));
ok(JSON.stringify(R.vows) === JSON.stringify(S.vows), "vows survive save and load");
const raw = JSON.parse(C.serialize(S));
raw.vows = { list:[{ id:"nope", p:9 }, { id:"reap_b", p:99999 }, null], bonus:true };
const D = C.deserialize(JSON.stringify(raw));
ok(D.vows.list.length === 1 && D.vows.list[0].id === "reap_b" && D.vows.list[0].p === 400 && D.vows.list[0].done, "unknown ids dropped, progress clamped");
ok(D.vows.bonus === true, "bonus flag kept when everything remaining is done");
const old = JSON.parse(C.serialize(S)); delete old.vows;
ok(C.deserialize(JSON.stringify(old)).vows.list.length >= 2, "older cycle-2 save gets vows rolled");
const c1 = JSON.parse(C.serialize(C.newState())); ok(C.deserialize(JSON.stringify(c1)).vows === null, "cycle 1 save has none");
ok(C.newGamePlus(S).vows === null, "New Game+ starts without vows");

// ritual vows appear only when rituals exist
for (let t = 0; t < 40; t++) { const T = C.newState(); T.cycle = 2; T.run = 1; C.ascend(Object.assign(T, { cycle:1, run:1e12 })); ok(!T.vows.list.some(e => e.id === "ritual_a"), "no ritual vow before rituals unlock"); }
console.log(n + " vow checks passed");
