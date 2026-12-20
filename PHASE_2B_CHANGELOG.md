# Phase 2B: Spirit questlines

## Added
- Quests for Morrow (3) and Isolde (4) in `src/world.js`, each with intro and completion dialogue.
- Requirements use plain save fields: spirits caught, lifetime souls, cycle reached, rooms restored.
- Rewards: Essence (small), Memory Shards, Warden Marks (stored, not spendable yet).
- Sanctuary shows each spirit's current quest and progress; "Speak with ..." completes it and opens the dialogue.
- Completed quests and spirit/room events appear in the Chronicle.
- 4 new tests (13 total).

## Notes
- Isolde's last quest does not decide an ending; the three ending ids are untouched.
- The bot simulation does not take quests, so Essence rewards are not reflected in sim pacing.
- Not opened in a real browser.
