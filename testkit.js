// Shared helpers for the browser-level tests (jsdom). Not a test file itself.
const fs = require("fs"), path = require("path");
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
const C = require("./src/core.js"), I = require("./src/integrity.js");
const K = "soulHarvest_v2", PKEY = "beyondTheVeil_ui_v1";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// An in-memory localStorage that several pages can share, the way tabs of one browser do.
function sharedStorage(seed) {
  const data = new Map(Object.entries(seed || {}));
  return {
    data, broken:false,
    getItem(k) { return data.has(k) ? data.get(k) : null; },
    setItem(k, v) { if (this.broken) throw new Error("QuotaExceededError"); data.set(k, String(v)); },
    removeItem(k) { data.delete(k); },
    clear() { data.clear(); },
  };
}
function boot(opts) {
  opts = opts || {};
  const errors = []; const vc = new VirtualConsole(); vc.on("jsdomError", e => errors.push(e.message));
  const dom = new JSDOM(fs.readFileSync(path.join(__dirname, "index.html"), "utf8"), {
    runScripts:"dangerously", pretendToBeVisual:true, url:"http://localhost/", virtualConsole:vc,
    beforeParse(w) {
      if (opts.storage) Object.defineProperty(w, "localStorage", { value:opts.storage, configurable:true });
      const noop = new Proxy(function () {}, { get:(t, k) => k === "canvas" ? {} : (k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop(){} }) : noop), apply:() => noop, set:() => true });
      w.HTMLCanvasElement.prototype.getContext = () => noop; w.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
      w.prompt = () => null;
      if (opts.before) opts.before(w);
    } });
  const w = dom.window, $ = id => w.document.getElementById(id);
  const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles:true, detail:0 }));
  const page = {
    dom, w, $, click, errors,
    act(name) { const el = w.document.querySelector(`#tabBody [data-act="${name}"]`); if (el) click(el); return !!el; },
    async settings() { click(w.document.querySelector('[data-tab="menu"]')); await sleep(60); },
    modalTitle() { return $("modal").hidden ? "" : $("mtitle").textContent; },
    async press(label) { const b = [...$("mbtns").children].find(x => x.textContent.includes(label)); if (!b) throw new Error("no button: " + label + " in " + page.modalTitle()); click(b); await sleep(60); },
    toasts() { return $("toasts").textContent; },
    close() { w.close(); },
  };
  return page;
}
function seed(mut) { const S = C.newState(); S.seen.c1 = true; S.skipStory = true; if (mut) mut(S); return S; }
function seedStorage(S, extra) { const raw = C.serialize(S); return sharedStorage(Object.assign({ [K]:raw, [K + ".sig"]:I.sign(raw) }, extra)); }
const encode = obj => Buffer.from(typeof obj === "string" ? obj : JSON.stringify(obj), "utf8").toString("base64");
const stored = (storage, key) => JSON.parse(storage.getItem(key || K));
module.exports = { C, I, K, PKEY, sleep, sharedStorage, boot, seed, seedStorage, encode, stored };
