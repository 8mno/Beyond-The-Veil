// Save-compatibility and world-layer tests. Usage: node test_saves.js
const assert = require("assert");
const C = require("./src/core.js"), W = require("./src/world.js");
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

// A genuine v2 save, shaped exactly like the original newState() output (no `world` field).
const v2 = () => { const S = C.newState(); delete S.world; S.v = 2; S.souls = 1234; S.cycle = 3; S.essence = 42; S.memories = { hunger:4 };
  S.endings = { redemption:true }; S.seen = { c1:true, c2:true }; S.owned = { wisp:7 }; S.achievements = { a_end1:true };
  return JSON.stringify(S); };

t("v2 save loads and keeps progress", () => {
  const S = C.deserialize(v2());
  assert.strictEqual(S.v, 3); assert.strictEqual(S.souls, 1234); assert.strictEqual(S.cycle, 3); assert.strictEqual(S.essence, 42);
  assert.strictEqual(S.memories.hunger, 4); assert.ok(S.endings.redemption); assert.strictEqual(S.owned.wisp, 7); assert.ok(S.achievements.a_end1);
  assert.ok(S.world.rooms.chamber); assert.ok(S.world.regions.cemetery); assert.deepStrictEqual(S.world.chronicle, []);
});
t("migration is idempotent", () => {
  const a = C.deserialize(C.serialize(C.deserialize(v2()))), b = C.deserialize(v2());
  assert.deepStrictEqual(a.world, b.world);
});
t("garbage world data is repaired, not fatal", () => {
  const d = JSON.parse(v2()); d.world = { rooms:{ nope:true, archive:1 }, spirits:{ morrow:{ stage:99, bond:-5 }, x:{} }, chronicle:[{ id:"a" }, { id:"a" }, 7], marks:"lots" };
  const S = C.deserialize(JSON.stringify(d));
  assert.ok(S.world.rooms.archive && !S.world.rooms.nope); assert.strictEqual(S.world.spirits.morrow.stage, 4); assert.strictEqual(S.world.spirits.morrow.bond, 0);
  assert.ok(!S.world.spirits.x); assert.strictEqual(S.world.chronicle.length, 1); assert.strictEqual(S.world.marks, 0);
});
t("save from a newer version is not damaged", () => {
  const d = JSON.parse(v2()); d.v = 9; d.futureField = { keep:true };
  const S = C.deserialize(JSON.stringify(d)); assert.strictEqual(S.souls, 1234);
});
t("a newer version keeps its own version number", () => {
  const d = JSON.parse(v2()); d.v = 9;
  assert.strictEqual(C.deserialize(JSON.stringify(d)).v, 9);
});
t("fields this build does not know survive a load and save", () => {
  const d = JSON.parse(C.serialize(C.newState())); d.voidDust = 5; d.world.realms = { between:true };
  d.grey = { field:2, later:"kept" };
  const R = JSON.parse(C.serialize(C.deserialize(JSON.stringify(d))));
  assert.strictEqual(R.voidDust, 5); assert.deepStrictEqual(R.world.realms, { between:true }); assert.strictEqual(R.grey.later, "kept");
});
t("unknown keys cannot replace an object's prototype", () => {
  const raw = C.serialize(C.newState()).replace('"world":{', '"world":{"__proto__":{"polluted":1},');
  assert.strictEqual(C.deserialize(raw).world.polluted, undefined);
});
t("loading a v2 or v3 save repeatedly changes nothing further", () => {
  const rich = C.newState(); rich.cycle = 2; rich.essence = 50; rich.world.marks = 4; W.meetSpirits(rich);
  for (const raw of [v2(), C.serialize(rich)]) {
    const once = JSON.parse(C.serialize(C.deserialize(raw))), twice = JSON.parse(C.serialize(C.deserialize(JSON.stringify(once))));
    delete once.lastSave; delete twice.lastSave;
    assert.deepStrictEqual(twice, once);
  }
});
t("a future migration step runs once and keeps existing values", () => {
  W.MIGRATIONS[3] = d => { d.voidDust = d.voidDust || 0; d.v = 4; return d; };   // a stand-in for the real version 4
  try {
    const a = W.migrate(JSON.parse(v2()), 4); assert.strictEqual(a.v, 4); assert.strictEqual(a.voidDust, 0); assert.strictEqual(a.souls, 1234);
    a.voidDust = 30; const b = W.migrate(JSON.parse(JSON.stringify(a)), 4); assert.strictEqual(b.voidDust, 30); assert.strictEqual(b.v, 4);
  } finally { delete W.MIGRATIONS[3]; }
});
t("round trip (export/import path) preserves world", () => {
  const S = C.newState(); S.cycle = 2; S.essence = 50; W.meetSpirits(S); assert.ok(W.restoreRoom(S, "archive"));
  const R = C.deserialize(decodeURIComponent(escape(Buffer.from(Buffer.from(unescape(encodeURIComponent(C.serialize(S)))).toString("base64"), "base64").toString("binary"))));
  assert.deepStrictEqual(R.world, S.world);
});
t("ascending meets spirits and logs the Chronicle once", () => {
  const S = C.newState(); S.run = C.goal(S); assert.ok(C.ascend(S));
  assert.ok(S.world.spirits.morrow); assert.strictEqual(S.world.chronicle.filter(e => e.id === "met_morrow").length, 1);
  assert.deepStrictEqual(W.meetSpirits(S), []);
});
t("room restore needs cycle and essence", () => {
  const S = C.newState(); assert.ok(!W.restoreRoom(S, "archive")); S.cycle = 2; assert.ok(!W.restoreRoom(S, "archive")); S.essence = 5; assert.ok(W.restoreRoom(S, "archive")); assert.strictEqual(S.essence, 0); assert.ok(!W.restoreRoom(S, "archive"));
});
t("new game+ keeps endings and Sanctuary", () => {
  const S = C.newState(); S.cycle = 2; S.essence = 5; W.restoreRoom(S, "archive"); S.endings.dominion = true;
  const N = C.newGamePlus(S); assert.ok(N.endings.dominion); assert.ok(N.world.rooms.archive); assert.strictEqual(N.cycle, 1);
});

