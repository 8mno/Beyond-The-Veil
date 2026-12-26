// Account deletion, name filter and the owner's remove tool.
const fs = require("fs"), os = require("os"), path = require("path");
const { createServer } = require("./server/server.js");
let n = 0; const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } n++; };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "priv-")), KEY = "k".repeat(32);
  const srv = createServer({ dataDir:dir, adminKey:KEY });
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port;
  const post = async (url, body, token) => { const r = await fetch(base + url, { method:"POST", headers:Object.assign({ "Content-Type":"application/json" }, token ? { Authorization:"Bearer " + token } : {}), body:JSON.stringify(body || {}) }); return Object.assign({ status:r.status }, await r.json()); };
  ok((await post("/api/signup", { username:"Sh1t_lord", password:"password one" })).error === "reserved_username", "offensive names are refused, even spelled with digits");
  const a = await post("/api/signup", { username:"Assassin", password:"password one" }); ok(a.ok, "an innocent name that looks risky is fine");
  ok((await post("/api/delete-account", {}, a.token)).status === 403, "deleting needs the password");
  ok((await post("/api/delete-account", { password:"password one" }, a.token)).ok && !fs.existsSync(path.join(dir, a.id + ".json")), "the file is erased");
  ok((await post("/api/login", { username:"Assassin", password:"password one" })).status === 401, "and cannot be logged into");
  const b = await post("/api/signup", { username:"Assassin", password:"password two" }); ok(b.ok, "the name is free again");
  ok((await post("/api/admin/remove", { key:"nope", username:"Assassin" })).status === 403, "owner tool needs the key");
  ok((await post("/api/admin/remove", { key:KEY, username:"assassin" })).ok && !fs.existsSync(path.join(dir, b.id + ".json")), "owner can remove a name");
  const g = await post("/api/register", {}); ok((await post("/api/delete-account", {}, g.token)).ok, "guests can delete too");
  srv.close();
  const off = createServer({ dataDir:dir }); await new Promise(r => off.listen(0, "127.0.0.1", r));
  const r = await fetch("http://127.0.0.1:" + off.address().port + "/api/admin/remove", { method:"POST", body:"{}" }); ok(r.status === 404, "owner tool is off without a key");
  off.close(); console.log(n + " privacy checks passed");
})().catch(e => { console.error("FAIL:", e); process.exit(1); });
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cnt-"));
  const srv = createServer({ dataDir:dir, trustProxy:true }); await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port;
  const post = (e, ip) => fetch(base + "/api/event", { method:"POST", headers:{ "X-Real-IP":ip }, body:JSON.stringify({ e }) }).then(r => r.status);
  const check = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } };
  check(await post("load", "1.1.1.1") === 200 && await post("load", "2.2.2.2") === 200 && await post("toString", "1.1.1.1") === 400, "only known events");
  const s = await (await fetch(base + "/api/stats")).json(); check(Object.values(s.days)[0].load === 2 && !JSON.stringify(s).includes("1.1.1.1"), "totals only, no addresses");
  for (let i = 0; i < 60; i++) await post("load", "3.3.3.3");
  check(await post("load", "3.3.3.3") === 429 && await post("load", "4.4.4.4") === 200, "limits are per visitor behind the proxy");
  console.log("play count checks passed"); srv.close();
})().catch(e => { console.error("FAIL:", e); process.exit(1); });
