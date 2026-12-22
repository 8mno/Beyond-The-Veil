// Edicts: engine, save, server and browser. Usage: JSDOM_PATH=... node test_edicts.js
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), http = require("http");
const C = require("./src/core.js");
let n = 0; const ok = m => { n++; console.log("ok -", m); }; const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- engine
const S = C.newState(); S.souls = 1e12; S.run = 1e12; S.lifetime = 1e12; S.cycle = 1; C.CYCLES[1].goal = 1e3;
assert.strictEqual(S.edict, null); assert.strictEqual(S.edictOffer, null); ok("new games start with no Edict and no offer");
S.owned.wisp = 10;
const base = { sps:C.spsBase(S), click:C.clickPower(S, 0), cost:C.genCost(S, C.GEN_BY_ID.wisp) };
C.ascend(S);
assert.strictEqual(S.edictOffer.length, 3); assert.strictEqual(new Set(S.edictOffer).size, 3); assert.ok(S.edictOffer.every(id => C.EDICT_BY_ID[id])); ok("rebirth offers three distinct, valid Edicts");
assert.strictEqual(C.chooseEdict(S, "not_real"), false);
const notOffered = C.EDICTS.map(e => e.id).find(id => S.edictOffer.indexOf(id) < 0); assert.strictEqual(C.chooseEdict(S, notOffered), false); ok("an Edict that was not offered cannot be chosen");
const t = S.edictOffer[0]; assert.ok(C.chooseEdict(S, t)); assert.strictEqual(S.edict, t); assert.strictEqual(S.edictOffer, null); assert.strictEqual(C.chooseEdict(S, S.edictOffer || t), false); ok("choosing binds one Edict and only one");
// effects
for (const e of C.EDICTS) {
  const T = C.newState(); T.owned.wisp = 10; T.edict = e.id; const T0 = C.newState(); T0.owned.wisp = 10;
  const m = e.mult;
  assert.ok(Math.abs(C.spsBase(T) / C.spsBase(T0) - (m.sps || 1)) < 1e-9, e.id + " sps");
  assert.ok(Math.abs(C.clickPower(T, 0) / C.clickPower(T0, 0) - (m.click || 1)) < 1e-9, e.id + " click");
  assert.ok(Math.abs(C.genCost(T, C.GEN_BY_ID.wisp) / C.genCost(T0, C.GEN_BY_ID.wisp) - (m.cost || 1)) < 0.05, e.id + " cost");
  assert.ok(Math.abs(C.ritualCd(T, C.RITUALS[0]) / C.ritualCd(T0, C.RITUALS[0]) - (m.cd || 1)) < 1e-9, e.id + " cd");
} ok("every Edict changes exactly the numbers it describes");
// lasts until next rebirth
const L = C.newState(); L.cycle = 2; L.run = 1e30; L.lifetime = 1e30; L.edict = "quiet"; C.ascend(L);
assert.strictEqual(L.edict, null); assert.strictEqual(L.edictOffer.length, 3); ok("an Edict ends at the next rebirth and a new offer appears");
// save round trip and sanitising
const R = C.deserialize(C.serialize(S)); assert.strictEqual(R.edict, t); ok("a bound Edict survives save and load");
const pending = C.newState(); pending.edictOffer = ["quiet", "hungry", "frugal"]; assert.deepStrictEqual(C.deserialize(C.serialize(pending)).edictOffer, ["quiet", "hungry", "frugal"]); ok("a pending offer survives save and load");
const bad = JSON.parse(C.serialize(S)); bad.edict = "godmode"; bad.edictOffer = ["x", "y"]; const B = C.deserialize(JSON.stringify(bad)); assert.strictEqual(B.edict, null); assert.strictEqual(B.edictOffer, null); ok("unknown Edict ids in a save are discarded");
const old = JSON.parse(C.serialize(C.newState())); delete old.edict; delete old.edictOffer; assert.strictEqual(C.deserialize(JSON.stringify(old)).edict, null); ok("saves from before Edicts still load");
const G = C.newState(); G.endings = { redemption:true }; G.edict = "quiet"; assert.strictEqual(C.newGamePlus(G).edict, null); ok("New Game+ starts with no Edict");

// ---- server
const { createServer } = require("./server/server.js");
const srv = createServer({ dataDir:fs.mkdtempSync(path.join(os.tmpdir(), "btv-ed-")) });
const call = (port, method, url, body, token) => new Promise((res, rej) => { const r = http.request({ port, method, path:url, headers:Object.assign({ "Content-Type":"application/json" }, token ? { Authorization:"Bearer " + token } : {}) }, x => { let b = ""; x.on("data", c => b += c); x.on("end", () => res(JSON.parse(b || "{}"))); }); r.on("error", rej); if (body) r.write(JSON.stringify(body)); r.end(); });
srv.listen(0, "127.0.0.1", async () => {
  try {
    const port = srv.address().port, reg = await call(port, "POST", "/api/register");
    let r = await call(port, "POST", "/api/action", { a:"edict", id:"quiet" }, reg.token); assert.strictEqual(r.ok, false); ok("the server refuses an Edict when none is on offer");
    const p = srv.players.get(reg.id); p.S.edictOffer = ["quiet", "hungry", "frugal"];
    r = await call(port, "POST", "/api/action", { a:"edict", id:"bloodtide" }, reg.token); assert.strictEqual(r.ok, false);
    r = await call(port, "POST", "/api/action", { a:"edict", id:"quiet" }, reg.token); assert.ok(r.ok && C.deserialize(r.state).edict === "quiet"); ok("the server binds an offered Edict and only an offered one");
    if (!process.env.JSDOM_PATH && !fs.existsSync("node_modules/jsdom")) { console.log(n + " edict checks passed (browser part skipped: jsdom missing)"); srv.close(); process.exit(0); }
    // ---- browser (offline play)
    const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
    const T = C.newState(); T.cycle = 2; T.souls = 6e10; T.run = 6e10; T.lifetime = 1e11; T.seen.c1 = true; T.seen.c2 = true; T.skipStory = true;
    const errors = []; const vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(e.message));
    const dom = new JSDOM(fs.readFileSync("index.html", "utf8"), { runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
      beforeParse(w) { w.localStorage.setItem("soulHarvest_v2", C.serialize(T));
        const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
        w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,"; } });
    const w = dom.window, $ = id => w.document.getElementById(id), click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 }));
    await sleep(700); assert.ok(!$("title").hidden); $("tPlay").click(); await sleep(150); assert.ok($("title").hidden && $("edict").hidden); ok("the title screen closes on Continue, with no Edict banner before the first offer");
    click($("ascend")); await sleep(100); $("mbtns").children[0].click(); await sleep(400);
    assert.ok(!$("modal").hidden && /Bind an Edict/.test($("mtitle").textContent) && $("mbtns").children.length === 4); ok("rebirth opens the three-way Edict choice");
    $("mbtns").children[1].click(); await sleep(300);
    assert.ok(!$("edict").hidden && /Edict: /.test($("edict").textContent)); ok("choosing shows the active Edict in the Harvest panel");
    assert.deepStrictEqual(errors, []); ok("no runtime errors");
    console.log(n + " edict checks passed"); srv.close(); process.exit(0);
  } catch (e) { console.error("FAIL:", e.message); srv.close(); process.exit(1); }
});
