// The server address is fixed: no stored or page-level override works on a real site. Usage: JSDOM_PATH=... node test_server_lock.js
const assert = require("assert"), fs = require("fs");
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
const OFFICIAL = /DEFAULT_SERVER = "([^"]+)"/.exec(fs.readFileSync("src/ui.js", "utf8"))[1];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const urls = [];
  const vc = new VirtualConsole();
  const dom = new JSDOM(fs.readFileSync("index.html", "utf8"), { runScripts:"dangerously", pretendToBeVisual:true, url:"https://8mno.github.io/Beyond-The-Veil/", virtualConsole:vc,
    beforeParse(w) {
      w.__VEIL_SERVER = "http://evil.example";
      w.localStorage.setItem("beyondTheVeil_ui_v1", JSON.stringify({ server:"http://evil.example", token:"a".repeat(16) + "." + "b".repeat(64), online:true }));
      w.fetch = (u) => { urls.push(String(u)); return Promise.reject(new Error("offline in test")); };
      const noop = new Proxy(function () {}, { get: (t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply: () => noop, set: () => true });
      w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
    } });
  await sleep(1500);
  assert.ok(urls.length > 0, "the stored session should have tried to reach the server");
  assert.ok(urls.every(u => u.startsWith(OFFICIAL + "/")), "every request goes to the official server, got: " + urls.join(", "));
  assert.ok(!urls.some(u => u.includes("evil")), "no override honoured");
  console.log("2 server-lock checks passed"); dom.window.close(); process.exit(0);
})().catch(e => { console.error("FAIL:", e.message); process.exit(1); });
