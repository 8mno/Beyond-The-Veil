# Beyond the Veil server (Phase 3B)

An authoritative server for the game. It runs the same `src/core.js` engine, keeps each player's state on the server and accepts only **actions** (buy, reap, send, ...). Clients never send souls, saves or timestamps, so editing localStorage or using the console cannot change a server-side account.

```
PORT=8787 DATA_DIR=./data ALLOWED_ORIGIN=https://8mno.github.io node server/server.js
```

No dependencies (Node 18+). Needs a host that can run a Node process and keep a persistent disk (for example Railway, Fly.io or a small VPS). GitHub Pages cannot run it. The game client keeps working offline without it.

| Endpoint | |
|---|---|
| `POST /api/register` | creates an account, returns `token` (`id.secret`). Keep it private. 10 per hour per address. |
| `GET /api/state` | brings the account up to server time, returns the state |
| `POST /api/action` | `{a, ...}`: `reap{n}`, `catch`, `gen{id,q}`, `click`, `relic{id}`, `mem{id}`, `ritual{id}`, `room{id}`, `boon{id}`, `send{id,spirit}`, `claim{spirit}`, `quest{spirit}`, `auto`, `skip`, `ascend`, `ending{id}`, `ngplus` |

Rules enforced: time comes from the server clock; offline gains use the engine's cap; reaping is capped at 25/s sustained; 20 actions/s per account; request bodies capped at 2 KB.

Limits: accounts are anonymous tokens (lose the token, lose the account); storage is one JSON file per player; there is no leaderboard or recovery flow yet. Behind a reverse proxy, forward the client address if you rely on the register limit.

## Deploying on Railway
`package.json` provides `npm start`. Create a service from this repo, attach a volume at `/data`, and set `DATA_DIR=/data` and `ALLOWED_ORIGIN=https://8mno.github.io`. Railway supplies `PORT`.
