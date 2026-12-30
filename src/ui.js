// BEYOND THE VEIL - UI (Phase 2F: blueprint implementation)
(function () {
"use strict";
const C = Core, ST = Story, Wd = Core.World;
const $ = id => document.getElementById(id);
const KEY = "soulHarvest_v2";
const DEFAULT_SERVER = "https://veil-server-production-54a3cab2.up.railway.app";   // the official server; fixed, there is no setting for it
const PKEY = "beyondTheVeil_ui_v1";   // UI preferences only; never part of the game save
const R = ST.ROMAN;

// ------------------------------------------------------------ ui prefs (separate from the save)
// Every tab shares one stored copy. A tab writes only what it changed itself, so an older tab cannot undo a newer login or setting.
const TOKEN_RE = /^[a-f0-9]{16}\.[a-f0-9]{64}$/, AUTH_KEYS = ["token", "username", "guest"], MAP_KEYS = ["rooms", "intro", "counted"];
function diskP() {   // the stored preferences, keeping only well-formed values; null if unreadable
  let r; try { r = JSON.parse(localStorage.getItem(PKEY)); } catch (e) { return null; }
  if (!r || typeof r !== "object") return null;
  const p = {};
  if ([1, 10, 100, "max"].indexOf(r.qty) >= 0) p.qty = r.qty;
  if (r.motion === "on" || r.motion === "auto") p.motion = r.motion;
  for (const k of MAP_KEYS) if (r[k] && typeof r[k] === "object") p[k] = r[k];
  if (typeof r.firstDay === "string") p.firstDay = r.firstDay;
  if (typeof r.noCount === "boolean") p.noCount = r.noCount;
  for (const k of ["sfx", "music"]) if ([0, 1, 2, 3].indexOf(r[k]) >= 0) p[k] = r[k];
  p.token = typeof r.token === "string" && TOKEN_RE.test(r.token) ? r.token : "";
  p.guest = typeof r.guest === "string" && TOKEN_RE.test(r.guest) ? r.guest : "";
  p.username = typeof r.username === "string" && /^[A-Za-z0-9_]{3,16}$/.test(r.username) ? r.username : "";
  p.online = r.online === true && !!p.token;
  return p;
}
const P = Object.assign({ qty:1, motion:"auto", rooms:{}, intro:{}, sfx:2, music:1, token:"", guest:"", online:false, username:"" }, diskP());
const seenP = {};   // what this tab last read or wrote, to tell its own changes apart
function noteP(keys) { for (const k of keys || Object.keys(P)) seenP[k] = JSON.stringify(P[k]); }
noteP();
const changedP = k => JSON.stringify(P[k]) !== seenP[k];
function saveP() {
  const disk = diskP();
  const auth = AUTH_KEYS.some(changedP);   // token, username and guest belong together
  const out = Object.assign({}, disk);
  for (const k of Object.keys(P)) {
    const mine = !disk || !(k in disk) || changedP(k) || (auth && AUTH_KEYS.indexOf(k) >= 0);
    if (!mine) { if (AUTH_KEYS.indexOf(k) < 0 && k !== "online") P[k] = disk[k]; continue; }   // another tab's login is left alone, not taken over
    const grew = MAP_KEYS.indexOf(k) >= 0 && disk && disk[k] && Object.keys(JSON.parse(seenP[k] || "{}")).every(x => x in P[k]);
    out[k] = grew ? P[k] = Object.assign({}, disk[k], P[k]) : P[k];
  }
  try { localStorage.setItem(PKEY, JSON.stringify(out)); noteP(); } catch (e) { /* ignore */ }
}
function refreshAuth() {   // before acting on the account while offline, use the newest login on this device
  const disk = P.online ? null : diskP();
  if (!disk) return;
  for (const k of AUTH_KEYS) P[k] = disk[k];
  noteP(AUTH_KEYS);
}
function lowMotion() {
  if (P.motion === "on") return true;
  try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
}
function applyMotion() { document.documentElement.classList.toggle("low-motion", lowMotion()); }
applyMotion();

// ------------------------------------------------------------ save integrity
// Client-side tamper resistance, not security: it stops edits to localStorage and console cheats by casual players.
// A determined person can still read this file. Real protection needs a server that owns the economy.
const sign = Integrity.sign, plausible = Integrity.plausible;
function readSlot(k) {
  const raw = localStorage.getItem(k); if (!raw) return null;
  const sig = localStorage.getItem(k + ".sig");
  if (sig !== null && sig !== sign(raw)) return { bad:true };
  const st = C.deserialize(raw);
  return plausible(st) ? { st, raw } : { bad:true };
}
function writeSlot(k, raw) { localStorage.setItem(k, raw); localStorage.setItem(k + ".sig", sign(raw)); }
// ------------------------------------------------------------ one tab owns the offline save (the newest one, until another says "Play here")
const OWNER = KEY + ".owner", TAB = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
let seenRaw = null, paused = false;
const storedRaw = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
// A save from a newer build is never written over, rewritten or taken away from the tab that made it.
const isNewer = raw => !!raw && SaveStore.inspect(raw, C.SAVE_VERSION).reason === "newer";
let newerSave = false;
function newerSheet() {
  urgentSheet({ kicker:"Save check", title:"This save is from a newer version", text:"This page is an older copy of the game, so it has stopped and left your save as it was. Reload to get the newer version.",
    buttons:[{ label:"Reload", cls:"primary plain", keep:true, fn:() => location.reload() }] });
}
function claim() { paused = false; if (isNewer(storedRaw())) return; try { localStorage.setItem(OWNER, TAB); } catch (e) { /* storage blocked: nothing to share */ } }
function mayWrite() {
  if (paused) return false;
  if (newerSave || isNewer(storedRaw())) { newerSheet(); return false; }
  let owner = null; try { owner = localStorage.getItem(OWNER); } catch (e) { return true; }
  const verdict = SaveStore.canWrite(TAB, owner, seenRaw, storedRaw());
  if (verdict === "not_owner") pauseSheet(); else if (verdict === "changed") changedSheet();
  return verdict === "ok";
}
// Replaces whatever is on screen: nothing else may be answered while the save is in question.
function urgentSheet(m) { paused = true; modalQueue.length = 0; modalQueue.push(Object.assign({ esc:-1, focus:0 }, m)); nextModal(); }
function pauseSheet() {
  urgentSheet({ kicker:"Open elsewhere", title:"Playing in another tab", text:"Your game is open in another tab, and this one has stopped so it cannot overwrite it.",
    buttons:[{ label:"Play here", cls:"primary plain", fn:openOffline }] });
}
function changedSheet() {
  let other = null; try { const raw = storedRaw(); other = raw && C.deserialize(raw); } catch (e) { /* unreadable */ }
  urgentSheet({ kicker:"Save check", title:"Your save changed elsewhere",
    html:`<p class="sheet-line">Something else, perhaps an older copy of the game, wrote over the save. Which one do you want?</p><p class="sheet-line">This tab: <b>${saveLine(S)}</b></p><p class="sheet-line">Stored: <b>${other ? saveLine(other) : "no readable save"}</b></p>`,
    buttons:[{ label:"Keep this tab's game", cls:"primary plain", fn:() => { seenRaw = storedRaw(); claim(); save(); } }, { label:"Load the other", cls:"plain", fn:openOffline }] });
}
// Load the offline save afresh and take ownership of it.
function openOffline() { pendingReaps = 0; reapsDuringFlight = 0; greyQueue.length = 0; claim(); S = loadGame(); lastHtml = ""; roomSel = null; resetWatch(); renderTab(true); renderTop(); if (newerSave) newerSheet(); }
let tamperNotice = "";

// ------------------------------------------------------------ state
function loadGame() {
  let cur = null, bak = null;
  seenRaw = storedRaw();
  let spare = null; try { spare = localStorage.getItem(KEY + ".bak"); } catch (e) { /* ignore */ }
  newerSave = isNewer(seenRaw) || isNewer(spare);
  if (newerSave) return C.newState();   // nothing here is played or written
  try { cur = readSlot(KEY); } catch (e) { cur = { bad:true }; }
  try { bak = readSlot(KEY + ".bak"); } catch (e) { bak = null; }
  if (cur && cur.st) { cur.st._offline = C.offline(cur.st, Date.now()); return cur.st; }
  if (cur && cur.bad) {
    try { localStorage.setItem(KEY + ".rejected", localStorage.getItem(KEY) || ""); } catch (e) { /* ignore */ }
    if (bak && bak.st) { tamperNotice = "Your save failed its integrity check. The previous good save was restored."; bak.st._offline = C.offline(bak.st, Date.now()); return bak.st; }
    tamperNotice = "Your save failed its integrity check and could not be restored. A new game was started. Import a backup from Settings if you have one.";
  }
  return C.newState();
}
let S = loadGame();
let pickSpirit = null;
let tab = "reapers", qty = P.qty, lastHtml = "", lastTab = "", roomSel = null;

function save() {
  if (P.online) return true;   // online: the server owns the state; never overwrite the offline save with it
  S.lastSave = Date.now();
  try {
    const raw = C.serialize(S);
    if (!plausible(S)) return false;   // never write numbers that play cannot reach
    if (!mayWrite()) return false;
    try { const prev = readSlot(KEY); if (prev && prev.st) writeSlot(KEY + ".bak", prev.raw); } catch (e) { /* no backup this time */ }
    writeSlot(KEY, raw); seenRaw = raw; return true;
  } catch (e) { return false; }
}

// ------------------------------------------------------------ small view helpers
const ico = (n, c) => `<svg class="icon${c ? " " + c : ""}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
const TAGS = { perm:["PERMANENT", "star"], run:["THIS RUN", "soul"], temp:["TEMPORARY", "clock"] };
const tagHtml = k => k ? `<span class="tag ${k}">${ico(TAGS[k][1])}${TAGS[k][0]}</span>` : "";
const RES_ICON = { essence:"essence", shards:"shard", fragments:"fragment", marks:"mark" };
const RES_NAME = { essence:"Essence", shards:"Shards", fragments:"Fragments", marks:"Marks" };
const exact = n => Math.floor(n).toLocaleString("en-US");
const needMore = c => `Need ${C.fmt(Math.max(0, c - S.souls))} more`;
function card(o) {
  const cost = o.cost != null ? `<span class="card-cost">${o.cost}${o.costNote ? `<small>${o.costNote}</small>` : ""}</span>` : "";
  const head = `<span class="card-head"><span class="card-icon">${ico(o.icon || "soul")}</span><span class="card-title"><span class="card-name">${o.title}${tagHtml(o.tag)}</span>${o.desc ? `<span class="card-desc">${o.desc}</span>` : ""}</span>${cost}</span>`;
  const foot = o.foot ? `<span class="card-foot">${o.foot}</span>` : "";
  const cls = "card " + (o.cls || "");
  if (o.act) return `<button class="${cls}" data-act="${o.act}" data-id="${o.id || ""}"${o.q != null ? ` data-q="${o.q}"` : ""}${o.disabled ? " disabled" : ""}>${head}${foot}</button>`;
  return `<div class="${cls}">${head}${foot}</div>`;
}
const sealedCard = (icon, title, line) => card({ icon:"lock", title, desc:line, cls:"sealed" });
function announce(msg) { const el = $("sr-status"); el.textContent = ""; setTimeout(() => { el.textContent = msg; }, 30); }

// ------------------------------------------------------------ online mode (server-authoritative, Phase 3B)
// Online, the browser holds a view of the server's state. Actions go to the server; the server's answer replaces S.
// The local engine keeps ticking only so numbers move smoothly between syncs.
let inflight = 0, pendingReaps = 0, reapsDuringFlight = 0, srvSpirit = null, srvHollow = null, netDown = false;
async function api(method, path, body) {
  const res = await fetch(serverUrl() + path, { method, headers:Object.assign({ "Content-Type":"application/json" }, P.token ? { Authorization:"Bearer " + P.token } : {}), body:body ? JSON.stringify(body) : undefined });
  let j = {}; try { j = await res.json(); } catch (e) { /* non-json */ }
  return { code:res.status, body:j };
}
function adopt(r) {
  if (!r.body || !r.body.state) return false;
  let st; try { st = C.deserialize(r.body.state); } catch (e) { return false; }
  for (let i = 0; i < reapsDuringFlight; i++) C.reap(st, Date.now());   // keep taps made while the request was in flight
  reapsDuringFlight = 0; if (greyQueue.length) C.sweep(st, greyQueue, Date.now());
  S = st; srvSpirit = S.spirit; srvHollow = S.hollow; lastHtml = "";
  (r.body.events || []).forEach(route);
  return true;
}
function netError(r, e) {
  if (r && r.code === 401) return sessionLost();
  if (!netDown) { netDown = true; toast("Cannot reach the server. Retrying..."); }
}
function sessionLost() {
  const disk = diskP();
  if (disk && disk.online && disk.token !== P.token) {   // another tab holds a newer login: follow it
    for (const k of AUTH_KEYS) P[k] = disk[k];
    noteP(AUTH_KEYS); toast("Your login changed in another tab. Following it."); syncState(); return;
  }
  if (!disk || disk.token === P.token) { if (P.guest === P.token) P.guest = ""; P.token = ""; P.username = ""; }
  P.online = false; saveP(); toast("The server no longer knows this account. Switched to offline play."); openOffline();
}
async function serverCall(method, path, body) {
  inflight++;
  try {
    const r = await api(method, path, body);
    if (/^account_/.test(r.body.error || "")) { if (!netDown) toast("The server cannot read this account. Nothing has been changed; please tell the owner."); netDown = true; return null; }
    if (r.code >= 500 || r.code === 0) throw new Error("server");
    netDown = false; return r;
  }
  catch (e) { netError(null, e); return null; }
  finally { inflight--; }
}
const ERR_TEXT = { too_early:"Reach field 8 first.", cannot_afford:"You cannot afford that.", cannot_buy:"You cannot buy that yet.", not_ready:"That is not ready yet.", too_fast:"Slow down a little.", no_spirit:"The spirit slipped away.", cannot_send:"That journey cannot start." };
// A reply that arrives after this tab went offline, or changed account, must not touch the game on screen.
const leftSession = token => !P.online || P.token !== token;
async function sendAction(body, onOk) {
  const asked = P.token, r = await serverCall("POST", "/api/action", body);
  if (!r || leftSession(asked)) return;
  if (r.code === 401) return netError(r);
  if (r.code === 429) { toast(ERR_TEXT.too_fast); return; }
  adopt(r);
  if (r.body.ok === false && r.body.error && body.a !== "reap" && body.a !== "strike" && body.a !== "sweep") toast(ERR_TEXT[r.body.error] || "The server refused that.");
  if (r.body.ok && onOk) onOk(r.body);
  renderTab(true); renderTop();
}
async function flushReaps() {
  if (!P.online || pendingReaps < 1 || inflight) return;
  const n = Math.min(60, pendingReaps); pendingReaps -= n; reapsDuringFlight = pendingReaps;
  const asked = P.token, r = await serverCall("POST", "/api/action", { a:"reap", n });
  if (leftSession(asked)) return;
  if (r && r.code !== 401 && r.code !== 429) adopt(r); else if (r && r.code === 401) netError(r);
}
async function syncState() {
  if (!P.online || inflight || pendingReaps || greyQueue.length) return;
  const asked = P.token, r = await serverCall("GET", "/api/state");
  if (leftSession(asked)) return;
  if (r && r.code === 401) return netError(r);
  if (r) { adopt(r); renderTab(false); }
}
// Maps UI actions to server actions. Anything not listed here is UI-only.
function onlineBody(a, id) {
  switch (a) {
    case "gen": return { a:"gen", id, q:qty };
    case "click": case "auto": case "skip": return { a };
    case "relic": case "mem": case "room": case "boon": case "ritual": return { a, id };
    case "send": { const sp = Wd.idleExplorers(S).find(x => x.id === pickSpirit) || Wd.idleExplorers(S)[0]; return sp ? { a:"send", id, spirit:sp.id } : null; }
    case "claim": case "quest": return { a, spirit:id };
    default: return undefined;
  }
}
function onlineReaction(a, id, body) {
  if (a === "claim" && body.claimed) {
    const e = Wd.EXP_BY_ID[body.claimed.exp], sp = Wd.SPIRIT_BY_ID[id], g = Object.entries(body.claimed.gain).filter(([, v]) => v).map(([k, v]) => `+${v} ${k}`).join(", ") || "nothing";
    log(`${sp.name} returns (${body.claimed.success ? "success" : "shaken"}): ${g}`, "story");
    showModal({ kicker:`${sp.name}, ${sp.title}`, title:e.name, text:(body.claimed.success ? e.find : `${sp.name} turned back before finding anything certain, shaken but safe.`) + `\n\nReturned with: ${g}.` });
  } else if (a === "quest" && body.quest) {
    const sp = Wd.SPIRIT_BY_ID[id];
    const q = (Wd.QUESTS[id] || []).find(x => x.id === body.quest);
    if (q) { log(`${sp.name}: ${q.title}`, "story"); showModal({ kicker:`${sp.name}, ${sp.title}`, title:q.title, text:q.outro }); }
  } else if (a === "send") { const e = Wd.EXP_BY_ID[id]; toast(`The journey begins. Back in ${C.fmtTime(e.mins * 60)}.`); }
}
const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c]);
// The game talks to one official server. There is no field for it. Only a page served from localhost (tests, local development)
// may point elsewhere, via window.__VEIL_SERVER. This keeps honest players on the real server; it is not a security boundary,
// since anyone can edit a page they run themselves. The real protection is that the server decides everything.
function serverUrl() {
  const h = location.hostname;
  const o = (h === "localhost" || h === "127.0.0.1") && typeof window.__VEIL_SERVER === "string" ? window.__VEIL_SERVER : "";
  return (o || DEFAULT_SERVER).replace(/\/+$/, "");
}
// Anonymous milestone counts, to learn where new players stop. Each is sent once per device, with nothing that says who.
function mayCount() {
  const local = (location.hostname === "localhost" || location.hostname === "127.0.0.1") && typeof window.__VEIL_SERVER === "string";
  return !P.noCount && !navigator.globalPrivacyControl && navigator.doNotTrack !== "1" && (local || location.hostname === "8mno.github.io");
}
function count(name) {
  if (!mayCount() || (P.counted || {})[name]) return;
  (P.counted = P.counted || {})[name] = 1; saveP();
  api("POST", "/api/event", { e:name }).catch(() => {});             // never worth bothering the player about
}
let playedMs = 0;
function countWatch(ms) {
  if (!document.hidden) playedMs += ms;
  if (S.clicks > 0) count("reap");
  if (Object.values(S.owned).some(n => n > 0)) count("harvester");
  if (S.stats.ascensions > 0) count("rebirth");
  if (S.grey && S.grey.field > 1) count("greyfield");
  if (S.grey && S.grey.rebirths > 0) count("greyrebirth");
  if (playedMs >= 5 * 60e3) count("min5");
  if (playedMs >= 15 * 60e3) count("min15");
}
const PRIVACY_LINK = `<a href="privacy.html" target="_blank" rel="noopener" style="color:var(--gold)">Privacy note</a>`;
const AUTH_ERR = { invalid_code:"That name and recovery code do not match.", bad_username:"Usernames are 3 to 16 letters, digits or underscores.", reserved_username:"That name is reserved.", bad_password:"Passwords need 8 to 72 characters and cannot match the username.", username_taken:"That username is taken.", invalid_login:"Wrong username or password.", rate_limited:"Too many tries. Wait a while and try again.", already_has_account:"This account already has a username.", server_full:"The server is full right now." };
const FIELD = "width:100%;min-height:44px;margin-top:6px;padding:8px 10px;border-radius:8px;border:1px solid var(--edge-strong);background:var(--veil);color:var(--ash);font:inherit";
function connectSheet() {
  refreshAuth();
  showModal({
    kicker:"Online mode", title:"Play on a server",
    html:`<p class="sheet-line">Online, the server keeps your progress and your numbers cannot be edited here. It uses a <b>separate account</b>: your offline save is kept untouched and you can switch back at any time. Accounts appear on the Rankings tab.</p>` +
      `<p class="sheet-line"><label for="accUser">Username</label><br><input id="accUser" autocomplete="username" maxlength="16" value="${esc(P.username)}" style="${FIELD}"></p>` +
      `<p class="sheet-line"><label for="accPass">Password</label><br><input id="accPass" type="password" autocomplete="current-password" maxlength="72" style="${FIELD}"></p>` +
      `<p class="sheet-line dim small">There is no email. When you create an account you get a recovery code: keep it, it is the only way back in if you forget your password. ${PRIVACY_LINK}</p>`,
    buttons:[{ label:"Log in", cls:"primary plain", keep:true, fn:() => doConnect("login") }, { label:"Create account", cls:"plain", keep:true, fn:() => doConnect("signup") },
      { label:"Play as guest (not ranked)", cls:"plain", keep:true, fn:() => doConnect("guest") }, { label:"Forgot password?", cls:"plain", fn:recoverSheet }, { label:"Cancel", cls:"plain" }], esc:4, focus:0,
  });
  setTimeout(() => { const i = $("accUser"); if (i) i.focus(); }, 0);
}
async function doConnect(mode) {
  const user = ($("accUser").value || "").trim(), pass = $("accPass").value || "";
  if (mode !== "guest" && (!user || !pass)) { toast("Enter a username and password."); return; }
  refreshAuth();
  const prev = { token:P.token, username:P.username };
  const guest = P.token && !P.username ? P.token : P.guest;   // an account login must not lose the guest's progress
  const reuseGuest = mode === "guest" && !!guest;
  if (reuseGuest) { P.token = guest; P.username = ""; }
  let r0 = null;
  if (!reuseGuest) {
    const path = mode === "login" ? "/api/login" : mode === "signup" ? "/api/signup" : "/api/register";
    const r = await serverCall("POST", path, mode === "guest" ? undefined : { username:user, password:pass });
    if (!r || !r.body.ok) { Object.assign(P, prev); toast(r ? (AUTH_ERR[r.body.error] || "The server refused that.") : "Could not reach that server."); return; }
    P.token = r.body.token; P.username = mode === "guest" ? "" : (r.body.username || user); r0 = r;
  }
  P.guest = mode === "guest" ? P.token : guest;
  save(); P.online = true; saveP(); nextModal();
  if (r0 && r0.body.recovery) codeSheet(r0.body.recovery);
  const asked = P.token, st = await serverCall("GET", "/api/state");
  if (leftSession(asked)) return;
  if (!st || !adopt(st)) { P.online = false; saveP(); toast("The server did not answer. Staying offline."); return; }
  board = null; resetWatch(); toast(P.username ? `Signed in as ${P.username}.` : "Connected as a guest."); renderTab(true); renderTop();
}
function claimSheet() {
  showModal({
    kicker:"Join the rankings", title:"Create your account",
    html:`<p class="sheet-line">Your current progress stays. Choosing a name puts you on the Rankings tab and lets you log in from another device.</p>` +
      `<p class="sheet-line"><label for="accUser">Username</label><br><input id="accUser" autocomplete="username" maxlength="16" style="${FIELD}"></p>` +
      `<p class="sheet-line"><label for="accPass">Password</label><br><input id="accPass" type="password" autocomplete="new-password" maxlength="72" style="${FIELD}"></p>` +
      `<p class="sheet-line dim small">There is no email. You will get a recovery code: keep it, it is the only way back in if you forget your password. ${PRIVACY_LINK}</p>`,
    buttons:[{ label:"Create account", cls:"primary plain", keep:true, fn:doClaim }, { label:"Cancel", cls:"plain" }], esc:1, focus:0,
  });
  setTimeout(() => { const i = $("accUser"); if (i) i.focus(); }, 0);
}
async function doClaim() {
  const user = ($("accUser").value || "").trim(), pass = $("accPass").value || "";
  if (!user || !pass) { toast("Enter a username and password."); return; }
  const r = await serverCall("POST", "/api/account", { username:user, password:pass });
  if (!r || !r.body.ok) { toast(r ? (AUTH_ERR[r.body.error] || "The server refused that.") : "Could not reach the server."); return; }
  const disk = diskP(), others = !!disk && disk.token !== P.token;
  if (disk) P.guest = disk.guest;
  if (P.guest === P.token) P.guest = "";
  P.username = r.body.username;
  if (others) { noteP(["token", "username"]); if (P.guest !== disk.guest) try { localStorage.setItem(PKEY, JSON.stringify(Object.assign(disk, { guest:"" }))); } catch (e) { /* ignore */ } noteP(["guest"]); }
  else saveP();
  board = null; nextModal(); toast(`Account created: ${P.username}.`); renderTab(true);
  if (r.body.recovery) codeSheet(r.body.recovery);
}
function codeSheet(code) {
  showModal({
    kicker:"Keep this safe", title:"Your recovery code",
    html:`<p class="sheet-line">If you forget your password, this code and your username get you back in. It is shown <b>only now</b>. Write it down or save it somewhere private.</p><p class="sheet-line"><input id="recCode" readonly aria-label="Recovery code" value="${esc(code)}" style="${FIELD};text-align:center;letter-spacing:.08em"></p>`,
    buttons:[{ label:"I have saved it", cls:"primary plain" },
      { label:"Copy code", cls:"plain", keep:true, fn:() => { const i = $("recCode"), manual = () => toast("Select the code and copy it."); i.select(); if (navigator.clipboard) navigator.clipboard.writeText(i.value).then(() => toast("Copied."), manual); else manual(); } }], esc:-1, focus:0,
  });
}
function recoverSheet() {
  showModal({
    kicker:"Online mode", title:"Reset your password",
    html:`<p class="sheet-line"><label for="recUser">Username</label><br><input id="recUser" autocomplete="username" maxlength="16" value="${esc(P.username)}" style="${FIELD}"></p>` +
      `<p class="sheet-line"><label for="recIn">Recovery code</label><br><input id="recIn" autocomplete="off" maxlength="40" style="${FIELD}"></p>` +
      `<p class="sheet-line"><label for="recPass">New password</label><br><input id="recPass" type="password" autocomplete="new-password" maxlength="72" style="${FIELD}"></p>`,
    buttons:[{ label:"Reset password", cls:"primary plain", keep:true, fn:doRecover }, { label:"Cancel", cls:"plain" }], esc:1, focus:0,
  });
  setTimeout(() => { const i = $("recUser"); if (i) i.focus(); }, 0);
}
async function doRecover() {
  const username = $("recUser").value.trim(), code = $("recIn").value.trim(), password = $("recPass").value;
  if (!username || !code || !password) { toast("Fill in all three fields."); return; }
  const r = await serverCall("POST", "/api/recover", { username, code, password });
  if (!r || !r.body.ok) { toast(r ? (AUTH_ERR[r.body.error] || "The server refused that.") : "Could not reach the server."); return; }
  refreshAuth(); if (P.token && !P.username) P.guest = P.token;
  P.token = r.body.token; P.username = r.body.username; save(); P.online = true; saveP(); nextModal(); codeSheet(r.body.recovery);
  adopt(r); board = null; resetWatch(); toast(`Password changed. Signed in as ${P.username}.`); renderTab(true); renderTop();
}
function newCodeSheet() {
  showModal({
    kicker:"Account", title:"New recovery code",
    html:`<p class="sheet-line">Your old code will stop working.</p><p class="sheet-line"><label for="codePass">Your password</label><br><input id="codePass" type="password" autocomplete="current-password" maxlength="72" style="${FIELD}"></p>`,
    buttons:[{ label:"Make a new code", cls:"primary plain", keep:true, fn:async () => {
      const r = await serverCall("POST", "/api/recovery-code", { password:$("codePass").value });
      if (!r || !r.body.ok) { toast(r ? (AUTH_ERR[r.body.error] || "The server refused that.") : "Could not reach the server."); return; }
      nextModal(); codeSheet(r.body.recovery);
    } }, { label:"Cancel", cls:"plain" }], esc:1, focus:0,
  });
}
function deleteSheet() {
  showModal({
    kicker:"Account", title:"Delete your account?",
    html:`<p class="sheet-line">Your server progress${P.username ? " and your name on the Rankings" : ""} will be erased for good. Your offline save on this device stays.</p>` +
      (P.username ? `<p class="sheet-line"><label for="delPass">Your password</label><br><input id="delPass" type="password" autocomplete="current-password" maxlength="72" style="${FIELD}"></p>` : ""),
    buttons:[{ label:"Keep my account", cls:"primary plain" }, { label:"Delete for good", cls:"plain", keep:true, fn:doDelete }], esc:0, focus:0,
  });
}
async function doDelete() {
  const r = await serverCall("POST", "/api/delete-account", { password:$("delPass") ? $("delPass").value : "" });
  if (!r || !r.body.ok) { toast(r ? (AUTH_ERR[r.body.error] || "The server refused that.") : "Could not reach the server."); return; }
  nextModal(); if (tab === "rankings") tab = "reapers"; const wasOn = P.online;
  dropSession(true); if (wasOn) openOffline(); board = null; renderTab(true); renderTop(); toast("Account deleted.");
}
async function doLogout() {
  if (await serverCall("POST", "/api/logout", {})) return finishLogout();
  showModal({
    kicker:"Log out", title:"The server cannot be reached",
    text:"You can stay signed in and try again later, or log out on this device only. Logging in again will need your password.",
    buttons:[{ label:"Stay signed in", cls:"primary plain" }, { label:"Log out on this device", cls:"plain", fn:finishLogout }], esc:0, focus:0,
  });
}
// Forget this tab's session (the account is also gone when `erased`). A newer login stored by another tab stays.
function dropSession(erased) {
  const gone = P.token, disk = diskP();
  if (disk) { for (const k of AUTH_KEYS) P[k] = disk[k]; noteP(AUTH_KEYS); }
  const others = P.token !== gone;
  if (!others) { P.token = ""; P.username = ""; }
  if (erased && P.guest === gone) P.guest = "";
  P.online = false; if (others) noteP(["online"]);
  saveP();
}
function finishLogout() {
  if (tab === "rankings") tab = "reapers";
  dropSession(false); openOffline(); board = null; toast("Logged out. Your offline save is back."); renderTab(true); renderTop();
}
// ---- rankings
let board = null, boardAt = 0, boardBusy = false;
async function refreshBoard(force) {
  if (!P.online || boardBusy || (!force && Date.now() - boardAt < 30000)) return;
  boardBusy = true;
  const r = await serverCall("GET", "/api/leaderboard");
  boardBusy = false; boardAt = Date.now();
  if (r && r.body && r.body.ok) { board = r.body; if (tab === "rankings") renderTab(true); }
}
function rankingsHtml() {
  refreshBoard(false);
  let h = `<div class="intro"><b>Rankings.</b> Ordered by New Game+, endings, cycle, then lifetime souls. The server owns every number, so every row is earned.</div>`;
  if (!P.username) h += `<div class="intro">You are playing as a guest and are not listed. Create an account in Settings to join.</div>`;
  if (!board) return h + `<div class="note">Loading the rankings...</div>`;
  if (!board.top.length) return h + `<div class="note">Nobody is ranked yet. Be the first.</div>`;
  for (const r of board.top) {
    h += card({ icon:r.rank === 1 ? "crown" : "soul", title:`#${r.rank} ${esc(r.name)}${r.you ? " (you)" : ""}`, desc:`Cycle ${R[Math.max(1, Math.min(5, r.cycle | 0))]} · ${r.endings | 0} of 3 endings${r.ngPlus ? " · New Game+ " + (r.ngPlus | 0) : ""}`, cost:C.fmt(Number(r.lifetime) || 0), costNote:"lifetime souls", cls:r.you ? "maxed" : "" });
  }
  if (board.me && !board.top.some(r => r.you)) h += `<div class="note">You are ranked #${board.me.rank | 0} of ${board.total | 0}.</div>`;
  else h += `<div class="note">${board.total | 0} ranked player${board.total === 1 ? "" : "s"}.</div>`;
  return h;
}
function goOffline() { if (tab === "rankings") tab = "reapers"; P.online = false; saveP(); board = null; openOffline(); toast("Offline. Your offline save is back."); }
function goOnline() { refreshAuth(); if (P.token) { save(); P.online = true; saveP(); syncState(); toast("Back online."); } else connectSheet(); }

