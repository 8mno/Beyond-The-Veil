// The title screen. Usage: JSDOM_PATH=... node test_title.js
const assert = require("assert"), fs = require("fs");
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log("ok - " + m); };
(async () => {
  const errors = [], vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(e.message));
  const dom = new JSDOM(fs.readFileSync("index.html", "utf8"), { runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
    beforeParse(w) {
      const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
      w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
    } });
  const w = dom.window, $ = id => w.document.getElementById(id);
  await sleep(1400);
  assert.ok(!$("title").hidden && $("tPlayLabel").textContent === "Begin"); ok("a new game opens on the title screen with Begin");
  assert.ok(w.document.querySelector(".title-nav").classList.contains("fresh") && $("tWelcome").hidden); ok("a first visit is pared down around Begin");
  assert.ok($("modal").hidden); ok("story pop-ups wait behind the title screen");
  $("tHow").click(); assert.ok(!$("modal").hidden && /How to play/.test($("mtitle").textContent)); ok("How to play opens from the menu"); $("mbtns").children[0].click();
  w.document.dispatchEvent(new w.KeyboardEvent("keydown", { code:"Space", bubbles:true })); assert.strictEqual($("souls").textContent, "0"); ok("space does not reap behind the menu");
  $("tPlay").click(); await sleep(400);
  assert.ok($("title").hidden && !$("modal").hidden && /Debt/.test($("mtitle").textContent)); ok("Begin enters the game and then tells the story"); $("mbtns").children[0].click();
  await sleep(200); assert.ok(!$("coach").hidden && /Tap Reap/.test($("coach").textContent)); ok("a hint says what to do first");
  $("menuBtn").click(); assert.ok(!$("title").hidden); ok("the Menu button returns to the title");
  $("tSettings").click(); assert.ok($("title").hidden && w.document.querySelector('[data-act="export"]')); ok("Settings opens the settings tab");
  $("menuBtn").click(); $("tGrey").click(); assert.ok(!$("greyMode").hidden && $("modal").hidden && !/souls/.test($("greySub").textContent)); ok("Empty the Grey starts from the menu as its own game");
  $("greyClose").click(); assert.ok($("greyMode").hidden && !$("title").hidden && !w.document.getElementById("greyOpen")); ok("leaving it returns to the menu; the idle game has no shortcut to it");
  $("menuBtn").click(); $("tOnline").click(); assert.ok(!$("modal").hidden && $("accUser")); ok("Play online opens the sign-in sheet");
  $("accUser"); $("mbtns").lastElementChild.click(); await sleep(100);
  $("tPlay").click(); for (let i = 0; i < 520; i++) $("reap").dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 })); await sleep(1500);
  for (let i = 0; i < 6 && !$("modal").hidden; i++) { $("mbtns").children[0].click(); await sleep(60); }
  const tabOf = id => w.document.querySelector(`[data-tab="${id}"]`);
  tabOf("goals").dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 })); await sleep(300);
  assert.ok(/Daily Rites/.test($("tabBody").textContent)); ok("daily rites live in the Goals tab");
  tabOf("reapers").dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 })); await sleep(300);
  assert.ok(!/Daily Rites|Vows of this life/.test($("tabBody").textContent)); ok("and no longer sit above the harvesters");
  assert.deepStrictEqual(errors, []); ok("no runtime errors"); console.log(n + " title checks passed"); process.exit(0);
})().catch(e => { console.error("FAIL:", e.message); process.exit(1); });
