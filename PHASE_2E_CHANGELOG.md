# Phase 2E: Chronicle expansion + full verification

## Added
- Chronicle regrouped into The Story, Spirits, Sanctuary and Regions, Expedition Discoveries, and Endings, with a discovery counter.
- `test_ui.js`: DOM smoke test that loads the real bundled `index.html` in jsdom (`npm i jsdom` first). 11 checks: boot, all 8 tabs, claim expedition, complete quest, send expedition, buy boon, restore room, Chronicle groups, export, zero runtime errors.

## Verified in this milestone
- Syntax check of every JS file; bundle builds with no unresolved markers.
- 22 save/gameplay tests pass.
- A save produced by the real Phase 1 engine loads in the new code (v2 -> v3) with souls, owned reapers, endings and essence intact.
- All three endings select correctly and New Game+ keeps them; ending ids and save key unchanged.
- Bot simulation completes all five cycles at 2 clicks/s (about 8h) and in a casual-idle profile (about 7h).

## Still not verified
- Real browsers (Chrome/Firefox/Safari) and real touch devices; jsdom does not render layout or canvas.
- Visual layout of the new Sanctuary and Chronicle sections on mobile widths.
- Long-term balance of quest, expedition and boon rewards with real players.
- GitHub push and Pages deployment (connector unavailable).
