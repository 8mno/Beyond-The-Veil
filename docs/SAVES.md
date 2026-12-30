# Saves and versions

The offline save and each server account hold the engine state, labelled `v`. The current version is `SAVE_VERSION = 3` in `src/core.js`.

## Rules in force
- A save with a higher `v` than the build knows is never written, rewritten, imported or claimed. The browser stops and asks for a reload; the server answers `503 account_newer`.
- Unknown fields at the top level, in `world` and in `grey` survive a load and save.
- v2 and v3 saves load, and loading them again changes nothing further.

**Limit:** only builds that contain this rule obey it. Builds released before it will still relabel and overwrite a newer save if a browser has one cached.

## Adding version 4 (Void Dust, realms)
1. Ship the protection above first, and give it time to reach players before anything writes `v: 4`.
2. Add `MIGRATIONS[3]` in `src/world.js`. It must give defaults only to missing fields, so that running it twice changes nothing. `test_saves.js` has a stand-in test to replace with the real one.
3. Raise `SAVE_VERSION` to 4.
4. Check `newGamePlus` in `src/core.js`: it builds a new state from chosen fields, so new permanent fields must be listed there.
5. Validate new fields in `deserialize`, as the existing ones are.
6. Deploy the server before the browser build, and do not roll the server back past a version change.
