# Phase 2F: UI/UX blueprint implementation

Engine (`src/core.js`, `src/world.js`) and the save format are **unchanged**. Save key `soulHarvest_v2`, save version 3 and the three ending IDs are untouched.
UI preferences (buy quantity, Low motion, rooms visited) live in a separate key, `beyondTheVeil_ui_v1`.

## P0
- Harvest hierarchy: souls, rate, resource strip (Essence/Shards/Fragments/Marks), **Reap the Lost**, progress bar with percent and exact numbers, next-target line with ETA.
- Fixes the Phase 1 bug where updating the Reap label deleted its icon and subtitle.
- PERMANENT / THIS RUN / TEMPORARY labels on Memories, Boons, rooms, Relics, Harvesters and Rituals (text plus icon, never colour alone).
- `confirm()` replaced by confirmation sheets: rebirth (Gain / Lost / Kept), New Game+, delete-all (Cancel focused), and the ending choice.

## P1
- One card component for harvesters, relics, memories, rituals, boons and settings, with an exact "+X souls/sec" preview (milestone doublings included) and "Need X more".
- x1/x10/x100/Max remembered between sessions.
- Mobile: single-row scrollable tabs, 48px targets, bottom-aligned sheets, clamped descriptions. Minimum text size is 10px for decorative caps and 11px or more for content.

## P2
- Sanctuary navigates by room alcoves with attention badges. Sealed rooms read "This chamber remains sealed. Reach Cycle II to enter."
- Spirit cards with status and quest progress; expedition cards with departure time, time remaining, progress bar, risk label and rewards, plus a rules note and departure toast; region cards with sealed state and journeys discovered.
- "The Descent" cycle cards at the top of Chronicle. Future cycles show goal and unlocks only (no story spoilers).
- Ending choice: open door / broken boundary / crown emblems, one consequence sentence each, calm confirmation with no countdown.

## Accessibility and motion (partly P3)
- tablist/tab/tabpanel with arrow-key roving tabindex, modal focus trap, Escape, focus returns to the opener, skip link.
- The souls counter is no longer a live region. One polite status region announces only milestones (25/50/90%, rebirth available, expedition returned).
- Low motion setting (Settings): freezes the scene at ~2 fps, no particles or flash. Follows the system setting unless switched on.
- Space no longer reaps while a button is focused (it used to double-fire).

## Not done
- Sound, per-harvester icons and character portrait art (P3 art items). Spirits use the shared spirit glyph.
- Tab still labelled "Sanctuary" (the repo's existing term); the blueprint says "Sanctum".

## Verified
- `node test_saves.js`: 22 passed. `JSDOM_PATH=... node test_ui.js`: 25 checks. `node test_finale.js`: 8 checks.
- Real Chrome (headless) screenshots at 1280 and 390 px for Harvest, Expedition Board and the ending sheet.
- NOT verified: real touch devices, screen readers, other browsers, long-term balance, GitHub Pages deployment.
