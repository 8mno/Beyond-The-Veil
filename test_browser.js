// Real-browser regression tests (Playwright, Chromium). Usage: node test_browser.js
// Set CHROME_PATH to use an installed Chrome; otherwise run `npx playwright install chromium` once.
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const { createServer } = require("./server/server.js");
const C = require("./src/core.js"), I = require("./src/integrity.js");
const K = "soulHarvest_v2", PKEY = "beyondTheVeil_ui_v1";

const page_ = fs.readFileSync(path.join(__dirname, "index.html"));
const site = http.createServer((req, res) => { res.writeHead(200, { "Content-Type":"text/html; charset=utf-8" }); res.end(req.url === "/blank" ? "<!doctype html><title>blank</title>" : page_); });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "btv-browser-"));
let api, apiPort = 0, origin = "", browser;
const startApi = () => new Promise(r => { api = createServer({ dataDir }); api.listen(apiPort, "127.0.0.1", () => { apiPort = api.address().port; r(); }); });
const stopApi = () => new Promise(r => { api.closeAllConnections(); api.close(r); });
const save = mut => { const S = C.newState(); S.seen.c1 = true; S.skipStory = true; S.lifetime = S.run = S.souls = 5000; if (mut) mut(S); return C.serialize(S); };
const encode = text => Buffer.from(text, "utf8").toString("base64");

// One browser profile per test; `seed` is what localStorage holds before the game first loads.
async function profile(seed) {
  const context = await browser.newContext(), errors = [];
  await context.addInitScript(url => { window.__VEIL_SERVER = url; }, "http://127.0.0.1:" + apiPort);
  const tab = async () => {
    const p = await context.newPage(); p.setDefaultTimeout(8000); p.on("pageerror", e => errors.push(e.message));
    await p.goto(origin + "/"); await p.waitForSelector("#tPlay"); return p;
  };
  const first = await context.newPage(); await first.goto(origin + "/blank");
  await first.evaluate(entries => Object.entries(entries).forEach(([k, v]) => localStorage.setItem(k, v)), seed || {});
  await first.close();
  return { context, tab, errors };
}
const seeded = raw => ({ [K]:raw, [K + ".sig"]:I.sign(raw) });
const read = (p, key) => p.evaluate(k => localStorage.getItem(k), key || K);
const stored = async p => JSON.parse(await read(p));
const prefs = async p => JSON.parse(await read(p, PKEY) || "{}");
const title = p => p.evaluate(() => document.getElementById("modal").hidden ? "" : document.getElementById("mtitle").textContent);
const press = (p, label) => p.click(`#mbtns button:has-text("${label}")`);
const toasts = p => p.textContent("#toasts");
const play = p => p.click("#tPlay");
const settings = p => p.click('[data-tab="menu"]');
const act = (p, name) => p.click(`#tabBody [data-act="${name}"]`);
const until = async (p, fn, what) => { for (let i = 0; i < 80; i++) { if (await fn()) return; await p.waitForTimeout(100); } assert.fail("timed out waiting for " + what); };
async function importText(p, text) { p.once("dialog", d => d.accept(text)); await settings(p); await act(p, "import"); }
async function playAsGuest(p) {
  await settings(p); await act(p, "online"); await press(p, "Play as guest");
  await until(p, async () => (await prefs(p)).online === true, "guest login");
}

