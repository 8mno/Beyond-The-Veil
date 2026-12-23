# Phase 6D: account recovery codes

- Creating or claiming an account now shows a recovery code once. Only its hash is kept on the server.
- "Forgot password?" on the sign-in sheet: username, code and a new password. Other devices are signed out and a new code is shown.
- Settings has "New recovery code" (asks for the password). Accounts made earlier need this to get their first code.
- Guessing is rate limited like log in. No email is used or stored.

Tested: `test_recovery.js`, `test_accounts_ui.js`. Not tested on the live server or a real phone.
