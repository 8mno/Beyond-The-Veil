# Phase 4B: Vows (optional goals for every life)

From the second cycle on, each life begins with up to three **Vows**: small goals of different kinds (reap by hand, raise harvesters, claim relics, catch spirits, perform rituals). They are shown at the top of the Harvesters tab with progress.

- A kept vow pays 5 minutes of souls (with a floor so the first minutes of a cycle still matter). Keeping all three pays 15 minutes more.
- Vows pay souls, not Essence. A first version paid Essence and sped the bot up by about 25%, because early Essence compounds, so I changed it.
- New vows are drawn at every rebirth. Only kinds that exist at that point can appear (no ritual vow before rituals unlock). Each life has at most one vow per kind.
- Engine: `VOWS`, `rollVows`, `vowTick`, hooked into reap, buy, relic, ritual and spirit catch. State is `vows: { list:[{id,p,done}], bonus }`. Saves sanitise unknown ids and clamp progress. Older saves load and get vows rolled; save version is unchanged. Works unchanged on the server (the server runs the same engine).
- Balance: bot simulation (2 taps/s, check every 6 s), three runs: 6.3, 7.2, 7.4 h, against 7.3 and 7.6 h on main. That is about 6% faster. The simulation is noisy and cannot judge how fun the goals are.
- `test_vows.js` (59 checks, added to CI).
