// The server must survive damaged player files and failed writes. Usage: node test_server_resilience.js
const assert = require("assert"), os = require("os"), fs = require("fs"), path = require("path");
const { createServer } = require("./server/server.js");
const C = require("./src/core.js");

let now = 1e12, srv, base, dir, ips = 0;
const start = () => new Promise(res => { srv = createServer({ dataDir:dir, clock:() => now, trustProxy:true }); srv.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + srv.address().port; res(); }); });
const stop = () => new Promise(res => { srv.closeAllConnections(); srv.close(res); });
async function call(method, url, body, token) {
  const r = await fetch(base + url, { method, signal:AbortSignal.timeout(3000), headers:Object.assign({ "Content-Type":"application/json", "x-real-ip":"10.0.0." + (++ips) }, token ? { Authorization:"Bearer " + token } : {}), body:body ? JSON.stringify(body) : undefined });
  return { code:r.status, body:await r.json() };
}
const file = id => path.join(dir, id + ".json");
const soulsOf = r => C.deserialize(r.body.state).souls;
async function player() {
  const r = (await call("POST", "/api/register")).body;
  now += 5000; await call("POST", "/api/action", { a:"reap", n:20 }, r.token);
  return r;
}
const copies = id => fs.readdirSync(dir).filter(f => f.startsWith(id));
const realWrite = fs.writeFileSync;
const breakDisk = () => { fs.writeFileSync = function (p, ...rest) { if (String(p).startsWith(dir)) throw Object.assign(new Error("ENOSPC: no space left on device"), { code:"ENOSPC" }); return realWrite.call(fs, p, ...rest); }; };
const healDisk = () => { fs.writeFileSync = realWrite; };
const stillServing = async token => { assert.strictEqual((await call("GET", "/api/health")).code, 200); assert.strictEqual((await call("GET", "/api/state", null, token)).code, 200); };

const tests = {
  async "a damaged file with no backup gets a clear error and is left untouched"() {
    const bad = await player(), good = await player();
    await stop(); fs.rmSync(file(bad.id).replace(".json", ".bak"), { force:true }); realWrite(file(bad.id), '{"id":"' + bad.id + '","state":'); await start();
    const before = fs.readFileSync(file(bad.id), "utf8");
    const r = await call("GET", "/api/state", null, bad.token);
    assert.strictEqual(r.code, 503); assert.strictEqual(r.body.error, "account_damaged");
    assert.strictEqual(fs.readFileSync(file(bad.id), "utf8"), before);
    await stillServing(good.token);
  },
  async "readable files with the wrong contents are not turned into a new game"() {
    const bad = await player(), good = await player();
    const d = JSON.parse(fs.readFileSync(file(bad.id), "utf8"));
    for (const content of ["{}", "[]", "null", "7", JSON.stringify(Object.assign({}, d, { state:"{}" })), JSON.stringify(Object.assign({}, d, { state:"junk" })), JSON.stringify(Object.assign({}, d, { tokens:"x" }))]) {
      await stop(); fs.rmSync(file(bad.id).replace(".json", ".bak"), { force:true }); realWrite(file(bad.id), content); await start();
      const r = await call("GET", "/api/state", null, bad.token);
      assert.strictEqual(r.code, 503, content.slice(0, 40)); assert.strictEqual(fs.readFileSync(file(bad.id), "utf8"), content);
    }
    await stillServing(good.token);
  },
  async "a damaged file is restored from its backup and the bad copy is kept"() {
    const p = await player();
    const souls = soulsOf(await call("GET", "/api/state", null, p.token));
    now += 11 * 60e3; const later = soulsOf(await call("GET", "/api/state", null, p.token));
    await stop(); realWrite(file(p.id), "not json"); await start();
    const r = await call("GET", "/api/state", null, p.token);
    assert.strictEqual(r.code, 200); assert.ok(souls > 0 && soulsOf(r) >= later);
    assert.ok(copies(p.id).some(f => f.includes(".corrupt-")));
    assert.doesNotThrow(() => JSON.parse(fs.readFileSync(file(p.id), "utf8")));
  },
  async "restoring a backup does not bring back a signed-out session"() {
    const s = (await call("POST", "/api/signup", { username:"Restored", password:"correct horse battery" })).body;
    const two = (await call("POST", "/api/login", { username:"Restored", password:"correct horse battery" })).body;
    await call("POST", "/api/logout", {}, s.token);
    await stop(); realWrite(file(s.id), "not json"); await start();
    assert.strictEqual((await call("GET", "/api/state", null, s.token)).code, 401);
    assert.strictEqual((await call("GET", "/api/state", null, two.token)).code, 200);
  },
  async "a damaged account keeps its name, and others can still log in"() {
    const a = (await call("POST", "/api/signup", { username:"Broken_One", password:"correct horse battery" })).body;
    await call("POST", "/api/signup", { username:"Fine_One", password:"correct horse battery" });
    await stop(); realWrite(file(a.id), "not json"); await start();
    assert.strictEqual((await call("POST", "/api/signup", { username:"Broken_One", password:"another long password" })).code, 409);
    assert.strictEqual((await call("POST", "/api/login", { username:"Fine_One", password:"correct horse battery" })).code, 200);
    assert.strictEqual((await call("GET", "/api/leaderboard")).code, 200);
  },
  async "a failed write answers with an error and does not apply the action"() {
    const p = await player(), other = await player();
    const before = soulsOf(await call("GET", "/api/state", null, p.token));
    now += 5000; breakDisk();
    const r = await call("POST", "/api/action", { a:"reap", n:20 }, p.token);
    healDisk();
    assert.strictEqual(r.code, 503); assert.strictEqual(r.body.error, "storage_failed");
    assert.strictEqual(soulsOf(await call("GET", "/api/state", null, p.token)), before);
    await stillServing(other.token);
  },
  async "failed writes during sign-up, login and counting do not crash or take the name"() {
    breakDisk();
    const s = await call("POST", "/api/signup", { username:"Unlucky", password:"correct horse battery" });
    const g = await call("POST", "/api/register");
    const e = await call("POST", "/api/event", { e:"load" });
    healDisk();
    for (const r of [s, g, e]) assert.strictEqual(r.code, 503);
    assert.strictEqual((await call("POST", "/api/signup", { username:"Unlucky", password:"correct horse battery" })).code, 200);
  },
  async "deleting an account erases its backup and set-aside copies"() {
    const p = await player();
    await stop(); realWrite(file(p.id), "not json"); await start();
    await call("GET", "/api/state", null, p.token);
    assert.strictEqual((await call("POST", "/api/delete-account", {}, p.token)).code, 200);
    assert.deepStrictEqual(copies(p.id), []);
  },
};

process.on("uncaughtException", e => { healDisk(); console.error("SERVER CRASHED:", e.message.split("\n")[0]); });
(async () => {
  let n = 0, failed = 0;
  for (const [name, fn] of Object.entries(tests)) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "btv-res-")); await start();
    try { await fn(); n++; console.log("ok -", name); }
    catch (e) { failed++; console.error("FAIL:", name, "-", e.message.split("\n")[0]); }
    healDisk(); await stop();
  }
  console.log(n + " resilience checks passed" + (failed ? ", " + failed + " failed" : ""));
  process.exit(failed ? 1 : 0);
})();