// ------------------------------------------------------------ log / toast / modal
const logLines = [];
function log(msg, cls) {
  logLines.unshift(`<div class="${cls || ""}">&gt; ${msg}</div>`);
  logLines.length = Math.min(logLines.length, 4);
  $("log").innerHTML = logLines.join("");
}
function toast(msg, cls) {
  const t = document.createElement("div");
  t.className = "toast " + (cls || ""); t.textContent = msg;
  $("toasts").appendChild(t);
  setTimeout(() => t.remove(), cls === "story" ? 9000 : 5000);
}
// A modal is {kicker,title,text|html,buttons:[{label,sub,icon,cls,fn,keep}],esc,focus}. `esc` = index of the button Escape presses.
const modalQueue = []; let modalOpen = false, modalOpener = null, curModal = null;
function showModal(m) { modalQueue.push(m); if (!modalOpen) nextModal(); }
function nextModal() {
  const m = modalQueue.shift();
  if (!m) {
    modalOpen = false; curModal = null; $("modal").hidden = true;
    if (modalOpener && modalOpener.isConnected) { try { modalOpener.focus(); } catch (e) { /* ignore */ } }
    modalOpener = null; return;
  }
  if (!modalOpen) modalOpener = document.activeElement;
  modalOpen = true; curModal = m; $("modal").hidden = false;
  $("mkicker").textContent = m.kicker || "";
  $("mtitle").textContent = m.title || "";
  const mt = $("mtext");
  if (m.html) { mt.innerHTML = m.html; mt.classList.add("rich"); } else { mt.textContent = m.text || ""; mt.classList.remove("rich"); }
  const b = $("mbtns"); b.innerHTML = "";
  const btns = m.buttons || [{ label:"Continue" }];
  m.esc = m.esc != null ? m.esc : (btns.length === 1 ? 0 : -1);
  btns.forEach(btn => {
    const el = document.createElement("button");
    el.type = "button";
    if (btn.cls) el.className = btn.cls;
    el.innerHTML = (btn.icon ? `<span class="emblem">${ico(btn.icon)}</span>` : "") + `<span class="btn-copy">${btn.label}${btn.sub ? `<small>${btn.sub}</small>` : ""}</span>`;
    el.onclick = () => { if (btn.fn) btn.fn(); if (!btn.keep && curModal === m) nextModal(); };   // fn may have replaced this sheet
    b.appendChild(el);
  });
  const f = b.children[m.focus != null ? m.focus : 0];
  if (f) f.focus();
}
document.addEventListener("keydown", e => {
  if (!modalOpen || !curModal) return;
  if (e.key === "Escape" && curModal.esc >= 0) { e.preventDefault(); const el = $("mbtns").children[curModal.esc]; if (el) el.click(); }
  else if (e.key === "Tab") {
    const f = Array.from($("mbtns").querySelectorAll("button"));
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
  }
});

