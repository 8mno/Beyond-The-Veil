// Pacing for Empty the Grey. Usage: node sim_grey.js [strokesPerSecond] [minutes]
// A "stroke" is one brush stamp on a random cell that still has fog. The bot buys the cheapest upgrade it can.
const C = require("./src/core.js");
const rate = parseFloat(process.argv[2] || "4"), minutes = parseFloat(process.argv[3] || "90");
const S = C.newState(), g = C.greyState(S);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let acc = 0, field = 1, start = 0, owned = false;
const left = () => Object.entries(C.GREY_UPGRADES).filter(([id, u]) => g[id] < u.costs.length).map(([id, u]) => ({ id, cost:u.costs[g[id]] })).sort((a, b) => a.cost - b.cost);
for (let t = 1; t <= minutes * 60; t++) {
  for (acc += rate; acc >= 1; acc--) {
    const fog = []; for (let i = 0; i < C.GREY_N; i++) if (g.cells[i] > "0") fog.push(i);
    C.sweep(S, [fog[Math.floor(rnd() * fog.length)]], t * 1000);
  }
  C.tickGrey(S, 1, t * 1000); S.queue.length = 0;
  for (let next = left()[0]; next && g.ash >= next.cost; next = left()[0]) { C.greyBuy(S, next.id); console.log(`  ${(t / 60).toFixed(1)} min  buy ${next.id} ${g[next.id]} (${next.cost})`); }
  if (g.field !== field) { console.log(`${(t / 60).toFixed(1)} min  field ${field} done in ${((t - start) / 60).toFixed(1)} min, ash ${g.ash}`); field = g.field; start = t; }
  if (!owned && !left().length) { owned = true; console.log(`${(t / 60).toFixed(1)} min  EVERY UPGRADE OWNED`); }
}
console.log("field", g.field, "| cleared", g.cleared, "| ash unspent", g.ash);
