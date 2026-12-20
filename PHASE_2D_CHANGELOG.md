# Phase 2D: Boons and spirit picker

## Added
- Three permanent Sanctuary boons that survive rebirth and New Game+:
  - Whispered Names (Shards, 5 levels): +4% souls/sec per level.
  - Vigil Lanterns (Fragments, 4 levels): +1h offline harvest per level.
  - The Warden's Seal (Marks, 3 levels): +10% rebirth Essence per level.
- Boon levels are saved in `world.boons`, clamped and validated on load; save version stays 3.
- Expedition spirit picker: choose which idle explorer to send.
- 3 new tests (22 total), including exact economy checks for each boon.

## Notes
- A player with no boons plays exactly as before, so the bot simulation numbers are unchanged apart from its randomness.
- Max boons: +20% souls/sec, +4h offline, +30% rebirth Essence. Costs are first-pass and need playtesting.
- Not opened in a real browser.
