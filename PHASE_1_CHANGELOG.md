# BEYOND THE VEIL — Phase 1 implementation

## Implemented
- Rebranded the game shell to **BEYOND THE VEIL — THE LAST WARDEN**.
- Replaced the old terminal-like styling with a responsive gothic interface.
- Added responsive desktop/two-column and mobile/single-column layouts.
- Redesigned the harvest panel, resource display, progress indicator, archive tabs, notifications, and story modal.
- Replaced the low-resolution pixel scene with a higher-density canvas and vector-style atmospheric scene: moonlight, cathedral silhouettes, spectral fog, gravestones, Vael, drifting souls, and the final-cycle rift.
- Applied a consistent violet/silver/antique-gold palette across progression cycles.
- Updated archive labels while retaining existing tab IDs and functionality.

## Compatibility preserved
- Existing core game logic and story content remain in place.
- Existing save key `soulHarvest_v2` is unchanged.
- Save schema remains version `2`; no migration or reset is required for this UI-only milestone.
- Existing game IDs, ending IDs, event hooks, and UI element IDs are retained.

## Validation performed
- `python3 build.py` — passed.
- `node --check src/ui.js` — passed.
- `node --check src/core.js` — passed.
- `node --check src/story.js` — passed.
- `node sim.js 2 1` — completed all five cycles; observed run time varies because the simulation includes randomness.
- Node save serialization/deserialization round-trip — passed; save version remains 2.
- Bundled HTML integrity check — passed; all 23 required UI hooks are present and all build markers are resolved.

## Run locally
Open `index.html` in a modern browser. The game remains self-contained and offline-capable.
