// Two tabs share one save: only one may write, and nothing is ever overwritten silently.
const assert = require("assert");
const T = require("./testkit.js"), { C, sleep, K } = T;
let n = 0; const ok = m => { n++; console.log("ok -", m); };
const base = () => T.seed(S => { S.lifetime = S.run = S.souls = 1000; });
const reap = (p, times) => { for (let i = 0; i < times; i++) p.click(p.$("reap")); };
const leave = p => p.w.dispatchEvent(new p.w.Event("beforeunload"));
const changed = (p, storage, key) => p.w.dispatchEvent(new p.w.StorageEvent("storage", { key, newValue:storage.getItem(key) }));
const life = storage => T.stored(storage).lifetime;
async function open(storage) { const p = T.boot({ storage }); await sleep(300); p.click(p.$("tPlay")); await sleep(60); return p; }

(async () => {
  {
    const storage = T.seedStorage(base()), a = await open(storage), b = await open(storage);
    reap(b, 500); leave(b); const newer = life(storage); assert.ok(newer > 1000);
    leave(a); assert.strictEqual(life(storage), newer); ok("an older tab cannot overwrite newer progress");
    assert.ok(/another tab/i.test(a.modalTitle()), "no notice: " + a.modalTitle()); ok("the older tab says why it stopped");
    reap(a, 50); leave(a); assert.strictEqual(life(storage), newer); ok("a paused tab does nothing");
    await a.press("Play here"); assert.strictEqual(a.modalTitle(), ""); reap(a, 10); leave(a); assert.ok(life(storage) > newer); ok("Play here loads the newest save and takes over");
    const after = life(storage); leave(b); assert.strictEqual(life(storage), after); assert.ok(/another tab/i.test(b.modalTitle())); ok("then the other tab is the paused one");
    a.close(); b.close();
  }
  {
    const storage = T.seedStorage(base()), a = await open(storage), b = await open(storage);
    changed(a, storage, K + ".owner"); assert.ok(/another tab/i.test(a.modalTitle())); ok("the browser's storage event pauses the old tab at once");
    assert.strictEqual(b.modalTitle(), ""); a.close(); b.close();
  }
  {
    const storage = T.seedStorage(base()), a = await open(storage);
    reap(a, 5); for (let i = 0; i < 4; i++) leave(a); changed(a, storage, "unrelated");
    await a.settings(); assert.ok(a.act("reset")); await sleep(60); await a.press("Delete everything"); reap(a, 3); leave(a);
    assert.strictEqual(a.modalTitle(), ""); assert.ok(life(storage) < 100); ok("one tab saving, resetting and saving again raises no false alarm");
    a.close();
  }
  for (const choice of ["Keep this tab", "Load the other"]) {   // a tab running an older build ignores ownership
    const storage = T.seedStorage(base()), a = await open(storage);
    const other = T.seed(S => { S.lifetime = S.run = S.souls = 77; }); const raw = C.serialize(other);
    storage.setItem(K, raw); storage.setItem(K + ".sig", T.I.sign(raw));
    reap(a, 5); leave(a); assert.strictEqual(life(storage), 77, "overwrote a save it had not seen");
    assert.ok(/changed/i.test(a.modalTitle()), "no notice: " + a.modalTitle());
    await a.press(choice); leave(a);
    assert.ok(choice === "Keep this tab" ? life(storage) > 1000 : life(storage) === 77, choice + " gave " + life(storage));
    ok(`a change from outside asks first: ${choice}`); a.close();
  }
  console.log(n + " tab checks passed"); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
