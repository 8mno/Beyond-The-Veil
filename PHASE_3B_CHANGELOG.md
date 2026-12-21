# Phase 3B: authoritative server (part 1 of 2: server)

New `server/server.js` plus `server/README.md`. No change to the engine, the save format or the standalone game.

- Server owns each player's state and runs the existing `Core` engine; clients send actions only.
- Token auth (sha256 at rest, constant-time compare), per-account action and reap rate limits, registration limits, 2 KB body cap, persistence per player, atomic writes.
- 17 tests in `test_server.js` (CI): auth, unaffordable buys, reap caps, no way to set numbers, server clock, offline cap, restart persistence, account isolation, flood limits.
- Not included yet: the client connecting to it (Phase 3B part 2). Not deployed: this needs a host you control.