// ------------------------------------------------------------ confirmation sheets
function listHtml(a) { return `<ul>${a.map(x => `<li>${x}</li>`).join("")}</ul>`; }
function ascendSheet() {
  if (!C.canAscend(S)) return;
  const gain = C.essenceGain(S), next = C.CYCLES[Math.min(S.cycle + 1, C.FINAL_CYCLE)];
  showModal({
    kicker:`Rebirth · Cycle ${R[S.cycle]} to Cycle ${R[Math.min(S.cycle + 1, C.FINAL_CYCLE)]}`, title:"Be reborn?",
    html:`<p class="sheet-line">The current harvest will end. Your Memories and Essence will remain.</p>` +
      `<p class="sheet-gain">${ico("essence")} You gain <b>${gain} Essence</b> and begin Cycle ${R[S.cycle + 1]}: ${next.name}.</p>` +
      `<div class="sheet-cols"><div class="lost"><h4>${ico("clock")} Lost</h4>${listHtml(["Souls and harvesters", "Scythe upgrades", "Relics", "Ritual cooldowns and active boosts"])}</div>` +
      `<div class="kept"><h4>${ico("star")} Kept</h4>${listHtml(["Essence and Memories", "Sanctuary rooms, spirits and boons", "Trophies and endings"])}</div></div>`,
    buttons:[{ label:"Be reborn", cls:"primary plain", fn:doAscend }, { label:"Stay in this life", cls:"plain" }], esc:1,
  });
}
function doAscend() {
  if (P.online) { sendAction({ a:"ascend" }, () => { flash(); parts.length = 0; resetWatch(); announce("You are reborn."); }); return; }
  if (!C.canAscend(S)) return;
  const gain = C.essenceGain(S);
  C.ascend(S);
  flash(); parts.length = 0; resetWatch();
  log(`You are reborn. +${gain} Essence.`);
  announce(`You are reborn. Gained ${gain} Essence.`);
  save(); drain(); renderTab(true); renderTop();
}
function newGamePlusSheet() {
  showModal({
    kicker:"New Game+", title:"Begin again?",
    html:`<p class="sheet-line">Everything resets except what the Warden has already proven.</p>` +
      `<p class="sheet-gain">${ico("star")} Each ending you have seen grants +50% to everything.</p>` +
      `<div class="sheet-cols"><div class="lost"><h4>${ico("clock")} Lost</h4>${listHtml(["This run and its cycle", "Essence and Memories", "Souls, harvesters, relics"])}</div>` +
      `<div class="kept"><h4>${ico("star")} Kept</h4>${listHtml(["Endings and trophies", "Your Sanctuary"])}</div></div>`,
    buttons:[{ label:"Begin New Game+", cls:"primary plain", fn:newGamePlus }, { label:"Not yet", cls:"plain" }], esc:1, focus:1,
  });
}
function resetSheet() {
  showModal({
    kicker:"Delete all progress", title:"Erase everything?",
    html:`<p class="sheet-line">This deletes every cycle, memory, spirit and ending, and cannot be undone. Export your save first if you might want it back.</p>`,
    buttons:[{ label:"Cancel", cls:"primary plain" }, { label:"Delete everything", cls:"danger plain", fn:() => {
      if (!mayWrite()) return;
      [KEY, KEY + ".sig", KEY + ".bak", KEY + ".bak.sig", PRE, PRE + ".sig"].forEach(k => localStorage.removeItem(k)); seenRaw = null; S = C.newState(); lastHtml = ""; parts.length = 0; resetWatch(); roomSel = null; P.rooms = {}; saveP(); renderTab(true); renderTop();
    } }], esc:0, focus:0,
  });
}

// ------------------------------------------------------------ edicts (a choice at every rebirth)
let edictAsked = "";
function edictSheet() {
  if (!S.edictOffer || S.edict) return;
  const buttons = S.edictOffer.map(id => { const e = C.EDICT_BY_ID[id]; return { label:e.name, sub:e.desc, icon:"crown", cls:"plain", fn:() => pickEdict(id) }; });
  buttons.push({ label:"Decide later", cls:"plain" });
  showModal({ kicker:`Cycle ${R[S.cycle]} begins`, title:"Bind an Edict", text:"Choose one pact for this life. It lasts until your next rebirth, and every pact gives something up. You can decide later from the Harvest panel.", buttons, esc:buttons.length - 1 });
}
function pickEdict(id) {
  if (P.online) { sendAction({ a:"edict", id }, () => { announce("Edict bound."); }); return; }
  if (C.chooseEdict(S, id)) { log(`Edict bound: ${C.EDICT_BY_ID[id].name}.`, "story"); announce("Edict bound."); save(); renderTop(); }
}
function introduce(key, when, text) { if (when && !P.intro[key]) { P.intro[key] = 1; saveP(); toast(text); } }
function introWatch() {
  if (menuOpen || modalOpen) return;
  introduce("goals", S.daily || S.vows, "New: the Goals tab. Optional tasks for extra souls.");
  introduce("hollow", S.hollow, "A Hollow raider! Tap it repeatedly to strike it down.");
  introduce("spirit", S.spirit, "A wandering spirit. Catch it for a gift.");
}
function edictWatch() {
  if (menuOpen) return;
  const key = S.edictOffer && !S.edict ? S.cycle + ":" + S.edictOffer.join() : "";
  if (key && key !== edictAsked && !modalOpen) { edictAsked = key; edictSheet(); }   // waits for any open dialog (rebirth sheet, chapter story) to close first
  const b = $("edict");
  if (S.edict) { const e = C.EDICT_BY_ID[S.edict]; b.hidden = false; b.disabled = true; b.className = "edict-btn"; setHtml("edict", `${ico("crown")}<span><b>Edict: ${e.name}</b><small>${e.desc}</small></span>`, topCache); }
  else if (S.edictOffer) { b.hidden = false; b.disabled = false; b.className = "edict-btn pending"; setHtml("edict", `${ico("crown")}<span><b>Bind an Edict</b><small>Three pacts are waiting. Choose one for this life.</small></span>`, topCache); }
  else b.hidden = true;
}

// ------------------------------------------------------------ story hooks
function showChapter(n) {
  const ch = ST.CHAPTERS[n];
  log(`Cycle ${R[n]}: ${ch.title}`, "story");
  if (S.skipStory) return;
  showModal({ kicker:`Cycle ${R[n]}`, title:ch.title, text:ch.text });
}
const EMBLEM = { redemption:"door", liberation:"break", dominion:"crown" };
function showFinale() {
  const f = ST.FINALE;
  const buttons = C.ENDINGS.map(id => ({
    label:f.choices[id].label, sub:f.choices[id].consequence, icon:EMBLEM[id],
    fn:() => endingSheet(id),
  }));
  buttons.push({ label:"Not yet", cls:"plain" });
  showModal({ kicker:"Cycle V", title:f.title, text:f.text, buttons, esc:buttons.length - 1 });
}
function endingSheet(id) {
  const c = ST.FINALE.choices[id];
  showModal({
    kicker:"Your choice", title:c.label + "?",
    html:`<p class="sheet-gain">${ico(EMBLEM[id])} ${c.consequence}</p><p class="sheet-line">This ending will be recorded. You may return to the Veil afterwards and choose another path.</p>`,
    buttons:[{ label:"Choose this path", cls:"primary plain", fn:() => { if (P.online) sendAction({ a:"ending", id }); else C.chooseEnding(S, id); } }, { label:"Go back", cls:"plain", fn:showFinale }], esc:1, focus:1,
  });
}
function showEnding(id) {
  const e = ST.ENDINGS[id];
  const seen = C.endingsSeen(S);
  showModal({
    kicker:`Ending ${seen} of 3`, title:e.title, text:e.text + (seen < 3 ? "" : "\n\nYou have walked every path."),
    buttons:[
      { label:"Begin New Game+", sub:"Start over. Each ending you have seen grants +50% to everything.", fn:newGamePlusSheet },
      { label:"Remain in the Veil", sub:"Keep playing. You can return and choose differently." },
    ],
  });
}
function handle(e) {
  if (e.type === "greyfind") {
    const f = C.GREY_FINDS.find(x => x.id === e.id); sfx("find"); if (greyOpen) greyNote(`You dug up ${f.name} (+${e.ash} ash)`); return;
  }
  const tune = { ach:"goal", vow:"goal", vowall:"clear", daily:"goal", dailyall:"clear", repelled:"repel", greyfield:"clear" }[e.type];
  if (tune) sfx(tune);
  if (e.type === "greyfield") {
    toast(`Field ${e.field} emptied (+${e.ash} ash)`);
    greyNote(`Under the fog of field ${e.field}: ${e.memory}`);
  } else if (e.type === "daily") {
    toast(`Rite complete: ${C.DAILY_BY_ID[e.id].text} (+${C.fmt(e.souls)} souls)`);
  } else if (e.type === "dailyall") {
    toast(`All Daily Rites complete (+${C.fmt(e.souls)} souls)`);
  } else if (e.type === "repelled") {
    toast(`Hollow struck down (+${C.fmt(e.souls)} souls)`);
  } else if (e.type === "vow") {
    const v = C.VOW_BY_ID[e.id];
    toast(`Vow kept: ${v.text} (+${C.fmt(e.souls)} souls)`);
  } else if (e.type === "vowall") {
    toast(`All vows kept (+${C.fmt(e.souls)} souls)`);
  } else if (e.type === "ach") {
    const a = C.ACH.find(x => x.id === e.id);
    toast(`Trophy: ${a.name}`);
  } else if (e.type === "story") {
    if (e.key[0] === "c") showChapter(parseInt(e.key.slice(1), 10));
    else {
      const [c, i] = e.key.slice(1).split("_").map(Number);
      const text = ST.FRAGMENTS[c][i];
      log(text, "story");
      if (!S.skipStory) toast(text, "story");
    }
  } else if (e.type === "finale") {
    log("The Veil is within reach.", "story"); showFinale();
  } else if (e.type === "ending") {
    showEnding(e.id);
  }
}
// The two games keep their events apart: while the title screen or the Grey is up, the idle game's pop-ups wait.
let held = [];
function route(e) { if (!e.type.startsWith("grey") && menuOpen) held.push(e); else handle(e); }
function drain() {
  const q = held.concat(S.queue.splice(0)); held = [];
  q.forEach(route);
}

// ------------------------------------------------------------ actions
function flash() { if (lowMotion()) return; const f = $("flash"); f.classList.add("on"); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove("on"))); }
function ascend() { ascendSheet(); }
function newGamePlus() {
  if (P.online) { sendAction({ a:"ngplus" }, () => { flash(); parts.length = 0; tab = "reapers"; resetWatch(); roomSel = null; log(ST.NEWGAME, "story"); toast("New Game+ begun."); }); return; }
  S = C.newGamePlus(S);
  flash(); parts.length = 0; lastHtml = ""; tab = "reapers"; resetWatch(); roomSel = null;
  log(ST.NEWGAME, "story"); toast("New Game+ begun.");
  save();
}
function bulkCost(g, q) {
  const n0 = S.owned[g.id] || 0; let total = 0, k = 0, budget = S.souls;
  if (q === "max") {
    for (; k < 2000; k++) { const c = C.genCost(S, g, n0 + k); if (total + c > budget) break; total += c; }
    return { k, total };
  }
  for (; k < q; k++) total += C.genCost(S, g, n0 + k);
  return { k:q, total };
}
// Exact souls/sec change if `k` more of generator g were owned (milestone doublings included). Restores state afterwards.
function rateDelta(g, k) {
  if (k < 1) return 0;
  const now = Date.now(), had = Object.prototype.hasOwnProperty.call(S.owned, g.id), n = S.owned[g.id], before = C.sps(S, now);
  S.owned[g.id] = (n || 0) + k;
  let after; try { after = C.sps(S, now); } finally { if (had) S.owned[g.id] = n; else delete S.owned[g.id]; }
  return after - before;
}
function relicDelta(r) {
  const now = Date.now(), before = C.sps(S, now);
  S.relics[r.id] = true;
  let after; try { after = C.sps(S, now); } finally { delete S.relics[r.id]; }
  return after - before;
}
function exportSave() {
  const s = btoa(unescape(encodeURIComponent(C.serialize(S))));
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(() => toast("Save copied to clipboard."), () => prompt("Copy your save:", s));
  else prompt("Copy your save:", s);
}
const PRE = KEY + ".preimport";
const IMPORT_ERR = { unreadable:"That save could not be read.", not_a_save:"That is not a Beyond the Veil save.", newer:"That save comes from a newer version of the game. Reload the page and try again." };
function importSave() {
  const text = prompt("Paste your save:");
  if (!text) return;
  let st;
  try {
    const json = decodeURIComponent(escape(atob(text.trim())));
    const seen = SaveStore.inspect(json, C.SAVE_VERSION);
    if (!seen.ok) { toast(IMPORT_ERR[seen.reason]); return; }
    st = C.deserialize(json);
  } catch (e) { toast(IMPORT_ERR.unreadable); return; }
  if (!plausible(st)) { toast("That save failed its integrity check."); return; }
  replaceSheet({ kicker:"Import save", title:"Replace your save?", next:st, label:"Replace it", done:"Save loaded. The old one is kept in Settings." });
}
const saveLine = s => `Cycle ${R[s.cycle] || s.cycle} · ${C.fmt(s.lifetime)} lifetime souls · ${s.stats.ascensions} rebirths · ${C.endingsSeen(s)} endings`;
// Shows both saves and, only on confirmation, swaps them. The one being replaced is stored first, or nothing changes.
function replaceSheet(o) {
  const old = o.label === "Replace it" ? keptSave() : null;
  showModal({
    kicker:o.kicker, title:o.title,
    html:`<p class="sheet-line">Now: <b>${saveLine(S)}</b></p><p class="sheet-line">Becomes: <b>${saveLine(o.next)}</b></p><p class="sheet-line dim small">Your current save is kept aside, and you can restore it from Settings.</p>` + (old ? `<p class="sheet-line dim small">Kept copy to be overwritten: <b>${saveLine(old)}</b></p>` : ""),
    buttons:[{ label:"Keep my current save", cls:"primary plain" }, { label:o.label, cls:"danger plain", fn:() => swapSave(o.next, o.done) }], esc:0, focus:0,
  });
}
function swapSave(next, done) {
  if (P.online || !mayWrite()) return;
  try { S.lastSave = Date.now(); writeSlot(PRE, C.serialize(S)); }
  catch (e) { toast("Nothing changed: a safety copy of your current save could not be stored."); return; }
  S = next; S.lastSave = Date.now(); lastHtml = ""; resetWatch();
  toast(save() ? done : "Loaded, but it could not be stored on this device.");
  renderTab(true); renderTop();
}
function keptSave() { try { const k = readSlot(PRE); return k && k.st || null; } catch (e) { return null; } }
function restoreSave() {
  const kept = keptSave();
  if (kept) replaceSheet({ kicker:"Restore", title:"Restore the earlier save?", next:kept, label:"Restore it", done:"Earlier save restored." });
}
function setTab(id) { tab = id; renderTab(true); renderTabs(); }

