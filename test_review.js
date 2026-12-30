// Faults found in review: late replies, dialogs raised from dialogs, stale tabs acting on accounts. Usage: node test_review.js
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert");
const T = require("./testkit.js"), { C, I, K, PKEY, sleep } = T;
const { createServer } = require("./server/server.js");
const srv = createServer({ dataDir:fs.mkdtempSync(path.join(os.tmpdir(), "btv-review-")) });
let base = "", hold = null;
const net = async (u, o) => { const r = await fetch(u, o); if (hold && u.endsWith("/api/state")) await hold; return r; };
const open = async storage => { const p = T.boot({ storage, before:w => { w.__VEIL_SERVER = base; w.fetch = net; } }); await sleep(150); return p; };
const prefs = s => JSON.parse(s.getItem(PKEY) || "{}");
const solid = () => T.seedStorage(T.seed(S => { S.lifetime = S.run = S.souls = 1000; }), {});
const leave = p => p.w.dispatchEvent(new p.w.Event("beforeunload"));
const newerRaw = () => JSON.stringify(Object.assign(JSON.parse(C.serialize(T.seed())), { v:4 }));
const playHere = async tab => { if (tab.modalTitle() === "Playing in another tab") await tab.press("Play here"); };
async function connect(tab, how, user) {
  await tab.settings(); tab.act("online"); await sleep(100);
  if (user) { tab.$("accUser").value = user; tab.$("accPass").value = "correct horse battery"; }
  await tab.press(how); await sleep(500);
  for (let i = 0; i < 5 && tab.modalTitle(); i++) { tab.click(tab.$("mbtns").querySelector("button")); await sleep(60); }
}
const tests = {
  async "a server reply that arrives after going offline is ignored"() {
    const s = solid(), a = await open(s);
    await connect(a, "Play as guest");
    let release; hold = new Promise(r => { release = r; }); await sleep(2800);
    await a.settings(); a.act("gooffline"); await sleep(60);
    release(); hold = null; await sleep(300); leave(a);
    assert.strictEqual(T.stored(s).lifetime, 1000);
    a.close();
  },
  async "a warning raised from a dialog button stays on screen"() {
    const s = solid(), a = await open(s), b = await open(s);
    leave(a); const raw = newerRaw(); s.setItem(K, raw); s.setItem(K + ".sig", I.sign(raw));
    assert.strictEqual(a.modalTitle(), "Playing in another tab");
    await a.press("Play here");
    assert.strictEqual(a.modalTitle(), "This save is from a newer version");
    a.close(); b.close();
  },
  async "delete all progress cannot remove a newer save"() {
    const s = solid(), a = await open(s);
    await a.settings(); a.act("reset");
    const raw = newerRaw(); s.setItem(K, raw); s.setItem(K + ".sig", I.sign(raw));
    await a.press("Delete everything");
    assert.strictEqual(s.getItem(K), raw); assert.strictEqual(a.modalTitle(), "This save is from a newer version");
    a.close();
  },
  async "deleting an account in an older tab keeps a newer guest"() {
    const s = solid(), a = await open(s), b = await open(s);
    await playHere(a); await connect(a, "Create account", "Deleter");
    const p = prefs(s), next = (await (await fetch(base + "/api/register", { method:"POST" })).json()).token;
    Object.assign(p, { token:next, guest:next, username:"" }); s.setItem(PKEY, JSON.stringify(p));
    await a.settings(); a.act("delaccount"); await sleep(100); a.$("delPass").value = "correct horse battery"; await a.press("Delete for good"); await sleep(500);
    assert.strictEqual(prefs(s).token, next); assert.strictEqual(prefs(s).guest, next);
    a.close(); b.close();
  },
  async "claiming a name in an older tab keeps a newer login"() {
    const s = solid(), a = await open(s);
    await connect(a, "Play as guest");
    const p = prefs(s), next = (await (await fetch(base + "/api/register", { method:"POST" })).json()).token;
    p.token = next; p.guest = next; s.setItem(PKEY, JSON.stringify(p));
    await a.settings(); a.act("claimname"); await sleep(100); a.$("accUser").value = "Claimer"; a.$("accPass").value = "correct horse battery"; await a.press("Create account"); await sleep(500);
    assert.strictEqual(prefs(s).token, next); assert.strictEqual(prefs(s).guest, next);
    a.close();
  },
  async "after logout the login sheet is offered and the guest is still there"() {
    const s = solid(), a = await open(s);
    await connect(a, "Play as guest"); const guest = prefs(s).token;
    await a.settings(); a.act("gooffline"); await sleep(100);
    a.click(a.$("tRank")); await sleep(100); a.$("accUser").value = "Returner"; a.$("accPass").value = "correct horse battery"; await a.press("Create account"); await sleep(500);
    for (let i = 0; i < 5 && a.modalTitle(); i++) { a.click(a.$("mbtns").querySelector("button")); await sleep(60); }
    await a.settings(); a.act("logout"); await sleep(500);
    await a.settings(); assert.ok(a.act("online"), "no login offered"); await sleep(100);
    await a.press("Play as guest"); await sleep(500);
    assert.strictEqual(prefs(s).token, guest);
    a.close();
  },
  async "the import sheet says which kept copy it will replace"() {
    const s = solid(), a = await open(s);
    const other = T.encode(C.serialize(T.seed(S => { S.lifetime = 7; })));
    const importIt = async () => { a.w.prompt = () => other; await a.settings(); a.act("import"); await sleep(60); };
    await importIt(); assert.ok(!a.$("mtext").textContent.includes("Kept copy")); await a.press("Replace it");
    await importIt(); assert.ok(a.$("mtext").textContent.includes("Kept copy to be overwritten: Cycle I · 1"), a.$("mtext").textContent);
    a.close();
  },
};
srv.listen(0, "127.0.0.1", async () => {
  base = "http://127.0.0.1:" + srv.address().port;
  let n = 0, failed = 0;
  for (const [name, fn] of Object.entries(tests)) {
    hold = null;
    try { await fn(); n++; console.log("ok -", name); }
    catch (e) { failed++; console.error("FAIL:", name, "-", e.message.split("\n")[0]); }
  }
  console.log(n + " review checks passed" + (failed ? ", " + failed + " failed" : ""));
  srv.close(); process.exit(failed ? 1 : 0);
});
