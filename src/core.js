// BEYOND THE VEIL - core logic (no DOM). Works in the browser and in Node (for simulation).
(function (root) {
"use strict";

const SAVE_VERSION = 3;
const W = (typeof World !== "undefined") ? World : require("./world.js");
const GROWTH = 1.15;

// ---------------------------------------------------------------- data
const GENS = [
  { id:"wisp",    name:"Wandering Wisp",   plural:"Wisps",    short:"Wisp",    desc:"Drifts toward the dying",       base:15,     sps:0.1,    minCycle:1 },
  { id:"acolyte", name:"Grave Acolyte",    plural:"Acolytes", short:"Acolyte", desc:"Whispers over fresh graves",    base:100,    sps:1,      minCycle:1 },
  { id:"ghoul",   name:"Ghoul Gatherer",   plural:"Ghouls",   short:"Ghoul",   desc:"Drags the dead to your feet",   base:1100,   sps:8,      minCycle:1 },
  { id:"wraith",  name:"Wraith Collector", plural:"Wraiths",  short:"Wraith",  desc:"Pulls souls through the veil",  base:12000,  sps:47,     minCycle:1 },
  { id:"reaper",  name:"Lesser Reaper",    plural:"Reapers",  short:"Reaper",  desc:"A colleague. He never speaks",  base:130000, sps:260,    minCycle:1 },
  { id:"portal",  name:"Soul Portal",      plural:"Portals",  short:"Portal",  desc:"A gate that only opens inward", base:1.4e6,  sps:1400,   minCycle:1 },
  { id:"maw",     name:"Abyssal Maw",      plural:"Maws",     short:"Maw",     desc:"Devours whole villages",        base:2e7,    sps:7800,   minCycle:1 },
  { id:"seraph",  name:"Fallen Seraph",    plural:"Seraphs",  short:"Seraph",  desc:"Mourns while it harvests",      base:3.3e8,  sps:44000,  minCycle:2 },
  { id:"throne",  name:"Throne of Bones",  plural:"Thrones",  short:"Throne",  desc:"The dead kneel on their own",   base:5.1e9,  sps:260000, minCycle:3 },
  { id:"choir",   name:"Void Choir",       plural:"Choirs",   short:"Choir",   desc:"Sings souls out of the world",  base:7.5e10, sps:1.6e6,  minCycle:4 },
];
const GEN_BY_ID = {}; GENS.forEach(g => GEN_BY_ID[g.id] = g);

// goal = souls gathered within a single life needed to end that cycle
const CYCLES = [
  null,
  { n:1, name:"The Debt",        goal:1.5e5 },
  { n:2, name:"The Ledger",      goal:1.5e11 },
  { n:3, name:"The Hollow Tide", goal:1.5e14 },
  { n:4, name:"The Pale Court",  goal:1.5e16 },
  { n:5, name:"The Veil",        goal:2e17 },
];
const FINAL_CYCLE = 5;
const FRAGMENT_AT = [0.4, 0.65, 0.88]; // fraction of log-progress toward the goal

const MILESTONES = [25, 50, 100, 150, 200, 250, 300, 400, 500]; // each doubles that reaper
const UNLOCK = { relics: 2, spirits: 2, rituals: 3, automation: 4 };

const MEMORIES = [
  { id:"hunger",   name:"Echo of Hunger",      desc:"+25% souls/sec per level",                     max:10, base:2,  grow:1.5,  req:2 },
  { id:"grip",     name:"Iron Grip",           desc:"Reaping power x1.5 per level",                 max:8,  base:1,  grow:1.6,  req:2 },
  { id:"siphon",   name:"Soul Siphon",         desc:"Each reap also grants +1% of souls/sec per level", max:10, base:3, grow:1.45, req:2 },
  { id:"dowry",    name:"Dowry of the Dead",   desc:"Begin each life with a pile of souls",         max:5,  base:2,  grow:2.3,  req:2 },
  { id:"thrift",   name:"Thrift of the Grave", desc:"Reapers cost 3% less per level",               max:10, base:3,  grow:1.5,  req:2 },
  { id:"vigil",    name:"Long Vigil",          desc:"+2h offline harvest per level (base 4h)",      max:6,  base:2,  grow:1.7,  req:2 },
  { id:"dream",    name:"Restless Dreams",     desc:"+10% offline efficiency per level (base 50%)", max:5,  base:2,  grow:1.8,  req:2 },
  { id:"debt",     name:"Eternal Debt",        desc:"All production x1.15 per level",               max:10, base:6,  grow:1.75, req:2 },
  { id:"veil",     name:"Veilsight",           desc:"+10% Essence from each rebirth per level",     max:8,  base:4,  grow:1.6,  req:2 },
  { id:"lure",     name:"Lure of the Lost",    desc:"Spirits come 15% sooner and linger longer",    max:5,  base:4,  grow:1.7,  req:2 },
  { id:"cadence",  name:"Ritual Cadence",      desc:"Ritual cooldowns -8% per level",               max:6,  base:5,  grow:1.7,  req:3 },
  { id:"servant",  name:"Hollow Servants",     desc:"Unlocks auto-buying reapers",                  max:1,  base:12, grow:1,    req:4 },
  { id:"servant2", name:"Tireless Servants",   desc:"Servants act faster",                          max:3,  base:15, grow:2,    req:4 },
];
const MEM_BY_ID = {}; MEMORIES.forEach(m => MEM_BY_ID[m.id] = m);
const DOWRY = [100, 2500, 5e4, 1e6, 2e7];

const RITUALS = [
  { id:"bloodtide", name:"Bloodtide",    desc:"Souls/sec x7 for 30s",              unlock:3, cd:300,  dur:30, type:"sps",   mult:7 },
  { id:"reaping",   name:"Reaping Hour", desc:"Reaping power x25 for 20s",         unlock:3, cd:180,  dur:20, type:"click", mult:25 },
  { id:"communion", name:"Communion",    desc:"Instantly gain 10 minutes of souls", unlock:4, cd:1800, instant:600 },
];

// relics: one-time upgrades, reset on rebirth
const RELICS = [];
const TIER = [
  { req:5,  cost:20,    name:"Charm" },
  { req:25, cost:800,   name:"Sigil" },
  { req:60, cost:30000, name:"Crown" },
];
GENS.forEach(g => TIER.forEach((t, i) => RELICS.push({
  id:`r_${g.id}_${i}`, name:`${g.short}'s ${t.name}`, desc:`${g.plural} produce x2`,
  cost:g.base * t.cost, gen:g.id, req:t.req, mult:2, cycle:Math.max(2, g.minCycle),
})));
[[5, 200], [15, 5000], [30, 150000]].forEach(([req, cost], i) => RELICS.push({
  id:`r_click_${i}`, name:["Whetstone", "Bone Handle", "Midnight Edge"][i], desc:"Reaping power x2",
  cost, click:true, req, mult:2, cycle:2,
}));
["Candle of Mourning", "Tarnished Locket", "Black Rosary", "Mourner's Veil", "Bone Chime", "Crown of Ash"].forEach((name, i) => RELICS.push({
  id:`r_global_${i}`, name, desc:"All production x1.1", cost:1e4 * Math.pow(40, i), global:true, mult:1.1, cycle:2,
}));
const RELIC_BY_ID = {}; RELICS.forEach(r => RELIC_BY_ID[r.id] = r);
const RELICS_BY_GEN = {}; GENS.forEach(g => RELICS_BY_GEN[g.id] = RELICS.filter(r => r.gen === g.id));

const ENDINGS = ["redemption", "liberation", "dominion"];

const ACH = [
  { id:"a_reap1",   name:"First Harvest",     desc:"Reap a soul",                   check:S => S.clicks >= 1 },
  { id:"a_reap100", name:"Calloused Hands",   desc:"Reap 100 times",                check:S => S.clicks >= 100 },
  { id:"a_reap2k",  name:"Tireless Wrist",    desc:"Reap 2,000 times",              check:S => S.clicks >= 2000 },
  { id:"a_k",       name:"A Thousand Whispers", desc:"Gather 1,000 souls",          check:S => S.lifetime >= 1e3 },
  { id:"a_m",       name:"A Million Names",   desc:"Gather 1 million souls",        check:S => S.lifetime >= 1e6 },
  { id:"a_b",       name:"Nations of Dust",   desc:"Gather 1 billion souls",        check:S => S.lifetime >= 1e9 },
  { id:"a_t",       name:"Epochs Emptied",    desc:"Gather 1 trillion souls",       check:S => S.lifetime >= 1e12 },
  { id:"a_qa",      name:"Beyond Counting",   desc:"Gather 1 quadrillion souls",    check:S => S.lifetime >= 1e15 },
  { id:"a_wisp",    name:"Wisp Cloud",        desc:"Own 50 Wandering Wisps",        check:S => (S.owned.wisp || 0) >= 50 },
  { id:"a_full",    name:"Full Procession",   desc:"Own 10 of every available reaper", check:S => GENS.filter(g => g.minCycle <= S.cycle).every(g => (S.owned[g.id] || 0) >= 10) },
  { id:"a_spirit",  name:"Spirit Whisperer",  desc:"Catch 10 wandering spirits",    check:S => S.stats.spirits >= 10 },
  { id:"a_combo",   name:"Unbroken Rhythm",   desc:"Reach full momentum",             check:S => S.stats.bestCombo >= 100 },
  { id:"a_rites",   name:"Faithful Warden",   desc:"Complete all Daily Rites 3 times", check:S => S.stats.rites >= 3 },
  { id:"a_hollow",  name:"Warden's Wrath",    desc:"Strike down 10 Hollow raiders",   check:S => S.stats.repelled >= 10 },
  { id:"a_c2",      name:"Reborn",            desc:"Begin Cycle II",                check:S => S.cycle >= 2 },
  { id:"a_c3",      name:"Tide Turner",       desc:"Begin Cycle III",               check:S => S.cycle >= 3 },
  { id:"a_c4",      name:"Court Summoned",    desc:"Begin Cycle IV",                check:S => S.cycle >= 4 },
  { id:"a_c5",      name:"At the Veil",       desc:"Begin Cycle V",                 check:S => S.cycle >= 5 },
  { id:"a_end1",    name:"A Choice Made",     desc:"Reach any ending",              check:S => Object.keys(S.endings).length >= 1 },
  { id:"a_end3",    name:"Every Path Walked", desc:"Reach all three endings",       check:S => Object.keys(S.endings).length >= 3 },
];
const ACH_BONUS = 0.02;

// ---------------------------------------------------------------- edicts (Phase 4A)
// At every rebirth the Warden is offered three Edicts and may bind one for that life. Each trades something for something,
// so each cycle plays differently. An Edict lasts until the next rebirth. Multipliers are tuned to be roughly neutral overall.
const EDICTS = [
  { id:"bloodtide", name:"Bloodtide Pact",  desc:"Reaping power x5. Passive harvest x0.95.",           mult:{ click:5, sps:0.95 } },
  { id:"quiet",     name:"Quiet Vigil",     desc:"Passive harvest x1.12. Reaping power x0.5.",         mult:{ sps:1.12, click:0.5 } },
  { id:"hungry",    name:"Hungry Dead",     desc:"Wandering spirits come 33% more often. Passive x0.9.",  mult:{ spirit:0.75, sps:0.9 } },
  { id:"frugal",    name:"Frugal Grave",    desc:"Harvesters cost 15% less. Passive harvest x0.93.",    mult:{ cost:0.85, sps:0.93 } },
  { id:"longnight", name:"The Long Night",  desc:"Rituals recover 35% faster. Passive x0.88.",          mult:{ cd:0.65, sps:0.88 } },
  { id:"dividend",  name:"Grave Dividend",  desc:"Rebirth grants 30% more Essence. Passive x0.84.",     mult:{ essence:1.3, sps:0.84 } },
];
const EDICT_BY_ID = {}; EDICTS.forEach(e => EDICT_BY_ID[e.id] = e);
function edictMult(S, key) { const e = S.edict && EDICT_BY_ID[S.edict]; return e && e.mult[key] ? e.mult[key] : 1; }
function offerEdicts(S) {
  const pool = EDICTS.map(e => e.id);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  S.edict = null; S.edictOffer = pool.slice(0, 3);
}
function chooseEdict(S, id) {
  if (S.edict || !S.edictOffer || S.edictOffer.indexOf(id) < 0) return false;
  S.edict = id; S.edictOffer = null; return true;
}

// ---------------------------------------------------------------- vows (optional goals for each life)
const VOWS = [
  { id:"reap_a",   kind:"reap",   n:150, min:2, text:"Reap 150 times by hand" },
  { id:"reap_b",   kind:"reap",   n:400, min:2, text:"Reap 400 times by hand" },
  { id:"buy_a",    kind:"buy",    n:40,  min:2, text:"Raise 40 harvesters" },
  { id:"buy_b",    kind:"buy",    n:90,  min:2, text:"Raise 90 harvesters" },
  { id:"relic_a",  kind:"relic",  n:4,   min:2, text:"Claim 4 relics" },
  { id:"spirit_a", kind:"spirit", n:3,   min:2, text:"Catch 3 wandering spirits" },
  { id:"hollow_a", kind:"hollow", n:2,   min:2, text:"Strike down 2 Hollow raiders" },
  { id:"ritual_a", kind:"ritual", n:4,   min:3, text:"Perform 4 rituals" },
];
const VOW_BY_ID = {}; VOWS.forEach(v => VOW_BY_ID[v.id] = v);
const VOW_MIN = 5, VOW_ALL_MIN = 15;   // minutes of production each pays (all three: a bigger purse)
const vowPurse = (S, min) => Math.max(sps(S) * min * 60, 200 * S.cycle * S.cycle);
function rollVows(S) {
  if (S.cycle < 2) { S.vows = null; return; }
  const pool = VOWS.filter(v => v.min <= S.cycle);
  const picked = [], kinds = {};
  while (picked.length < 3 && pool.length) {
    const v = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    if (kinds[v.kind]) continue;           // one goal per kind keeps the three different
    kinds[v.kind] = true; picked.push({ id:v.id, p:0, done:false });
  }
  S.vows = { list:picked, bonus:false };
}
// Daily Rites: three goals per UTC day. No streaks, so a missed day costs nothing.
const DAILY = [
  { id:"d_reap",   kind:"reap",   n:300, min:1, text:"Reap 300 times by hand" },
  { id:"d_buy",    kind:"buy",    n:30,  min:1, text:"Raise 30 harvesters" },
  { id:"d_hollow", kind:"hollow", n:3,   min:1, text:"Strike down 3 Hollow raiders" },
  { id:"d_relic",  kind:"relic",  n:3,   min:2, text:"Claim 3 relics" },
  { id:"d_spirit", kind:"spirit", n:2,   min:2, text:"Catch 2 wandering spirits" },
];
const DAILY_BY_ID = {}; DAILY.forEach(v => DAILY_BY_ID[v.id] = v);
const DAILY_MIN = 10, DAILY_ALL_MIN = 30, DAILY_FROM = 500, DAY = 86400000;
function tickDaily(S, now) {
  const day = Math.floor(now / DAY);
  if (S.lifetime < DAILY_FROM || (S.daily && S.daily.day >= day)) return;   // never rolls backwards
  const pool = DAILY.filter(v => v.min <= S.cycle), list = [];
  while (list.length < 3 && pool.length) list.push({ id:pool.splice(Math.floor(Math.random() * pool.length), 1)[0].id, p:0, done:false });
  S.daily = { day, list, bonus:false };
}
function dailyTick(S, kind) {
  if (!S.daily) return;
  for (const e of S.daily.list) {
    const v = DAILY_BY_ID[e.id];
    if (e.done || v.kind !== kind || ++e.p < v.n) continue;
    e.done = true; const g = vowPurse(S, DAILY_MIN); addSouls(S, g); emit(S, { type:"daily", id:e.id, souls:g });
  }
  if (!S.daily.bonus && S.daily.list.every(e => e.done)) {
    S.daily.bonus = true; S.stats.rites++; const g = vowPurse(S, DAILY_ALL_MIN); addSouls(S, g); emit(S, { type:"dailyall", souls:g });
  }
}
function vowTick(S, kind, n) {
  dailyTick(S, kind);
  if (!S.vows) return;
  let all = true;
  for (const e of S.vows.list) {
    const v = VOW_BY_ID[e.id];
    if (!e.done && v.kind === kind) {
      e.p = Math.min(v.n, e.p + (n || 1));
      if (e.p >= v.n) { e.done = true; const g = vowPurse(S, VOW_MIN); addSouls(S, g); emit(S, { type:"vow", id:e.id, souls:g }); }
    }
    if (!e.done) all = false;
  }
  if (all && !S.vows.bonus) {
    S.vows.bonus = true; const g = vowPurse(S, VOW_ALL_MIN); addSouls(S, g);
    emit(S, { type:"vowall", souls:g });
  }
}

// ---------------------------------------------------------------- state
function newState() {
  return {
    v:SAVE_VERSION, cycle:1,
    souls:0, run:0, lifetime:0, clicks:0, clickLevel:0,
    owned:{}, relics:{},
    essence:0, totalEssence:0, memories:{},
    rituals:{}, buffs:[], spirit:null, nextSpirit:0,
    autoOn:false,
    edict:null, edictOffer:null, vows:null,
    daily:null, grey:null, combo:0, lastReap:0, hollow:null, nextHollow:0,
    seen:{}, endings:{}, ngPlus:0, achievements:{},
    finale:{ ready:false, chosen:null },
    stats:{ ascensions:0, spirits:0, play:0, repelled:0, bestCombo:0, rites:0, greyFields:0 },
    skipStory:false,
    world:W.newWorld(),
    lastSave:Date.now(),
    queue:[],
  };
}

function serialize(S) {
  return JSON.stringify(S, (k, v) => (k === "queue" || k[0] === "_") ? undefined : v);
}
function deserialize(str) {
  const d = W.migrate(JSON.parse(str), SAVE_VERSION);
  delete d["__proto__"];
  const S = Object.assign(newState(), d);
  S.v = d.v > SAVE_VERSION ? d.v : SAVE_VERSION;   // a newer save must still say it is newer
  S.stats = Object.assign({ ascensions:0, spirits:0, play:0, repelled:0, bestCombo:0, rites:0, greyFields:0 }, d.stats);
  S.finale = Object.assign({ ready:false, chosen:null }, d.finale);
  ["owned", "relics", "memories", "rituals", "seen", "endings", "achievements"].forEach(k => { S[k] = d[k] || {}; });
  S.buffs = Array.isArray(d.buffs) ? d.buffs : [];
  S.edict = EDICT_BY_ID[d.edict] ? d.edict : null;
  S.edictOffer = Array.isArray(d.edictOffer) && !S.edict ? d.edictOffer.filter(id => EDICT_BY_ID[id]).slice(0, 3) : null;
  if (S.edictOffer && !S.edictOffer.length) S.edictOffer = null;
  S.combo = Math.max(0, Math.min(COMBO_MAX + 1, Math.floor(+d.combo || 0)));
  S.lastReap = +d.lastReap || 0; S.nextHollow = +d.nextHollow || 0;
  const h = d.hollow;
  S.hollow = h && h.hp > 0 && h.until > 0 ? { x:+h.x || 50, y:+h.y || 40, hp:Math.min(99, +h.hp), max:Math.min(99, +h.max || +h.hp), until:+h.until } : null;
  S.grey = null;
  const q = d.grey;
  if (q && q.field >= 1) {
    const field = Math.min(9999, Math.floor(+q.field)), max = greyDepth(field), int = (v, hi) => Math.max(0, Math.min(hi, Math.floor(+v || 0)));
    let cells = typeof q.cells === "string" && q.cells.length === GREY_N && /^[0-9]+$/.test(q.cells)
      ? Array.from(q.cells, (ch, i) => greyInside(field, i) ? String(Math.min(max, +ch)) : "0").join("") : greyNew(field);
    if (!/[1-9]/.test(cells)) cells = greyNew(field);
    const found = {}; GREY_FINDS.forEach(f => { const n = int(q.found && q.found[f.id], 1e6); if (n) found[f.id] = n; });
    S.grey = { field, cells, ash:int(q.ash, 1e9), acc:Math.max(0, Math.min(1, +q.acc || 0)), gacc:Math.max(0, Math.min(1, +q.gacc || 0)), embers:int(q.embers, 1e9), rebirths:int(q.rebirths, 1e6), best:Math.max(field, int(q.best, 9999)), frac:Math.max(0, Math.min(0.999, +q.frac || 0)), cleared:int(q.cleared, 1e9), found };
    Object.keys(GREY_UPGRADES).forEach(id => { S.grey[id] = int(q[id], GREY_UPGRADES[id].costs.length); });
    Object.keys(GREY_PERMS).forEach(id => { S.grey[id] = int(q[id], GREY_PERMS[id].costs.length); });
    Object.keys(q).forEach(k => { if (k !== "__proto__" && !(k in S.grey)) S.grey[k] = q[k]; });   // carry fields from later builds
  }
  S.daily = null;
  if (d.daily && Array.isArray(d.daily.list) && d.daily.day > 0) {
    const list = d.daily.list.filter(e => e && DAILY_BY_ID[e.id]).slice(0, 3).map(e => { const max = DAILY_BY_ID[e.id].n, p = Math.max(0, Math.min(max, Math.floor(+e.p || 0))); return { id:e.id, p, done:p >= max }; });
    if (list.length) S.daily = { day:Math.floor(+d.daily.day), list, bonus:!!d.daily.bonus && list.every(e => e.done) };
  }
  S.vows = null;
  if (d.vows && Array.isArray(d.vows.list) && S.cycle >= 2) {
    const list = d.vows.list.filter(e => e && VOW_BY_ID[e.id]).slice(0, 3).map(e => ({ id:e.id, p:Math.max(0, Math.min(VOW_BY_ID[e.id].n, +e.p || 0)), done:(+e.p || 0) >= VOW_BY_ID[e.id].n }));
    if (list.length) S.vows = { list, bonus:!!d.vows.bonus && list.every(e => e.done) };
  }
  if (!S.vows) rollVows(S);
  delete S.achievements.a_grey;          // the Grey no longer counts toward the idle game
  S.queue = [];
  return S;
}

const emit = (S, e) => S.queue.push(e);
const memLevel = (S, id) => S.memories[id] || 0;
const endingsSeen = S => Object.keys(S.endings).length;
const achCount = S => Object.keys(S.achievements).length;
const goal = S => CYCLES[Math.min(S.cycle, FINAL_CYCLE)].goal;
const progress = S => Math.max(0, Math.min(1, Math.log(S.run + 1) / Math.log(goal(S))));

function unlocked(S, feature) {
  if (feature === "automation") return S.cycle >= UNLOCK.automation && memLevel(S, "servant") > 0;
  return S.cycle >= UNLOCK[feature];
}

// ---------------------------------------------------------------- multipliers
function relicMult(S, test) {
  let m = 1;
  for (const r of RELICS) if (S.relics[r.id] && test(r)) m *= r.mult;
  return m;
}
function buffMult(S, type, now) {
  let m = 1;
  for (const b of S.buffs) if (b.type === type && b.until > now) m *= b.mult;
  return m;
}
function globalMult(S) {
  let m = 1 + S.totalEssence * 0.03;
  m *= Math.pow(2, S.cycle - 1);
  m *= 1 + 0.25 * memLevel(S, "hunger");
  m *= Math.pow(1.15, memLevel(S, "debt"));
  m *= 1 + ACH_BONUS * achCount(S);
  m *= 1 + 0.5 * endingsSeen(S);
  m *= relicMult(S, r => r.global);
  m *= 1 + 0.04 * W.boonLevel(S, "names");
  return m;
}
function genMult(S, g) {
  let m = 1;
  const n = S.owned[g.id] || 0;
  for (const t of MILESTONES) if (n >= t) m *= 2;
  for (const r of RELICS_BY_GEN[g.id]) if (S.relics[r.id]) m *= r.mult;
  return m;
}
function spsBase(S) {
  let t = 0;
  for (const g of GENS) { const n = S.owned[g.id] || 0; if (n) t += g.sps * n * genMult(S, g); }
  return t * globalMult(S) * edictMult(S, "sps");
}
function sps(S, now) {
  now = now == null ? Date.now() : now;
  return spsBase(S) * buffMult(S, "sps", now) * (S.hollow && S.hollow.until > now ? HOLLOW_DRAIN : 1);
}
function clickPower(S, now) {
  now = now == null ? Date.now() : now;
  const base = (1 + S.clickLevel) * Math.pow(1.5, memLevel(S, "grip")) * relicMult(S, r => r.click)
             * globalMult(S) * edictMult(S, "click") * buffMult(S, "click", now);
  return base + sps(S, now) * 0.01 * memLevel(S, "siphon");
}

// ---------------------------------------------------------------- buying
const genCost = (S, g, n) => Math.ceil(g.base * Math.pow(GROWTH, n == null ? (S.owned[g.id] || 0) : n) * Math.pow(0.97, memLevel(S, "thrift")) * edictMult(S, "cost"));
const clickCost = S => Math.ceil(25 * Math.pow(1.6, S.clickLevel));
const genVisible = (S, g) => g.minCycle <= S.cycle && ((S.owned[g.id] || 0) > 0 || S.run >= g.base * 0.4);

function addSouls(S, n) { S.souls += n; S.lifetime += n; S.run += n; }

function buyGen(S, id) {
  const g = GEN_BY_ID[id];
  if (!g || g.minCycle > S.cycle) return false;
  const c = genCost(S, g);
  if (S.souls < c) return false;
  S.souls -= c; S.owned[id] = (S.owned[id] || 0) + 1;
  vowTick(S, "buy");
  return true;
}
function buyGenMany(S, id, qty) {
  let k = 0;
  while ((qty === "max" || k < qty) && buyGen(S, id)) k++;
  return k;
}
function buyClick(S) {
  const c = clickCost(S);
  if (S.souls < c) return false;
  S.souls -= c; S.clickLevel++;
  return true;
}
function relicVisible(S, r) {
  if (!unlocked(S, "relics") || S.relics[r.id] || r.cycle > S.cycle) return false;
  if (r.gen) return (S.owned[r.gen] || 0) >= r.req;
  if (r.click) return S.clickLevel >= r.req;
  return S.run >= r.cost * 0.25;
}
function buyRelic(S, id) {
  const r = RELIC_BY_ID[id];
  if (!r || !relicVisible(S, r) || S.souls < r.cost) return false;
  S.souls -= r.cost; S.relics[id] = true;
  vowTick(S, "relic");
  return true;
}

const memCost = (S, m) => Math.ceil(m.base * Math.pow(m.grow, memLevel(S, m.id)));
const memAvailable = (S, m) => S.cycle >= m.req;
function buyMemory(S, id) {
  const m = MEM_BY_ID[id];
  if (!m || !memAvailable(S, m) || memLevel(S, id) >= m.max) return false;
  const c = memCost(S, m);
  if (S.essence < c) return false;
  S.essence -= c; S.memories[id] = memLevel(S, id) + 1;
  return true;
}

// ---------------------------------------------------------------- active play
// Momentum: reaping again within COMBO_WINDOW builds a bonus, up to double. Stopping only resets the bonus.
const COMBO_WINDOW = 2000, COMBO_MAX = 100;
const comboAt = (S, now) => now - S.lastReap <= COMBO_WINDOW ? S.combo : 0;
const comboMult = n => 1 + Math.min(n, COMBO_MAX) / 100;
function reap(S, now) {
  now = now == null ? Date.now() : now;
  const n = comboAt(S, now);
  const p = clickPower(S, now) * comboMult(n);
  S.combo = Math.min(COMBO_MAX + 1, n + 1); S.lastReap = now;
  if (S.combo > S.stats.bestCombo) S.stats.bestCombo = S.combo;
  addSouls(S, p); S.clicks++;
  vowTick(S, "reap");
  return p;
}
function ritualCd(S, r) { return r.cd * Math.pow(0.92, memLevel(S, "cadence")) * edictMult(S, "cd"); }
function ritualLeft(S, r, now) { return Math.max(0, ((S.rituals[r.id] || 0) - now) / 1000); }
function ritualReady(S, r, now) { return S.cycle >= r.unlock && ritualLeft(S, r, now) <= 0; }
function useRitual(S, id, now) {
  const r = RITUALS.find(x => x.id === id);
  if (!r || !ritualReady(S, r, now)) return false;
  if (r.instant) addSouls(S, sps(S, now) * r.instant);
  else { S.buffs = S.buffs.filter(b => b.id !== r.id); S.buffs.push({ id:r.id, type:r.type, mult:r.mult, until:now + r.dur * 1000 }); }
  S.rituals[id] = now + ritualCd(S, r) * 1000;
  vowTick(S, "ritual");
  return true;
}

const spiritInterval = S => (90 + Math.random() * 150) * 1000 * Math.pow(0.85, memLevel(S, "lure")) * edictMult(S, "spirit");
function tickSpirit(S, now) {
  if (!unlocked(S, "spirits")) return;
  if (S.spirit && now > S.spirit.until) { S.spirit = null; S.nextSpirit = now + spiritInterval(S); }
  if (!S.spirit) {
    if (!S.nextSpirit) S.nextSpirit = now + spiritInterval(S);
    else if (now >= S.nextSpirit) {
      S.spirit = { x:8 + Math.random() * 80, y:12 + Math.random() * 50, until:now + (13 + 3 * memLevel(S, "lure")) * 1000 };
    }
  }
}
function catchSpirit(S, now) {
  if (!S.spirit) return null;
  const r = Math.random(), rate = sps(S, now);
  let res;
  if (r < 0.5) { const g = rate * (120 + Math.random() * 180) + 13; addSouls(S, g); res = { kind:"souls", amount:g }; }
  else if (r < 0.9) { S.buffs = S.buffs.filter(b => b.id !== "spirit_sps"); S.buffs.push({ id:"spirit_sps", type:"sps", mult:7, until:now + 30000 }); res = { kind:"frenzy" }; }
  else { S.buffs = S.buffs.filter(b => b.id !== "spirit_click"); S.buffs.push({ id:"spirit_click", type:"click", mult:20, until:now + 15000 }); res = { kind:"whispers" }; }
  S.spirit = null; S.nextSpirit = now + spiritInterval(S); S.stats.spirits++;
  vowTick(S, "spirit");
  return res;
}

// Hollow raiders: they slow passive income while they linger. Striking them down pays; ignoring them costs nothing lasting.
const HOLLOW_DRAIN = 0.75, HOLLOW_STAY = 25000, HOLLOW_FROM = 2000;
const hollowInterval = () => (100 + Math.random() * 140) * 1000;
function tickHollow(S, now) {
  if (S.lifetime < HOLLOW_FROM) return;
  if (S.hollow && now > S.hollow.until) { S.hollow = null; S.nextHollow = now + hollowInterval(); }
  if (!S.hollow) {
    if (!S.nextHollow) S.nextHollow = now + hollowInterval();
    else if (now >= S.nextHollow) {
      const hp = 10 + 2 * S.cycle;
      S.hollow = { x:10 + Math.random() * 74, y:16 + Math.random() * 44, hp, max:hp, until:now + HOLLOW_STAY };
    }
  }
}
function strikeHollow(S, now) {
  const h = S.hollow;
  if (!h || h.until <= now) return null;
  if (--h.hp > 0) return { hp:h.hp };
  S.hollow = null; S.nextHollow = now + hollowInterval(); S.stats.repelled++;
  const souls = Math.max(spsBase(S) * 180, clickPower(S, now) * 60);
  addSouls(S, souls); vowTick(S, "hollow");
  emit(S, { type:"repelled", souls });
  return { hp:0, souls };
}

// Empty the Grey: a separate game. It neither pays into the idle game nor borrows from it.
// A field of fog is swept away cell by cell; clearing all of it opens the next, deeper field.
const GREY_W = 18, GREY_H = 24, GREY_N = GREY_W * GREY_H, GREY_MAX_PTS = 30;
const GREY_RADIUS = [1, 1.5, 2.3, 3];
// Bought with ash and lost on rebirth. `need` is the field that first offers it, so the shop opens a little at a time.
const GREY_UPGRADES = {
  reach:  { need:1,  name:"Wider Scythe",   desc:"A bigger sweep",                     costs:[300, 10000, 75000] },
  lantern:{ need:1,  name:"Grave Lanterns", desc:"Clear cells on their own",           costs:[600, 6200, 20000, 55000, 120000] },
  spade:  { need:2,  name:"Grave Spade",    desc:"Buried things give 50% more ash",    costs:[700, 15000, 60000] },
  sifter: { need:3,  name:"Ash Sifter",     desc:"+25% ash from the fog",              costs:[900, 12000, 38000, 110000] },
  vein:   { need:3,  name:"Ember Veins",    desc:"More glowing cells worth extra ash", costs:[1200, 18000, 62000, 180000] },
  power:  { need:4,  name:"Keen Edge",      desc:"Cuts one more layer of fog",         costs:[2500, 62000] },
  wick:   { need:5,  name:"Bright Wicks",   desc:"Lanterns work 30% faster",           costs:[6000, 45000, 100000] },
  toll:   { need:5,  name:"Field Tithe",    desc:"+50% ash for emptying a field",      costs:[3000, 30000, 100000] },
  seer:   { need:6,  name:"Seer's Eye",     desc:"Buried things glint through fog",    costs:[3000] },
  burst:  { need:7,  name:"Grave Burst",    desc:"Some cells burst and clear around",  costs:[8000, 75000, 220000] },
  ghost:  { need:10, name:"Pale Reaper",    desc:"A shade that sweeps beside you",     costs:[20000, 150000, 380000] },
};
// Bought with embers after a rebirth, and kept for good.
const GREY_PERMS = {
  kindle: { name:"Kindled Ash",    desc:"+20% ash, always",                 costs:[4, 10, 25, 50, 100, 180, 320, 550, 900, 1500] },
  dowry:  { name:"Ash Inheritance",desc:"Start each life with 1,500 ash",   costs:[6, 30, 120, 400] },
  memory: { name:"Old Lanterns",   desc:"Start with a lantern already lit", costs:[10, 80, 400] },
  grip:   { name:"Long Reach",     desc:"Start with a wider scythe",        costs:[20, 250] },
  finds:  { name:"Deep Graves",    desc:"One more buried thing per field",  costs:[12, 90, 500] },
  glean:  { name:"Ember Gleaner",  desc:"+15% embers from rebirth",         costs:[25, 100, 350, 900] },
  edge:   { name:"Grave Steel",    desc:"Start with a keen edge",           costs:[150] },
};
const GREY_REBIRTH_AT = 8;
const GREY_WISPS = 6;
const GREY_FINDS = [
  { id:"ring",   name:"Widow's Ring",   ash:40,  weight:30 },
  { id:"locket", name:"Silver Locket",  ash:50,  weight:25 },
  { id:"bell",   name:"Tongueless Bell",ash:70,  weight:20 },
  { id:"letter", name:"Sealed Letter",  ash:90,  weight:17 },
  { id:"crown",  name:"Ashen Crown",    ash:250, weight:8 },
];
const GREY_SHAPE_NAMES = ["Open Field", "The Basin", "Crossroads", "Pillar Hall", "The Eye"];
const greyShape = field => (field - 1) % GREY_SHAPE_NAMES.length;
function greyInside(field, i) {
  const x = i % GREY_W, y = Math.floor(i / GREY_W), dx = x - (GREY_W - 1) / 2, dy = y - (GREY_H - 1) / 2;
  switch (greyShape(field)) {
    case 1: return (dx / 9.2) * (dx / 9.2) + (dy / 12.2) * (dy / 12.2) <= 1;
    case 2: return (x >= 4 && x <= 13) || (y >= 7 && y <= 16);
    case 3: return !((x % 6 === 2 || x % 6 === 3) && (y % 6 === 2 || y % 6 === 3));
    case 4: return Math.abs(dx) / 10.5 + Math.abs(dy) / 14 <= 1;
    default: return true;
  }
}
const greyCellCount = field => { let n = 0; for (let i = 0; i < GREY_N; i++) if (greyInside(field, i)) n++; return n; };
// Where things are buried follows from the field number alone, so the browser and the server always agree.
function greyBuried(field, count) {
  count = count || 5;
  let seed = (field * 48271 + 12345) % 2147483647;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  rnd(); rnd();
  const total = GREY_FINDS.reduce((a, f) => a + f.weight, 0), out = {};
  let n = 0;
  while (n < count) {
    const i = Math.floor(rnd() * GREY_N);
    if (out[i] || !greyInside(field, i)) continue;
    let r = rnd() * total; out[i] = GREY_FINDS.find(f => (r -= f.weight) < 0) || GREY_FINDS[0]; n++;
  }
  return out;
}
const GREY_TROPHIES = [
  { name:"First Light",   desc:"Empty a field",            check:g => g.best > 1 },
  { name:"Gravedigger",   desc:"Dig up 10 buried things",  check:g => Object.values(g.found).reduce((a, b) => a + b, 0) >= 10 },
  { name:"Every Keepsake",desc:"Find all five keepsakes",  check:g => GREY_FINDS.every(f => g.found[f.id]) },
  { name:"Deep Walker",   desc:"Reach field 5",            check:g => g.best >= 5 },
  { name:"Fogbreaker",    desc:"Clear 5,000 cells",        check:g => g.cleared >= 5000 },
  { name:"Fully Armed",   desc:"Buy every upgrade",        check:g => Object.keys(GREY_UPGRADES).every(id => g[id] >= GREY_UPGRADES[id].costs.length) },
  { name:"Born Again",    desc:"Let the Grey return once", check:g => g.rebirths >= 1 },
  { name:"Old Soul",      desc:"Be reborn 5 times",        check:g => g.rebirths >= 5 },
  { name:"Bottom of It",  desc:"Reach field 25",           check:g => g.best >= 25 },
];
const GREY_MEMORIES = [
  "A child's shoe, set neatly by a door that is gone.",
  "Your own handwriting on a stone: 'I will come back for them.'",
  "A bell with no tongue. You remember who took it.",
  "Two cups on a table, one still waiting.",
  "The first name you ever wrote in the ledger.",
  "A road that leads home, if home had stayed.",
  "Someone has been leaving flowers. Recently.",
  "Under the last of the fog, your own shadow, sleeping.",
];
const greyDepth = field => 1 + Math.min(7, Math.floor((field - 1) / 3));
const greyNew = field => Array.from({ length:GREY_N }, (_, i) => greyInside(field, i) ? greyDepth(field) : 0).join("");
const zeros = table => Object.assign({}, ...Object.keys(table).map(id => ({ [id]:0 })));
const greyBlank = () => Object.assign({ field:1, cells:greyNew(1), ash:0, acc:0, gacc:0, frac:0, cleared:0, found:{}, embers:0, rebirths:0, best:1 }, zeros(GREY_UPGRADES), zeros(GREY_PERMS));
// Which cells glow and which burst follows from the field and the cell, so both sides agree without dice.
const greyVein = (g, i) => ((i * 7349 + g.field * 9151) % 997) % 100 < 4 * g.vein;
const greyBursts = (g, i) => ((i * 3571 + g.field * 1237) % 991) % 100 < 5 * g.burst;
const greyFindsFor = g => greyBuried(g.field, 5 + g.finds);
function greyState(S) { return S.grey || (S.grey = greyBlank()); }
function greyProgress(S) {
  const g = greyState(S); let left = 0;
  for (let i = 0; i < GREY_N; i++) left += +g.cells[i];
  return 1 - left / (greyCellCount(g.field) * greyDepth(g.field));
}
// Lower the fog on the given cells, pay for the ones that clear, and open the next field when none is left.
function greyHit(S, idxs, layers) {
  const g = greyState(S), a = g.cells.split(""), done0 = [], mult = 1 + 0.2 * g.kindle;
  const cut = (i, n) => { if (a[i] > "0") { a[i] = String(Math.max(0, a[i] - n)); if (a[i] === "0") done0.push(i); } };
  for (const i of idxs) cut(i, layers);
  const direct = done0.length;                          // a burst never sets off another
  for (let k = 0; k < direct; k++) if (greyBursts(g, done0[k])) for (const j of greyBrush(1, done0[k])) cut(j, 1);
  // the last few wisps are hard to hunt down, so they go on their own
  const rest = []; for (let i = 0; i < GREY_N; i++) if (a[i] > "0") rest.push(i);
  if (done0.length && rest.length <= GREY_WISPS) for (const i of rest) cut(i, 9);
  g.cells = a.join("");
  const cleared = done0.length;
  g.cleared += cleared;
  g.frac += (cleared + 5 * done0.filter(i => greyVein(g, i)).length) * (1 + 0.25 * g.sifter) * mult;
  const whole = Math.floor(g.frac + 1e-9); g.ash += whole; g.frac -= whole;
  if (cleared) {
    const buried = greyFindsFor(g);
    for (const i of done0) if (buried[i]) {
      const f = buried[i], ash = Math.round(f.ash * (1 + 0.5 * g.spade) * mult);
      g.ash += ash; g.found[f.id] = (g.found[f.id] || 0) + 1;
      emit(S, { type:"greyfind", id:f.id, ash });
    }
  }
  if (/^0+$/.test(g.cells)) {
    const ash = Math.round(100 * Math.min(10, g.field) * (1 + 0.5 * g.toll) * mult), memory = GREY_MEMORIES[(g.field - 1) % GREY_MEMORIES.length];
    g.ash += ash; S.stats.greyFields++;
    const done = g.field; g.field++; g.best = Math.max(g.best, g.field); g.cells = greyNew(g.field);
    emit(S, { type:"greyfield", field:done, ash, memory });
  }
  return cleared;
}
// ---- rebirth: give up this life's field, ash and upgrades for embers
const greyEmbers = g => g.field < GREY_REBIRTH_AT ? 0 : Math.floor(Math.pow(Math.min(g.field, 200) - 1, 1.3) / 2.5 * (1 + 0.15 * g.glean));
function greyRebirth(S) {
  const g = greyState(S), gain = greyEmbers(g);
  if (!gain) return 0;
  const N = greyBlank();
  for (const id in GREY_PERMS) N[id] = g[id];
  N.embers = g.embers + gain; N.rebirths = g.rebirths + 1; N.best = g.best; N.cleared = g.cleared; N.found = g.found;
  N.ash = 1500 * g.dowry; N.lantern = g.memory; N.reach = g.grip; N.power = g.edge;
  S.grey = N;
  return gain;
}
function greyPerm(S, id) {
  if (!Object.prototype.hasOwnProperty.call(GREY_PERMS, id)) return false;
  const g = greyState(S), cost = GREY_PERMS[id].costs[g[id]];
  if (cost == null || g.embers < cost) return false;
  g.embers -= cost; g[id]++;
  // what you start a life with applies to this life too, if it has not got there yet
  if (id === "memory") g.lantern = Math.max(g.lantern, g.memory);
  if (id === "grip") g.reach = Math.max(g.reach, g.grip);
  if (id === "edge") g.power = Math.max(g.power, g.edge);
  return true;
}
function greyBrush(reach, p) {
  const r = GREY_RADIUS[reach], cx = p % GREY_W, cy = Math.floor(p / GREY_W), out = [], k = Math.ceil(r);
  for (let y = Math.max(0, cy - k); y <= Math.min(GREY_H - 1, cy + k); y++)
    for (let x = Math.max(0, cx - k); x <= Math.min(GREY_W - 1, cx + k); x++)
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) out.push(y * GREY_W + x);
  return out;
}
function sweep(S, points, now) {
  now = now == null ? Date.now() : now;
  if (!Array.isArray(points)) return 0;
  let cleared = 0;
  for (const p of points.slice(0, GREY_MAX_PTS)) {
    if (!Number.isInteger(p) || p < 0 || p >= GREY_N) continue;
    const field = greyState(S).field;
    cleared += greyHit(S, greyBrush(S.grey.reach, p), 1 + S.grey.power);
    if (S.grey.field !== field) break;           // a stroke never spills into the next field
  }
  return cleared;
}
function greyBuy(S, id) {
  const u = GREY_UPGRADES[id]; if (!u || !Object.prototype.hasOwnProperty.call(GREY_UPGRADES, id)) return false;
  const g = greyState(S), cost = u.costs[g[id]];
  if (cost == null || g.ash < cost || g.best < u.need) return false;
  g.ash -= cost; g[id]++; return true;
}
// Lanterns and the Pale Reaper work on their own, in fixed scattered orders so the browser and the server agree.
function greyNextFog(g, step) { for (let k = 0; k < GREY_N; k++) { const i = (k * step) % GREY_N; if (g.cells[i] > "0") return i; } return -1; }
function tickGrey(S, dt, now) {
  const g = S.grey; if (!g || (!g.lantern && !g.ghost)) return;
  g.acc = Math.min(50, (g.acc || 0) + dt * 0.25 * g.lantern * (1 + 0.3 * g.wick));
  while (g.acc >= 1 && S.grey === g) { g.acc -= 1; const i = greyNextFog(g, 197); if (i >= 0) greyHit(S, [i], 1); }
  g.gacc = Math.min(5, (g.gacc || 0) + dt * 0.1 * g.ghost);
  while (g.gacc >= 1) { g.gacc -= 1; const i = greyNextFog(g, 151); if (i >= 0) greyHit(S, greyBrush(1, i), 1); }
}

function autoBuy(S) {
  let bought = 0;
  while (bought < 10) {
    let best = null, bestScore = 0;
    for (const g of GENS) {
      if (g.minCycle > S.cycle) continue;
      const c = genCost(S, g);
      if (c > S.souls) continue;
      const score = g.sps * genMult(S, g) / c;
      if (score > bestScore) { bestScore = score; best = g; }
    }
    if (!best || !buyGen(S, best.id)) break;
    bought++;
  }
  return bought;
}

// ---------------------------------------------------------------- rebirth & endings
const canAscend = S => S.cycle < FINAL_CYCLE && S.run >= goal(S);
const essenceGain = S => Math.floor(20 * Math.sqrt(S.run / goal(S)) * (1 + 0.1 * memLevel(S, "veil") + 0.1 * W.boonLevel(S, "seal")) * edictMult(S, "essence"));
const startSouls = S => { const l = memLevel(S, "dowry"); return l ? DOWRY[l - 1] : 0; };

function resetRun(S) {
  S.souls = startSouls(S); S.run = 0; S.clickLevel = 0;
  S.owned = {}; S.relics = {}; S.buffs = []; S.rituals = {};
  S.spirit = null; S.nextSpirit = 0;
  S.combo = 0; S.lastReap = 0; S.hollow = null; S.nextHollow = 0;
}
function ascend(S) {
  if (!canAscend(S)) return null;
  const gain = essenceGain(S);
  S.essence += gain; S.totalEssence += gain;
  S.cycle++; S.stats.ascensions++;
  resetRun(S);
  offerEdicts(S);
  rollVows(S);
  W.sync(S);
  return gain;
}
function chooseEnding(S, id) {
  if (!S.finale.ready || ENDINGS.indexOf(id) < 0) return false;
  S.endings[id] = true; S.finale.chosen = id;
  emit(S, { type:"ending", id });
  checkAchievements(S);
  return true;
}
function newGamePlus(S) {
  const N = newState();
  N.endings = S.endings; N.achievements = S.achievements; N.seen = S.seen;
  N.ngPlus = S.ngPlus + 1; N.skipStory = S.skipStory;
  N.stats = { ascensions:S.stats.ascensions, spirits:S.stats.spirits, play:S.stats.play, repelled:S.stats.repelled, bestCombo:S.stats.bestCombo, rites:S.stats.rites, greyFields:S.stats.greyFields };
  N.daily = S.daily; N.grey = S.grey;
  N.lifetime = S.lifetime; N.clicks = S.clicks;
  N.world = S.world;
  return N;
}

// ---------------------------------------------------------------- progress checks
function checkAchievements(S) {
  for (const a of ACH) {
    if (!S.achievements[a.id] && a.check(S)) { S.achievements[a.id] = true; emit(S, { type:"ach", id:a.id }); }
  }
}
function checkStory(S) {
  const ck = "c" + S.cycle;
  if (!S.seen[ck]) { S.seen[ck] = true; emit(S, { type:"story", key:ck }); }
  const p = progress(S);
  FRAGMENT_AT.forEach((th, i) => {
    const k = `f${S.cycle}_${i}`;
    if (p >= th && !S.seen[k]) { S.seen[k] = true; emit(S, { type:"story", key:k }); }
  });
  if (S.cycle === FINAL_CYCLE && S.run >= goal(S) && !S.finale.ready) {
    S.finale.ready = true; emit(S, { type:"finale" });
  }
}

function tick(S, dt, now) {
  now = now == null ? Date.now() : now;
  S.stats.play += dt;
  if (S.buffs.length) S.buffs = S.buffs.filter(b => b.until > now);
  addSouls(S, sps(S, now) * dt);
  tickSpirit(S, now);
  tickHollow(S, now);
  tickDaily(S, now);
  tickGrey(S, dt, now);
  if (unlocked(S, "automation") && S.autoOn) {
    S._auto = (S._auto || 0) + dt;
    const every = 6 - 1.5 * memLevel(S, "servant2");
    if (S._auto >= every) { S._auto = 0; autoBuy(S); }
  }
  S._t = (S._t || 0) + dt;
  if (S._t >= 1) { S._t = 0; W.sync(S); checkStory(S); checkAchievements(S); }
}

function offline(S, now) {
  const away = Math.max(0, (now - S.lastSave) / 1000);
  const cap = (4 + 2 * memLevel(S, "vigil") + W.boonLevel(S, "lantern")) * 3600;
  const rate = Math.min(1, 0.5 + 0.1 * memLevel(S, "dream"));
  const t = Math.min(away, cap);
  const gained = spsBase(S) * t * rate;
  if (away > 30 && gained > 0) addSouls(S, gained);
  return { away, gained: away > 30 ? gained : 0 };
}

// ---------------------------------------------------------------- formatting
const SUFFIX = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
function fmt(n) {
  if (!isFinite(n)) return "inf";
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : String(Math.floor(n));
  if (n >= 1e36) return n.toExponential(2).replace("e+", "e");
  const tier = Math.floor(Math.log10(n) / 3);
  return (n / Math.pow(1000, tier)).toFixed(2) + SUFFIX[tier];
}
function fmtTime(s) {
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}h ${m}m` : m ? `${m}m ${x}s` : `${x}s`;
}

const API = {
  SAVE_VERSION, GENS, GEN_BY_ID, CYCLES, FINAL_CYCLE, MEMORIES, MEM_BY_ID, RITUALS, RELICS, ENDINGS, ACH, MILESTONES, UNLOCK, FRAGMENT_AT,
  EDICTS, EDICT_BY_ID, edictMult, chooseEdict, VOWS, VOW_BY_ID, VOW_MIN, VOW_ALL_MIN, vowPurse,
  newState, serialize, deserialize, offline, World:W,
  memLevel, endingsSeen, achCount, goal, progress, unlocked,
  globalMult, genMult, sps, spsBase, clickPower,
  genCost, clickCost, genVisible, buyGen, buyGenMany, buyClick,
  relicVisible, buyRelic, memCost, memAvailable, buyMemory,
  GREY_W, GREY_H, GREY_N, GREY_MAX_PTS, GREY_UPGRADES, GREY_PERMS, GREY_REBIRTH_AT, greyVein, greyFindsFor, greyEmbers, greyRebirth, greyPerm, GREY_FINDS, GREY_TROPHIES, GREY_SHAPE_NAMES, greyShape, greyInside, greyBuried, greyDepth, greyState, greyProgress, greyBrush, sweep, greyBuy, tickGrey, DAILY, DAILY_BY_ID, DAILY_MIN, DAILY_ALL_MIN, tickDaily, reap, comboAt, comboMult, COMBO_MAX, tickHollow, strikeHollow, useRitual, ritualReady, ritualLeft, ritualCd, catchSpirit, autoBuy,
  canAscend, essenceGain, ascend, chooseEnding, newGamePlus,
  tick, checkStory, checkAchievements, fmt, fmtTime,
};
if (typeof module !== "undefined" && module.exports) module.exports = API;
else root.Core = API;
})(typeof window !== "undefined" ? window : globalThis);