function act(el) {
  const a = el.dataset.act, id = el.dataset.id, now = Date.now();
  if (["gen", "click", "relic", "mem", "room", "boon", "ritual", "send", "claim"].indexOf(a) >= 0) sfx("buy");
  if (P.online) {
    const body = onlineBody(a, id);
    if (body === null) return;
    if (body) { sendAction(body, b => onlineReaction(a, id, b)); return; }
    if (a === "save" || a === "export" || a === "import" || a === "restore" || a === "reset") { toast("Not available online: the server keeps your save."); return; }
  }
  switch (a) {
    case "gen": {
      const g = C.GEN_BY_ID[id];
      const q = qty === "max" ? "max" : qty;
      if (q === "max") C.buyGenMany(S, id, "max");
      else if (S.souls >= bulkCost(g, q).total) C.buyGenMany(S, id, q);
      break;
    }
    case "click": C.buyClick(S); break;
    case "relic": C.buyRelic(S, id); break;
    case "mem": C.buyMemory(S, id); break;
    case "room": if (Wd.restoreRoom(S, id)) { announce(`${Wd.ROOM_BY_ID[id].name} restored.`); } break;
    case "boon": Wd.buyBoon(S, id); break;
    case "pick": pickSpirit = id; break;
    case "goroom": roomSel = id; P.rooms[id] = 1; saveP(); break;
    case "gotab": setTab(id); return;
    case "send": {
      const sp = Wd.idleExplorers(S).find(x => x.id === pickSpirit) || Wd.idleExplorers(S)[0];
      if (sp && Wd.startExpedition(S, id, sp.id, now)) {
        const e = Wd.EXP_BY_ID[id];
        log(`${sp.name} departs: ${e.name}.`); toast(`${sp.name} departs for the ${Wd.REGION_INFO[e.region].name}. Back in ${C.fmtTime(e.mins * 60)}.`); save();
      }
      break;
    }
    case "claim": { const r = Wd.claimExpedition(S, id, now); if (r) { const g = Object.entries(r.gain).filter(([, v]) => v).map(([k, v]) => `+${v} ${k}`).join(", ") || "nothing"; log(`${r.spirit.name} returns (${r.success ? "success" : "shaken"}): ${g}`, "story"); save(); showModal({ kicker:`${r.spirit.name}, ${r.spirit.title}`, title:r.exp.name, text:(r.success ? r.exp.find : `${r.spirit.name} turned back before finding anything certain, shaken but safe.`) + `\n\nReturned with: ${g}.` }); } break; }
    case "quest": { const q = Wd.completeQuest(S, id); if (q) { const sp = Wd.SPIRIT_BY_ID[id]; log(`${sp.name}: ${q.title}`, "story"); save(); showModal({ kicker:`${sp.name}, ${sp.title}`, title:q.title, text:q.outro }); } break; }
    case "ritual": C.useRitual(S, id, now); break;
    case "qty": qty = el.dataset.q === "max" ? "max" : parseInt(el.dataset.q, 10); P.qty = qty; saveP(); break;
    case "auto": S.autoOn = !S.autoOn; break;
    case "save": toast(save() ? "Saved." : "Could not save (storage blocked?)."); break;
    case "export": exportSave(); break;
    case "import": importSave(); break;
    case "restore": restoreSave(); break;
    case "skip": S.skipStory = !S.skipStory; break;
    case "sfx": case "music": P[a] = (P[a] + 1) % 4; saveP(); initAudio(); applyVolume(); sfx("buy"); break;
    case "motion": P.motion = P.motion === "on" ? "auto" : "on"; saveP(); applyMotion(); break;
    case "ngplus": newGamePlusSheet(); break;
    case "reset": resetSheet(); break;
    case "online": connectSheet(); break;
    case "claimname": claimSheet(); break;
    case "logout": doLogout(); return;
    case "newcode": newCodeSheet(); break;
    case "counting": P.noCount = !P.noCount; saveP(); renderTab(true); break;
    case "delaccount": deleteSheet(); break;
    case "privacy": window.open("privacy.html", "_blank", "noopener"); break;
    case "gooffline": goOffline(); break;
    case "goonline": goOnline(); break;
  }
  renderTab(true); renderTop();
}

// ------------------------------------------------------------ tab content
const TABS = [
  { id:"reapers",   label:"Harvesters", icon:"spirit",   open:() => true },
  { id:"goals",     label:"Goals",      icon:"mark",     open:() => !!(S.daily || S.vows), hint:"Daily rites appear after your first 500 souls; vows after your first rebirth." },
  { id:"relics",    label:"Relics",     icon:"relic",    open:() => C.unlocked(S, "relics"),  hint:"Relics stir after your first rebirth." },
  { id:"memories",  label:"Memories",   icon:"memory",   open:() => S.cycle >= 2,             hint:"Memories return after your first rebirth." },
  { id:"rituals",   label:"Rituals",    icon:"ritual",   open:() => C.unlocked(S, "rituals"), hint:"Rituals awaken in Cycle III." },
  { id:"sanctuary", label:"Sanctuary",  icon:"region",   open:() => true },
  { id:"chronicle", label:"Chronicle",  icon:"fragment", open:() => true },
  { id:"rankings",  label:"Rankings",   icon:"crown",    open:() => P.online,                 hint:"Rankings need online play. Connect in Settings." },
  { id:"trophies",  label:"Legacies",   icon:"star",     open:() => true },
  { id:"menu",      label:"Settings",   icon:"sliders",  open:() => true },
];

function vowsHtml() {
  if (!S.vows) return "";
  let h = `<h3>Vows of this life</h3><div class="note">Optional. Each vow kept pays ${C.VOW_MIN} minutes of souls; keeping all three pays ${C.VOW_ALL_MIN} more. New vows are sworn at every rebirth.</div>`;
  for (const e of S.vows.list) {
    const v = C.VOW_BY_ID[e.id];
    h += card({ icon:e.done ? "check" : "mark", title:v.text, tag:"run", cost:e.done ? "Kept" : `${e.p}/${v.n}`, cls:e.done ? "sealed" : "",
      foot:e.done ? `<span class="gain">Paid ${C.VOW_MIN} min of souls</span>` : `<span>Reward ${C.VOW_MIN} min of souls</span>` });
  }
  return h;
}
function dailyHtml() {
  if (!S.daily) return "";
  const left = Math.max(0, ((S.daily.day + 1) * 86400000 - Date.now()) / 1000);
  let h = `<h3>Daily Rites</h3><div class="note">Each pays ${C.DAILY_MIN} minutes of souls; all three pay ${C.DAILY_ALL_MIN} more. New rites in ${Math.floor(left / 3600)}h ${Math.floor(left % 3600 / 60)}m. Missing a day costs nothing.</div>`;
  for (const e of S.daily.list) {
    const v = C.DAILY_BY_ID[e.id];
    h += card({ icon:e.done ? "check" : "clock", title:v.text, cost:e.done ? "Done" : `${e.p}/${v.n}`, cls:e.done ? "sealed" : "" });
  }
  return h;
}
function goalsHtml() {
  return `<div class="intro"><b>Goals</b> are optional. They pay extra souls and nothing is lost by skipping them.</div>` + dailyHtml() + vowsHtml();
}
function reapersHtml() {
  let h = `<div class="intro">${tagHtml("run")} <b>Harvesters</b> and your scythe work for this life only. They are lost when you are reborn.</div>`;
  h += `<div class="qty" role="group" aria-label="Buy quantity">${[1, 10, 100, "max"].map(q => `<button type="button" data-act="qty" data-q="${q}" aria-pressed="${q === qty}">${q === "max" ? "Max" : "x" + q}</button>`).join("")}</div>`;
  const cc = C.clickCost(S);
  h += card({ act:"click", icon:"relic", title:`Sharper Scythe`, desc:`Level ${S.clickLevel}. +1 base reaping power.`, cost:C.fmt(cc), costNote:"souls", disabled:S.souls < cc,
    foot:S.souls < cc ? `<span class="need">${needMore(cc)}</span>` : `<span class="gain">Reaping power +1</span>` });
  for (const g of C.GENS) {
    if (!C.genVisible(S, g)) continue;
    const n = S.owned[g.id] || 0, b = bulkCost(g, qty);
    const afford = qty === "max" ? b.k >= 1 : S.souls >= b.total;
    const k = qty === "max" ? Math.max(1, b.k) : qty;
    const price = qty === "max" ? (b.k ? b.total : C.genCost(S, g)) : b.total;
    const each = g.sps * C.genMult(S, g) * C.globalMult(S);
    const nm = C.MILESTONES.find(m => m > n);
    const d = rateDelta(g, k);
    h += card({ act:"gen", id:g.id, icon:"h-" + g.id, title:`${g.name} <span class="dim small">owned ${n}</span>`, desc:g.desc,
      cost:C.fmt(price), costNote:qty === "max" ? (b.k ? `buy ${b.k}` : "buy 1") : `buy ${qty}`, disabled:!afford,
      foot:`<span class="gain">+${C.fmt(d)} souls/sec</span><span>${C.fmt(each)}/s each${nm ? ` · x2 at ${nm}` : ""}</span>` +
        (afford ? "" : `<span class="need">${needMore(price)}</span>`) });
  }
  return h;
}
function relicsHtml() {
  const vis = C.RELICS.filter(r => C.relicVisible(S, r)).sort((a, b) => a.cost - b.cost);
  const have = C.RELICS.filter(r => S.relics[r.id]).length;
  let h = `<div class="intro">${tagHtml("run")} <b>Relics</b> are lost when you are reborn. Owned this life: ${have}</div>`;
  if (!vis.length) return h + `<div class="note">No relics within reach. Own more harvesters and keep harvesting.</div>`;
  for (const r of vis.slice(0, 10)) {
    const aff = S.souls >= r.cost;
    const d = r.click ? 0 : relicDelta(r);
    h += card({ act:"relic", id:r.id, icon:"relic", title:r.name, desc:r.desc, cost:C.fmt(r.cost), costNote:"souls", disabled:!aff,
      foot:(r.click ? `<span class="gain">Reaping power x${r.mult}</span>` : `<span class="gain">+${C.fmt(d)} souls/sec</span>`) + (aff ? "" : `<span class="need">${needMore(r.cost)}</span>`) });
  }
  if (vis.length > 10) h += `<div class="note">${vis.length - 10} more relics are hidden in the dark.</div>`;
  return h;
}
function memoriesHtml() {
  let h = `<div class="intro">${tagHtml("perm")} <b>Memories</b> survive rebirth. Essence: <b>${S.essence}</b></div>`;
  if (S.totalEssence === 0) return h + `<div class="note">Complete your first life to earn Essence.</div>`;
  for (const m of C.MEMORIES) {
    const lv = C.memLevel(S, m.id), max = lv >= m.max;
    if (!C.memAvailable(S, m)) { h += sealedCard("lock", m.name, `Unlocks in Cycle ${R[m.req]}`); continue; }
    const c = C.memCost(S, m);
    h += card({ act:"mem", id:m.id, icon:"memory", title:m.name, tag:"perm", desc:m.desc, cost:max ? "MAX" : c, costNote:max ? "" : "Essence", disabled:max || S.essence < c, cls:max ? "maxed" : "",
      foot:`<span>Level ${lv} of ${m.max}</span>` + (!max && S.essence < c ? `<span class="need">Need ${c - S.essence} more Essence</span>` : "") });
  }
  return h;
}
function ritualsHtml() {
  const now = Date.now();
  let h = `<div class="intro">${tagHtml("temp")} <b>Rituals</b> grant short boosts, then rest on a cooldown. They reset when you are reborn.</div><h3>Rituals</h3>`;
  for (const r of C.RITUALS) {
    if (S.cycle < r.unlock) { h += sealedCard("lock", r.name, `Unlocks in Cycle ${R[r.unlock]}`); continue; }
    const left = C.ritualLeft(S, r, now), ready = C.ritualReady(S, r, now);
    h += card({ act:"ritual", id:r.id, icon:"ritual", title:r.name, tag:"temp", desc:r.desc, cost:ready ? "Ready" : C.fmtTime(left), costNote:ready ? "" : "until ready", disabled:!ready,
      foot:`<span>Cooldown ${C.fmtTime(C.ritualCd(S, r))}</span>` });
  }
  h += `<h3>Servants</h3>`;
  if (S.cycle < 4) h += `<div class="note">Servants answer in Cycle IV.</div>`;
  else if (!C.unlocked(S, "automation")) h += `<div class="note">Learn "Hollow Servants" in Memories to auto-buy harvesters.</div>`;
  else h += card({ act:"auto", icon:"spirit", title:"Auto-buy harvesters", desc:`Buys the best-value harvester every ${6 - 1.5 * C.memLevel(S, "servant2")}s`, cost:S.autoOn ? "ON" : "OFF" });
  return h;
}
function resStripHtml() {
  const w = S.world, out = [];
  if (S.totalEssence) out.push(["essence", S.essence]);
  if (w.shards || w.fragments || w.marks || Wd.roomUnlocked(S, "board")) { out.push(["shards", w.shards]); out.push(["fragments", w.fragments]); out.push(["marks", w.marks]); }
  return out.map(([k, v]) => `<span title="${RES_NAME[k]}">${ico(RES_ICON[k])}<span class="sr-only">${RES_NAME[k]}</span><b>${v}</b> ${RES_NAME[k]}</span>`).join("");
}

