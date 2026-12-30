// Preferences and guest login across tabs and dropped connections. Usage: JSDOM_PATH=... node test_prefs.js
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert");
const T = require("./testkit.js");
const { createServer } = require("./server/server.js");
const { PKEY, sleep } = T;

const srv = createServer({ dataDir:fs.mkdtempSync(path.join(os.tmpdir(), "btv-prefs-")) });
let base = "", down = false, damaged = false, calls = [];
const net = (u, o) => { calls.push(u.replace(base, ""));
  if (damaged) return Promise.resolve(new Response(JSON.stringify({ ok:false, error:"account_damaged" }), { status:503 }));
  return down ? Promise.reject(new TypeError("offline")) : fetch(u, o); };
const open = storage => T.boot({ storage, before:w => { w.__VEIL_SERVER = base; w.fetch = net; } });
const prefs = s => JSON.parse(s.getItem(PKEY) || "{}");
const fresh = () => T.seedStorage(T.seed(), {});
const api = async (p, token, body) => (await fetch(base + p, { method:"POST", headers:Object.assign({ "Content-Type":"application/json" }, token ? { Authorization:"Bearer " + token } : {}), body:body ? JSON.stringify(body) : undefined })).json();

async function connect(tab, how, user, pass) {
  await tab.settings(); tab.act("online"); await sleep(100);
  if (user) { tab.$("accUser").value = user; tab.$("accPass").value = pass; }
  await tab.press(how); await sleep(500);
  for (let i = 0; i < 5 && tab.modalTitle(); i++) { tab.click(tab.$("mbtns").querySelector("button")); await sleep(60); }
}
const playHere = async tab => { if (tab.modalTitle() === "Playing in another tab") await tab.press("Play here"); };

const tests = {
  async "a tab opened before the login cannot erase it by changing a setting"() {
    const s = fresh(), a = open(s); await sleep(100); const b = open(s); await sleep(100);
    await connect(b, "Play as guest");
    const token = prefs(s).token; assert.ok(token, "guest token stored");
    await playHere(a); await a.settings(); a.act("sfx");
    assert.strictEqual(prefs(s).token, token); assert.strictEqual(prefs(s).online, true);
    a.close(); b.close();
  },
  async "two tabs changing different settings keep both changes"() {
    const s = fresh(), a = open(s); await sleep(100); const b = open(s); await sleep(100);
    await b.settings(); b.act("music");
    const music = prefs(s).music;
    await playHere(a); await a.settings(); a.act("sfx");
    assert.strictEqual(prefs(s).music, music);
    a.close(); b.close();
  },
  async "a stale tab reuses the guest instead of creating a second one"() {
    const s = fresh(), a = open(s); await sleep(100); const b = open(s); await sleep(100);
    await connect(b, "Play as guest");
    const token = prefs(s).token; calls = [];
    await playHere(a); await connect(a, "Play as guest");
    assert.strictEqual(prefs(s).token, token); assert.ok(!calls.includes("/api/register"));
    a.close(); b.close();
  },
  async "a guest session survives an outage, a reload and a settings change"() {
    const s = fresh(), a = open(s); await sleep(100);
    await connect(a, "Play as guest"); const token = prefs(s).token; a.close();
    down = true;
    const b = open(s); await sleep(300); await b.settings(); b.act("sfx"); b.act("gooffline"); await sleep(100);
    assert.strictEqual(prefs(s).token, token);
    down = false; b.act("goonline"); await sleep(400);
    assert.strictEqual(prefs(s).online, true); assert.strictEqual(prefs(s).token, token);
    b.close();
  },
  async "logging in to an account keeps the guest, and logout brings it back"() {
    const s = fresh(), a = open(s); await sleep(100);
    await api("/api/signup", "", { username:"Keeper", password:"correct horse battery" });
    await connect(a, "Play as guest"); const guest = prefs(s).token;
    await a.settings(); a.act("gooffline"); await sleep(100);
    a.click(a.$("tRank")); await sleep(100);
    a.$("accUser").value = "Keeper"; a.$("accPass").value = "correct horse battery"; await a.press("Log in"); await sleep(500);
    assert.notStrictEqual(prefs(s).token, guest); assert.strictEqual(prefs(s).guest, guest);
    await a.settings(); a.act("logout"); await sleep(500);
    assert.strictEqual(prefs(s).token, guest); assert.strictEqual(prefs(s).username, ""); assert.strictEqual(prefs(s).online, false);
    a.close();
  },
  async "logout while the server is unreachable asks first"() {
    const s = fresh(), a = open(s); await sleep(100);
    await connect(a, "Create account", "Warden_1", "correct horse battery"); const token = prefs(s).token;
    await a.settings(); down = true; a.act("logout"); await sleep(200);
    assert.strictEqual(a.modalTitle(), "The server cannot be reached"); assert.strictEqual(prefs(s).token, token);
    await a.press("Stay signed in"); assert.strictEqual(prefs(s).token, token);
    await a.settings(); a.act("logout"); await sleep(200); await a.press("Log out on this device");
    assert.strictEqual(prefs(s).token, ""); assert.strictEqual(prefs(s).online, false);
    down = false; a.close();
  },
  async "a rejected old session picks up the newer one instead of logging every tab out"() {
    const s = fresh(), a = open(s); await sleep(100);
    await connect(a, "Play as guest"); const old = prefs(s).token;
    const next = (await api("/api/register", "")).token;
    const p = prefs(s); p.token = next; s.setItem(PKEY, JSON.stringify(p));
    await api("/api/logout", old);
    a.click(a.$("reap")); await sleep(2500);
    assert.strictEqual(prefs(s).token, next); assert.strictEqual(prefs(s).online, true);
    a.close();
  },
  async "a damaged server account is explained and the login is kept"() {
    const s = fresh(), a = open(s); await sleep(100);
    await connect(a, "Play as guest"); const token = prefs(s).token;
    damaged = true; a.click(a.$("reap")); await sleep(1500);
    assert.ok(a.toasts().includes("cannot read this account"), a.toasts().slice(-80)); assert.strictEqual(prefs(s).token, token);
    a.close();
  },
};

srv.listen(0, "127.0.0.1", async () => {
  base = "http://127.0.0.1:" + srv.address().port;
  let n = 0, failed = 0;
  for (const [name, fn] of Object.entries(tests)) {
    down = false; damaged = false;
    try { await fn(); n++; console.log("ok -", name); }
    catch (e) { failed++; console.error("FAIL:", name, "-", e.message.split("\n")[0]); }
  }
  console.log(n + " preference checks passed" + (failed ? ", " + failed + " failed" : ""));
  srv.close(); process.exit(failed ? 1 : 0);
});
