// BEYOND THE VEIL - world layer (Phase 2): save migration, Sanctuary, Spirit roster, Chronicle log. No DOM, no Core dependency.
(function (root) {
"use strict";

const WORLD_VERSION = 1;

// Sanctuary rooms. `cycle` = lowest cycle at which the room can be restored.
const ROOMS = [
  { id:"chamber",  name:"Warden's Chamber", desc:"Where Vael rests between harvests.",                cycle:1, cost:0 },
  { id:"archive",  name:"Memory Archive",   desc:"Shelves of recovered memories.",                    cycle:2, cost:5 },
  { id:"quarters", name:"Spirit Quarters",  desc:"A quiet place for the dead who choose to stay.",    cycle:2, cost:10 },
  { id:"ritual",   name:"Ritual Chamber",   desc:"Circles of silver and salt.",                       cycle:3, cost:15 },
  { id:"board",    name:"Expedition Board", desc:"Names pinned beside the roads beyond the Veil.",    cycle:3, cost:20 },
  { id:"map",      name:"Region Map",       desc:"A map that redraws itself.",                        cycle:4, cost:30 },
];
const ROOM_BY_ID = {}; ROOMS.forEach(r => ROOM_BY_ID[r.id] = r);

// Named spirits. Data model only in this milestone: stage 0 = unmet; dialogue and quests arrive later.
const SPIRITS = [
  { id:"morrow",  name:"Morrow",  title:"Keeper of Names", met:2, stages:4 },
  { id:"isolde",  name:"Isolde",  title:"The Daughter",    met:3, stages:5 },
  { id:"wick",    name:"Wick",    title:"Lamplighter",     met:2, stages:1, explorer:true },
  { id:"ansel",   name:"Sister Ansel", title:"Pilgrim",    met:3, stages:1, explorer:true },
];
const SPIRIT_BY_ID = {}; SPIRITS.forEach(s => SPIRIT_BY_ID[s.id] = s);


// ---- Regions and expeditions (Phase 2C). A spirit's journey is timed by wall clock, so it also runs while the game is closed.
// unlock: { cycle } or { ending:true }. Spirits are never lost; a failed trip returns with a quarter of the reward.
const REGION_INFO = {
  cemetery:  { name:"Forgotten Cemetery", unlock:{ cycle:1 }, text:"Wandering's Field ends here, where the stones forget their own names." },
  cathedral: { name:"Sunken Cathedral",   unlock:{ cycle:3 }, text:"A nave under black water. Bells still ring beneath it." },
  ashen:     { name:"Ashen Kingdom",      unlock:{ cycle:4 }, text:"Aurelith's grey twin: every window lit, nobody home." },
  hollow:    { name:"Hollow Forest",      unlock:{ cycle:5 }, text:"The trees remember being people. They are not kind about it." },
  citadel:   { name:"Pale Citadel",       unlock:{ ending:true }, text:"The seat of the Pale Court. It opens only to those who have chosen." },
};
const EXPEDITIONS = [
  { id:"gravewalk",  region:"cemetery",  name:"Walk the Old Graves",    mins:10, risk:0.10, reward:{ essence:1, shards:1 },
    find:"Wick lit a lamp over a stone no one had visited in a century. The name beneath it was a baker's." },
  { id:"crypt",      region:"cemetery",  name:"Open the Sealed Crypt",  mins:25, risk:0.20, reward:{ essence:2, fragments:1 },
    find:"Behind the seal: a family, asleep in a ring of salt. Someone had been keeping them safe." },
  { id:"nave",       region:"cathedral", name:"Wade the Drowned Nave",  mins:30, risk:0.20, reward:{ essence:2, shards:1, fragments:1 },
    find:"The bells ring because something below is pulling the ropes. It is only lonely." },
  { id:"belltower",  region:"cathedral", name:"Climb the Bell Tower",   mins:45, risk:0.30, reward:{ essence:3, fragments:2 },
    find:"A ledger of sermons in a hand you know. Vael once preached here." },
  { id:"ashroad",    region:"ashen",     name:"Follow the Ash Road",    mins:45, risk:0.30, reward:{ essence:3, shards:2 },
    find:"Every house on the road has one chair pulled out from its table." },
  { id:"heartwood",  region:"hollow",    name:"Seek the Heartwood",     mins:60, risk:0.35, reward:{ essence:4, shards:2, fragments:1 },
    find:"At the centre, a tree with a door in it. Inside, a child's drawing of a man with a scythe, smiling." },
  { id:"gate",       region:"citadel",   name:"Study the Citadel Gate", mins:60, risk:0.40, reward:{ essence:5, marks:1 },
    find:"The gate is not locked. It is waiting to be asked." },
];
const EXP_BY_ID = {}; EXPEDITIONS.forEach(e => EXP_BY_ID[e.id] = e);

const REGIONS = ["cemetery", "cathedral", "ashen", "hollow", "citadel"];

function newWorld() {
  return {
    v:WORLD_VERSION,
    rooms:{ chamber:true },          // id -> true when restored
    spirits:{},                      // id -> { stage, bond }
    regions:{ cemetery:true },       // id -> true when unlocked
    chronicle:[],                    // [{ id, t }] append-only, ids deduplicated
    expeditions:[],                  // active: [{ spirit, id, end }] (end = epoch ms)
    explored:{},                     // expedition id -> times completed
    boons:{},                        // boon id -> level (permanent, survive rebirth)
    marks:0, shards:0, fragments:0,  // reserved Phase 2 resources (unused until their systems land)
  };
}

// Validates and repairs a world object from any source (old save, import, tampering). Never throws.
function sanitizeWorld(w) {
  const N = newWorld();
  if (!w || typeof w !== "object") return N;
  const num = x => (typeof x === "number" && isFinite(x) && x >= 0) ? Math.floor(x) : 0;
  const W = N;
  W.marks = num(w.marks); W.shards = num(w.shards); W.fragments = num(w.fragments);
  if (w.rooms && typeof w.rooms === "object") for (const id of Object.keys(w.rooms)) if (ROOM_BY_ID[id] && w.rooms[id]) W.rooms[id] = true;
  W.rooms.chamber = true;
  if (w.regions && typeof w.regions === "object") for (const id of REGIONS) if (w.regions[id]) W.regions[id] = true;
  if (w.spirits && typeof w.spirits === "object") for (const id of Object.keys(w.spirits)) {
    const def = SPIRIT_BY_ID[id], sp = w.spirits[id];
    if (def && sp && typeof sp === "object") W.spirits[id] = { stage:Math.min(def.stages, num(sp.stage)), bond:num(sp.bond) };
  }
  if (Array.isArray(w.chronicle)) {
    const seen = {};
    for (const e of w.chronicle) if (e && typeof e.id === "string" && !seen[e.id]) { seen[e.id] = true; W.chronicle.push({ id:e.id, t:num(e.t) }); }
  }
  if (w.boons && typeof w.boons === "object") for (const b of BOONS) { const l = Math.min(b.costs.length, num(w.boons[b.id])); if (l) W.boons[b.id] = l; }
  if (w.explored && typeof w.explored === "object") for (const id of Object.keys(w.explored)) if (EXP_BY_ID[id]) W.explored[id] = num(w.explored[id]);
  if (Array.isArray(w.expeditions)) {
    const busy = {};
    for (const e of w.expeditions) {
      if (!e || !EXP_BY_ID[e.id] || !SPIRIT_BY_ID[e.spirit] || !SPIRIT_BY_ID[e.spirit].explorer || busy[e.spirit]) continue;
      busy[e.spirit] = true; W.expeditions.push({ spirit:e.spirit, id:e.id, end:num(e.end) });
    }
  }
  for (const k of Object.keys(w)) if (k !== "__proto__" && !(k in W)) W[k] = w[k];   // fields from later builds are carried, not dropped
  return W;
}

// Save migration. Each step upgrades save version n -> n+1 and must be idempotent and non-destructive.
const MIGRATIONS = {
  2: d => { d.world = sanitizeWorld(d.world); d.v = 3; return d; },   // v2 (original / Phase 1) -> v3 (Phase 2 world layer)
};
function migrate(d, target) {
  if (!d || typeof d !== "object") return d;
  let v = Number(d.v) || 2;
  if (v > target) return d;                  // newer than we know: leave untouched rather than damage it
  while (v < target && MIGRATIONS[v]) { d = MIGRATIONS[v](d); v = d.v; }
  d.world = sanitizeWorld(d.world);          // always repair, even for current-version saves
  return d;
}

// ---- Sanctuary
const roomUnlocked = (S, id) => !!(S.world && S.world.rooms[id]);
function roomAvailable(S, id) { const r = ROOM_BY_ID[id]; return !!r && !roomUnlocked(S, id) && S.cycle >= r.cycle; }
function restoreRoom(S, id) {
  const r = ROOM_BY_ID[id];
  if (!r || !roomAvailable(S, id) || S.essence < r.cost) return false;
  S.essence -= r.cost; S.world.rooms[id] = true;
  addChronicle(S, "room_" + id);
  return true;
}

// ---- Spirits: a spirit is met automatically once the player reaches its cycle.
function meetSpirits(S) {
  const met = [];
  for (const sp of SPIRITS) if (S.cycle >= sp.met && !S.world.spirits[sp.id]) { S.world.spirits[sp.id] = { stage:1, bond:0 }; addChronicle(S, "met_" + sp.id); met.push(sp.id); }
  return met;
}

// ---- Chronicle
function addChronicle(S, id) {
  if (S.world.chronicle.some(e => e.id === id)) return false;
  S.world.chronicle.push({ id, t:Math.floor((S.stats && S.stats.play) || 0) });
  return true;
}


// ---- Spirit questlines (Phase 2B). A spirit's stage = completed quests + 1. Requirements read only plain save fields.
// req: { t:"caught"|"lifetime"|"cycle"|"rooms", n:number }. reward: { essence, shards, marks }.
const QUESTS = {
  morrow: [
    { id:"first_name", title:"The First Name", req:{ t:"caught", n:3 }, reward:{ essence:5 },
      intro:"\"You gather the lost and never ask what they were called. Bring me three of them, Warden. Let me teach you to hear a name.\"",
      outro:"Morrow bends over a candle stub and the flame gutters through three syllables you almost recognise. \"There. That was a woman who sang while she worked. You carried her and did not know.\"" },
    { id:"unnamed_ledger", title:"The Ledger of the Unnamed", req:{ t:"lifetime", n:1e9 }, reward:{ essence:8, shards:1 },
      intro:"\"The Court keeps a ledger of souls received. It has no column for names. Gather enough of the dead and the pages may start to bleed.\"",
      outro:"A single line of ink crawls across Morrow's palm: a date, a place, a count. \"Ninety-one. In one night. Aurelith did not fall. It was emptied.\"" },
    { id:"erased", title:"What the Court Erased", req:{ t:"cycle", n:4 }, reward:{ essence:12, marks:1 },
      intro:"\"When you stand in the Pale Court's own halls, look for the names that are missing. They are the ones that matter.\"",
      outro:"Morrow is quiet for a long time. \"Your name is not missing, Vael. It was never written. Someone chose you to forget.\"" },
  ],
  isolde: [
    { id:"warm_hand", title:"A Warm Hand", req:{ t:"lifetime", n:1e12 }, reward:{ essence:6 },
      intro:"She does not speak. She lifts her hand an inch from yours and waits, as if the distance were a thing you could cross.",
      outro:"Her fingers are warm. You tell yourself it is a trick of the lantern light. You do not pull away." },
    { id:"lullaby", title:"The Lullaby She Remembers", req:{ t:"rooms", n:3 }, reward:{ essence:8, shards:1 },
      intro:"She hums three notes and stops. A house with more rooms, you think, might remember the rest.",
      outro:"The Sanctuary answers her. A music box you never owned plays the tune to its end, and Isolde smiles as if she had heard it only once, long ago." },
    { id:"refused", title:"What You Refused", req:{ t:"cycle", n:4 }, reward:{ essence:12, marks:1 },
      intro:"\"You held on,\" she says. It is the first thing she has said. \"I was not afraid, Father. You were.\"",
      outro:"You understand what the Veil bled for. It was never your duty that you failed. It was your letting go." },
    { id:"threshold", title:"The Threshold", req:{ t:"cycle", n:5 }, reward:{ essence:20, marks:2 },
      intro:"\"When the Veil opens, I will ask nothing of you. But I would like you to choose it knowing me.\"",
      outro:"Isolde takes your hand and keeps it. The choice at the Veil is still yours, but you will not make it blind." },
  ],
};

// Text for Chronicle entries created by the world layer.
const CHRONICLE_TEXT = {
  met_morrow:{ title:"Morrow, Keeper of Names", text:"A spirit has chosen to stay in the Sanctuary. He remembers names that the Court has been trying to burn." },
  met_wick:{ title:"Wick, Lamplighter", text:"He carries a lamp that gives no heat. He says the dead walk better when they can see the ground." },
  met_ansel:{ title:"Sister Ansel, Pilgrim", text:"She has walked every road beyond the Veil and says none of them were the one she meant to take." },
  met_isolde:{ title:"Isolde", text:"She is warm and she is quiet. She stands where the light is thinnest, and she waits." },
};
for (const e of EXPEDITIONS) CHRONICLE_TEXT["exp_" + e.id] = { title:e.name, text:e.find };
for (const id of REGIONS) CHRONICLE_TEXT["region_" + id] = { title:"Opened: " + REGION_INFO[id].name, text:REGION_INFO[id].text };
for (const r of ROOMS) CHRONICLE_TEXT["room_" + r.id] = { title:"Restored: " + r.name, text:r.desc };
for (const sp of Object.keys(QUESTS)) for (const q of QUESTS[sp]) CHRONICLE_TEXT["quest_" + sp + "_" + q.id] = { title:q.title, text:q.outro };

function reqValue(S, t) {
  switch (t) {
    case "caught":   return (S.stats && S.stats.spirits) || 0;
    case "lifetime": return S.lifetime || 0;
    case "cycle":    return S.cycle || 1;
    case "rooms":    return Object.keys(S.world.rooms).length;
  }
  return 0;
}
// Current quest for a spirit, or null when the spirit is unmet / finished.
function currentQuest(S, id) {
  const sp = S.world && S.world.spirits[id], list = QUESTS[id];
  if (!sp || !list) return null;
  return list[sp.stage - 1] || null;
}
function questProgress(S, id) {
  const q = currentQuest(S, id); if (!q) return null;
  const have = reqValue(S, q.req.t), need = q.req.n;
  return { quest:q, have, need, ready:have >= need };
}
function completeQuest(S, id) {
  const p = questProgress(S, id);
  if (!p || !p.ready) return null;
  const r = p.quest.reward || {};
  S.essence += r.essence || 0; S.totalEssence += r.essence || 0;
  S.world.shards += r.shards || 0; S.world.marks += r.marks || 0;
  S.world.spirits[id].stage++; S.world.spirits[id].bond++;
  addChronicle(S, "quest_" + id + "_" + p.quest.id);
  return p.quest;
}

// ---- Expedition logic
function regionOpen(S, id) {
  const u = REGION_INFO[id] && REGION_INFO[id].unlock; if (!u) return false;
  return (u.cycle ? S.cycle >= u.cycle : false) || (u.ending ? Object.keys(S.endings || {}).length > 0 : false);
}
function syncRegions(S) {
  const opened = [];
  for (const id of REGIONS) if (!S.world.regions[id] && regionOpen(S, id)) { S.world.regions[id] = true; addChronicle(S, "region_" + id); opened.push(id); }
  return opened;
}
function sync(S) { meetSpirits(S); syncRegions(S); }   // called by core on rebirth and once per second

const expeditionActive = (S, spiritId) => S.world.expeditions.find(e => e.spirit === spiritId) || null;
const idleExplorers = S => SPIRITS.filter(sp => sp.explorer && S.world.spirits[sp.id] && !expeditionActive(S, sp.id));
function availableExpeditions(S) {
  if (!roomUnlocked(S, "board")) return [];
  return EXPEDITIONS.filter(e => S.world.regions[e.region]);
}
function startExpedition(S, expId, spiritId, now) {
  now = now == null ? Date.now() : now;
  const e = EXP_BY_ID[expId], sp = SPIRIT_BY_ID[spiritId];
  if (!e || !sp || !sp.explorer || !S.world.spirits[spiritId] || expeditionActive(S, spiritId)) return false;
  if (!availableExpeditions(S).includes(e)) return false;
  S.world.expeditions.push({ spirit:spiritId, id:expId, end:now + e.mins * 60000 });
  return true;
}
const expeditionLeft = (S, spiritId, now) => { const a = expeditionActive(S, spiritId); return a ? Math.max(0, (a.end - (now == null ? Date.now() : now)) / 1000) : 0; };
// Resolves a finished expedition. rng is injectable for tests.
function claimExpedition(S, spiritId, now, rng) {
  now = now == null ? Date.now() : now; rng = rng || Math.random;
  const a = expeditionActive(S, spiritId);
  if (!a || a.end > now) return null;
  const e = EXP_BY_ID[a.id], ok = rng() >= e.risk, k = ok ? 1 : 0.25;
  const gain = { essence:0, shards:0, fragments:0, marks:0 };
  for (const key of Object.keys(e.reward)) gain[key] = ok ? e.reward[key] : Math.floor(e.reward[key] * k);
  S.essence += gain.essence; S.totalEssence += gain.essence;
  S.world.shards += gain.shards; S.world.fragments += gain.fragments; S.world.marks += gain.marks;
  S.world.expeditions = S.world.expeditions.filter(x => x !== a);
  S.world.explored[e.id] = (S.world.explored[e.id] || 0) + 1;
  const first = ok && addChronicle(S, "exp_" + e.id);
  return { exp:e, spirit:SPIRIT_BY_ID[spiritId], success:ok, gain, first };
}

// ---- Sanctuary boons (Phase 2D): permanent upgrades bought with the Phase 2 resources.
const RES_LABEL = { shards:"Shards", fragments:"Fragments", marks:"Marks" };
const BOONS = [
  { id:"names",   name:"Whispered Names",  res:"shards",    costs:[2, 3, 4, 5, 6], desc:"+4% souls/sec per level" },
  { id:"lantern", name:"Vigil Lanterns",   res:"fragments", costs:[2, 3, 4, 5],    desc:"+1h offline harvest per level" },
  { id:"seal",    name:"The Warden's Seal", res:"marks",    costs:[1, 2, 3],       desc:"+10% Essence from rebirth per level" },
];
const BOON_BY_ID = {}; BOONS.forEach(b => BOON_BY_ID[b.id] = b);
const boonLevel = (S, id) => (S.world && S.world.boons && S.world.boons[id]) || 0;
function boonCost(S, id) { const b = BOON_BY_ID[id], l = boonLevel(S, id); return b && l < b.costs.length ? b.costs[l] : null; }
function buyBoon(S, id) {
  const b = BOON_BY_ID[id], c = boonCost(S, id);
  if (!b || c == null || S.world[b.res] < c) return false;
  S.world[b.res] -= c; S.world.boons[id] = boonLevel(S, id) + 1;
  return true;
}

root.World = { WORLD_VERSION, ROOMS, ROOM_BY_ID, SPIRITS, SPIRIT_BY_ID, REGIONS, newWorld, sanitizeWorld, migrate, MIGRATIONS, roomUnlocked, roomAvailable, restoreRoom, meetSpirits, addChronicle, BOONS, BOON_BY_ID, RES_LABEL, boonLevel, boonCost, buyBoon, REGION_INFO, EXPEDITIONS, EXP_BY_ID, regionOpen, syncRegions, sync, expeditionActive, idleExplorers, availableExpeditions, startExpedition, expeditionLeft, claimExpedition, QUESTS, CHRONICLE_TEXT, currentQuest, questProgress, completeQuest };
if (typeof module !== "undefined" && module.exports) module.exports = root.World;
})(typeof window !== "undefined" ? window : globalThis);