// ---- Sanctuary: rooms as alcoves
const ROOM_ICON = { chamber:"soul", archive:"memory", quarters:"spirit", ritual:"ritual", board:"expedition", map:"region" };
function returnedCount() { return S.world.expeditions.filter(a => Wd.expeditionLeft(S, a.spirit, Date.now()) <= 0).length; }
function roomAttention(id) {
  const now = Date.now();
  if (!Wd.roomUnlocked(S, id)) return Wd.roomAvailable(S, id) && S.essence >= Wd.ROOM_BY_ID[id].cost ? 1 : 0;
  switch (id) {
    case "chamber": return Wd.BOONS.filter(b => { const c = Wd.boonCost(S, b.id); return c != null && S.world[b.res] >= c; }).length;
    case "archive": return C.MEMORIES.filter(m => C.memAvailable(S, m) && C.memLevel(S, m.id) < m.max && S.essence >= C.memCost(S, m)).length;
    case "quarters": return Wd.SPIRITS.filter(sp => S.world.spirits[sp.id]).filter(sp => { const p = Wd.questProgress(S, sp.id); return p && p.ready; }).length;
    case "ritual": return C.RITUALS.filter(r => S.cycle >= r.unlock && C.ritualReady(S, r, now)).length;
    case "board": return returnedCount();
    default: return 0;
  }
}
const attentionTotal = () => Wd.ROOMS.reduce((n, r) => n + roomAttention(r.id), 0);
function defaultRoom() {
  for (const id of ["board", "quarters", "chamber", "archive", "ritual"]) if (Wd.roomUnlocked(S, id) && roomAttention(id)) return id;
  return "chamber";
}
function roomNavHtml(cur) {
  let h = `<nav class="rooms" aria-label="Sanctuary rooms">`;
  for (const r of Wd.ROOMS) {
    const rest = Wd.roomUnlocked(S, r.id), av = Wd.roomAvailable(S, r.id), att = roomAttention(r.id);
    const state = rest ? (P.rooms[r.id] ? "Restored" : "New") : av ? `${r.cost} Essence` : `Cycle ${R[r.cycle]}`;
    h += `<button type="button" data-act="goroom" data-id="${r.id}" class="${rest || av ? "" : "sealed"}" aria-current="${r.id === cur}">` +
      `${ico(rest || av ? ROOM_ICON[r.id] : "lock")}<b>${r.name}</b><small>${state}${rest || av ? "" : " · sealed"}</small>` +
      (att ? `<span class="badge" aria-hidden="true">${att}</span><span class="sr-only">${att} to attend to</span>` : "") + `</button>`;
  }
  return h + `</nav>`;
}
function resourceCards() {
  const w = S.world, info = {
    essence:["Earned by rebirth, quests and expeditions. Buys Memories and restores rooms.", S.essence],
    shards:["Found on expeditions and quests. Buys Whispered Names.", w.shards],
    fragments:["Found on expeditions. Buys Vigil Lanterns.", w.fragments],
    marks:["Rare. Found at the Pale Citadel. Buys the Warden's Seal.", w.marks],
  };
  return Object.keys(info).map(k => card({ icon:RES_ICON[k], title:RES_NAME[k], desc:info[k][0], cost:info[k][1], tag:"perm" })).join("");
}
function boonCards() {
  return Wd.BOONS.map(b => {
    const lv = Wd.boonLevel(S, b.id), c = Wd.boonCost(S, b.id), max = c == null, have = S.world[b.res];
    return card({ act:"boon", id:b.id, icon:RES_ICON[b.res], title:b.name, tag:"perm", desc:b.desc, cost:max ? "MAX" : c, costNote:max ? "" : Wd.RES_LABEL[b.res], disabled:max || have < c, cls:max ? "maxed" : "",
      foot:`<span>Level ${lv} of ${b.costs.length}</span>` + (!max && have < c ? `<span class="need">Need ${c - have} more ${Wd.RES_LABEL[b.res]}</span>` : "") });
  }).join("");
}
function chamberRoom() {
  const p = C.progress(S);
  return `<p class="note">Where Vael rests between harvests. Restored rooms, spirits and boons survive rebirth.</p>` +
    card({ icon:"soul", title:`Cycle ${R[S.cycle]}: ${C.CYCLES[S.cycle].name}`, desc:`Lifetime souls ${C.fmt(S.lifetime)} · Rebirths ${S.stats.ascensions}`, foot:`<span>${Math.floor(p * 100)}% of this cycle's goal</span>` }) +
    `<h3>Resources</h3>` + resourceCards() + `<h3>Boons</h3>` + boonCards();
}
function linkRoom(r, tabId, what, count) {
  return `<p class="note">${r.desc}</p>` + card({ act:"gotab", id:tabId, icon:ROOM_ICON[r.id], title:`Open ${what}`, desc:count ? `${count} ready to attend to.` : "Nothing needs attention right now.", cost:"Open" });
}
function spiritCards() {
  const met = Wd.SPIRITS.filter(sp => S.world.spirits[sp.id]);
  if (!met.length) return `<div class="note">No spirit has chosen to stay. Not yet.</div>`;
  const now = Date.now();
  return met.map(sp => {
    const p = Wd.questProgress(S, sp.id), away = Wd.expeditionActive(S, sp.id);
    const left = away ? Wd.expeditionLeft(S, sp.id, now) : 0;
    const pill = away ? (left > 0 ? `<span class="status-pill away">AWAY · ${C.fmtTime(left)}</span>` : `<span class="status-pill ready">RETURNED</span>`) : `<span class="status-pill">AT THE SANCTUARY</span>`;
    let body = `<div class="card spirit-card"><div class="card-head"><span class="portrait">${ico("spirit")}</span><span class="card-title"><span class="card-name">${sp.name}</span><span class="card-desc">${sp.title}${sp.explorer ? " · explorer" : ""}</span>${pill}</span></div>`;
    if (!p) body += `<span class="card-foot"><span>${sp.explorer ? "Willing to travel beyond the Veil." : "Their story is told, for now."}</span></span></div>`;
    else {
      const t = p.quest.req.t;
      const lbl = { caught:"spirits caught", lifetime:"lifetime souls", cycle:"cycle reached", rooms:"rooms restored" }[t];
      const have = t === "cycle" ? R[Math.min(p.have, 5)] : (p.need >= 1000 ? C.fmt(p.have) : Math.min(p.have, p.need));
      const need = t === "cycle" ? R[p.need] : (p.need >= 1000 ? C.fmt(p.need) : p.need);
      const ratio = Math.max(0, Math.min(1, t === "cycle" ? p.have / p.need : p.have / p.need));
      body += `<span class="card-foot"><span><b>${p.quest.title}</b> · ${lbl}: ${have} / ${need}</span></span>` +
        `<div class="bar thin" role="progressbar" aria-label="${p.quest.title}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(ratio * 100)}"><i style="width:${(ratio * 100).toFixed(0)}%"></i></div>` +
        `<p class="note" style="font-style:italic;padding-bottom:4px">${p.quest.intro}</p></div>` +
        card({ act:"quest", id:sp.id, icon:"spirit", title:p.ready ? `Speak with ${sp.name}` : "Not yet", desc:p.ready ? p.quest.title : "Keep going. Their story waits.", disabled:!p.ready });
      return body;
    }
    return body;
  }).join("");
}
function riskHtml(r) { const pc = Math.round(r * 100), k = r <= 0.15 ? "low" : r <= 0.3 ? "mid" : "high"; return `<span class="risk ${k}">${k === "low" ? "Low" : k === "mid" ? "Medium" : "High"} risk (${pc}%)</span>`; }
function rewardHtml(rw) { return Object.entries(rw).map(([k, v]) => `<span>${ico(RES_ICON[k])}${v} ${RES_NAME[k]}</span>`).join(""); }
const clock = t => new Date(t).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" });
function expeditionCards() {
  const now = Date.now();
  let h = `<div class="intro"><b>How expeditions work.</b> Time keeps passing while the game is closed. A spirit is never lost: a failed trip returns with a quarter of the reward.</div>`;
  for (const a of S.world.expeditions) {
    const e = Wd.EXP_BY_ID[a.id], sp = Wd.SPIRIT_BY_ID[a.spirit], left = Wd.expeditionLeft(S, a.spirit, now), total = e.mins * 60000, start = a.end - total;
    const ratio = Math.max(0, Math.min(1, (now - start) / total));
    const meta = `<div class="exp-meta">${riskHtml(e.risk)}${rewardHtml(e.reward)}</div>`;
    if (left > 0) h += `<div class="card exp-card"><div class="card-head"><span class="card-icon">${ico("expedition")}</span><span class="card-title"><span class="card-name">${e.name}</span><span class="card-desc">${sp.name} is away in the ${Wd.REGION_INFO[e.region].name}.</span><span class="status-pill away">AWAY</span></span></div>` +
      `<div class="exp-times"><span>Departed ${clock(start)}</span><span>${C.fmtTime(left)} remaining</span></div>` +
      `<div class="bar thin" role="progressbar" aria-label="${e.name}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(ratio * 100)}"><i style="width:${(ratio * 100).toFixed(0)}%"></i></div>${meta}</div>`;
    else h += card({ act:"claim", id:a.spirit, icon:"expedition", title:e.name, desc:`${sp.name} is back. Hear what they found.`, cost:"Returned", costNote:"collect", foot:`<span class="status-pill ready">RETURNED</span>` });
  }
  const idle = Wd.idleExplorers(S);
  if (!idle.some(x => x.id === pickSpirit)) pickSpirit = idle.length ? idle[0].id : null;
  const who = idle.find(x => x.id === pickSpirit) || idle[0];
  if (idle.length > 1) h += `<div class="qty" role="group" aria-label="Choose who to send">${idle.map(x => `<button type="button" data-act="pick" data-id="${x.id}" aria-pressed="${x.id === pickSpirit}">${x.name}</button>`).join("")}</div>`;
  if (!idle.length) h += `<div class="note">${S.world.expeditions.length ? "All explorers are away." : "No explorer has joined the Sanctuary yet."}</div>`;
  else {
    h += `<h3>Available journeys</h3>`;
    for (const e of Wd.availableExpeditions(S)) {
      h += `<button class="card exp-card" data-act="send" data-id="${e.id}"><span class="card-head"><span class="card-icon">${ico("expedition")}</span><span class="card-title"><span class="card-name">${e.name}</span><span class="card-desc">${Wd.REGION_INFO[e.region].name} · ${e.mins} minutes</span></span><span class="card-cost">Send<small>${who.name}</small></span></span><span class="exp-meta">${riskHtml(e.risk)}${rewardHtml(e.reward)}</span></button>`;
    }
  }
  return h;
}
const REGION_LOCK = { cemetery:"Opens in Cycle I", cathedral:"Opens in Cycle III", ashen:"Opens in Cycle IV", hollow:"Opens in Cycle V", citadel:"Opens after you choose an ending" };
function regionCards() {
  return `<div class="regions">` + Wd.REGIONS.map(id => {
    const info = Wd.REGION_INFO[id], open = !!S.world.regions[id];
    const exps = Wd.EXPEDITIONS.filter(e => e.region === id), done = exps.reduce((n, e) => n + (S.world.explored[e.id] ? 1 : 0), 0);
    return `<div class="region ${open ? "open" : "closed"}" data-r="${id}"><div class="vista">${ico(open ? "region" : "lock")}</div><div class="rbody">` +
      `<div class="card-name">${info.name}${open ? "" : ` <span class="tag run">${ico("lock")}SEALED</span>`}</div>` +
      (open ? `<div class="card-desc">${info.text}</div><div class="card-foot"><span>Journeys discovered: ${done} of ${exps.length}</span></div>` : `<div class="card-desc">${REGION_LOCK[id]}.</div>`) + `</div></div>`;
  }).join("") + `</div>`;
}
function sanctuaryHtml() {
  if (!roomSel || !Wd.ROOM_BY_ID[roomSel]) roomSel = defaultRoom();
  const r = Wd.ROOM_BY_ID[roomSel];
  let h = roomNavHtml(roomSel) + `<div class="room-view"><h3 class="room-title" style="text-transform:none;letter-spacing:.01em">${r.name}</h3>`;
  if (!Wd.roomUnlocked(S, r.id)) {
    if (!Wd.roomAvailable(S, r.id)) return h + `<div class="sealed-msg">${ST.SEALED(r.cycle)}</div></div>`;
    return h + `<p class="note">${r.desc}</p>` + card({ act:"room", id:r.id, icon:ROOM_ICON[r.id], title:`Restore the ${r.name}`, tag:"perm", desc:"Once restored, it stays restored through every rebirth.", cost:r.cost, costNote:"Essence", disabled:S.essence < r.cost,
      foot:S.essence < r.cost ? `<span class="need">Need ${r.cost - S.essence} more Essence</span>` : `<span class="gain">You can afford this</span>` }) + `</div>`;
  }
  switch (r.id) {
    case "chamber": h += chamberRoom(); break;
    case "archive": h += linkRoom(r, "memories", "Memories", roomAttention("archive")); break;
    case "quarters": h += `<p class="note">${r.desc}</p>` + spiritCards(); break;
    case "ritual": h += linkRoom(r, "rituals", "Rituals", roomAttention("ritual")); break;
    case "board": h += `<p class="note">${r.desc}</p>` + expeditionCards(); break;
    case "map": h += `<p class="note">${r.desc}</p>` + regionCards(); break;
  }
  return h + `</div>`;
}
function cycleCards() {
  let h = `<div class="cyc-grid">`;
  for (let n = 1; n <= C.FINAL_CYCLE; n++) {
    const c = C.CYCLES[n], cc = ST.CYCLE_CARDS[n], past = n < S.cycle, now = n === S.cycle, fut = n > S.cycle;
    h += `<div class="cyc ${now ? "now" : ""} ${fut ? "future" : ""}"><div class="row"><b>Cycle ${R[n]}: ${c.name}</b><span class="goal">${fut ? "Not yet reached" : past ? "Completed" : "Current"}</span></div>` +
      `<p><b>Goal:</b> ${cc.goal}, ${C.fmt(c.goal)} souls.</p><p><b>Unlocks:</b> ${cc.unlocks}</p>` + (fut ? "" : `<p><i>${cc.beat}</i></p>`) + `</div>`;
  }
  return h + `</div>`;
}
function chronicleHtml() {
  const entry = (t, x, glow) => `<div class="entry${glow ? " glow" : ""}"><b>${t}</b>${x}</div>`;
  let story = "";
  for (let n = 1; n <= 5; n++) {
    if (!S.seen["c" + n]) continue;
    const ch = ST.CHAPTERS[n];
    story += entry(`Cycle ${R[n]}: ${ch.title}`, ch.text);
    ST.FRAGMENTS[n].forEach((t, i) => { if (S.seen[`f${n}_${i}`]) story += `<div class="entry glow" style="font-style:italic">${t}</div>`; });
  }
  let end = "";
  for (const id of C.ENDINGS) if (S.endings[id]) end += entry(`Ending: ${ST.ENDINGS[id].title}`, ST.ENDINGS[id].text);
  const groups = [["Spirits", /^(met|quest)_/], ["Sanctuary and Regions", /^(room|region)_/], ["Expedition Discoveries", /^exp_/]];
  const rec = S.world.chronicle.filter(e => Wd.CHRONICLE_TEXT[e.id]);
  let h = `<h3>The Descent</h3>` + cycleCards();
  const sec = (title, body) => { if (body) h += `<h3>${title}</h3>${body}`; };
  sec("The Story", story);
  for (const [title, re] of groups) sec(title, rec.filter(e => re.test(e.id)).map(e => entry(Wd.CHRONICLE_TEXT[e.id].title, Wd.CHRONICLE_TEXT[e.id].text, true)).join(""));
  sec("Endings", end);
  return `<div class="note">${rec.length} discoveries recorded · ${Object.keys(S.endings).length}/3 endings</div>` + h;
}
function trophiesHtml() {
  const n = C.achCount(S);
  let h = `<div class="note">${n}/${C.ACH.length} trophies · +${n * 2}% to everything</div><div class="trophies">`;
  for (const a of C.ACH) h += `<div class="trophy ${S.achievements[a.id] ? "got" : ""}"><b>${S.achievements[a.id] ? ico("check") + " " + a.name : ico("lock") + " Hidden"}</b>${a.desc}</div>`;
  return h + `</div>`;
}
function menuHtml() {
  const t = C.fmtTime(S.stats.play);
  let h = `<div class="note">Playtime ${t} · Lifetime souls ${C.fmt(S.lifetime)} · Rebirths ${S.stats.ascensions} · Spirits caught ${S.stats.spirits}${S.ngPlus ? " · New Game+ " + S.ngPlus : ""}<br>Endings: ${C.endingsSeen(S)}/3</div>`;
  h += card({ act:"save", icon:"check", title:"Save now", desc:"The game also saves every 15 seconds." });
  h += card({ act:"export", icon:"fragment", title:"Export save to clipboard" });
  h += card({ act:"import", icon:"fragment", title:"Import save" });
  if (!P.online && keptSave()) h += card({ act:"restore", icon:"break", title:"Restore the save from before import", desc:"Swaps it with your current one." });
  h += card({ act:"skip", icon:"memory", title:"Skip story pop-ups", cost:S.skipStory ? "ON" : "OFF" });
  h += card({ act:"sfx", icon:"ritual", title:"Sound effects", cost:VOL_NAME[P.sfx] });
  h += card({ act:"music", icon:"spirit", title:"Ambient sound", cost:VOL_NAME[P.music] });
  h += card({ act:"motion", icon:"sliders", title:"Low motion", desc:"Freezes the scene, stops particles and flashes. Follows your system setting unless switched on.", cost:P.motion === "on" ? "ON" : "System", costNote:lowMotion() ? "active" : "off" });
  if (P.online && !P.username) h += card({ act:"claimname", icon:"crown", title:"Create an account", desc:"Pick a name to join the Rankings and log in from other devices. Your progress stays." });
  if (P.online && P.username) h += card({ act:"logout", icon:"door", title:`Signed in as ${esc(P.username)}`, desc:"Log out and return to your offline save.", cost:"Log out" });
  if (P.online && P.username) h += card({ act:"newcode", icon:"lock", title:"New recovery code", desc:"For if you forget your password. Replaces the old one." });
  if (P.online) h += card({ act:"delaccount", icon:"lock", title:"Delete my account", desc:"Erases your server progress and your name on the Rankings. Cannot be undone." });
  h += card({ act:"counting", icon:"sliders", title:"Anonymous play counts", desc:"Counts milestones like a first rebirth, never who you are.", cost:P.noCount ? "OFF" : "ON" });
  h += card({ act:"privacy", icon:"fragment", title:"Privacy", desc:"What the game stores, and how to delete it." });
  if (P.online) h += card({ act:"gooffline", icon:"door", title:"Online: connected", desc:"Your progress lives on the server and cannot be edited here. Switch to your offline save.", cost:"ON" });
  else if (P.token) h += card({ act:"goonline", icon:"door", title:"Go back online", desc:"Resume your server account.", cost:"OFF" });
  else h += card({ act:"online", icon:"door", title:"Play online (server)", desc:"Cheat-resistant: the server keeps your progress. Log in or create an account, no address needed.", cost:"Connect" });
  if (C.endingsSeen(S) > 0) h += card({ act:"ngplus", icon:"ending", title:"Begin New Game+" });
  if (!P.online) h += card({ act:"reset", icon:"break", title:"Delete all progress", cls:"danger" });
  return h;
}
const BUILDERS = { goals:goalsHtml, sanctuary:sanctuaryHtml, reapers:reapersHtml, relics:relicsHtml, memories:memoriesHtml, rituals:ritualsHtml, chronicle:chronicleHtml, rankings:rankingsHtml, trophies:trophiesHtml, menu:menuHtml };

function renderTabs() {
  const att = attentionTotal();
  const html = TABS.map(t => {
    const open = t.open(), on = t.id === tab;
    return `<button type="button" role="tab" id="tab-${t.id}" data-tab="${t.id}" aria-selected="${on}" aria-controls="tabBody" tabindex="${on ? 0 : -1}" class="${open ? "" : "lock"}">${ico(open ? t.icon : "lock")}${t.label}` +
      (open ? "" : `<span class="sr-only"> (locked)</span>`) + (t.id === "sanctuary" && att ? `<span class="dot" aria-hidden="true"></span><span class="sr-only"> (${att} to attend to)</span>` : "") + `</button>`;
  }).join("");
  const box = $("tabs");
  if (box.dataset.h !== html) {
    const focused = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.tab : null;
    box.innerHTML = html; box.dataset.h = html;
    if (focused) { const el = box.querySelector(`[data-tab="${focused}"]`); if (el) el.focus(); }
  }
  $("tabBody").setAttribute("aria-labelledby", "tab-" + tab);
}
function renderTab(force) {
  renderTabs();
  const t = TABS.find(x => x.id === tab);
  const html = t.open() ? BUILDERS[tab]() : `<div class="note">${t.hint}</div>`;
  if (!force && html === lastHtml && tab === lastTab) return;
  const body = $("tabBody"), top = body.scrollTop;
  const had = document.activeElement && body.contains(document.activeElement) ? { a:document.activeElement.dataset.act, i:document.activeElement.dataset.id, q:document.activeElement.dataset.q } : null;
  body.innerHTML = html; lastHtml = html; lastTab = tab;
  body.scrollTop = top;
  if (had && had.a) { const el = Array.from(body.querySelectorAll("[data-act]")).find(x => x.dataset.act === had.a && x.dataset.id === had.i && x.dataset.q === had.q); if (el && !el.disabled) el.focus({ preventScroll:true }); }
}

