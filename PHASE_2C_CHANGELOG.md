# Phase 2C: Regions and expeditions

## Added
- Five regions with unlock rules: Cemetery (start), Cathedral (Cycle III), Ashen Kingdom (IV), Hollow Forest (V), Pale Citadel (after any ending).
- 7 timed expeditions (10 to 60 min) sent by explorer spirits, using wall-clock time, so they finish while the game is closed.
- Two explorer spirits: Wick (Cycle II) and Sister Ansel (Cycle III). They are added automatically to existing saves.
- Risk: a failed trip returns a quarter of the reward (rounded down); spirits are never lost.
- Rewards: Essence, Memory Shards, Relic Fragments, Warden Marks (stored; spending them comes later).
- First successful run of each expedition and each region opening are written to the Chronicle.
- Sanctuary shows active expeditions, a Claim button when one returns, and available trips once the Expedition Board is restored.
- Save version stays 3; new `world` fields (expeditions, explored) have safe defaults and are validated on load.
- 6 new tests (19 total).

## Notes
- The sim does not run expeditions, so expedition Essence is not in its pacing numbers.
- Only one idle explorer is auto-picked per send (the first). A spirit picker is a candidate improvement.
- Not opened in a real browser.
