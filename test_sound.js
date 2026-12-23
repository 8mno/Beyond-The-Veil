// Sound: synthesized, off until a gesture, volume settings persist. Usage: JSDOM_PATH=... node test_sound.js
const assert = require("assert"), fs = require("fs");
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let n = 0; const ok = m => { n++; console.log("ok - " + m); };
(async () => {
  const errors = [], vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(e.message));
  let made = 0, started = 0;
  const param = () => ({ value:0, setValueAtTime(){}, exponentialRampToValueAtTime(){} });
  const node = () => ({ connect(){}, start(){ started++; }, stop(){}, gain:param(), frequency:param(), Q:param() });
  const dom = new JSDOM(fs.readFileSync("index.html", "utf8"), { runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
    beforeParse(w) {
      w.AudioContext = function () { made++; return { currentTime:0, sampleRate:100, state:"running", destination:{}, resume(){}, suspend(){},
        createGain:node, createOscillator:node, createBiquadFilter:node, createBufferSource:node, createBuffer:() => ({ getChannelData:() => new Float32Array(100) }) }; };
      const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
      w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
    } });
  const w = dom.window, $ = id => w.document.getElementById(id), click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 }));
  await sleep(600); assert.strictEqual(made, 0); ok("no audio before the player touches anything");
  w.document.dispatchEvent(new w.Event("pointerdown", { bubbles:true })); assert.strictEqual(made, 1); ok("the first gesture starts it once");
  $("tSettings").click(); await sleep(300); for (let i = 0; i < 6 && !$("modal").hidden; i++) { $("mbtns").children[0].click(); await sleep(60); }
  let before = started; click($("reap")); assert.ok(started > before); ok("reaping makes a sound");
  const act = a => w.document.querySelector(`[data-act="${a}"]`);
  click(act("sfx")); await sleep(300); click(act("sfx")); await sleep(300);        // Medium -> High -> Off
  assert.ok(/Off/.test(act("sfx").textContent)); await sleep(100); before = started; click($("reap")); assert.strictEqual(started, before); ok("Off means silent");
  assert.strictEqual(JSON.parse(w.localStorage.getItem("beyondTheVeil_ui_v1")).sfx, 0); ok("the setting is remembered");
  assert.deepStrictEqual(errors, []); ok("no runtime errors"); console.log(n + " sound checks passed"); process.exit(0);
})().catch(e => { console.error("FAIL:", e.message); process.exit(1); });
