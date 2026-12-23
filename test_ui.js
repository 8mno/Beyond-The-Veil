// DOM smoke test for the bundled game. Needs: npm i jsdom   Usage: node test_ui.js
const fs = require("fs"), assert = require("assert");
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH||"jsdom");
const C = require("./src/core.js"), W = C.World;

const S = C.newState();
S.cycle = 4; S.souls = 2e16; S.run = 2e16; S.lifetime = 3e16; S.essence = 200; S.totalEssence = 200; S.stats.spirits = 5;
for (let n = 1; n <= 4; n++) S.seen["c" + n] = true;
W.sync(S); S.world.rooms.board = true; S.world.rooms.quarters = true; S.world.shards = 10; S.world.fragments = 10; S.world.marks = 5;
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
  for (const t of ["reapers", "goals", "relics", "memories", "rituals", "sanctuary", "chronicle", "trophies", "menu"]) {
    await goTab(t); assert.ok(body().length > 20, t + " empty"); assert.ok(!/undefined|NaN|\[object/.test(body()), t + " has bad text: " + (body().match(/.{20}(undefined|NaN|\[object).{20}/) || [""])[0]);
  }
  ok("all 8 tabs render without undefined/NaN");

  const room = async id => { click(w.document.querySelector(`[data-act="goroom"][data-id="${id}"]`)); await sleep(350); };
  await goTab("sanctuary");
  assert.ok(w.document.querySelectorAll('[data-act="goroom"]').length === 6); ok("sanctuary shows six room doors");
  assert.ok(w.document.querySelector('[data-act="claim"]'), "board should be the default room when a trip has returned"); ok("default room is the one needing attention (returned expedition)");

  await room("board"); assert.ok(/How expeditions work/.test(body()) && /risk/i.test(body()) && /RETURNED/.test(body())); ok("expedition board explains rules and shows risk and status");
  const realRandom = w.Math.random; w.Math.random = () => 0.99;   // expedition risk is random: force success so the test is deterministic
  click(w.document.querySelector('[data-act="claim"]')); await sleep(100);
  assert.ok(!$("modal").hidden); assert.ok(saved().world.explored.gravewalk >= 1 && saved().world.expeditions.length === 0); w.Math.random = realRandom; await closeModals(); ok("claiming an expedition opens dialogue and saves the result");

  await room("quarters"); assert.ok(/Morrow/.test(body())); 
  click(w.document.querySelector('[data-act="quest"]:not([disabled])')); await sleep(100);
  assert.ok(!$("modal").hidden); assert.ok(saved().world.chronicle.some(e => e.id === "quest_morrow_first_name")); await closeModals(); ok("completing a quest opens dialogue and writes the Chronicle");

  await room("board"); click(w.document.querySelector('[data-act="send"]')); await sleep(100);
  assert.strictEqual(saved().world.expeditions.length, 1); assert.ok(/AWAY/.test(body()) && /remaining/.test(body())); ok("sending an expedition saves it and shows departure and time remaining");

  await room("chamber"); const before = body();
  assert.ok(/PERMANENT/.test(body())); click(w.document.querySelector('[data-act="boon"]:not([disabled])')); await sleep(300);
  assert.notStrictEqual(body(), before); ok("buying a boon updates the chamber");

  await room("map"); assert.ok(/Restore the Region Map/.test(body())); click(w.document.querySelector('[data-act="room"]:not([disabled])')); await sleep(300);
  assert.ok(!/Restore the Region Map/.test(body())); assert.ok(/Sunken Cathedral/.test(body()) && /SEALED/.test(body())); ok("restoring the map shows region cards with sealed regions");
  await room("archive"); await room("ritual");
  await goTab("reapers"); assert.ok(/PERMANENT|THIS RUN/.test(body()) && /souls\/sec/.test(body())); ok("harvester cards show persistence tag and +X souls/sec preview");
  await goTab("relics"); assert.ok(/THIS RUN/.test(body())); await goTab("memories"); assert.ok(/PERMANENT/.test(body())); await goTab("rituals"); assert.ok(/TEMPORARY/.test(body())); ok("relics, memories and rituals carry THIS RUN / PERMANENT / TEMPORARY labels");

  await goTab("reapers");   click(w.document.querySelector('[data-act="qty"][data-q="10"]')); await sleep(300);
  assert.strictEqual(JSON.parse(w.localStorage.getItem("beyondTheVeil_ui_v1")).qty, 10); assert.strictEqual(w.document.querySelector('[data-act="qty"][data-q="10"]').getAttribute("aria-pressed"), "true"); ok("buy quantity is remembered in the UI prefs key, not the save");
  assert.ok(!("qty" in saved()) && !("motion" in saved()));

  assert.ok($("tabs").getAttribute("role") === "tablist" && w.document.querySelector('[role="tab"][aria-selected="true"]') && $("tabBody").getAttribute("role") === "tabpanel"); ok("tabs expose tablist/tab/tabpanel roles");
  assert.ok(!$("souls").hasAttribute("aria-live") && $("sr-status").getAttribute("aria-live") === "polite"); ok("souls counter is not a live region; a single polite status region exists");
  assert.ok(Array.from(w.document.querySelectorAll("[role=tab]")).every(t => t.tabIndex === (t.getAttribute("aria-selected") === "true" ? 0 : -1))); ok("tabs use roving tabindex");
  assert.ok(/Reap the Lost/.test($("reap").textContent) && $("reap").querySelector("svg")); ok("primary action keeps its icon and label while souls update");
  assert.ok(/%/.test($("debtPct").textContent) && $("debtBar").getAttribute("aria-valuenow") !== null); ok("progress shows percent, exact text and progressbar values");

  // ascension confirmation sheet replaces confirm()
  let confirmed = 0; w.confirm = () => { confirmed++; return true; };
  const before2 = saved().stats.ascensions;
  click($("ascend")); await sleep(100);
  if (!$("ascend").disabled) { assert.ok(!$("modal").hidden && /Lost/.test($("mtext").innerHTML) && /Kept/.test($("mtext").innerHTML)); ok("ascension opens a Lost/Kept sheet"); click($("mbtns").children[1]); await sleep(60); assert.ok($("modal").hidden); assert.strictEqual(saved().stats.ascensions, before2); ok("Stay in this life cancels without changing the save"); }
  else assert.fail("seed should be able to ascend");
  assert.strictEqual(confirmed, 0); ok("window.confirm is no longer used");

  await goTab("chronicle"); assert.ok(/The Descent/.test(body()) && /Not yet reached/.test(body()));
  assert.ok(/Expedition Discoveries/.test(body()) && /The Story/.test(body())); ok("chronicle shows cycle cards plus story, spirits and discoveries");

  await goTab("menu"); click(w.document.querySelector('[data-act="motion"]')); await sleep(100);
  assert.ok(w.document.documentElement.classList.contains("low-motion")); ok("Low motion setting applies the low-motion class"); 
  await goTab("menu"); click(w.document.querySelector('[data-act="export"]')); await sleep(100); ok("export does not error");
  assert.deepStrictEqual(errors, [], "runtime errors:\n" + errors.join("\n")); ok("no runtime errors in the whole session");
  console.log(n + " UI checks passed"); process.exit(0);
})().catch(e => { console.error("FAIL:", e.message); if (errors.length) console.error(errors.join("\n")); process.exit(1); });
