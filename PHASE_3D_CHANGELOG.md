# Phase 3D: Fixed server address

- The connect sheet no longer has a server address field, and a saved address in browser storage is ignored. The game always talks to the official server (`DEFAULT_SERVER` in `src/ui.js`).
- Only a page served from `localhost` or `127.0.0.1` can point elsewhere (`window.__VEIL_SERVER`), which the tests and local development use.
- Honest limit: anyone can edit a copy of the page they run themselves, so this keeps normal players on the real server and nothing more. The real protection is unchanged: the server decides every number, and the server allows only the game's own origin through CORS.
- `test_server_lock.js` (2 checks, CI): with a stored address and a page-level override set on a real site, every request still goes to the official server.
