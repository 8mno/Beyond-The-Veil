# Phase 2A: Save migration + Sanctuary/Spirit foundation

## Added
- `src/world.js`: world layer (save migration, Sanctuary rooms, named-spirit roster, Chronicle log, region/resource placeholders).
- Save version 2 -> 3 via `World.migrate` (idempotent, non-destructive, repairs bad data, leaves newer-version saves untouched). Save key `soulHarvest_v2` unchanged.
- New saved field `world`; Morrow and Isolde are "met" on reaching Cycles II and III.
- Sanctuary tab: restore rooms with Essence; see met spirits (no dialogue/quests yet).
- `test_saves.js`: 9 tests (v2 load, idempotence, corrupt data, newer saves, export/import round trip, NG+, endings).

## Behaviour notes
- Sanctuary rooms and spirits persist through rebirth and New Game+ (design choice, easy to change).
- The new Phase 2 resources (marks, shards, fragments) exist in the save but do nothing yet.

## Not done / not verified
- Not opened in a real browser; UI verified only by syntax check and build.
- Expeditions, quests, dialogue, regions, expanded Chronicle display: later milestones.