// ------------------------------------------------------------ top panel
const BUFF_NAMES = { bloodtide:"Bloodtide", reaping:"Reaping Hour", spirit_sps:"Spirit's Frenzy", spirit_click:"Whispers" };
function nextTargetHtml(rate) {
  let best = null;
  const consider = (name, cost) => { if (cost > S.souls && (!best || cost < best.cost)) best = { name, cost }; };
  for (const g of C.GENS) if (C.genVisible(S, g)) consider(g.name, C.genCost(S, g));
  for (const r of C.RELICS) if (C.relicVisible(S, r)) consider(r.name, r.cost);
  if (!best) return "";
  const eta = rate > 0 ? ` · about ${C.fmtTime((best.cost - S.souls) / rate)}` : "";
  return `Next: <b>${best.name}</b>. ${needMore(best.cost)}${eta}`;
}
function setHtml(id, html, cache) { if (cache[id] !== html) { cache[id] = html; $(id).innerHTML = html; } }
const topCache = {};
// One line under the Reap button that says what to do next, only until the first harvester has been working a while.
function coach() {
  const owned = Object.values(S.owned).reduce((a, b) => a + b, 0), fresh = S.cycle === 1 && !S.ngPlus && !S.stats.ascensions;
  const text = !fresh || owned >= 3 ? "" : owned ? "Your harvester reaps on its own. Buy more, and fill the debt bar to be reborn."
    : S.souls >= C.genCost(S, C.GENS[0]) ? "You can hire your first harvester. Open Harvesters and buy one." : "Tap Reap the Lost to gather souls.";
  $("coach").hidden = !text;
  if ($("coach").textContent !== text) $("coach").textContent = text;
}
function renderTop() {
  const now = Date.now(), rate = C.sps(S, now);
  $("souls").textContent = C.fmt(S.souls);
  $("rate").textContent = "+" + C.fmt(rate) + " souls/sec";
  setHtml("resStrip", resStripHtml(), topCache);
  const combo = C.comboAt(S, now), mult = C.comboMult(combo);
  $("reapGain").textContent = "+" + C.fmt(C.clickPower(S, now) * mult);
  $("combo").hidden = combo < 5;
  $("comboText").textContent = combo >= C.COMBO_MAX ? "FULL MOMENTUM x2" : `Momentum x${mult.toFixed(2)}`;
  $("comboFill").style.width = Math.min(100, combo) + "%";
  const hb = $("hollow"), h = S.hollow && S.hollow.until > now ? S.hollow : null;
  if (h) {
    if (hb.hidden) announce("A Hollow raider slows your harvest. Strike it down.");
    hb.hidden = false; hb.style.left = h.x + "%"; hb.style.top = h.y + "%";
    $("hollowHp").textContent = h.hp; hb.setAttribute("aria-label", `Strike the Hollow, ${h.hp} strikes left`);
  } else hb.hidden = true;
  $("cycleName").textContent = `CYCLE ${R[S.cycle]} · ${C.CYCLES[S.cycle].name.toUpperCase()}` + (S.ngPlus ? ` · NG+${S.ngPlus}` : "");
  const p = C.progress(S), pct = Math.floor(p * 100);
  $("debtFill").style.width = (p * 100).toFixed(1) + "%";
  $("debtLabel").textContent = S.cycle === C.FINAL_CYCLE ? "The Veil's weight" : "The debt";
  $("debtPct").textContent = pct + "%";
  // in the first cycle, say how far off the first rebirth is, so there is something to aim at
  const left = C.goal(S) - S.run, mins = Math.ceil(left / rate / 60);
  $("debtText").textContent = `${C.fmt(S.run)} of ${C.fmt(C.goal(S))} souls` + (S.cycle === 1 && left > 0 && rate > 0 && mins <= 60 ? ` · about ${mins} min to rebirth at this rate` : "");
  coach();
  const bar = $("debtBar");
  bar.setAttribute("aria-valuenow", pct);
  bar.setAttribute("aria-valuetext", `${pct}%: ${exact(S.run)} of ${exact(C.goal(S))} souls`);
  bar.title = `${exact(S.run)} / ${exact(C.goal(S))} souls. The bar is logarithmic, so early souls move it further.`;
  setHtml("nextTarget", nextTargetHtml(rate), topCache);
  edictWatch();
  const a = $("ascend");
  if (S.cycle < C.FINAL_CYCLE) {
    const ok = C.canAscend(S);
    a.disabled = !ok;
    a.textContent = ok ? `Be reborn (+${C.essenceGain(S)} Essence)` : `Rebirth opens at ${C.fmt(C.goal(S))} souls`;
    a.onclick = ascend;
    $("ascendPreview").textContent = ok ? "You will gain Essence. Your Memories and Essence remain." : "Rebirth keeps your Memories and Essence.";
  } else {
    a.disabled = !S.finale.ready;
    a.textContent = S.finale.ready ? (S.finale.chosen ? "Return to the Veil" : "Face the Veil") : `The Veil opens at ${C.fmt(C.goal(S))} souls`;
    a.onclick = showFinale;
    $("ascendPreview").textContent = S.finale.ready ? "Three paths remain. You will be asked to confirm." : "";
  }
  const bs = S.buffs.filter(b => b.until > now).map(b => `${BUFF_NAMES[b.id] || b.id} x${b.mult} (${Math.ceil((b.until - now) / 1000)}s)`);
  $("buffs").textContent = bs.join("  ·  ");
  const sp = $("spirit");
  if (S.spirit) { sp.hidden = false; sp.style.left = S.spirit.x + "%"; sp.style.top = S.spirit.y + "%"; } else sp.hidden = true;
  document.documentElement.style.setProperty("--accent", PAL[S.cycle].accent);
  document.documentElement.style.setProperty("--glow", PAL[S.cycle].glow);
}

// ------------------------------------------------------------ milestone announcements (few, polite)
let watch = { cycle:0, bucket:0, canAsc:false, returned:0 };
function resetWatch() { const p = C.progress(S) * 100; watch = { cycle:S.cycle, bucket:p >= 90 ? 90 : p >= 50 ? 50 : p >= 25 ? 25 : 0, canAsc:C.canAscend(S), returned:returnedCount() }; }
function watchTick() {
  if (watch.cycle !== S.cycle) { resetWatch(); return; }
  const p = C.progress(S) * 100, b = p >= 90 ? 90 : p >= 50 ? 50 : p >= 25 ? 25 : 0;
  if (b > watch.bucket) { watch.bucket = b; const m = `The harvest is ${b}% complete.`; log(m); announce(m); }
  const ca = C.canAscend(S);
  if (ca && !watch.canAsc) { log("Rebirth is available.", "story"); announce("Rebirth is available."); }
  watch.canAsc = ca;
  const rc = returnedCount();
  if (rc > watch.returned) { const m = "An expedition has returned. Visit the Expedition Board."; toast(m); log(m, "story"); announce(m); }
  watch.returned = rc;
}

// ------------------------------------------------------------ canvas
const cv = $("field"), ctx = cv.getContext("2d");
// Draw the existing scene at its logical resolution, then scale it into a
// canvas sized to the screen's real pixels, so it stays sharp on phones and large monitors.
ctx.scale(4, 4);
const screenDpr = () => Math.min(3, window.devicePixelRatio || 1);
function sizeScene() {
  const w = Math.min(2560, Math.round(cv.clientWidth * screenDpr()));
  if (!w || Math.abs(w - cv.width) < 2) return;          // not laid out yet, or already right
  cv.width = w; cv.height = Math.round(w * 9 / 16);
  ctx.setTransform(w / 192, 0, 0, cv.height / 108, 0, 0);
}
window.addEventListener("resize", sizeScene);
if (window.ResizeObserver) new ResizeObserver(sizeScene).observe(cv);
const W = 192, H = 108, GROUND = 88, VX = 92;
const PAL = [null,
  { sky:["#100d18", "#191326", "#241a32"], ground:"#100d17", edge:"#49365d", accent:"#9571d8", glow:"#d8c9ee" },
  { sky:["#160e18", "#241528", "#352039"], ground:"#160f1b", edge:"#65445e", accent:"#b18acb", glow:"#ead5ee" },
  { sky:["#0d1018", "#171827", "#242337"], ground:"#0e0d17", edge:"#51466b", accent:"#a28acb", glow:"#e0d5f0" },
  { sky:["#160b15", "#271323", "#3a1a31"], ground:"#160b17", edge:"#70415f", accent:"#bd83a9", glow:"#f0c9df" },
  { sky:["#09080f", "#14101d", "#21182c"], ground:"#0c0912", edge:"#806b91", accent:"#c3a66a", glow:"#f0e4c8" },
];
const stars = Array.from({ length:50 }, () => ({ x:Math.random() * W, y:Math.random() * 60, p:Math.random() * 6 }));
const STONES = [14, 38, 62, 120, 144, 168, 26, 50, 130, 156, 74, 108].map((x, i) => ({ x, h:7 + (i * 5 % 5), w:5 + (i % 3) }));
const hollows = [{ x:20, d:1, s:.12 }, { x:130, d:-1, s:.09 }, { x:165, d:1, s:.15 }];
const crack = Array.from({ length:30 }, (_, i) => ({ y:i * 3, dx:Math.round(Math.random() * 4 - 2) }));
const parts = []; let swing = 0;

function sparkBurst(n) { if (lowMotion()) return; for (let i = 0; i < n; i++) parts.push({ x:VX - 20 + Math.random() * 40, y:GROUND - Math.random() * 10, life:1, v:.3 + Math.random() * .5 }); }
function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

