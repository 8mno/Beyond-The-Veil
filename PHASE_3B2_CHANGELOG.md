# Phase 3B (2/2): client online mode

Settings now has **Play online (server)**. Offline play is unchanged and remains the default.

- Online, every action (buy, reap, send, claim, quest, ritual, rebirth, ending, New Game+, spirit catch) goes to the server, and the server's state replaces the screen's state. Taps are batched once a second. The state is re-synced every 2.5 s.
- The server decides story events and wandering spirits. The local engine only ticks so numbers move smoothly.
- It starts a fresh server account. The offline save is never read or overwritten while online; "Go offline" brings it back.
- Export, import and delete-all are disabled online. A 401 from the server falls back to offline play.
- The server address must be https (http only for localhost). The token is stored in the UI prefs key.
- `test_online.js` (8 checks, in CI): an edited offline save has no effect online, taps credit on the server, a forced purchase on a disabled button is refused, no console handle to the state.

Not done: deploying a server (needs a host you control), account recovery, leaderboards.
