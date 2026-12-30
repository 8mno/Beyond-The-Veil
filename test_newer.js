// A save written by a newer build must never be overwritten by this one. Usage: JSDOM_PATH=... node test_newer.js
const assert = require("assert");
const T = require("./testkit.js"), { C, I, K, sleep } = T;
let n = 0; const ok = m => { n++; console.log("ok -", m); };
const base = () => T.seed(S => { S.lifetime = S.run = S.souls = 1000; });
const newerRaw = () => JSON.stringify(Object.assign(JSON.parse(C.serialize(base())), { v:4, lifetime:7777, voidDust:12, realms:{ between:true } }));
const storageWith = (raw, sig) => T.sharedStorage({ [K]:raw, [K + ".sig"]:sig === undefined ? I.sign(raw) : sig });
const reap = (p, times) => { for (let i = 0; i < times; i++) p.click(p.$("reap")); };
const leave = p => p.w.dispatchEvent(new p.w.Event("beforeunload"));
const changed = (p, storage, key) => p.w.dispatchEvent(new p.w.StorageEvent("storage", { key, newValue:storage.getItem(key) }));
async function open(storage) { const p = T.boot({ storage }); await sleep(300); return p; }
const NOTICE = "This save is from a newer version";

(async () => {
  for (const [label, sig] of [["signed", undefined], ["signed some other way", "a-later-signature"]]) {
    const raw = newerRaw(), storage = storageWith(raw, sig), a = await open(storage);
    reap(a, 50); leave(a);
    assert.strictEqual(storage.getItem(K), raw); assert.strictEqual(a.modalTitle(), NOTICE);
    assert.strictEqual(storage.getItem(K + ".rejected"), null);
    ok(`a newer save (${label}) is left exactly as it was, and the player is told`);
    a.close();
  }
  {
    const storage = T.seedStorage(base()), a = await open(storage), raw = newerRaw();
    a.click(a.$("tPlay")); await sleep(60);
    storage.setItem(K, raw); storage.setItem(K + ".sig", I.sign(raw)); reap(a, 5); leave(a); changed(a, storage, K);
    assert.strictEqual(storage.getItem(K), raw); assert.strictEqual(a.modalTitle(), NOTICE);
    assert.ok(![...a.$("mbtns").children].some(b => /keep/i.test(b.textContent)));
    ok("a newer save appearing mid-game is not offered for overwriting");
    a.close();
  }
  {
    const storage = storageWith(newerRaw());
    storage.setItem(K + ".owner", "the-newer-tab");
    const a = await open(storage);
    assert.strictEqual(storage.getItem(K + ".owner"), "the-newer-tab"); ok("an older tab does not take the save away from a newer one");
    a.close();
  }
  {
    const raw = newerRaw(), storage = T.sharedStorage({ [K]:"{broken", [K + ".sig"]:"x", [K + ".bak"]:raw, [K + ".bak.sig"]:I.sign(raw) }), a = await open(storage);
    reap(a, 5); leave(a);
    assert.strictEqual(storage.getItem(K + ".bak"), raw); assert.strictEqual(a.modalTitle(), NOTICE);
    ok("a newer backup behind a damaged save is protected too");
    a.close();
  }
  console.log(n + " newer-version checks passed"); process.exit(0);
})().catch(e => { console.error("FAIL:", e.message.split("\n")[0]); process.exit(1); });
