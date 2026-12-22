# Phase 4C: Momentum and Hollow raids

- **Momentum:** reaping again within 2 seconds builds a bonus on each reap, up to x2 at 100 in a row. A pause only resets the bonus.
- **Hollow raids:** after 2,000 lifetime souls, a raider appears every 100 to 240 seconds and stays 25. It slows passive income by 25% while present. Strike it (10 + 2 per cycle hits) to earn at least 3 minutes of production. Ignoring it costs nothing beyond that slow.
- Two trophies (full momentum, 10 raiders) and a "strike down 2 raiders" vow.
- Server: new `strike` action; the server engine decides spawns and payouts.
- Balance: bot simulation, three runs: 6.7, 7.3, 7.7 h, within the usual range. The bot never strikes raiders and does not tap continuously, so real balance with momentum and raid rewards is not measured.
- `test_momentum.js` (20 checks, CI).
