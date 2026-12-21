// BEYOND THE VEIL - save integrity helpers (pure, no DOM). Client-side tamper resistance, not security:
// it stops edits to localStorage and console cheats by casual players. A determined person can read this file.
// Real protection needs a server that owns the economy.
(function (root) {
"use strict";
const SIG_SALT = "btv|veil|warden|2g|\u2620";
function sign(str) {   // cyrb53 over salt + data, 53-bit
  const t = SIG_SALT + str.length + "|" + str + "|" + SIG_SALT;
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const finite = n => typeof n === "number" && isFinite(n);
// Numbers that cannot be reached by playing: souls beyond lifetime plus the biggest dowry, essence beyond all essence ever earned.
function plausible(st) {
  if (![st.souls, st.run, st.lifetime, st.essence, st.totalEssence].every(finite)) return false;
  if (st.souls < 0 || st.run < 0 || st.essence < 0) return false;
  if (st.run > st.lifetime * 1.001 + 1) return false;
  if (st.souls > st.lifetime * 1.001 + 2e7 + 1) return false;
  if (st.essence > st.totalEssence) return false;
  return true;
}

root.Integrity = { sign, plausible };
if (typeof module !== "undefined" && module.exports) module.exports = root.Integrity;
})(typeof window !== "undefined" ? window : globalThis);
