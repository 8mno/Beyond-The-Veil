// DOM smoke test for the bundled game. Needs: npm i jsdom   Usage: node test_ui.js
const fs = require("fs"), assert = require("assert");
const { JSDOM, VirtualConsole } = require("jsdom");
const C = require("./src/core.js"), W = C.World;

const S = C.newState();
S.cycle = 4; S.souls = 1e12; S.run = 1e12; S.lifetime = 2e12; S.essence = 200; S.totalEssence = 200; S.stats.spirits = 5;
for (let n = 1; n <= 4; n++) S.seen["c" + n] = true;
W.sync(S); S.world.rooms.board = true; S.world.shards = 10; S.world.fragments = 10; S.world.marks = 5;
S.world.expeditions.push({ spirit:"ansel", id:"gravewalk", end:Date.now() - 1000 });   // already returned
const seed = C.serialize(S);

const errors = [];
const vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push("jsdomError: " + e.message)); vc.on("error", e => errors.push("console.error: " + e));
const dom = new JSDOM(fs.readFileSync("index.html", "utf8"), {
  runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
  beforeParse(w) {
    w.localStorage.setItem("soulHarvest_v2", seed);
    const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
    w.HTMLCanvasElement.prototype.getContext = () => noop;
    w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
    w.confirm = () => true; w.prompt = () => null; w.alert = () => {};
    w.addEventListener("error", e => errors.push("window error: " + e.message));
  },
});
const w = dom.window, $ = id => w.document.getElementById(id);
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 }));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const saved = () => JSON.parse(w.localStorage.getItem("soulHarvest_v2"));
const body = () => $("tabBody").innerHTML;
const goTab = async id => { click(w.document.querySelector(`[data-tab="${id}"]`)); await sleep(350); };
const closeModals = async () => { for (let i = 0; i < 6 && !$("modal").hidden; i++) { click($("mbtns").querySelector("button")); await sleep(30); } };
let n = 0; const ok = m => { n++; console.log("ok -", m); };

(async () => {
  await sleep(700); await closeModals();
  assert.ok($("souls").textContent.length > 0); ok("game boots and renders souls");
  for (const t of ["reapers", "relics", "memories", "rituals", "sanctuary", "chronicle", "trophies", "menu"]) {
    await goTab(t); assert.ok(body().length > 20, t + " empty"); assert.ok(!/undefined|NaN|\[object/.test(body()), t + " has bad text: " + (body().match(/.{20}(undefined|NaN|\[object).{20}/) || [""])[0]);
  }
  ok("all 8 tabs render without undefined/NaN");

  await goTab("sanctuary");
  assert.ok(/Expeditions/.test(body()) && /Boons/.test(body()) && /Returned/.test(body())); ok("sanctuary shows rooms, spirits, expeditions, boons, returned trip");

  click(w.document.querySelector('[data-act="claim"]')); await sleep(100);
  assert.ok(!$("modal").hidden); assert.ok(saved().world.explored.gravewalk >= 1 && saved().world.expeditions.length === 0); await closeModals(); ok("claiming an expedition opens dialogue and saves the result");

  click(w.document.querySelector('[data-act="quest"]:not([disabled])')); await sleep(100);
  assert.ok(!$("modal").hidden); assert.ok(saved().world.chronicle.some(e => e.id === "quest_morrow_first_name")); await closeModals(); ok("completing a quest opens dialogue and writes the Chronicle");

  await goTab("sanctuary"); click(w.document.querySelector('[data-act="send"]')); await sleep(100);
  assert.strictEqual(saved().world.expeditions.length, 1); ok("sending an expedition saves it");

  await goTab("sanctuary"); const before = body();
  click(w.document.querySelector('[data-act="boon"]:not([disabled])')); await sleep(300);
  assert.notStrictEqual(body(), before); ok("buying a boon updates the panel");
  click(w.document.querySelector('[data-act="room"]:not([disabled])')); await sleep(300); ok("restoring a room does not error");

  await goTab("chronicle");
  assert.ok(/Expedition Discoveries/.test(body()) && /Spirits/.test(body()) && /The Story/.test(body())); ok("chronicle groups story, spirits and discoveries");

  await goTab("menu"); click(w.document.querySelector('[data-act="export"]')); await sleep(100); ok("export does not error");
  assert.deepStrictEqual(errors, [], "runtime errors:\n" + errors.join("\n")); ok("no runtime errors in the whole session");
  console.log(n + " UI checks passed"); process.exit(0);
})().catch(e => { console.error("FAIL:", e.message); if (errors.length) console.error(errors.join("\n")); process.exit(1); });
