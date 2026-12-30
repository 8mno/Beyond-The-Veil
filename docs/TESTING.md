# Tests

```
npm install
npx playwright install chromium    # once; or set CHROME_PATH to an installed Chrome
npm test                           # every test_*.js, including the real-browser ones
npm test -- test_saves.js          # one file
npm run check                      # type check
```

The browser tests load the built `index.html`, so run `python3 build.py` after changing `src/`. A new `test_*.js` in the project root is picked up automatically. A file fails if it exits with an error or reports no checks.
