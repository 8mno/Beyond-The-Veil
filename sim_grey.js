// Pacing for Empty the Grey. Usage: node sim_grey.js [strokesPerSecond] [minutes]
// A "stroke" is one brush stamp on a random cell that still has fog. The bot buys the cheapest thing on offer,
// and lets the Grey return once the embers on offer would at least match what it has had so far.
const C = require("./src/core.js");
const rate = parseFloat(process.argv[2] || "3"), minutes = parseFloat(process.argv[3] || "300");
const S = C.newState(); C.greyState(S);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let acc = 0, born = 0, total = 0, bought = 0, last = 0, gap = 0;
const offers = (table, have, g) => Object.entries(table).filter(([id, u]) => g[id] < u.costs.length && g.best >= (u.need || 1) && u.costs[g[id]] <= have).sort((a, b) => a[1].costs[g[a[0]]] - b[1].costs[g[b[0]]]);
for (let t = 1; t <= minutes * 60; t++) {
  for (acc += rate; acc >= 1; acc--) {
    const g = S.grey, fog = []; for (let i = 0; i < C.GREY_N; i++) if (g.cells[i] > "0") fog.push(i);
    C.sweep(S, [fog[Math.floor(rnd() * fog.length)]], t * 1000);
  }
  C.tickGrey(S, 1, t * 1000); S.queue.length = 0;
  for (let o = offers(C.GREY_UPGRADES, S.grey.ash, S.grey)[0]; o; o = offers(C.GREY_UPGRADES, S.grey.ash, S.grey)[0]) { C.greyBuy(S, o[0]); bought++; gap = Math.max(gap, t - last); last = t; }
  const gain = C.greyEmbers(S.grey);
  if (gain >= Math.max(8, total * 0.6)) {
    const g = S.grey, field = g.field; C.greyRebirth(S); total += gain;
    console.log(`${(t / 60).toFixed(0).padStart(4)} min  rebirth ${S.grey.rebirths}: field ${field}, +${gain} embers, life ${((t - born) / 60).toFixed(0)} min, ${bought} buys, longest wait ${(gap / 60).toFixed(1)} min`);
    born = t; bought = 0; gap = 0; last = t;
    for (let o = offers(C.GREY_PERMS, S.grey.embers, S.grey)[0]; o; o = offers(C.GREY_PERMS, S.grey.embers, S.grey)[0]) C.greyPerm(S, o[0]);
  }
}
const g = S.grey, maxed = Object.entries(C.GREY_PERMS).filter(([id, u]) => g[id] >= u.costs.length).length;
console.log("best field", g.best, "| this life: field", g.field, "ash", g.ash, "| embers spent+held", total, "| permanent maxed", maxed, "of", Object.keys(C.GREY_PERMS).length);
