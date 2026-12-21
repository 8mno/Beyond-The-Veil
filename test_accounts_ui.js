// Account screens and Rankings tab in the browser against a real server. Usage: JSDOM_PATH=... node test_accounts_ui.js
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert");
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
const { createServer } = require("./server/server.js");
const srv = createServer({ dataDir:fs.mkdtempSync(path.join(os.tmpdir(), "btv-ui-")) });
let n = 0; const ok = m => { n++; console.log("ok -", m); }; const sleep = ms => new Promise(r => setTimeout(r, ms));
srv.listen(0, "127.0.0.1", async () => {
  const base = "http://127.0.0.1:" + srv.address().port;
  try {
    const errors = []; const vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(e.message));
    const dom = new JSDOM(fs.readFileSync("index.html", "utf8"), { runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
      beforeParse(w) {
        w.fetch = (u, o) => fetch(u, o);
        const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
        w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
      } });
    const w = dom.window, $ = id => w.document.getElementById(id), K = "beyondTheVeil_ui_v1";
    const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 }));
    const prefs = () => JSON.parse(w.localStorage.getItem(K) || "{}");
    const closeStory = async () => { for (let i = 0; i < 5 && !$("modal").hidden && !$("accUser"); i++) { $("mbtns").querySelector("button").click(); await sleep(60); } };
    const btn = txt => Array.from($("mbtns").querySelectorAll("button")).find(b => b.textContent.includes(txt));
    await sleep(600);
    assert.ok(!w.document.querySelector('[data-tab="rankings"]').matches("[aria-selected=true]")); ok("rankings tab exists but is locked while offline");
    click(w.document.querySelector('[data-tab="menu"]')); await sleep(300); click(w.document.querySelector('[data-act="online"]')); await sleep(100);
    assert.ok(!$("modal").hidden && $("accUser") && $("accPass") && /^https:\/\/.+/.test($("srvUrl").value) && $("srvUrl").closest("details")); ok("Play online opens a sheet with the official server already filled in (under Advanced), plus username and password");
    $("srvUrl").value = base; $("accUser").value = "Moonlit"; $("accPass").value = "short"; btn("Create account").click(); await sleep(400);
    assert.ok(!$("modal").hidden && !prefs().online); ok("a weak password keeps the sheet open and stays offline");
    $("accPass").value = "correct horse battery"; btn("Create account").click(); await sleep(900); await closeStory();
    console.log(JSON.stringify(prefs()), $("modal").hidden, Array.from(w.document.querySelectorAll(".toast")).map(t => t.textContent)); assert.ok($("modal").hidden && prefs().online === true && prefs().username === "Moonlit" && /^[a-f0-9]{16}\.[a-f0-9]{64}$/.test(prefs().token)); ok("creating an account signs in and saves the session");
    assert.ok(!/correct horse/.test(w.localStorage.getItem(K))); ok("the password is never stored in the browser");
    for (let i = 0; i < 10; i++) click($("reap")); await sleep(2200);
    click(w.document.querySelector('[data-tab="rankings"]')); await sleep(1200);
    const body = $("tabBody").textContent; assert.ok(/#1 Moonlit \(you\)/.test(body), body.slice(0, 300)); ok("the Rankings tab lists the player as #1 and marks (you)");
    click(w.document.querySelector('[data-tab="menu"]')); await sleep(300);
    assert.ok(/Signed in as Moonlit/.test($("tabBody").textContent)); click(w.document.querySelector('[data-act="logout"]')); await sleep(800);
    assert.strictEqual(prefs().online, false); assert.strictEqual(prefs().token, ""); ok("logging out clears the session and returns to offline play");
    await closeStory();
    click(w.document.querySelector('[data-act="online"]')); await sleep(100);
    $("srvUrl").value = base; $("accUser").value = "moonlit"; $("accPass").value = "wrong password!"; btn("Log in").click(); await sleep(500);
    assert.ok(!$("modal").hidden && !prefs().online); ok("a wrong password is refused");
    $("accPass").value = "correct horse battery"; btn("Log in").click(); await sleep(900); await closeStory();
    assert.ok(prefs().online === true && prefs().username === "Moonlit"); ok("logging back in restores the account");
    assert.deepStrictEqual(errors, []); ok("no runtime errors"); console.log(n + " account UI checks passed"); srv.close(); process.exit(0);
  } catch (e) { console.error("FAIL:", e.message); srv.close(); process.exit(1); }
});
