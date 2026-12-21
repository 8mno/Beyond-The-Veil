// Accounts and leaderboard. Usage: node test_accounts.js
const assert = require("assert"), os = require("os"), fs = require("fs"), path = require("path"), http = require("http");
const { createServer } = require("./server/server.js"); const C = require("./src/core.js");
let now = 2e12; const dir = fs.mkdtempSync(path.join(os.tmpdir(), "btv-acc-"));
const mk = () => createServer({ dataDir:dir, clock:() => now });
let srv = mk(), n = 0; const ok = m => { n++; console.log("ok -", m); };
const call = (port, method, url, body, token) => new Promise((res, rej) => {
  const r = http.request({ port, method, path:url, headers:Object.assign({ "Content-Type":"application/json" }, token ? { Authorization:"Bearer " + token } : {}) }, x => { let b = ""; x.on("data", c => b += c); x.on("end", () => res({ code:x.statusCode, body:b ? JSON.parse(b) : {} })); });
  r.on("error", rej); if (body) r.write(JSON.stringify(body)); r.end();
});
srv.listen(0, async () => {
  let port = srv.address().port; const P = (u, b, t) => call(port, "POST", u, b, t);
  try {
    let r = await P("/api/signup", { username:"Ab", password:"longenough1" }); assert.strictEqual(r.body.error, "bad_username"); r = await P("/api/signup", { username:"bad name!", password:"longenough1" }); assert.strictEqual(r.body.error, "bad_username"); ok("bad usernames are refused");
    r = await P("/api/signup", { username:"Admin", password:"longenough1" }); assert.strictEqual(r.body.error, "reserved_username"); ok("reserved names are refused");
    r = await P("/api/signup", { username:"Moonlit", password:"short" }); assert.strictEqual(r.body.error, "bad_password"); r = await P("/api/signup", { username:"Moonlit", password:"moonlit" }); assert.strictEqual(r.body.error, "bad_password"); ok("short passwords and password == username are refused");
    const a = (await P("/api/signup", { username:"Moonlit", password:"correct horse" })).body; assert.ok(a.ok && a.token && a.username === "Moonlit"); ok("signup creates an account and a session");
    r = await P("/api/signup", { username:"moonlit", password:"another one 1" }); assert.strictEqual(r.code, 409); assert.strictEqual(r.body.error, "username_taken"); ok("usernames are unique, case-insensitively");
    const files = fs.readdirSync(dir).map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n"); assert.ok(!files.includes("correct horse") && /"pw":"[a-f0-9]{32}:[a-f0-9]{64}"/.test(files)); ok("passwords are stored as salted scrypt hashes, never in plain text");
    assert.strictEqual((await call(port, "GET", "/api/me", null, a.token)).body.username, "Moonlit"); ok("/api/me returns the username");

    r = await P("/api/login", { username:"moonlit", password:"wrong password" }); assert.strictEqual(r.code, 401); assert.strictEqual(r.body.error, "invalid_login");
    const unknown = await P("/api/login", { username:"nobody_here", password:"wrong password" }); assert.deepStrictEqual(unknown.body, r.body); ok("wrong password and unknown user give the same answer");
    const b = (await P("/api/login", { username:"MOONLIT", password:"correct horse" })).body; assert.ok(b.ok && b.token && b.token !== a.token && b.state); ok("login works from another device and returns a new session");
    assert.strictEqual((await call(port, "GET", "/api/state", null, a.token)).code, 200); ok("the first session stays valid");
    assert.strictEqual((await P("/api/logout", {}, b.token)).code, 200); assert.strictEqual((await call(port, "GET", "/api/state", null, b.token)).code, 401); assert.strictEqual((await call(port, "GET", "/api/state", null, a.token)).code, 200); ok("logout revokes only that session");

    let locked = 0; for (let i = 0; i < 8; i++) { const x = await P("/api/login", { username:"moonlit", password:"guess number " + i }); if (x.code === 429) locked++; } assert.ok(locked > 0); ok("repeated wrong passwords are rate limited");
    assert.strictEqual((await P("/api/login", { username:"moonlit", password:"correct horse" })).code, 429); now += 16 * 60e3; assert.strictEqual((await P("/api/login", { username:"moonlit", password:"correct horse" })).code, 200); ok("the lock expires after 15 minutes");

    // guest claims a name
    const g = (await P("/api/register")).body; await P("/api/action", { a:"reap", n:5 }, g.token);
    r = await P("/api/account", { username:"Moonlit", password:"correct horse" }, g.token); assert.strictEqual(r.code, 409);
    r = await P("/api/account", { username:"Guestling", password:"pass word 123" }, g.token); assert.ok(r.body.ok);
    r = await P("/api/account", { username:"Second", password:"pass word 123" }, g.token); assert.strictEqual(r.body.error, "already_has_account"); ok("a guest can claim one username and keeps their progress");
    assert.ok(C.deserialize((await P("/api/login", { username:"guestling", password:"pass word 123" })).body.state).souls >= 5);

    // leaderboard ordering (written straight into state files via the server's own save path)
    const mkPlayer = async (name, lifetime, cycle) => { const s = (await P("/api/signup", { username:name, password:"password " + name })).body; const f = path.join(dir, s.id + ".json"); const d = JSON.parse(fs.readFileSync(f)); const S = C.deserialize(d.state); S.lifetime = lifetime; S.run = lifetime; S.souls = 0; S.cycle = cycle; d.state = C.serialize(S); fs.writeFileSync(f, JSON.stringify(d)); return s; };
    await mkPlayer("Low", 1e3, 1); await mkPlayer("High", 1e12, 3); await mkPlayer("Mid", 1e9, 3);
    srv.close(); srv = mk(); await new Promise(r => srv.listen(0, r)); port = srv.address().port;
    const lb = (await call(port, "GET", "/api/leaderboard")).body; const order = lb.top.map(x => x.name); assert.ok(order.indexOf("High") < order.indexOf("Mid") && order.indexOf("Mid") < order.indexOf("Low") && order.indexOf("Low") < order.length); ok("leaderboard ranks by cycle, then lifetime souls: " + order.slice(0, 4).join(" > "));
    assert.ok(lb.top.every(x => !("id" in x) && !("token" in x) && !("pw" in x)) && lb.total === lb.top.length); ok("leaderboard exposes only name and stats, never ids or secrets");
    const login = (await P("/api/login", { username:"high", password:"password High" })).body; const lb2 = (await call(port, "GET", "/api/leaderboard", null, login.token)).body; assert.ok(lb2.top.find(x => x.name === "High").you && lb2.me.name === "High"); ok("a signed-in player sees their own row marked");
    const anon = (await P("/api/register")).body; const lb3 = (await call(port, "GET", "/api/leaderboard", null, anon.token)).body; assert.strictEqual(lb3.me, null); assert.ok(!lb3.top.some(x => x.you)); ok("guests are not on the leaderboard until they choose a name");
    console.log(n + " account checks passed"); srv.close(); process.exit(0);
  } catch (e) { console.error("FAIL:", e.message); srv.close(); process.exit(1); }
});
