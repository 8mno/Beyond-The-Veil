# Phase 7C: anonymous play counts

- Milestones (opened, began, first harvester, 5 and 15 minutes, first rebirth, Grey, came back another day, and more) counted once per device as daily totals. See `GET /api/stats` on the server.
- Off with Do Not Track, Global Privacy Control or the new Settings switch. Privacy note updated.
- Fix: behind Railway's proxy every visitor looked like one address, so the sign-up and login limits were shared by everyone. The server now uses the address Railway's edge reports.
