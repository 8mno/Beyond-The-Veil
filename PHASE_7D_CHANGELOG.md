# Phase 7D: first TypeScript step

- TypeScript now checks the engine and server in CI (`tsconfig.json`). The code is still JavaScript and the built game is unchanged.
- `src/ui.js` is not checked yet (about 65 type complaints to work through).
- Next steps, if wanted: clear `ui.js`, turn on stricter rules, then rename files to `.ts` one at a time (that needs a compile step in `build.py`).
