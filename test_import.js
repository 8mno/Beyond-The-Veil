// Safe save import: junk is refused, real saves ask first, and the replaced save can be brought back.
const assert = require("assert");
const T = require("./testkit.js"), { C, sleep, K } = T;
let n = 0; const ok = m => { n++; console.log("ok -", m); };
const mine = () => T.seed(S => { S.cycle = 3; S.lifetime = S.run = S.souls = 5e9; S.essence = S.totalEssence = 40; });
async function start(storage) { const p = T.boot({ storage }); await sleep(300); await p.settings(); return p; }
async function paste(p, text) { p.w.prompt = () => text; p.act("import"); await sleep(80); }

(async () => {
  const JUNK = { "empty object":T.encode({}), "empty array":T.encode([]), "number":T.encode("5"), "string":T.encode("\"x\""), "boolean":T.encode("true"), "null":T.encode("null"),
    "version only":T.encode({ v:3 }), "partial save":T.encode({ v:3, souls:1, lifetime:1 }), "not JSON":T.encode("{broken"), "not Base64":"%%%not-base64%%%",
    "text where a number belongs":T.encode(Object.assign(JSON.parse(C.serialize(mine())), { lifetime:"lots" })),
    "newer version":T.encode(Object.assign(JSON.parse(C.serialize(mine())), { v:99 })) };
  for (const [name, text] of Object.entries(JUNK)) {
    const storage = T.seedStorage(mine()), p = await start(storage);
    await paste(p, text);
    p.act("save");
    assert.strictEqual(T.stored(storage).lifetime, 5e9, name + " replaced the save");
    assert.strictEqual(p.modalTitle(), "", name + " offered to replace the save");
    p.close();
  }
  ok(`${Object.keys(JUNK).length} kinds of invalid import leave the save alone`);

  const other = T.seed(S => { S.cycle = 2; S.lifetime = S.run = S.souls = 7e6; });
  {
    const storage = T.seedStorage(mine()), p = await start(storage);
    await paste(p, T.encode(C.serialize(other)));
    assert.ok(/replace/i.test(p.modalTitle()), "no confirmation: " + p.modalTitle());
    await p.press("Keep");
    p.act("save"); assert.strictEqual(T.stored(storage).lifetime, 5e9); ok("cancelling keeps the current save");

    await paste(p, T.encode(C.serialize(other))); await p.press("Replace");
    assert.strictEqual(T.stored(storage).lifetime, 7e6); assert.strictEqual(T.stored(storage, K + ".preimport").lifetime, 5e9); ok("confirming loads the save and keeps the old one aside");
    p.act("save"); p.act("save");
    assert.strictEqual(T.stored(storage, K + ".preimport").lifetime, 5e9); ok("later autosaves do not touch the copy");

    await p.settings(); assert.ok(p.act("restore"), "no restore option"); await sleep(60); await p.press("Restore");
    assert.strictEqual(T.stored(storage).lifetime, 5e9); assert.strictEqual(T.stored(storage, K + ".preimport").lifetime, 7e6); ok("restore brings the old save back and can itself be undone");
    p.close();
    const q = await start(storage); q.act("save"); assert.strictEqual(T.stored(storage).lifetime, 5e9); ok("the restored save survives a reload"); q.close();
  }
  {
    const v2 = JSON.parse(C.serialize(T.seed(S => { S.cycle = 3; S.souls = S.lifetime = S.run = 1234; S.essence = S.totalEssence = 42; }))); delete v2.world; v2.v = 2;
    const storage = T.seedStorage(mine()), p = await start(storage);
    await paste(p, "  " + T.encode(v2) + "\n"); await p.press("Replace");
    assert.strictEqual(T.stored(storage).lifetime, 1234); assert.strictEqual(T.stored(storage).v, 3); ok("a version 2 save imports and upgrades");
    p.close();
  }
  {
    const storage = T.seedStorage(mine()), p = await start(storage);
    let exported = ""; p.w.navigator.clipboard = undefined; p.w.prompt = (_, v) => { exported = v; return null; }; p.act("export");
    assert.ok(exported.length > 100);
    await paste(p, exported); await p.press("Replace"); assert.strictEqual(T.stored(storage).lifetime, 5e9); ok("a real export imports again");
    p.close();
  }
  {
    const storage = T.seedStorage(mine()), p = await start(storage);
    storage.broken = true; await paste(p, T.encode(C.serialize(other))); await p.press("Replace");
    storage.broken = false; p.act("save"); assert.strictEqual(T.stored(storage).lifetime, 5e9); ok("import is abandoned if the safety copy cannot be written");
    p.close();
  }
  console.log(n + " import checks passed"); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
