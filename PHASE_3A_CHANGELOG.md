# Phase 3A: standalone anti-tamper hardening

This is **tamper resistance, not security.** A browser game runs on the player's machine, so a determined person can always read the code and defeat any client-side check. This phase stops casual cheating only. Real protection is the server work in Phase 3B.

- **Signed saves.** Every save is written with a signature (`soulHarvest_v2.sig`). Editing the save in localStorage fails the check.
- **Backup slot.** The previous good save is kept (`.bak`). A failed check restores it, or starts a new game and tells the player. The rejected save is kept as `.rejected`, never silently deleted.
- **Plausibility checks.** Saves with numbers play cannot reach (souls far above lifetime, essence above all essence ever earned, NaN, negatives) are rejected on load, import and save. Verified against a bot playthrough through cycle 4 with zero false positives.
- **No game globals.** `build.py` bundles Story, World, Core and UI into one closure, so `Core`, `World` and `Story` are no longer reachable from the browser console.
- Save format and key are unchanged. Existing unsigned saves still load and are signed on their next save, which also means deleting the `.sig` key bypasses the check (a known limit of client-side checks).
- Not done: minification or obfuscation (little value, extra build dependency).
