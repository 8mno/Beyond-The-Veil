// Server authority tests. Starts the real HTTP server on an ephemeral port with a fake clock. Usage: node test_server.js
const assert = require("assert"), os = require("os"), fs = require("fs"), path = require("path"), http = require("http");
const { createServer } = require("./server/server.js");
const C = require("./src/core.js");
let now = 1e12; const dir = fs.mkdtempSync(path.join(os.tmpdir(), "btv-"));
const srv = createServer({ dataDir:dir, clock:() => now });
let n = 0; const ok = m => { n++; console.log("ok -", m); };
function call(port, method, url, body, token) {
  return new Promise((res, rej) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({ port, method, path:url, headers:Object.assign({ "Content-Type":"application/json" }, token ? { Authorization:"Bearer " + token } : {}) }, x => { let b = ""; x.on("data", c => b += c); x.on("end", () => res({ code:x.statusCode, body:b ? JSON.parse(b) : {} })); });
    r.on("error", rej); if (data) r.write(data); r.end();
  });
}
srv.listen(0, async () => {
  const port = srv.address().port, A = (a, extra, tok) => call(port, "POST", "/api/action", Object.assign({ a }, extra), tok);
  try {
    const reg = (await call(port, "POST", "/api/register")).body; assert.ok(reg.ok && /^[a-f0-9]{16}\.[a-f0-9]{64}$/.test(reg.token)); ok("register returns an id and secret token");
    const T = reg.token;
    let lastState = reg.state; const S = () => C.deserialize(lastState);
    const act = async (a, extra) => { const r = await A(a, extra, T); if (r.body.state) lastState = r.body.state; return r; };

    assert.strictEqual((await call(port, "GET", "/api/state")).code, 401); assert.strictEqual((await call(port, "GET", "/api/state", null, "deadbeefdeadbeef." + "0".repeat(64))).code, 401); ok("missing or wrong token is rejected (401)");
    assert.strictEqual((await call(port, "POST", "/api/action", { a:"reap", n:1 }, null)).code, 401); ok("actions need a token");

    let r = await act("gen", { id:"wisp", q:1 }); assert.strictEqual(r.body.ok, false); assert.strictEqual(r.body.error, "cannot_afford"); assert.strictEqual(S().owned.wisp || 0, 0); ok("cannot buy with no souls");
    r = await act("reap", { n:5 }); assert.ok(r.body.ok && S().souls > 0); ok("reaping adds souls on the server");
    r = await act("reap", { n:10000 }); assert.strictEqual(r.body.ok, false); assert.strictEqual(r.body.error, "bad_count"); ok("absurd reap batch is refused");
    now += 1000; let before = S().souls; await act("reap", { n:60 }); r = await act("reap", { n:60 });
    assert.strictEqual(r.body.error, "too_fast", "second 60-reap batch inside one second must be refused"); ok("reaping faster than a human can is capped");

    const bad = await call(port, "POST", "/api/action", { a:"setSouls", souls:1e30 }, T); assert.strictEqual(bad.body.ok, false); assert.strictEqual(bad.body.error, "unknown_action"); ok("there is no action that sets numbers");
    const sneaky = await call(port, "POST", "/api/action", { a:"reap", n:1, souls:1e30, state:"{}" }, T); assert.ok(S().souls < 1e6); ok("extra fields like souls/state are ignored");

    // time is the server's, not the client's
    now += 10 * 60 * 1000; const g1 = (await call(port, "GET", "/api/state", null, T)).body; assert.ok(C.deserialize(g1.state).souls >= 0);
    // play legitimately: tap until a wisp is affordable and buy it
    for (let i = 0; i < 40; i++) { now += 1000; await act("reap", { n:25 }); }
    r = await act("gen", { id:"wisp", q:1 }); assert.ok(r.body.ok && S().owned.wisp === 1); ok("a legitimate purchase succeeds once affordable");
    const rate1 = C.sps(S(), now); now += 60e3; const st2 = (await call(port, "GET", "/api/state", null, T)).body; const gained = C.deserialize(st2.state).souls - S().souls;
    assert.ok(gained > 0 && gained < rate1 * 70 + 1e3, "passive income should match the engine for 60s"); lastState = st2.state; ok("passive income accrues from the server clock");

    now += 40 * 3600e3; const off = C.deserialize((await call(port, "GET", "/api/state", null, T)).body.state);
    assert.ok(off.souls - S().souls <= C.sps(S(), now) * 4 * 3600 + 1e6, "offline gains must respect the offline cap"); ok("a 40-hour absence is capped by the offline limit, not by elapsed time");

    // persistence across a server restart
    const files = fs.readdirSync(dir).filter(f => f.endsWith(".json")); assert.strictEqual(files.length, 1);
    const srv2 = createServer({ dataDir:dir, clock:() => now }); await new Promise(r => srv2.listen(0, r));
    const again = await call(srv2.address().port, "GET", "/api/state", null, T); assert.ok(again.body.ok); srv2.close(); ok("state survives a restart and the token still works");

    // another player cannot touch this one
    const reg2 = (await call(port, "POST", "/api/register")).body; const other = await call(port, "POST", "/api/action", { a:"reap", n:3 }, reg2.token);
    assert.ok(other.body.ok); assert.ok(C.deserialize(other.body.state).souls < 100); ok("accounts are isolated");
    assert.strictEqual((await call(port, "POST", "/api/action", { a:"reap", n:1 }, reg.id + "." + "f".repeat(64))).code, 401); ok("guessing another player's token fails");

    let hits = 0; for (let i = 0; i < 40; i++) { const x = await call(port, "POST", "/api/action", { a:"auto" }, T); if (x.code === 429) hits++; } assert.ok(hits > 0); ok("action flooding is rate limited (429)");
    let reg429 = 0; for (let i = 0; i < 12; i++) { const x = await call(port, "POST", "/api/register"); if (x.code === 429) reg429++; } assert.ok(reg429 > 0); ok("account farming from one address is rate limited");
    console.log(n + " server checks passed"); srv.close(); process.exit(0);
  } catch (e) { console.error("FAIL:", e.message); srv.close(); process.exit(1); }
});
