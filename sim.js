// Headless bot playthrough to estimate pacing. Usage: node sim.js [clicksPerSec] [attention]
// attention = fraction of the time the bot "checks in" (buys stuff). Idle players check in rarely.
const C = require("./src/core.js");

const cps = parseFloat(process.argv[2] || "2");
const checkEvery = parseInt(process.argv[3] || "1", 10); // buy decisions every N seconds
const PRIORITY = ["hunger", "debt", "veil", "grip", "thrift", "siphon", "dowry", "lure", "cadence", "servant", "servant2", "dream", "vigil"];

if (process.env.GOALS) process.env.GOALS.split(",").forEach((g, i) => { C.CYCLES[i + 1].goal = parseFloat(g); });
if (process.env.TARGETS) for (let i = 1; i <= 5; i++) C.CYCLES[i].goal = Infinity;
const S = C.newState();
let now = 0, t = 0;
const log = [];
const calib = [];
let cycleStart = 0;
const RAIDS = parseFloat(process.env.RAIDS || "1"), SESSION = parseFloat(process.env.SESSION || "1.5") * 3600;
let fighting = null, engage = false, dayOffset = 0;

function buyStuff() {
  // relics first (cheapest), then best-payback reapers
  for (let guard = 0; guard < 60; guard++) {
    let did = false;
    const rel = C.RELICS.filter(r => C.relicVisible(S, r) && S.souls >= r.cost).sort((a, b) => a.cost - b.cost)[0];
    if (rel) { C.buyRelic(S, rel.id); did = true; continue; }
    let best = null, bestScore = 0;
    for (const g of C.GENS) {
      if (g.minCycle > S.cycle) continue;
      const c = C.genCost(S, g);
      if (c > S.souls) continue;
      const score = g.sps * C.genMult(S, g) / c;
      if (score > bestScore) { bestScore = score; best = g; }
    }
    if (best) { C.buyGen(S, best.id); did = true; }
    if (!did) break;
  }
}

function spendEssence() {
  for (let guard = 0; guard < 200; guard++) {
    let bought = false;
    for (const id of PRIORITY) {
      if (C.buyMemory(S, id)) { bought = true; break; }
    }
    if (!bought) break;
  }
}

while (t < 200 * 3600) {
  const dt = 1;
  t += dt;
  if (t % SESSION === 0) dayOffset += 86400000 - SESSION * 1000;   // next day: only the calendar moves on
  now = t * 1000 + dayOffset;
  C.tick(S, dt, now);
  S.queue.length = 0;
  if (S.hollow !== fighting) { fighting = S.hollow; engage = !!fighting && Math.random() < RAIDS; }
  for (let i = 0; i < cps * dt; i++) { if (engage && S.hollow) C.strikeHollow(S, now); else C.reap(S, now); }
  if (S.spirit && Math.random() < 0.5) C.catchSpirit(S, now);
  if (C.unlocked(S, "rituals")) for (const r of C.RITUALS) C.useRitual(S, r.id, now);
  if (C.unlocked(S, "automation")) S.autoOn = true;
  if (t % checkEvery === 0) buyStuff();

  if (process.env.TARGETS) {
    const tg = process.env.TARGETS.split(",").map(Number)[S.cycle - 1] * 60;
    if (t - cycleStart >= tg) { C.CYCLES[S.cycle].goal = S.run; calib.push(S.run); }
  }
  if (C.canAscend(S)) {
    const gain = C.essenceGain(S);
    log.push({ cycle: S.cycle, minutes: ((t - cycleStart) / 60).toFixed(1), essence: gain, souls: C.fmt(S.run) });
    cycleStart = t;
    C.ascend(S);
    // EDICT=none | random | <id>: which Edict the bot binds after each rebirth (default: none)
    if (S.edictOffer && process.env.EDICT && process.env.EDICT !== "none") { const want = process.env.EDICT === "random" ? S.edictOffer[Math.floor(Math.random() * 3)] : process.env.EDICT; C.chooseEdict(S, want) || C.chooseEdict(S, S.edictOffer[0]); }
    spendEssence();
  }
  if (S.cycle === C.FINAL_CYCLE && S.run >= C.goal(S)) {
    log.push({ cycle: 5, minutes: ((t - cycleStart) / 60).toFixed(1), essence: 0, souls: C.fmt(S.run), final: true });
    break;
  }
}

console.table(log);
console.log("Total:", (t / 3600).toFixed(2), "hours | clicks/sec:", cps, "| check every", checkEvery, "s");
if (calib.length) console.log("CALIBRATED GOALS:", calib.map(x => x.toExponential(1)).join(","));
console.log("Raiders repelled:", S.stats.repelled, "| days with all rites done:", S.stats.rites, "| days:", Math.floor(dayOffset / 86400000) + 1);
console.log("Memories:", JSON.stringify(S.memories));