t("quest is locked until its requirement is met", () => {
  const S = C.newState(); S.cycle = 2; W.meetSpirits(S);
  assert.strictEqual(W.completeQuest(S, "morrow"), null);
  S.stats.spirits = 3; const q = W.completeQuest(S, "morrow");
  assert.strictEqual(q.id, "first_name"); assert.strictEqual(S.essence, 5); assert.strictEqual(S.world.spirits.morrow.stage, 2);
  assert.ok(S.world.chronicle.some(e => e.id === "quest_morrow_first_name"));
  assert.strictEqual(W.completeQuest(S, "morrow"), null); // next quest needs more
});
t("full Morrow questline resolves and stops", () => {
  const S = C.newState(); S.cycle = 4; W.meetSpirits(S); S.stats.spirits = 9; S.lifetime = 1e10;
  assert.ok(W.completeQuest(S, "morrow") && W.completeQuest(S, "morrow") && W.completeQuest(S, "morrow"));
  assert.strictEqual(S.world.spirits.morrow.stage, 4); assert.strictEqual(W.questProgress(S, "morrow"), null); assert.strictEqual(S.world.marks, 1); assert.strictEqual(S.world.shards, 1);
});
t("every quest and chronicle entry has text", () => {
  for (const id of Object.keys(W.QUESTS)) { assert.strictEqual(W.QUESTS[id].length, W.SPIRIT_BY_ID[id].stages - 1);
    for (const q of W.QUESTS[id]) { assert.ok(q.intro && q.outro && q.title); assert.ok(W.CHRONICLE_TEXT["quest_" + id + "_" + q.id]); } }
});
t("quest progress survives save round trip", () => {
  const S = C.newState(); S.cycle = 2; W.meetSpirits(S); S.stats.spirits = 3; W.completeQuest(S, "morrow");
  const R = C.deserialize(C.serialize(S)); assert.strictEqual(R.world.spirits.morrow.stage, 2); assert.strictEqual(R.world.chronicle.length, S.world.chronicle.length);
});

