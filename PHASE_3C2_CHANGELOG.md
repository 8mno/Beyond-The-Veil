# Phase 3C (2/2): account screens and Rankings tab (client)

- Settings, Play online: one sheet with server address, username and password and three paths: **Log in**, **Create account**, **Play as guest (not ranked)**. Errors are explained in plain words.
- A signed-in guest can **Create an account** later from Settings and keep their progress. **Log out** clears the session and returns to the offline save.
- New **Rankings** tab (online only): top 50 with your row marked "(you)" in text, your rank if you are outside the top 50, and a note for guests. Refreshes every 30 s while open. Names are HTML-escaped.
- The password is never stored in the browser; only the session token and username are kept (UI prefs key).
- 10 browser checks in `test_accounts_ui.js` (CI), run against the real server.
- Limits: no email so no password reset; the Rankings tab is hidden offline by design.
