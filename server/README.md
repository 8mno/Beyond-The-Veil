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

### Accounts and leaderboard
| Endpoint | |
|---|---|
| `POST /api/signup` | `{username, password}` creates an account (3-16 letters, digits, `_`; password 8-72 chars) |
| `POST /api/account` | claims a username for the current guest account (progress is kept) |
| `POST /api/login` | `{username, password}` returns a new session token; 5 wrong tries per name or 20 per address locks for 15 minutes |
| `POST /api/recover` | `{username, code, password}` sets a new password with the recovery code, signs out other devices and returns a new code; rate limited like login |
| `POST /api/recovery-code` | signed in, `{password}`: replaces the recovery code |
| `POST /api/event` | `{e}`: adds one to today's total for a fixed list of milestones |
| `GET /api/stats` | public daily totals |
| `POST /api/delete-account` | signed in, `{password}` (guests need none): erases the account |
| `POST /api/admin/remove` | `{key, username}`: removes an account; disabled unless `ADMIN_KEY` (24+ characters) is set |
| `POST /api/logout` | revokes only the calling session (up to 5 sessions per account) |
| `GET /api/me` | the signed-in username |
| `GET /api/leaderboard` | public top 50 by New Game+, endings, cycle, lifetime souls. Only accounts with a username appear. Cached 30 s. |

Passwords are hashed with scrypt and a random salt. There is **no email**. Instead, sign-up returns a one-time recovery code (only its hash is stored); it works once and is replaced after use. A player who loses both password and code has lost the account. Accounts created before this have no code until they make one in Settings. Rankings are trustworthy because the server owns every number.

Rules enforced: time comes from the server clock; offline gains use the engine's cap; reaping is capped at 25/s sustained; 20 actions/s per account; request bodies capped at 2 KB.

Limits: accounts are anonymous tokens (lose the token, lose the account); storage is one JSON file per player; there is no leaderboard or recovery flow yet. Behind a reverse proxy, forward the client address if you rely on the register limit.

## Data safety and recovery
Each account is `<id>.json` in `DATA_DIR`, with a `<id>.bak` copy refreshed at most 10 minutes behind, and at once when a password, session or recovery code changes.

| What happened | What the server does |
|---|---|
| `<id>.json` is damaged, backup is good | restores the backup, keeps the damaged file as `<id>.corrupt-<time>`, logs it |
| both are damaged | answers that account with `503 account_damaged` and changes neither file; everyone else is unaffected |
| the file was written by a newer game version | answers `503 account_newer` and does not touch it: deploy the newer server |
| a write fails (disk full, permissions) | answers `503 storage_failed`; the action is not applied |

To repair an `account_damaged` account: copy the folder somewhere safe first, fix or replace `<id>.json` with a good copy (from your own backup), then restart the server. Do not delete the damaged file while the username should stay reserved.

The `.bak` files live on the same disk, so they do not protect against losing the disk. Copy `DATA_DIR` elsewhere regularly. Deleting an account also deletes its backup and set-aside copies, but not copies you made yourself.

## Deploying on Railway
`package.json` provides `npm start`. Create a service from this repo, attach a volume at `/data`, and set `DATA_DIR=/data` and `ALLOWED_ORIGIN=https://8mno.github.io`. Railway supplies `PORT`.