t("expeditions need the board, an open region and an idle explorer", () => {
  const S = C.newState(); S.cycle = 2; W.sync(S);
  assert.deepStrictEqual(W.availableExpeditions(S), []); S.world.rooms.board = true;
  assert.ok(W.availableExpeditions(S).length >= 2); assert.ok(!W.startExpedition(S, "nave", "wick", 0)); // cathedral still closed
  assert.ok(W.startExpedition(S, "gravewalk", "wick", 0)); assert.ok(!W.startExpedition(S, "crypt", "wick", 0)); // already away
  assert.ok(!W.startExpedition(S, "crypt", "morrow", 0)); // not an explorer
});
t("expedition resolves by clock; failure still returns a quarter", () => {
  const S = C.newState(); S.cycle = 2; W.sync(S); S.world.rooms.board = true; W.startExpedition(S, "crypt", "wick", 0);
  assert.strictEqual(W.claimExpedition(S, "wick", 1000, () => 0.9), null);
  const ok = W.claimExpedition(S, "wick", 25 * 60000, () => 0.9);
  assert.ok(ok.success && ok.first); assert.strictEqual(S.essence, 2); assert.strictEqual(S.world.fragments, 1);
  assert.ok(S.world.chronicle.some(e => e.id === "exp_crypt")); assert.strictEqual(S.world.expeditions.length, 0);
  W.startExpedition(S, "crypt", "wick", 0); const bad = W.claimExpedition(S, "wick", 25 * 60000, () => 0);
  assert.ok(!bad.success); assert.strictEqual(S.world.fragments, 1); assert.strictEqual(S.essence, 2); // floor(2*0.25)=0
  assert.strictEqual(S.world.explored.crypt, 2);
});
t("active expedition survives save and runs offline", () => {
  const S = C.newState(); S.cycle = 2; W.sync(S); S.world.rooms.board = true; W.startExpedition(S, "gravewalk", "wick", 5000);
  const R = C.deserialize(C.serialize(S)); assert.strictEqual(R.world.expeditions.length, 1);
  assert.ok(W.claimExpedition(R, "wick", 5000 + 10 * 60000, () => 1));
});
t("bad expedition data is dropped on load", () => {
  const d = JSON.parse(v2()); d.world = { expeditions:[{ spirit:"morrow", id:"crypt", end:1 }, { spirit:"wick", id:"nope", end:1 }, { spirit:"wick", id:"crypt", end:7 }, { spirit:"wick", id:"gravewalk", end:9 }], explored:{ crypt:2, zzz:5 } };
  const S = C.deserialize(JSON.stringify(d)); assert.strictEqual(S.world.expeditions.length, 1); assert.strictEqual(S.world.expeditions[0].id, "crypt"); assert.deepStrictEqual(S.world.explored, { crypt:2 });
});
t("regions open by cycle and by ending", () => {
  const S = C.newState(); W.sync(S); assert.ok(S.world.regions.cemetery && !S.world.regions.cathedral);
  S.cycle = 5; W.sync(S); assert.ok(S.world.regions.hollow && !S.world.regions.citadel);
  S.endings.redemption = true; W.sync(S); assert.ok(S.world.regions.citadel); assert.ok(S.world.chronicle.some(e => e.id === "region_citadel"));
});
t("old saves gain new explorers on sync", () => {
  const S = C.deserialize(v2()); W.sync(S); assert.ok(S.world.spirits.wick && S.world.spirits.ansel);
});

t("boons cost resources, cap at max, and survive saves", () => {
  const S = C.newState(); assert.ok(!W.buyBoon(S, "names")); S.world.shards = 5;
  assert.ok(W.buyBoon(S, "names")); assert.strictEqual(S.world.shards, 3); assert.ok(W.buyBoon(S, "names")); assert.strictEqual(S.world.shards, 0);
  assert.strictEqual(W.boonLevel(S, "names"), 2); assert.strictEqual(C.deserialize(C.serialize(S)).world.boons.names, 2);
  S.world.marks = 99; for (let i = 0; i < 5; i++) W.buyBoon(S, "seal"); assert.strictEqual(W.boonLevel(S, "seal"), 3); assert.strictEqual(W.boonCost(S, "seal"), null);
});
t("boons change the economy exactly as described", () => {
  const A = C.newState(), B = C.newState(); B.world.boons.names = 5;
  assert.ok(Math.abs(C.globalMult(B) / C.globalMult(A) - 1.2) < 1e-9);
  A.run = B.run = C.goal(A); B.world.boons.seal = 2; assert.ok(C.essenceGain(B) > C.essenceGain(A));
  const A2 = C.newState(), B2 = C.newState(); B2.world.boons.lantern = 4; A2.lastSave = B2.lastSave = 0; A2.owned = { wisp:10 }; B2.owned = { wisp:10 };
  const a = C.offline(A2, 20 * 3600 * 1000), b = C.offline(B2, 20 * 3600 * 1000); assert.ok(Math.abs(b.gained / a.gained - 2) < 1e-6); // cap 8h vs 4h
});
t("boon levels are clamped on load", () => {
  const d = JSON.parse(v2()); d.world = { boons:{ names:99, seal:-1, nope:3 } };
  const S = C.deserialize(JSON.stringify(d)); assert.strictEqual(S.world.boons.names, 5); assert.ok(!S.world.boons.seal && !S.world.boons.nope);
});
t("ending ids unchanged", () => assert.deepStrictEqual(C.ENDINGS, ["redemption", "liberation", "dominion"]));
console.log(n + " tests passed");
