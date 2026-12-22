# Phase 4A: Edicts (a choice at every rebirth)

Each rebirth offers three of six **Edicts**; the Warden binds one for that life. Every Edict gives something up, so cycles stop feeling the same. A banner in the Harvest panel shows the active Edict, or "Bind an Edict" if you postponed the choice.

| Edict | Effect |
|---|---|
| Bloodtide Pact | Reaping power x5, passive x0.95 |
| Quiet Vigil | Passive x1.12, reaping power x0.5 |
| Hungry Dead | Spirits appear 33% more often, passive x0.9 |
| Frugal Grave | Harvesters cost 15% less, passive x0.93 |
| The Long Night | Rituals recover 35% faster, passive x0.88 |
| Grave Dividend | 30% more Essence at rebirth, passive x0.84 |

- Engine: `EDICTS`, `edictMult`, `chooseEdict`, offer on `ascend`; `edict` and `edictOffer` are saved and sanitised. Old saves load unchanged. New Game+ clears both. Save version is unchanged.
- Server: new `edict` action (only an offered Edict can be bound).
- Balance: bot simulation, 10 runs each (2 taps/s, checks every second): no Edict 7.5 h, with an Edict bound every cycle about 7.0 to 8.2 h. A casual bot with random Edicts finished in 7.0 h. The simulation is noisy (about +/-5% between batches) and the bot cannot judge playstyle, so treat these as sanity checks, not final balance. Binding any Edict is a slight net gain over none, by design.
- `test_edicts.js` (17 checks, CI): engine effects, validity, persistence, sanitising, server rule, and the browser flow.

Next in the gameplay plan: Hollow attacks (active defence), daily challenges and trophy rewards, relic sets, more spirit quests.