const tests = {
  async "a real exported save is imported after confirmation, and can be restored"() {
    const s = await profile(seeded(save())), p = await s.tab(); await play(p);
    await importText(p, encode(save(S => { S.lifetime = 9999999; S.cycle = 3; })));
    assert.strictEqual(await title(p), "Replace your save?"); assert.strictEqual((await stored(p)).lifetime, 5000);
    await press(p, "Replace it"); await until(p, async () => (await stored(p)).lifetime === 9999999, "import");
    await settings(p); await act(p, "restore"); await press(p, "Restore it");
    await until(p, async () => (await stored(p)).lifetime === 5000, "restore");
    return s;
  },
  async "invalid imports leave the save alone"() {
    const s = await profile(seeded(save())), p = await s.tab(); await play(p);
    for (const text of ["{}", "[]", "\"text\"", "7", "true", "null"].map(encode).concat("%%%not base64")) {
      await importText(p, text); await p.waitForTimeout(150);
      assert.strictEqual(await title(p), "", text); assert.strictEqual((await stored(p)).lifetime, 5000, text);
    }
    await p.reload(); await p.waitForSelector("#tPlay"); assert.strictEqual((await stored(p)).lifetime, 5000);
    return s;
  },
  async "an older tab cannot overwrite a newer one"() {
    const s = await profile(seeded(save())), a = await s.tab(); await play(a);
    const b = await s.tab(); await play(b);
    await until(a, async () => await title(a) === "Playing in another tab", "the older tab to stop");
    for (let i = 0; i < 20; i++) await b.click("#reap");
    await b.reload(); await b.waitForSelector("#tPlay"); const newer = (await stored(b)).lifetime; assert.ok(newer > 5000);
    await a.evaluate(() => window.dispatchEvent(new Event("beforeunload"))); assert.strictEqual((await stored(a)).lifetime, newer);
    await press(a, "Play here"); assert.strictEqual(await title(a), "");
    await until(b, async () => await title(b) === "Playing in another tab", "the second tab to stop");
    return s;
  },
  async "a guest login survives reloads and another tab changing settings"() {
    const s = await profile(seeded(save())), a = await s.tab(), b = await s.tab();
    await play(b); await playAsGuest(b); const token = (await prefs(b)).token;
    await until(a, async () => await title(a) === "Playing in another tab", "the older tab to stop"); await press(a, "Play here"); await play(a);
    await settings(a); await act(a, "sfx");
    assert.strictEqual((await prefs(a)).token, token);
    await a.reload(); await a.waitForSelector("#tPlay"); assert.strictEqual((await prefs(a)).token, token); assert.strictEqual((await prefs(a)).online, true);
    return s;
  },
  async "a dropped connection keeps the session and reconnects"() {
    const s = await profile(seeded(save())), p = await s.tab(); await play(p); await playAsGuest(p); const token = (await prefs(p)).token;
    await s.context.route(url => url.port === String(apiPort), r => r.abort());
    await p.reload(); await p.waitForSelector("#tPlay");
    await until(p, async () => /Cannot reach the server/.test(await toasts(p)), "the outage notice");
    await play(p); await settings(p); await act(p, "gooffline"); assert.strictEqual((await prefs(p)).token, token);
    await s.context.unrouteAll({ behavior:"ignoreErrors" });
    await settings(p); await act(p, "goonline");
    await until(p, async () => (await prefs(p)).online === true, "reconnect"); assert.strictEqual((await prefs(p)).token, token);
    return s;
  },
  async "a damaged server file is reported without ending the session or the server"() {
    const s = await profile(seeded(save())), p = await s.tab(); await play(p); await playAsGuest(p);
    const token = (await prefs(p)).token, id = token.split(".")[0];
    await stopApi(); fs.rmSync(path.join(dataDir, id + ".bak"), { force:true }); fs.writeFileSync(path.join(dataDir, id + ".json"), "not json"); await startApi();
    await until(p, async () => /cannot read this account/.test(await toasts(p)), "the damaged-account notice");
    assert.strictEqual((await prefs(p)).token, token);
    assert.strictEqual((await fetch(`http://127.0.0.1:${apiPort}/api/health`)).status, 200);
    return s;
  },
  async "a version 2 save loads with its progress"() {
    const old = JSON.parse(save(S => { S.cycle = 3; S.lifetime = 123456; })); old.v = 2; delete old.world;
    const s = await profile(seeded(JSON.stringify(old))), p = await s.tab(); await play(p);
    await until(p, async () => { await p.evaluate(() => window.dispatchEvent(new Event("beforeunload"))); return (await stored(p)).v === 3; }, "migration");
    const d = await stored(p); assert.strictEqual(d.cycle, 3); assert.strictEqual(d.lifetime, 123456);
    return s;
  },
  async "a save from a newer version is left untouched"() {
    const raw = JSON.stringify(Object.assign(JSON.parse(save()), { v:4, voidDust:12 }));
    const s = await profile(seeded(raw)), p = await s.tab();
    assert.strictEqual(await title(p), "This save is from a newer version");
    await p.evaluate(() => window.dispatchEvent(new Event("beforeunload"))); await p.reload(); await p.waitForSelector("#tPlay");
    assert.strictEqual(await read(p), raw);
    return s;
  },
};

(async () => {
  await new Promise(r => site.listen(0, "127.0.0.1", r)); origin = "http://127.0.0.1:" + site.address().port;
  await startApi();
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath:process.env.CHROME_PATH, args:["--no-sandbox"] } : {});
  let n = 0, failed = 0;
  for (const [name, fn] of Object.entries(tests)) {
    try { const s = await fn(); assert.deepStrictEqual(s.errors, [], "page errors"); await s.context.close(); n++; console.log("ok -", name); }
    catch (e) { failed++; console.error("FAIL:", name, "-", e.message.split("\n")[0]); for (const c of browser.contexts()) await c.close(); }
  }
  console.log(n + " browser checks passed" + (failed ? ", " + failed + " failed" : ""));
  await browser.close(); await stopApi(); site.close(); process.exit(failed ? 1 : 0);
})().catch(e => { console.error("FAIL:", e.message); process.exit(1); });
