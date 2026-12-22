// Finale + ending-choice flow in jsdom. Usage: JSDOM_PATH=... node test_finale.js
const fs = require("fs"), assert = require("assert");
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
const C = require("./src/core.js");
const S = C.newState(); S.cycle = 5; S.souls = 2e17; S.run = 2e17; S.lifetime = 3e17;
for (let n = 1; n <= 5; n++) S.seen["c" + n] = true;
const errors = []; const vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(e.message));
const dom = new JSDOM(fs.readFileSync("index.html", "utf8"), { runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
  beforeParse(w) {
    w.localStorage.setItem("soulHarvest_v2", C.serialize(S));
    const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
    w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
    w.confirm = () => { throw new Error("confirm() must not be used"); }; w.prompt = () => null;
  } });
const w = dom.window, $ = id => w.document.getElementById(id), sleep = ms => new Promise(r => setTimeout(r, ms));
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 }));
(async () => {
  await sleep(1500);
  $("tPlay").click(); await sleep(150);      // leave the title screen
  for (let i = 0; i < 8 && !$("modal").hidden && !/Final Reckoning/.test($("mtitle").textContent); i++) { click($("mbtns").children[0]); await sleep(40); }
  assert.ok(/Final Reckoning/.test($("mtitle").textContent), "finale modal; got: " + $("mtitle").textContent + " hidden=" + $("modal").hidden); console.log("ok - finale opens");
  const b = $("mbtns").children; assert.strictEqual(b.length, 4);
  assert.ok($("mbtns").querySelectorAll(".emblem svg").length === 3); console.log("ok - three emblem buttons plus Not yet");
  assert.ok(/released/.test(b[0].textContent) && /shattered/.test(b[1].textContent) && /Court is devoured/.test(b[2].textContent)); console.log("ok - each path shows its consequence sentence");
  click(b[1]); await sleep(60);
  assert.ok(/Break the Veil\?/.test($("mtitle").textContent) && /You may return/.test($("mtext").textContent)); assert.ok(!/countdown|seconds/i.test($("mtext").textContent)); console.log("ok - calm confirmation sheet, no timers");
  assert.strictEqual(w.document.activeElement, $("mbtns").children[1]); console.log("ok - focus starts on Go back");
  w.document.dispatchEvent(new w.KeyboardEvent("keydown", { key:"Escape", bubbles:true })); await sleep(60);
  assert.ok(/Final Reckoning/.test($("mtitle").textContent)); console.log("ok - Escape goes back to the choice");
  click($("mbtns").children[1]); await sleep(60); click($("mbtns").children[0]); await sleep(100);
  assert.ok(/Ending 1 of 3/.test($("mkicker").textContent) && JSON.parse(w.localStorage.getItem("soulHarvest_v2")) ); console.log("ok - confirming records the ending");
  assert.deepStrictEqual(errors, []); console.log("ok - no runtime errors"); process.exit(0);
})().catch(e => { console.error("FAIL:", e.message, errors); process.exit(1); });
