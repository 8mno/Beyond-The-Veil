// BEYOND THE VEIL - rules for accepting and writing saves (pure, no DOM, so every rule is testable).
(function (root) {
"use strict";
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const finite = n => typeof n === "number" && isFinite(n) && n >= 0;
// Every build since version 2 has written these, so a real save always has them.
const NUMBERS = ["cycle", "souls", "run", "lifetime", "essence", "totalEssence"];

// Is this text a save this build can load? Returns { ok:true } or { ok:false, reason:"unreadable"|"not_a_save"|"newer" }.
function inspect(json, version) {
  let d; try { d = JSON.parse(json); } catch (e) { return { ok:false, reason:"unreadable" }; }
  if (!isObject(d)) return { ok:false, reason:"not_a_save" };
  if (typeof d.v === "number" && d.v > version) return { ok:false, reason:"newer" };
  if (!NUMBERS.every(k => finite(d[k])) || !isObject(d.owned) || !isObject(d.memories) || d.cycle < 1) return { ok:false, reason:"not_a_save" };
  return { ok:true };
}

// May this tab write its game over what is stored? Only the tab that owns the save writes, and only over the exact text it
// last saw. A difference there means something else wrote it (a cached older build ignores ownership).
function canWrite(me, owner, seen, stored) {
  if (owner !== null && owner !== me) return "not_owner";
  return stored === seen ? "ok" : "changed";
}

root.SaveStore = { inspect, canWrite };
if (typeof module !== "undefined" && module.exports) module.exports = root.SaveStore;
})(typeof window !== "undefined" ? window : globalThis);