function draw(ts, still) {
  const pal = PAL[S.cycle], now = Date.now();
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, pal.sky[0]); gradient.addColorStop(.58, pal.sky[1]); gradient.addColorStop(1, pal.sky[2]);
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, W, H);

  // Distant stars and a soft, shifting moon.
  for (const s of stars) {
    ctx.globalAlpha = .2 + .55 * (Math.sin(ts / 900 + s.p) + 1) / 2;
    ctx.fillStyle = "#eee6f7"; ctx.beginPath(); ctx.arc(s.x, s.y, .35 + (s.p % 1) * .45, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const moonX = 151, moonY = 19;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 2, moonX, moonY, 23);
  moonGlow.addColorStop(0, "rgba(226,211,239,.22)"); moonGlow.addColorStop(1, "rgba(226,211,239,0)");
  ctx.fillStyle = moonGlow; ctx.fillRect(moonX - 24, moonY - 24, 48, 48);
  ctx.fillStyle = "rgba(224,211,233,.78)"; ctx.beginPath(); ctx.arc(moonX, moonY, 5.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.sky[0]; ctx.beginPath(); ctx.arc(moonX + 2.5, moonY - 1.8, 4.8, 0, Math.PI * 2); ctx.fill();

  // Region silhouettes change as the Warden crosses each cycle.
  const far = ctx.createLinearGradient(0, 30, 0, 87);
  far.addColorStop(0, "rgba(8,6,13,.2)"); far.addColorStop(1, "rgba(7,6,11,.9)");
  ctx.fillStyle = far;
  ctx.beginPath(); ctx.moveTo(0, 77);
  for (let x = 0; x <= W; x += 16) ctx.lineTo(x, 60 + Math.sin(x * .11 + S.cycle) * 5 + Math.cos(x * .047) * 4);
  ctx.lineTo(W, 90); ctx.lineTo(0, 90); ctx.closePath(); ctx.fill();

  // Broken cathedral towers and pointed roofs.
  const towers = S.cycle >= 4 ? [8, 35, 143, 178] : [18, 58, 132, 174];
  towers.forEach((x, i) => {
    const h = 22 + ((i * 13 + S.cycle * 5) % 19), w = i % 2 ? 9 : 12, base = 75;
    ctx.fillStyle = i % 2 ? "rgba(9,7,14,.82)" : "rgba(13,9,19,.9)";
    ctx.fillRect(x, base - h + 5, w, h);
    ctx.beginPath(); ctx.moveTo(x - 2, base - h + 6); ctx.lineTo(x + w / 2, base - h - 5); ctx.lineTo(x + w + 2, base - h + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(190,160,210,.13)"; ctx.fillRect(x + w / 2 - .5, base - h + 13, 1, 8);
  });

  // Ground and drifting spectral fog.
  const ground = ctx.createLinearGradient(0, 75, 0, H);
  ground.addColorStop(0, "rgba(35,25,43,.92)"); ground.addColorStop(1, pal.ground);
  ctx.fillStyle = ground; ctx.fillRect(0, 78, W, 30);
  for (let i = 0; i < 4; i++) {
    const y = 78 + i * 5, drift = Math.sin(ts / 1800 + i * 2) * 9;
    ctx.globalAlpha = .035 + i * .008; ctx.fillStyle = pal.glow;
    ctx.beginPath(); ctx.ellipse(45 + drift + i * 34, y, 43, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Gravestones become more numerous as the harvest grows.
  const total = Object.values(S.owned).reduce((a, b) => a + b, 0);
  const nStones = Math.min(STONES.length, 4 + Math.floor(total / 15));
  for (let i = 0; i < nStones; i++) {
    const st = STONES[i], x = st.x, y = GROUND - st.h;
    ctx.fillStyle = i % 3 === 0 ? "#292238" : "#1d1928";
    ctx.beginPath(); ctx.moveTo(x, GROUND); ctx.lineTo(x, y + 3); ctx.quadraticCurveTo(x, y - 2, x + st.w / 2, y - 2); ctx.quadraticCurveTo(x + st.w, y - 2, x + st.w, y + 3); ctx.lineTo(x + st.w, GROUND); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(198,174,215,.19)"; ctx.lineWidth = .55; ctx.beginPath(); ctx.moveTo(x + st.w / 2, y + 2); ctx.lineTo(x + st.w / 2, y + st.h - 3); ctx.stroke();
  }

  // The Hollow silhouettes begin to stir in later cycles.
  if (S.cycle >= 3) hollows.slice(0, S.cycle - 2).forEach((h, i) => {
    if (!still) { h.x += h.d * h.s; if (h.x < 4 || h.x > 150) h.d *= -1; }
    const y = GROUND - 8 + Math.sin(ts / 500 + i) * 1.2;
    ctx.fillStyle = "rgba(5,4,9,.9)"; ctx.beginPath(); ctx.ellipse(h.x + 4, y - 2, 4, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(216,170,210,.8)"; ctx.shadowColor = pal.glow; ctx.shadowBlur = 5;
    ctx.fillRect(h.x + 2, y - 4, 1, 1); ctx.fillRect(h.x + 5, y - 4, 1, 1); ctx.shadowBlur = 0;
  });

  // In the final cycle, the threshold tears open behind the Warden.
  if (S.cycle === 5) {
    const p = C.progress(S), vx = 173;
    ctx.globalAlpha = .12 + .08 * Math.sin(ts / 430);
    const rift = ctx.createLinearGradient(vx - 9, 0, vx + 13, 0);
    rift.addColorStop(0, "rgba(195,166,106,0)"); rift.addColorStop(.5, "rgba(231,218,245,.8)"); rift.addColorStop(1, "rgba(195,166,106,0)");
    ctx.fillStyle = rift; ctx.fillRect(vx - 9, 0, 22, GROUND); ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(231,218,245,.85)"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(vx, 0); ctx.lineTo(vx + 1, 20); ctx.lineTo(vx - 1, 37); ctx.lineTo(vx + 2, 54); ctx.lineTo(vx, 76); ctx.stroke();
    const n = Math.floor(p * crack.length); ctx.strokeStyle = "rgba(195,166,106,.9)";
    for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(vx, crack[i].y); ctx.lineTo(vx + crack[i].dx * 2, crack[i].y + 4); ctx.stroke(); }
  }

  // Vael: a hooded silhouette, cloak and crescent scythe.
  const bob = Math.sin(ts / 650) * 1.1, vy = GROUND + bob;
  const aura = ctx.createRadialGradient(VX, GROUND - 18, 2, VX, GROUND - 18, 34);
  aura.addColorStop(0, "rgba(216,201,238,.22)"); aura.addColorStop(1, "rgba(216,201,238,0)");
  ctx.fillStyle = aura; ctx.fillRect(VX - 36, GROUND - 54, 72, 60);
  ctx.save(); ctx.translate(VX, GROUND); ctx.scale(1.6, 1.6); ctx.translate(-VX, -GROUND);
  ctx.fillStyle = "rgba(4,3,8,.5)"; ctx.beginPath(); ctx.ellipse(VX, GROUND + 1, 13, 2.3, 0, 0, Math.PI * 2); ctx.fill();
  const cloak = ctx.createLinearGradient(VX - 10, 0, VX + 10, 0);
  cloak.addColorStop(0, "#2a2038"); cloak.addColorStop(.55, "#4a3a60"); cloak.addColorStop(1, "#231a30");
  ctx.fillStyle = cloak; ctx.beginPath(); ctx.moveTo(VX - 4, vy - 18); ctx.quadraticCurveTo(VX - 8, vy - 13, VX - 10, vy); ctx.lineTo(VX + 9, vy); ctx.quadraticCurveTo(VX + 7, vy - 12, VX + 4, vy - 18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#21182c"; ctx.beginPath(); ctx.ellipse(VX, vy - 20, 5.3, 6.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0a0810"; ctx.beginPath(); ctx.moveTo(VX - 6, vy - 20); ctx.quadraticCurveTo(VX, vy - 31, VX + 7, vy - 19); ctx.lineTo(VX + 4, vy - 17); ctx.lineTo(VX - 4, vy - 17); ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.glow; ctx.shadowColor = pal.glow; ctx.shadowBlur = 5;
  ctx.fillRect(VX - 2, vy - 20, 1.2, 1); ctx.fillRect(VX + 1.5, vy - 20, 1.2, 1); ctx.shadowBlur = 0;
  ctx.strokeStyle = "#b9a7cb"; ctx.lineWidth = 1.15; ctx.beginPath(); ctx.moveTo(VX + 7, vy - 1); ctx.lineTo(VX + 8, vy - 29); ctx.stroke();
  ctx.strokeStyle = "#e1d5e9"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(VX + 8, vy - 29); ctx.quadraticCurveTo(VX + 18, vy - 33, VX + 15, vy - 24); ctx.stroke();
  if (swing > 0) { swing--; ctx.globalAlpha = .65; ctx.strokeStyle = pal.glow; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(VX + 7, vy - 23, 15, -.8, .7); ctx.stroke(); ctx.globalAlpha = 1; }
  ctx.restore();

  // Souls drift from the graves toward the Warden.
  if (still) parts.length = 0;
  if (!still && parts.length < 120 && Math.random() < Math.min(1, Math.log10(C.sps(S, now) + 1) * .1)) {
    const st = STONES[Math.floor(Math.random() * nStones)];
    parts.push({ x:st.x + 2, y:GROUND - st.h, life:1, v:.25 + Math.random() * .4 });
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.x += (VX - p.x) * .02; p.y += (GROUND - 32 - p.y) * .02 * p.v * 2 - .05; p.life -= .006;
    ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = pal.glow; ctx.shadowColor = pal.glow; ctx.shadowBlur = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 1 + p.life, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    if (p.life <= 0 || (Math.abs(p.x - VX) < 3 && p.y < GROUND - 26)) parts.splice(i, 1);
  }
  ctx.globalAlpha = 1;
}

// spirit sprite
(function () {
  const map = ["....1111....", "..11111111..", ".1111111111.", ".1122112211.", ".1122112211.", ".1111111111.", ".1111331111.", ".1111111111.", ".1111111111.", ".1.11.11.11.", ".1.1..11..1."];
  const c = document.createElement("canvas"); c.width = 12; c.height = 11;
  const x = c.getContext("2d"), col = { 1:"#dff8ff", 2:"#1a1426", 3:"#6a7fa8" };
  map.forEach((row, y) => [...row].forEach((ch, i) => { if (col[ch]) { x.fillStyle = col[ch]; x.fillRect(i, y, 1, 1); } }));
  $("spirit").style.backgroundImage = `url(${c.toDataURL()})`;
})();

// ------------------------------------------------------------ events
function wire(container, selector, handler) {
  container.addEventListener("pointerdown", e => { const b = e.target.closest(selector); if (b && !b.disabled && e.button === 0) { e.preventDefault(); handler(b); } });
  container.addEventListener("click", e => { if (e.detail === 0) { const b = e.target.closest(selector); if (b && !b.disabled) handler(b); } });
}
wire($("tabBody"), "[data-act]", act);
wire($("tabs"), "[data-tab]", b => {
  const t = TABS.find(x => x.id === b.dataset.tab);
  tab = t.id; if (!t.open()) toast(t.hint); renderTab(true); renderTabs();
});
// Arrow-key navigation for the tab list (roving tabindex).
$("tabs").addEventListener("keydown", e => {
  const keys = { ArrowRight:1, ArrowLeft:-1, Home:"first", End:"last" };
  if (!(e.key in keys)) return;
  const ids = TABS.map(t => t.id), i = ids.indexOf(tab);
  let n = keys[e.key] === "first" ? 0 : keys[e.key] === "last" ? ids.length - 1 : (i + keys[e.key] + ids.length) % ids.length;
  e.preventDefault(); tab = ids[n]; renderTab(true); renderTabs();
  const el = $("tabs").querySelector(`[data-tab="${tab}"]`); if (el) el.focus();
});
$("edict").addEventListener("click", () => edictSheet());
$("reap").addEventListener("pointerdown", e => { e.preventDefault(); reap(); });
$("reap").addEventListener("click", e => { if (e.detail === 0) reap(); });
function reap() { if (paused) return; C.reap(S, Date.now()); sfx("reap"); if (P.online) { pendingReaps++; if (inflight) reapsDuringFlight++; } swing = lowMotion() ? 1 : 5; sparkBurst(5); }
$("spirit").addEventListener("pointerdown", e => { e.preventDefault(); catchSpirit(); });
function strike() {
  if (!S.hollow || modalOpen) return;
  sfx("strike");
  if (P.online) { sendAction({ a:"strike" }); return; }
  if (C.strikeHollow(S, Date.now())) { sparkBurst(6); drain(); renderTop(); }
}
$("hollow").addEventListener("pointerdown", e => { e.preventDefault(); strike(); });
$("hollow").addEventListener("click", e => { if (e.detail === 0) strike(); });   // keyboard
$("spirit").addEventListener("click", e => { if (e.detail === 0) catchSpirit(); });
function catchSpirit() {
  if (S.spirit) sfx("spirit");
  if (P.online) { sendAction({ a:"catch" }, b => { if (b.caught) toast(b.caught.kind === "souls" ? `The spirit gifts you ${C.fmt(b.caught.amount)} souls.` : b.caught.kind === "frenzy" ? "The spirit's blessing: souls/sec x7 for 30s." : "The spirit whispers: reaping power x20 for 15s."); sparkBurst(20); }); return; }
  const r = C.catchSpirit(S, Date.now());
  if (!r) return;
  toast(r.kind === "souls" ? `The spirit gifts you ${C.fmt(r.amount)} souls.` : r.kind === "frenzy" ? "The spirit's blessing: souls/sec x7 for 30s." : "The spirit whispers: reaping power x20 for 15s.");
  sparkBurst(20);
}
// Space reaps only when nothing interactive has focus, so it never double-fires on a focused button.
document.addEventListener("keydown", e => {
  if (e.code === "Space" && !modalOpen && !greyOpen && !menuOpen && !(e.target && e.target.closest && e.target.closest("button,a,input,textarea,select,[role=tab]"))) { e.preventDefault(); if (!e.repeat) reap(); }
});

// ------------------------------------------------------------ Empty the Grey (second mode)
let greyParts = [], greySeen = "", greyOpen = false, greyQueue = [], greyLast = -1, greyCursor = 0, greyBack = null, greyBackField = 0, greyBlob = null, greyRaf = 0, greyNoteTimer = 0;
const GW = C.GREY_W, GH = C.GREY_H, CELL = 20;
// The field is 18 x 24 cells. On a wide screen it is shown turned on its side (24 x 18); the rules are the same either way.
let greyTab = "ash";
let greyWide = false, greyScale = 1, greySeenField = 0;
const viewW = () => greyWide ? GH : GW, viewH = () => greyWide ? GW : GH;
const viewOf = i => greyWide ? [Math.floor(i / GW), i % GW] : [i % GW, Math.floor(i / GW)];
const cellAt = (vx, vy) => greyWide ? vx * GW + vy : vy * GW + vx;
function sizeGrey() {
  if (!greyOpen) return;
  const c = $("greyCanvas"), box = c.parentElement, bw = box.clientWidth - 2, bh = box.clientHeight - 2;      // leave room for the border
  greyWide = window.innerWidth > window.innerHeight;
  const lw = viewW() * CELL, lh = viewH() * CELL;
  const fit = bw > 0 && bh > 0 ? Math.min(bw / lw, bh / lh) : 1;
  greyScale = Math.min(5, fit * screenDpr());
  c.style.width = Math.floor(lw * fit) + "px"; c.style.height = Math.floor(lh * fit) + "px";
  c.width = Math.round(lw * greyScale); c.height = Math.round(lh * greyScale);
  greyBackField = 0; greyBlob = null;
}
window.addEventListener("resize", sizeGrey);
function greyNote(text) {
  const n = $("greyNote"); n.textContent = text; n.hidden = false;
  clearTimeout(greyNoteTimer); greyNoteTimer = setTimeout(() => { n.hidden = true; }, 6000);
}
// What lies under the fog: a different quiet ruin for every field.
function greyScenery(field) {
  const c = document.createElement("canvas"), W0 = viewW() * CELL, H0 = viewH() * CELL;
  c.width = Math.round(W0 * greyScale); c.height = Math.round(H0 * greyScale);
  const x = c.getContext("2d"); x.scale(greyScale, greyScale); let seed = field * 7919;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hue = (250 + field * 37) % 360;
  x.fillStyle = `hsl(${hue},30%,13%)`; x.fillRect(0, 0, W0, H0);
  for (let i = 0; i < 160; i++) { x.fillStyle = `hsla(${hue},25%,${18 + rnd() * 14}%,.6)`; x.fillRect(rnd() * W0, rnd() * H0, 2 + rnd() * 5, 2); }
  for (let i = 0; i < 24; i++) {
    const px = rnd() * (W0 - 30), py = 20 + rnd() * (H0 - 50), kind = Math.floor(rnd() * 4);
    x.fillStyle = `hsl(${hue},12%,${30 + rnd() * 18}%)`;
    if (kind === 0) { x.fillRect(px, py + 8, 16, 20); x.beginPath(); x.arc(px + 8, py + 8, 8, Math.PI, 0); x.fill(); }          // headstone
    else if (kind === 1) { x.fillRect(px + 6, py, 4, 28); x.fillRect(px, py + 7, 16, 4); }                                       // cross
    else if (kind === 2) { x.fillRect(px, py, 9, 30); x.fillRect(px - 3, py + 30, 15, 4); x.fillRect(px - 2, py - 3, 13, 4); }  // broken column
    else { x.fillStyle = "#e8c16a"; x.fillRect(px + 6, py + 6, 4, 9); x.beginPath(); x.arc(px + 8, py + 4, 3, 0, 7); x.fill(); } // candle
  }
  return c;
}
function greyDraw(ts) {
  if (!greyOpen) return;
  const g = C.greyState(S), x = $("greyCanvas").getContext("2d");
  if (greyBackField !== g.field) { greyBack = greyScenery(g.field); greyBackField = g.field; }
  if (!greyBlob) {
    greyBlob = document.createElement("canvas"); greyBlob.width = greyBlob.height = Math.ceil(CELL * 2 * greyScale);
    const b = greyBlob.getContext("2d"); b.scale(greyScale, greyScale);
    const gr = b.createRadialGradient(CELL, CELL, 0, CELL, CELL, CELL);
    gr.addColorStop(0, "rgba(176,168,192,1)"); gr.addColorStop(.6, "rgba(150,142,168,.85)"); gr.addColorStop(1, "rgba(130,122,150,0)");
    b.fillStyle = gr; b.fillRect(0, 0, CELL * 2, CELL * 2);
  }
  const still = lowMotion(), t = still ? 0 : ts / 900, max = C.greyDepth(g.field);
  x.setTransform(greyScale, 0, 0, greyScale, 0, 0);
  x.globalAlpha = 1; x.drawImage(greyBack, 0, 0, viewW() * CELL, viewH() * CELL);
  for (let i = 0; i < C.GREY_N; i++) {
    const d = +g.cells[i]; if (!d) continue;
    const [vx, vy] = viewOf(i), cx = vx * CELL, cy = vy * CELL;
    x.globalAlpha = .45 + .5 * d / max; x.drawImage(greyBlob, cx - CELL / 2 + Math.sin(t + i) * 2, cy - CELL / 2 + Math.cos(t + i * 3) * 2, CELL * 2, CELL * 2);
    if (i % 7 === 0) { x.globalAlpha = .9; x.fillStyle = "#f1ecff"; x.beginPath(); x.arc(cx + 10 + Math.sin(t * 1.7 + i) * 5, cy + 10 + Math.cos(t + i) * 5, 2.2, 0, 7); x.fill(); }
  }
  // a burst wherever fog has just gone, whether by scythe, lantern or server
  if (!still && greySeen.length === C.GREY_N && greySeenField === g.field) {
    for (let i = 0; i < C.GREY_N && greyParts.length < 220; i++) if (greySeen[i] > g.cells[i]) {
      const [vx, vy] = viewOf(i);
      for (let k = 0; k < 2; k++) greyParts.push({ x:vx * CELL + 10, y:vy * CELL + 10, dx:(Math.random() - .5) * 2.4, dy:-Math.random() * 1.8, life:1 });
    }
  }
  greySeen = g.cells; greySeenField = g.field;
  for (let i = greyParts.length - 1; i >= 0; i--) {
    const p = greyParts[i]; p.x += p.dx; p.y += p.dy; p.dy += .05; p.life -= .035;
    if (p.life <= 0) { greyParts.splice(i, 1); continue; }
    x.globalAlpha = p.life; x.fillStyle = "#f1ecff"; x.beginPath(); x.arc(p.x, p.y, 1 + 2 * p.life, 0, 7); x.fill();
  }
  if (g.vein) for (let i = 0; i < C.GREY_N; i++) if (g.cells[i] > "0" && C.greyVein(g, i)) {
    const [vx, vy] = viewOf(i); x.globalAlpha = .85; x.fillStyle = "#e8894a"; x.fillRect(vx * CELL + 8, vy * CELL + 8, 4, 4);
  }
  if (g.seer) {
    const buried = C.greyFindsFor(g);
    for (const key in buried) if (g.cells[+key] > "0") {
      const [vx, vy] = viewOf(+key); x.globalAlpha = still ? .7 : .35 + .45 * Math.abs(Math.sin(ts / 420 + +key));
      x.fillStyle = "#ffd97a"; x.beginPath(); x.arc(vx * CELL + 10, vy * CELL + 10, 3.5, 0, 7); x.fill();
    }
  }
  // the scythe's reach
  const r = [1, 1.5, 2.3, 3][g.reach] * CELL;
  x.globalAlpha = .8; x.strokeStyle = "#C7A66A"; x.lineWidth = 2; x.beginPath(); x.arc(viewOf(greyCursor)[0] * CELL + 10, viewOf(greyCursor)[1] * CELL + 10, r, 0, 7); x.stroke();
  x.globalAlpha = 1;
  greyRaf = requestAnimationFrame(greyDraw);
}
function greyHud() {
  if (!greyOpen) return;
  const g = C.greyState(S);
  $("greyPct").textContent = (Math.floor(C.greyProgress(S) * 1000) / 10).toFixed(1) + "%";
  $("greySub").textContent = `Field ${g.field}: ${C.GREY_SHAPE_NAMES[C.greyShape(g.field)]} · ${g.ash} ash` + (C.greyDepth(g.field) > 1 ? ` · fog ${C.greyDepth(g.field)} deep` : "");
  const readyIn = (table, have) => Object.entries(table).filter(([id, u]) => g.best >= (u.need || 1) && u.costs[g[id]] != null && have >= u.costs[g[id]]).length;
  const shrine = $("greyTabEmber"), reborn = $("greyRebirth"), shop = $("greyShop");
  shrine.hidden = !g.rebirths;
  if (!g.rebirths) greyTab = "ash";
  const ash = readyIn(C.GREY_UPGRADES, g.ash), ember = g.rebirths ? readyIn(C.GREY_PERMS, g.embers) : 0, gain = C.greyEmbers(g);
  shop.textContent = "Upgrades" + (ash + ember ? ` · ${ash + ember} ready` : "") + (gain ? " · rebirth open" : "");
  shop.classList.toggle("ready", !!(ash + ember));
  if ($("greyPanel").hidden) return;
  $("greyPurse").textContent = `${g.ash} ash` + (g.rebirths ? ` · ${g.embers} embers` : "");
  $("greyTabAsh").textContent = "Upgrades" + (ash ? ` (${ash})` : "");
  shrine.textContent = "Ember shrine" + (ember ? ` (${ember})` : "");
  shrine.setAttribute("aria-pressed", String(greyTab === "ember")); $("greyTabAsh").setAttribute("aria-pressed", String(greyTab === "ash"));
  reborn.hidden = !g.rebirths && g.field < C.GREY_REBIRTH_AT - 3; reborn.disabled = !gain;
  reborn.textContent = gain ? `Be reborn: +${gain} embers` : `Rebirth at field ${C.GREY_REBIRTH_AT}`;
  const box = $("greyUps"), table = greyTab === "ember" ? C.GREY_PERMS : C.GREY_UPGRADES, unit = greyTab === "ember" ? "embers" : "ash";
  if (box.dataset.tab !== greyTab) { box.dataset.tab = greyTab; box.textContent = ""; box.scrollTop = 0; }
  // what this field has opened, plus a glimpse of the next thing still to come
  const next = Math.min(...Object.values(table).filter(u => u.need > g.best).map(u => u.need));
  for (const id in table) {
    const up = table[id], cost = up.costs[g[id]], locked = up.need > g.best;
    let btn = box.querySelector(`[data-up="${id}"]`);
    if (locked && up.need !== next) { if (btn) btn.remove(); continue; }
    if (!btn) { btn = document.createElement("button"); btn.type = "button"; btn.dataset.up = id; btn.id = "grey-" + id; box.appendChild(btn); }
    const html = locked ? `<b>Something stirs</b><small>Deeper in the fog</small><span>Reach field ${up.need}</span>`
      : `<b>${up.name}</b><small>${up.desc}</small><span>${cost == null ? "Max" : `${g[id]}/${up.costs.length} · ${cost} ${unit}`}</span>`;
    if (btn.dataset.h !== html) { btn.dataset.h = html; btn.innerHTML = html; }
    btn.disabled = locked || cost == null || (greyTab === "ember" ? g.embers : g.ash) < cost;
  }
}
function askRebirth() {
  const g = C.greyState(S), gain = C.greyEmbers(g);
  if (!gain) return;
  showModal({ kicker:"Empty the Grey", title:"Let the Grey return?",
    html:`<p class="sheet-line">The fog closes over field 1 again. You give up your <b>field, ash and upgrades</b> and gain <b>${gain} embers</b> to spend on things you keep for good.</p><p class="sheet-line dim small">Keepsakes, trophies and embers stay. Going deeper before you return pays more.</p>`,
    buttons:[{ label:"Not yet", cls:"plain" }, { label:"Be reborn", cls:"primary plain", fn:doRebirth }], esc:0, focus:0 });
}
function doRebirth() {
  const after = () => { greyTab = "ember"; greyLast = -1; greyParts.length = 0; sfx("clear"); greyNote("The fog returns. You remember a little more than before."); greyHud(); };
  greyQueue.length = 0;
  if (P.online) sendAction({ a:"greyrebirth" }, after);
  else if (C.greyRebirth(S)) { save(); after(); }
}
function showGreyPanel(open) {
  $("greyPanel").hidden = !open;
  for (const el of $("greyMode").children) if (el.id !== "greyPanel") el.inert = open;
  if (open) { greyHud(); $("greyPanelClose").focus(); }
}
async function greyRecords() {
  const g = C.greyState(S);
  const tro = C.GREY_TROPHIES.map(t => { const has = t.check(g); return `<p class="sheet-line${has ? "" : " dim"}">${ico(has ? "star" : "lock")} <b>${t.name}</b> · ${t.desc}</p>`; }).join("");
  const keep = C.GREY_FINDS.map(f => `${f.name} x${g.found[f.id] || 0}`).join(" · ");
  let board = P.online ? "" : `<p class="sheet-line dim small">Play online to appear on the Grey's leaderboard.</p>`;
  if (P.online) {
    const r = await serverCall("GET", "/api/leaderboard/grey");
    board = r && r.body.ok ? `<h4>Leaderboard</h4>` + (r.body.top.length ? r.body.top.map(x => `<p class="sheet-line">${x.rank}. <b>${esc(x.name)}</b>${x.you ? " (you)" : ""} · field ${x.field} · reborn ${x.rebirths || 0} · ${x.cleared} cells</p>`).join("") : `<p class="sheet-line dim">No one is ranked yet.</p>`) : `<p class="sheet-line dim">The leaderboard did not answer.</p>`;
  }
  showModal({ kicker:"Empty the Grey", title:"Records", html:`<p class="sheet-line">${g.cleared} cells cleared · deepest field ${g.best} · reborn ${g.rebirths} times</p><p class="sheet-line small">${keep}</p>${tro}${board}` });
}
function greyStroke(p) {
  greyCursor = p;
  if (C.greyBrush(C.greyState(S).reach, p).some(i => S.grey.cells[i] > "0")) sfx("sweep");
  if (P.online) { if (greyQueue.length < 90) greyQueue.push(p); C.sweep(S, [p], Date.now()); }
  else { C.sweep(S, [p], Date.now()); drain(); }
  greyHud();
}
function greyPointer(e) {
  const c = $("greyCanvas"), r = c.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const cx = Math.max(0, Math.min(viewW() - 1, Math.floor((e.clientX - r.left) / r.width * viewW()))), cy = Math.max(0, Math.min(viewH() - 1, Math.floor((e.clientY - r.top) / r.height * viewH())));
  const p = cellAt(cx, cy);
  if (p !== greyLast) { greyLast = p; greyStroke(p); }
}
function openGrey() {
  count("grey");
  C.greyState(S); $("title").inert = true; greyOpen = true; greyLast = -1; greyCursor = Math.floor(GH / 2) * GW + Math.floor(GW / 2);
  $("greyMode").hidden = false; document.body.style.overflow = "hidden"; sizeGrey();
  greyHud(); greyRaf = requestAnimationFrame(greyDraw); $("greyCanvas").focus();
}
function closeGrey() {
  showGreyPanel(false); greyOpen = false; cancelAnimationFrame(greyRaf); $("greyMode").hidden = true; $("title").inert = false; save(); titleRefresh(); $("tGrey").focus();
}
async function flushSweep() {
  if (!P.online || !greyQueue.length || inflight) return;
  const pts = greyQueue.splice(0, C.GREY_MAX_PTS);
  await sendAction({ a:"sweep", pts });
}
$("greyClose").addEventListener("click", closeGrey);
$("greyCanvas").addEventListener("pointerdown", e => { e.preventDefault(); greyLast = -1; try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ } greyPointer(e); });
$("greyCanvas").addEventListener("pointermove", e => { if (e.buttons) greyPointer(e); });
$("greyCanvas").addEventListener("keydown", e => {
  const move = { ArrowLeft:[-1, 0], ArrowRight:[1, 0], ArrowUp:[0, -1], ArrowDown:[0, 1] }[e.key];
  if (!move && e.key !== " " && e.key !== "Enter") return;
  e.preventDefault();
  const [ox, oy] = viewOf(greyCursor);
  const x = Math.max(0, Math.min(viewW() - 1, ox + (move ? move[0] : 0))), y = Math.max(0, Math.min(viewH() - 1, oy + (move ? move[1] : 0)));
  greyStroke(cellAt(x, y));
});
$("greyUps").addEventListener("click", e => {
  const b = e.target.closest("[data-up]"); if (!b || b.disabled) return;
  const id = b.dataset.up;
  const ember = greyTab === "ember";
  if (P.online) sendAction({ a:ember ? "greyperm" : "greyup", id }, () => { sfx("buy"); greyHud(); });
  else if (ember ? C.greyPerm(S, id) : C.greyBuy(S, id)) { sfx("buy"); save(); greyHud(); }
});
$("greyRecords").addEventListener("click", greyRecords);
$("greyRebirth").addEventListener("click", askRebirth);
$("greyTabAsh").addEventListener("click", () => { greyTab = "ash"; greyHud(); });
$("greyTabEmber").addEventListener("click", () => { greyTab = "ember"; greyHud(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && greyOpen && !modalOpen) { if ($("greyPanel").hidden) closeGrey(); else { showGreyPanel(false); $("greyShop").focus(); } } });
$("greyShop").addEventListener("click", () => showGreyPanel(true));
$("greyPanelClose").addEventListener("click", () => { showGreyPanel(false); $("greyShop").focus(); });
$("greyPanel").addEventListener("click", e => { if (e.target === $("greyPanel")) showGreyPanel(false); });
setInterval(greyHud, 300);
setInterval(flushSweep, 400);

// ------------------------------------------------------------ sound (synthesized in the browser: no audio files)
const VOL = [0, .25, .55, 1], VOL_NAME = ["Off", "Low", "Medium", "High"];
let audio = null, sfxBus = null, musicBus = null, noiseBuf = null, lastSound = {};
function initAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (audio) { if (audio.state === "suspended") audio.resume(); return; }
  audio = new AC(); sfxBus = audio.createGain(); musicBus = audio.createGain(); sfxBus.connect(audio.destination); musicBus.connect(audio.destination);
  noiseBuf = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // ambience: a low open fifth that slowly swells, under a breath of filtered wind
  [55, 82.4, 110.3].forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), lfo = audio.createOscillator(), depth = audio.createGain();
    o.type = "sine"; o.frequency.value = f; g.gain.value = .07 / (i + 1); lfo.frequency.value = .05 + i * .03; depth.gain.value = .04 / (i + 1);
    lfo.connect(depth); depth.connect(g.gain); o.connect(g); g.connect(musicBus); o.start(); lfo.start();
  });
  const wind = audio.createBufferSource(), lp = audio.createBiquadFilter(), wg = audio.createGain();
  wind.buffer = noiseBuf; wind.loop = true; lp.type = "lowpass"; lp.frequency.value = 260; wg.gain.value = .09;
  wind.connect(lp); lp.connect(wg); wg.connect(musicBus); wind.start();
  applyVolume();
}
function applyVolume() { if (!audio) return; sfxBus.gain.value = VOL[P.sfx] * .6; musicBus.gain.value = VOL[P.music] * .7; }
function tone(freq, dur, type, vol, slide, delay) {
  const t = audio.currentTime + (delay || 0), o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + .02);
}
function hiss(dur, freq, vol) {
  const t = audio.currentTime, src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  src.buffer = noiseBuf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = .8;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  src.connect(f); f.connect(g); g.connect(sfxBus); src.start(t, Math.random() * .5); src.stop(t + dur + .02);
}
const SOUNDS = {
  reap:() => tone(300 + Math.random() * 60, .09, "triangle", .25, .6),
  buy:() => { tone(440, .08, "triangle", .2); tone(660, .12, "triangle", .2, 0, .06); },
  strike:() => { hiss(.08, 900, .5); tone(120, .1, "square", .12, .5); },
  repel:() => { tone(200, .35, "sawtooth", .15, .3); hiss(.3, 500, .4); },
  spirit:() => [660, 880, 1320].forEach((f, i) => tone(f, .35, "sine", .2, 0, i * .08)),
  sweep:() => hiss(.12, 1400 + Math.random() * 600, .22),
  find:() => { tone(880, .2, "sine", .25); tone(1175, .3, "sine", .25, 0, .1); },
  goal:() => [523, 659, 784].forEach((f, i) => tone(f, .25, "triangle", .2, 0, i * .09)),
  clear:() => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, .5, "triangle", .2, 0, i * .1)),
};
const GAP = { reap:60, strike:50, sweep:90, find:150 };
function sfx(name) {
  if (!audio || !P.sfx) return;
  const now = Date.now(); if (now - (lastSound[name] || 0) < (GAP[name] || 30)) return;
  lastSound[name] = now; SOUNDS[name]();
}
["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, initAudio, { capture:true }));   // browsers only allow sound after a gesture
document.addEventListener("visibilitychange", () => { if (audio) { if (document.hidden) audio.suspend(); else audio.resume(); } });

// ------------------------------------------------------------ title menu
let menuOpen = false;
const HOW_TO = `<p class="sheet-line"><b>Reap</b> souls by tapping, then spend them on harvesters that gather for you. Quick taps build momentum.</p>
<p class="sheet-line"><b>Pay the debt</b> (the souls goal) to be reborn. Essence and Memories stay with you.</p>
<p class="sheet-line"><b>Strike</b> Hollow raiders, <b>catch</b> wandering spirits, and keep your vows and daily rites for extra souls.</p>
<p class="sheet-line"><b>Empty the Grey</b> is a separate game: drag to sweep the fog. Its ash buys a wider scythe and lanterns. Nothing carries between the two.</p>`;
function titleRefresh() {
  document.querySelector(".title-nav").classList.toggle("fresh", S.lifetime === 0 && !P.online);
  $("tPlayLabel").textContent = S.lifetime > 0 ? "Continue" : "Begin";
  $("tPlaySub").textContent = `Cycle ${R[S.cycle]} · ${C.fmt(S.souls)} souls` + (S.ngPlus ? ` · NG+${S.ngPlus}` : "");
  $("tOnlineSub").textContent = P.online ? (P.username ? `Signed in as ${P.username}` : "Connected as guest") : "Accounts and cheat-resistant saves";
}
function openTitle() {
  menuOpen = true; titleRefresh(); $("title").hidden = false; $("app").inert = true; document.body.style.overflow = "hidden"; $("tPlay").focus();
}
function closeTitle() {
  $("tWelcome").hidden = true;
  menuOpen = false; $("title").hidden = true; $("app").inert = false; document.body.style.overflow = ""; drain(); renderTab(true); renderTop();
}
function goTab(id) { closeTitle(); setTab(id); const el = $("side"); if (el.scrollIntoView) el.scrollIntoView(); }
$("tPlay").addEventListener("click", () => { count("begin"); closeTitle(); $("reap").focus(); });
$("tGrey").addEventListener("click", openGrey);                              // the menu stays underneath; Back returns to it
$("tOnline").addEventListener("click", () => { if (P.online) goTab("menu"); else if (P.token) { goOnline(); titleRefresh(); } else connectSheet(); });
$("tRank").addEventListener("click", () => { if (P.online) goTab("rankings"); else connectSheet(); });
$("tSettings").addEventListener("click", () => goTab("menu"));
$("tHow").addEventListener("click", () => showModal({ kicker:"Guide", title:"How to play", html:HOW_TO }));
$("menuBtn").addEventListener("click", () => { save(); openTitle(); });
setInterval(() => { if (menuOpen) titleRefresh(); }, 500);

// ------------------------------------------------------------ main loops
let lastMs = Date.now();
setInterval(() => {
  const now = Date.now(); let gap = (now - lastMs) / 1000; lastMs = now;
  if (paused) return;
  if (gap > 900) { S.lastSave = now - gap * 1000; const off = C.offline(S, now); announceOffline(off); gap = 0; }
  C.tick(S, gap, now);
  if (P.online) { S.queue.length = 0; if (S.spirit !== srvSpirit) S.spirit = srvSpirit && srvSpirit.until > now ? srvSpirit : null; if (S.hollow !== srvHollow) S.hollow = srvHollow && srvHollow.until > now ? srvHollow : null; }   // online: only the server decides events and spirits
  countWatch(100); drain(); if (!menuOpen) watchTick(); introWatch(); renderTop();   // idle-game pop-ups wait until you leave the title screen
}, 100);
setInterval(() => renderTab(false), 250);
setInterval(save, 15000);
setInterval(flushReaps, 800);
setInterval(syncState, 2500);
window.addEventListener("beforeunload", save);
window.addEventListener("storage", e => {
  if (P.online || paused) return;
  if (e.key === OWNER && e.newValue && e.newValue !== TAB) pauseSheet();
  else if (e.key === KEY) mayWrite();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
let lastStill = 0;
(function frame(ts) {
  if (lowMotion()) { if (ts - lastStill > 500) { lastStill = ts; draw(0, true); } }
  else draw(ts, false);
  requestAnimationFrame(frame);
})(0);

function announceOffline(off) {
  if (!off || off.gained <= 0) return;
  const text = `You were gone ${C.fmtTime(off.away)}. Your servants gathered ${C.fmt(off.gained)} souls.`;
  log(text);
  if (menuOpen) { $("tWelcome").textContent = "Welcome back. " + text; $("tWelcome").hidden = false; } else toast(text);
}

// ------------------------------------------------------------ boot
if (!P.online) claim();
resetWatch();
if (P.online) syncState();
renderTop(); renderTab(true);
openTitle();
const today = new Date().toISOString().slice(0, 10);
if (!P.firstDay) { P.firstDay = today; saveP(); } else if (today > P.firstDay) count("return");
count("load");
if (S._offline && !P.online) announceOffline(S._offline);
if (watch.returned) toast(`${watch.returned} expedition${watch.returned > 1 ? "s" : ""} returned while you were away. Visit the Expedition Board.`);
if (!S.seen.c1) log("The grey waits. Begin the harvest.");
if (tamperNotice) { log(tamperNotice, "story"); showModal({ kicker:"Save check", title:"Save could not be verified", text:tamperNotice }); }
if (newerSave && !P.online) newerSheet();

})();
