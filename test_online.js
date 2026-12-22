// Online mode: browser <-> real server. Usage: JSDOM_PATH=... node test_online.js
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert");
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
const { createServer } = require("./server/server.js"), C = require("./src/core.js");
const srv = createServer({ dataDir:fs.mkdtempSync(path.join(os.tmpdir(), "btv-on-")) });
let n = 0; const ok = m => { n++; console.log("ok -", m); }; const sleep = ms => new Promise(r => setTimeout(r, ms));
srv.listen(0, "127.0.0.1", async () => {
  const base = "http://127.0.0.1:" + srv.address().port;
  const J = async (m, p, b, t) => (await fetch(base + p, { method:m, headers:Object.assign({ "Content-Type":"application/json" }, t ? { Authorization:"Bearer " + t } : {}), body:b ? JSON.stringify(b) : undefined })).json();
  try {
    const reg = await J("POST", "/api/register"), K = "beyondTheVeil_ui_v1";
    const errors = []; const vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(e.message));
    const cheatSave = (() => { const S = C.newState(); S.souls = 1e30; S.lifetime = 1e30; S.run = 1e30; return C.serialize(S); })();
    const dom = new JSDOM(fs.readFileSync("index.html", "utf8"), { runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
      beforeParse(w) {
        w.__VEIL_SERVER = base;
        w.localStorage.setItem(K, JSON.stringify({ token:reg.token, online:true }));
        w.localStorage.setItem("soulHarvest_v2", cheatSave);      // a "cheated" offline save must have no effect online
        w.fetch = (u, o) => fetch(u, o);
        const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
        w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
      } });
    const w = dom.window, $ = id => w.document.getElementById(id);
    await sleep(1200);
    assert.ok(!/e\d\d|Sx|Sp|Oc|No|Dc|Qi/.test($("souls").textContent), "cheated offline save leaked into the online game: " + $("souls").textContent); ok("an edited offline save has no effect online");
    for (let i = 0; i < 15; i++) { $("reap").dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 })); }
    await sleep(2200);
    const srvState = C.deserialize((await J("GET", "/api/state", null, reg.token)).state);
    assert.ok(srvState.souls >= 10 && srvState.souls < 1e4, "server souls " + srvState.souls); ok("taps reach the server and are credited there (" + Math.floor(srvState.souls) + " souls)");
    assert.ok(Math.abs(parseFloat($("souls").textContent) - srvState.souls) < srvState.souls * 0.5 + 5); ok("the screen shows the server's number");
    // a legitimate purchase works; forcing a second, unaffordable one through a disabled button is refused by the server
    w.document.querySelector('[data-tab="reapers"]').dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 })); await sleep(300);
    const buy = () => { const b = w.document.querySelector('[data-act="gen"]'); b.removeAttribute("disabled"); b.dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 })); return sleep(600); };
    await buy(); let owned = C.deserialize((await J("GET", "/api/state", null, reg.token)).state).owned.wisp; assert.strictEqual(owned, 1); ok("a legitimate purchase goes through the server");
    await buy(); owned = C.deserialize((await J("GET", "/api/state", null, reg.token)).state).owned.wisp; assert.strictEqual(owned, 1); ok("forcing a disabled buy button changes nothing: the server refuses it");
    $("greyOpen").click();
    $("greyCanvas").dispatchEvent(new w.KeyboardEvent("keydown", { key:"ArrowRight", bubbles:true })); await sleep(1500);
    const grey = C.deserialize((await J("GET", "/api/state", null, reg.token)).state).grey;
    assert.ok(grey && grey.ash >= 5, "server grey " + JSON.stringify(grey && grey.ash)); ok("sweeping the Grey is carried out by the server");
    assert.ok($("greySub").textContent.includes(grey.ash + " ash")); ok("the Grey screen shows the server's count");
    $("greyClose").click();
    assert.strictEqual(w.Core, undefined); ok("no console handle to the live state");
    assert.ok(JSON.parse(w.localStorage.getItem(K)).online === true && w.localStorage.getItem("soulHarvest_v2") === cheatSave); ok("online play never overwrites the offline save");
    assert.deepStrictEqual(errors, []); ok("no runtime errors"); console.log(n + " online checks passed"); srv.close(); process.exit(0);
  } catch (e) { console.error("FAIL:", e.message); srv.close(); process.exit(1); }
});
