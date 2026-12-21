# Phase 3C (1/2): accounts and leaderboard (server)

- Username + password accounts (unique case-insensitively, reserved names blocked, scrypt-hashed passwords), login/logout with up to 5 sessions per account, and guests can claim a name without losing progress.
- Login rate limiting by name and address; unknown user and wrong password are indistinguishable.
- Public leaderboard (top 50, cached 30 s) exposing only name and stats. Guests are not listed.
- Old single-token accounts still load (`tokenHash` migrates to `tokens`).
- 18 tests in `test_accounts.js` (CI).
- Limits: no email, so no password reset; no profanity filter on names beyond the reserved list; the leaderboard reads stored state, so it updates as players sync.
- Client screens and a Rankings tab are the next PR.
