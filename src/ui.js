// BEYOND THE VEIL - UI
(function () {
"use strict";
const C = Core, ST = Story;
const $ = id => document.getElementById(id);
const KEY = "soulHarvest_v2";
const R = ST.ROMAN;

// ------------------------------------------------------------ state
function loadGame() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const st = C.deserialize(raw);
      st._offline = C.offline(st, Date.now());
      return st;
    }
  } catch (e) { /* fall through to a fresh game */ }
  return C.newState();
}
let S = loadGame();
let pickSpirit = null;
let tab = "reapers", qty = 1, lastHtml = "", lastTab = "";

function save() {
  S.lastSave = Date.now();
  try { localStorage.setItem(KEY, C.serialize(S)); return true; } catch (e) { return false; }
}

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
const modalQueue = []; let modalOpen = false;
function showModal(m) { modalQueue.push(m); if (!modalOpen) nextModal(); }
function nextModal() {
  const m = modalQueue.shift();
  if (!m) { modalOpen = false; $("modal").hidden = true; return; }
  modalOpen = true; $("modal").hidden = false;
  $("mkicker").textContent = m.kicker || "";
  $("mtitle").textContent = m.title || "";
  $("mtext").textContent = m.text || "";
  const b = $("mbtns"); b.innerHTML = "";
  (m.buttons || [{ label:"Continue" }]).forEach(btn => {
    const el = document.createElement("button");
    el.innerHTML = btn.label + (btn.sub ? `<small>${btn.sub}</small>` : "");
    el.onclick = () => { if (btn.fn) btn.fn(); if (!btn.keep) nextModal(); };
    b.appendChild(el);
  });
}

// ------------------------------------------------------------ story hooks
function showChapter(n) {
  const ch = ST.CHAPTERS[n];
  log(`Cycle ${R[n]}: ${ch.title}`, "story");
  if (S.skipStory) return;
  showModal({ kicker:`Cycle ${R[n]}`, title:ch.title, text:ch.text });
}
function showFinale() {
  const f = ST.FINALE;
  const buttons = C.ENDINGS.map(id => ({
    label:f.choices[id].label, sub:f.choices[id].sub,
    fn:() => C.chooseEnding(S, id),
  }));
  buttons.push({ label:"Not yet" });
  showModal({ kicker:"Cycle V", title:f.title, text:f.text, buttons });
}
function showEnding(id) {
  const e = ST.ENDINGS[id];
  const seen = C.endingsSeen(S);
  showModal({
    kicker:`Ending ${seen} of 3`, title:e.title, text:e.text + (seen < 3 ? "" : "\n\nYou have walked every path."),
    buttons:[
      { label:"Begin New Game+", sub:"Start over. Each ending you have seen grants +50% to everything.", fn:newGamePlus },
      { label:"Remain in the Veil", sub:"Keep playing. You can return and choose differently." },
    ],
  });
}
function handle(e) {
  if (e.type === "ach") {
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
function drain() { while (S.queue.length) handle(S.queue.shift()); }

// ------------------------------------------------------------ actions
function flash() { const f = $("flash"); f.classList.add("on"); requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove("on"))); }

function ascend() {
  if (!C.canAscend(S)) return;
  const gain = C.essenceGain(S);
  if (!confirm(`Be reborn? Your souls, reapers and relics are lost. You gain ${gain} Essence and a lasting multiplier.`)) return;
  C.ascend(S);
  flash(); parts.length = 0;
  log(`You are reborn. +${gain} Essence.`);
  save(); drain();
}
function newGamePlus() {
  S = C.newGamePlus(S);
  flash(); parts.length = 0; lastHtml = ""; tab = "reapers";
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
function exportSave() {
  const s = btoa(unescape(encodeURIComponent(C.serialize(S))));
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(() => toast("Save copied to clipboard."), () => prompt("Copy your save:", s));
  else prompt("Copy your save:", s);
}
function importSave() {
  const s = prompt("Paste your save:");
  if (!s) return;
  try { S = C.deserialize(decodeURIComponent(escape(atob(s.trim())))); S.lastSave = Date.now(); lastHtml = ""; save(); toast("Save loaded."); }
  catch (e) { toast("That save could not be read."); }
}

function act(el) {
  const a = el.dataset.act, id = el.dataset.id, now = Date.now();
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
    case "room": C.World.restoreRoom(S, id); break;
    case "boon": C.World.buyBoon(S, id); break;
    case "pick": pickSpirit = id; break;
    case "send": { const sp = C.World.idleExplorers(S).find(x => x.id === pickSpirit) || C.World.idleExplorers(S)[0]; if (sp && C.World.startExpedition(S, id, sp.id, now)) { log(`${sp.name} departs: ${C.World.EXP_BY_ID[id].name}.`); save(); } break; }
    case "claim": { const r = C.World.claimExpedition(S, id, now); if (r) { const g = Object.entries(r.gain).filter(([, v]) => v).map(([k, v]) => `+${v} ${k}`).join(", ") || "nothing"; log(`${r.spirit.name} returns (${r.success ? "success" : "shaken"}): ${g}`, "story"); save(); showModal({ kicker:`${r.spirit.name}, ${r.spirit.title}`, title:r.exp.name, text:(r.success ? r.exp.find : `${r.spirit.name} turned back before finding anything certain, shaken but safe.`) + `\n\nReturned with: ${g}.` }); } break; }
    case "quest": { const q = C.World.completeQuest(S, id); if (q) { const sp = C.World.SPIRIT_BY_ID[id]; log(`${sp.name}: ${q.title}`, "story"); save(); showModal({ kicker:`${sp.name}, ${sp.title}`, title:q.title, text:q.outro }); } break; }
    case "ritual": C.useRitual(S, id, now); break;
    case "qty": qty = el.dataset.q === "max" ? "max" : parseInt(el.dataset.q, 10); break;
    case "auto": S.autoOn = !S.autoOn; break;
    case "save": toast(save() ? "Saved." : "Could not save (storage blocked?)."); break;
    case "export": exportSave(); break;
    case "import": importSave(); break;
    case "skip": S.skipStory = !S.skipStory; break;
    case "ngplus": if (confirm("Begin New Game+? Everything resets except your endings, trophies and Sanctuary.")) newGamePlus(); break;
    case "reset": if (confirm("Delete ALL progress, including endings?")) { localStorage.removeItem(KEY); S = C.newState(); lastHtml = ""; parts.length = 0; } break;
  }
  renderTab(true); renderTop();
}

// ------------------------------------------------------------ tab content
const TABS = [
  { id:"reapers",   label:"Harvesters",   open:() => true },
  { id:"relics",    label:"Relics",    open:() => C.unlocked(S, "relics"),  hint:"Relics stir after your first rebirth." },
  { id:"memories",  label:"Memories",  open:() => S.cycle >= 2,             hint:"Memories return after your first rebirth." },
  { id:"rituals",   label:"Rituals",   open:() => C.unlocked(S, "rituals"), hint:"Rituals awaken in Cycle III." },
  { id:"sanctuary", label:"Sanctuary", open:() => true },
  { id:"chronicle", label:"Chronicle", open:() => true },
  { id:"trophies",  label:"Legacies",  open:() => true },
  { id:"menu",      label:"Settings",      open:() => true },
];

function reapersHtml() {
  let h = `<div class="qty">${[1, 10, 100, "max"].map(q => `<button data-act="qty" data-q="${q}" class="${q === qty ? "on" : ""}">${q === "max" ? "Max" : "x" + q}</button>`).join("")}</div>`;
  const cc = C.clickCost(S);
  h += `<button class="item" data-act="click" ${S.souls < cc ? "disabled" : ""}><div class="row"><b>Sharper Scythe (Lv ${S.clickLevel})</b><span>${C.fmt(cc)}</span></div><div class="dim small">+1 base reaping power</div></button>`;
  for (const g of C.GENS) {
    if (!C.genVisible(S, g)) continue;
    const n = S.owned[g.id] || 0, b = bulkCost(g, qty);
    const dis = qty === "max" ? b.k < 1 : S.souls < b.total;
    const each = g.sps * C.genMult(S, g) * C.globalMult(S);
    const nm = C.MILESTONES.find(m => m > n);
    h += `<button class="item" data-act="gen" data-id="${g.id}" ${dis ? "disabled" : ""}>` +
      `<div class="row"><b>${g.name}</b><span>x${n}</span></div>` +
      `<div class="row"><span class="dim small">${g.desc}</span><span>${qty === "max" ? (b.k ? `+${b.k} · ` : "") : ""}${C.fmt(qty === "max" ? (b.k ? b.total : C.genCost(S, g)) : b.total)}</span></div>` +
      `<div class="dim small">${C.fmt(each)}/s each${nm ? ` · x2 at ${nm}` : ""}</div></button>`;
  }
  return h;
}
function relicsHtml() {
  const vis = C.RELICS.filter(r => C.relicVisible(S, r)).sort((a, b) => a.cost - b.cost);
  const have = C.RELICS.filter(r => S.relics[r.id]).length;
  let h = `<div class="note">Relics are lost when you are reborn. Owned this life: ${have}</div>`;
  if (!vis.length) return h + `<div class="note">No relics within reach. Own more reapers and keep harvesting.</div>`;
  for (const r of vis.slice(0, 10)) {
    h += `<button class="item" data-act="relic" data-id="${r.id}" ${S.souls < r.cost ? "disabled" : ""}><div class="row"><b>${r.name}</b><span>${C.fmt(r.cost)}</span></div><div class="dim small">${r.desc}</div></button>`;
  }
  if (vis.length > 10) h += `<div class="note">${vis.length - 10} more relics are hidden in the dark.</div>`;
  return h;
}
function memoriesHtml() {
  let h = `<div class="note">Essence: <b style="color:var(--glow)">${S.essence}</b> · Memories are permanent and survive rebirth.</div>`;
  if (S.totalEssence === 0) return h + `<div class="note">Complete your first life to earn Essence.</div>`;
  for (const m of C.MEMORIES) {
    const lv = C.memLevel(S, m.id), max = lv >= m.max;
    if (!C.memAvailable(S, m)) { h += `<div class="item dim small" style="padding:6px 4px"><b>${m.name}</b> · unlocks in Cycle ${R[m.req]}</div>`; continue; }
    const c = C.memCost(S, m);
    h += `<button class="item ${max ? "maxed" : ""}" data-act="mem" data-id="${m.id}" ${max || S.essence < c ? "disabled" : ""}><div class="row"><b>${m.name}</b><span>${max ? "MAX" : c + " Ess"}</span></div><div class="row dim small"><span>${m.desc}</span><span>${lv}/${m.max}</span></div></button>`;
  }
  return h;
}
function ritualsHtml() {
  const now = Date.now();
  let h = `<h3>Rituals</h3>`;
  for (const r of C.RITUALS) {
    if (S.cycle < r.unlock) { h += `<div class="item dim small" style="padding:6px 4px"><b>${r.name}</b> · unlocks in Cycle ${R[r.unlock]}</div>`; continue; }
    const left = C.ritualLeft(S, r, now), ready = C.ritualReady(S, r, now);
    h += `<button class="item" data-act="ritual" data-id="${r.id}" ${ready ? "" : "disabled"}><div class="row"><b>${r.name}</b><span>${ready ? "Ready" : C.fmtTime(left)}</span></div><div class="dim small">${r.desc} · cooldown ${C.fmtTime(C.ritualCd(S, r))}</div></button>`;
  }
  h += `<h3>Servants</h3>`;
  if (S.cycle < 4) h += `<div class="note">Servants answer in Cycle IV.</div>`;
  else if (!C.unlocked(S, "automation")) h += `<div class="note">Learn "Hollow Servants" in Memories to auto-buy reapers.</div>`;
  else h += `<button class="item" data-act="auto"><div class="row"><b>Auto-buy reapers</b><span>${S.autoOn ? "ON" : "OFF"}</span></div><div class="dim small">Buys the best-value reaper every ${6 - 1.5 * C.memLevel(S, "servant2")}s</div></button>`;
  return h;
}
function boonsHtml() {
  const Wd = C.World;
  let h = `<h3>Boons</h3><div class="note">Permanent. Bought with Shards, Fragments and Marks found on expeditions and in quests.</div>`;
  for (const b of Wd.BOONS) {
    const lv = Wd.boonLevel(S, b.id), c = Wd.boonCost(S, b.id), max = c == null;
    h += `<button class="item ${max ? "maxed" : ""}" data-act="boon" data-id="${b.id}" ${max || S.world[b.res] < c ? "disabled" : ""}><div class="row"><b>${b.name}</b><span>${max ? "MAX" : c + " " + Wd.RES_LABEL[b.res]}</span></div><div class="row dim small"><span>${b.desc}</span><span>${lv}/${b.costs.length}</span></div></button>`;
  }
  return h;
}
function expeditionsHtml() {
  const Wd = C.World, now = Date.now();
  let h = `<h3>Expeditions</h3>`;
  if (!Wd.roomUnlocked(S, "board")) return h + `<div class="note">Restore the Expedition Board to send spirits beyond the Veil.</div>`;
  const act = S.world.expeditions;
  for (const a of act) {
    const e = Wd.EXP_BY_ID[a.id], sp = Wd.SPIRIT_BY_ID[a.spirit], left = Wd.expeditionLeft(S, a.spirit, now);
    h += left > 0
      ? `<div class="item"><div class="row"><b>${e.name}</b><span>${C.fmtTime(left)}</span></div><div class="dim small">${sp.name} is away in the ${Wd.REGION_INFO[e.region].name}.</div></div>`
      : `<button class="item" data-act="claim" data-id="${a.spirit}"><div class="row"><b>${e.name}</b><span>Returned</span></div><div class="dim small">${sp.name} is back. Hear what they found.</div></button>`;
  }
  const idle = Wd.idleExplorers(S);
  if (!idle.some(x => x.id === pickSpirit)) pickSpirit = idle.length ? idle[0].id : null;
  const who = idle.find(x => x.id === pickSpirit) || idle[0];
  if (idle.length > 1) h += `<div class="qty">${idle.map(x => `<button data-act="pick" data-id="${x.id}" class="${x.id === pickSpirit ? "on" : ""}">${x.name}</button>`).join("")}</div>`;
  const list = Wd.availableExpeditions(S);
  if (!idle.length) h += `<div class="note">${act.length ? "All explorers are away." : "No explorer has joined the Sanctuary yet."}</div>`;
  else for (const e of list) {
    const rew = Object.entries(e.reward).map(([k, v]) => v + " " + ({ essence:"Essence", shards:"Shards", fragments:"Fragments", marks:"Marks" })[k]).join(", ");
    h += `<button class="item" data-act="send" data-id="${e.id}"><div class="row"><b>${e.name}</b><span>${e.mins}m</span></div><div class="dim small">${Wd.REGION_INFO[e.region].name} · risk ${Math.round(e.risk * 100)}% · ${rew}</div><div class="dim small">Send ${who.name}</div></button>`;
  }
  const locked = Wd.REGIONS.filter(r => !S.world.regions[r]);
  if (locked.length) h += `<div class="note">${locked.length} region${locked.length > 1 ? "s" : ""} still lie beyond reach.</div>`;
  h += `<div class="note">Resources: Shards ${S.world.shards} · Fragments ${S.world.fragments} · Marks ${S.world.marks}</div>`;
  return h;
}
function sanctuaryHtml() {
  const Wd = C.World;
  let h = `<div class="note">Restored rooms and bonds survive rebirth. Essence: <b style="color:var(--glow)">${S.essence}</b></div><h3>Rooms</h3>`;
  for (const r of Wd.ROOMS) {
    if (Wd.roomUnlocked(S, r.id)) h += `<div class="item maxed"><div class="row"><b>${r.name}</b><span>Restored</span></div><div class="dim small">${r.desc}</div></div>`;
    else if (!Wd.roomAvailable(S, r.id)) h += `<div class="item dim small" style="padding:6px 4px"><b>${r.name}</b> · unlocks in Cycle ${R[r.cycle]}</div>`;
    else h += `<button class="item" data-act="room" data-id="${r.id}" ${S.essence < r.cost ? "disabled" : ""}><div class="row"><b>${r.name}</b><span>${r.cost} Ess</span></div><div class="dim small">${r.desc}</div></button>`;
  }
  h += `<h3>Spirits</h3>`;
  const met = Wd.SPIRITS.filter(sp => S.world.spirits[sp.id]);
  if (!met.length) h += `<div class="note">No spirit has chosen to stay. Not yet.</div>`;
  for (const sp of met) {
    const p = Wd.questProgress(S, sp.id);
    h += `<div class="item"><div class="row"><b>${sp.name}</b><span class="dim small">${sp.title}</span></div>`;
    if (!p) h += `<div class="dim small">${sp.explorer ? "Willing to travel beyond the Veil." : "Their story is told, for now."}</div></div>`;
    else {
      const need = p.need >= 1000 ? C.fmt(p.need) : p.need, have = p.need >= 1000 ? C.fmt(p.have) : Math.min(p.have, p.need);
      const lbl = { caught:"spirits caught", lifetime:"lifetime souls", cycle:"cycle reached", rooms:"rooms restored" }[p.quest.req.t];
      h += `<div class="dim small"><b>${p.quest.title}</b> · ${lbl}: ${p.quest.req.t === "cycle" ? R[Math.min(p.have, 5)] + " / " + R[p.need] : have + " / " + need}</div>` +
        `<div class="dim small" style="font-style:italic">${p.quest.intro}</div>` +
        `<button class="item" data-act="quest" data-id="${sp.id}" ${p.ready ? "" : "disabled"}>${p.ready ? "Speak with " + sp.name : "Not yet"}</button>`;
      h += `</div>`;
    }
  }
  return h + expeditionsHtml() + boonsHtml();
}
function chronicleHtml() {
  const entry = (t, x, glow) => `<div class="entry"${glow ? ' style="border-color:var(--glow)"' : ""}><b>${t}</b>${x}</div>`;
  let story = "";
  for (let n = 1; n <= 5; n++) {
    if (!S.seen["c" + n]) continue;
    const ch = ST.CHAPTERS[n];
    story += entry(`Cycle ${R[n]}: ${ch.title}`, ch.text);
    ST.FRAGMENTS[n].forEach((t, i) => { if (S.seen[`f${n}_${i}`]) story += `<div class="entry" style="font-style:italic;border-color:var(--glow)">${t}</div>`; });
  }
  let end = "";
  for (const id of C.ENDINGS) if (S.endings[id]) end += entry(`Ending: ${ST.ENDINGS[id].title}`, ST.ENDINGS[id].text);
  const groups = [["Spirits", /^(met|quest)_/], ["Sanctuary and Regions", /^(room|region)_/], ["Expedition Discoveries", /^exp_/]];
  const rec = S.world.chronicle.filter(e => C.World.CHRONICLE_TEXT[e.id]);
  let h = "";
  const sec = (title, body) => { if (body) h += `<h3>${title}</h3>${body}`; };
  sec("The Story", story);
  for (const [title, re] of groups) sec(title, rec.filter(e => re.test(e.id)).map(e => entry(C.World.CHRONICLE_TEXT[e.id].title, C.World.CHRONICLE_TEXT[e.id].text, true)).join(""));
  sec("Endings", end);
  if (!h) return `<div class="note">Your story has not begun.</div>`;
  return `<div class="note">${rec.length} discoveries recorded · ${Object.keys(S.endings).length}/3 endings</div>` + h;
}
function trophiesHtml() {
  const n = C.achCount(S);
  let h = `<div class="note">${n}/${C.ACH.length} trophies · +${n * 2}% to everything</div><div class="trophies">`;
  for (const a of C.ACH) h += `<div class="trophy ${S.achievements[a.id] ? "got" : ""}"><b>${S.achievements[a.id] ? a.name : "???"}</b>${a.desc}</div>`;
  return h + `</div>`;
}
function menuHtml() {
  const t = C.fmtTime(S.stats.play);
  let h = `<div class="note">Playtime ${t} · Lifetime souls ${C.fmt(S.lifetime)} · Rebirths ${S.stats.ascensions} · Spirits caught ${S.stats.spirits}${S.ngPlus ? " · New Game+ " + S.ngPlus : ""}<br>Endings: ${C.endingsSeen(S)}/3</div>`;
  h += `<button class="item" data-act="save">Save now (autosaves every 15s)</button>`;
  h += `<button class="item" data-act="export">Export save to clipboard</button>`;
  h += `<button class="item" data-act="import">Import save</button>`;
  h += `<button class="item" data-act="skip">Skip story pop-ups: ${S.skipStory ? "ON" : "OFF"}</button>`;
  if (C.endingsSeen(S) > 0) h += `<button class="item" data-act="ngplus">Begin New Game+</button>`;
  h += `<button class="item" data-act="reset" style="border-color:var(--bad)">Delete all progress</button>`;
  return h;
}
const BUILDERS = { sanctuary:sanctuaryHtml, reapers:reapersHtml, relics:relicsHtml, memories:memoriesHtml, rituals:ritualsHtml, chronicle:chronicleHtml, trophies:trophiesHtml, menu:menuHtml };

function renderTabs() {
  const html = TABS.map(t => `<button data-tab="${t.id}" class="${t.id === tab ? "on" : ""} ${t.open() ? "" : "lock"}">${t.label}</button>`).join("");
  if ($("tabs").dataset.h !== html) { $("tabs").innerHTML = html; $("tabs").dataset.h = html; }
}
function renderTab(force) {
  renderTabs();
  const t = TABS.find(x => x.id === tab);
  const html = t.open() ? BUILDERS[tab]() : `<div class="note">${t.hint}</div>`;
  if (!force && html === lastHtml && tab === lastTab) return;
  const body = $("tabBody"), top = body.scrollTop;
  body.innerHTML = html; lastHtml = html; lastTab = tab;
  body.scrollTop = top;
}

// ------------------------------------------------------------ top panel
const BUFF_NAMES = { bloodtide:"Bloodtide", reaping:"Reaping Hour", spirit_sps:"Spirit's Frenzy", spirit_click:"Whispers" };
function renderTop() {
  const now = Date.now(), rate = C.sps(S, now);
  $("souls").textContent = C.fmt(S.souls);
  $("rate").textContent = C.fmt(rate) + " souls/sec" + (S.totalEssence ? ` · ${S.essence} Essence` : "");
  $("reap").textContent = `Reap  +${C.fmt(C.clickPower(S, now))}`;
  $("cycleName").textContent = `CYCLE ${R[S.cycle]} · ${C.CYCLES[S.cycle].name.toUpperCase()}` + (S.ngPlus ? ` · NG+${S.ngPlus}` : "");
  const p = C.progress(S);
  $("debtFill").style.width = (p * 100).toFixed(1) + "%";
  $("debtText").textContent = (S.cycle === C.FINAL_CYCLE ? "The Veil's weight" : "The debt") + `: ${C.fmt(S.run)} / ${C.fmt(C.goal(S))}`;
  const a = $("ascend");
  if (S.cycle < C.FINAL_CYCLE) {
    const ok = C.canAscend(S);
    a.disabled = !ok;
    a.textContent = ok ? `Be reborn  (+${C.essenceGain(S)} Essence)` : `Reborn at ${C.fmt(C.goal(S))} souls`;
    a.onclick = ascend;
  } else {
    a.disabled = !S.finale.ready;
    a.textContent = S.finale.ready ? (S.finale.chosen ? "Return to the Veil" : "Face the Veil") : `The Veil opens at ${C.fmt(C.goal(S))} souls`;
    a.onclick = showFinale;
  }
  const bs = S.buffs.filter(b => b.until > now).map(b => `${BUFF_NAMES[b.id] || b.id} x${b.mult} (${Math.ceil((b.until - now) / 1000)}s)`);
  $("buffs").textContent = bs.join("  ·  ");
  const sp = $("spirit");
  if (S.spirit) { sp.hidden = false; sp.style.left = S.spirit.x + "%"; sp.style.top = S.spirit.y + "%"; } else sp.hidden = true;
  document.documentElement.style.setProperty("--accent", PAL[S.cycle].accent);
  document.documentElement.style.setProperty("--glow", PAL[S.cycle].glow);
}

// ------------------------------------------------------------ canvas
const cv = $("field"), ctx = cv.getContext("2d");
// Draw the existing scene at its logical resolution, then scale it into a
// higher-density canvas so it remains crisp without changing game logic.
ctx.scale(4, 4);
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

function sparkBurst(n) { for (let i = 0; i < n; i++) parts.push({ x:VX - 20 + Math.random() * 40, y:GROUND - Math.random() * 10, life:1, v:.3 + Math.random() * .5 }); }
function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

function draw(ts) {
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
    h.x += h.d * h.s; if (h.x < 4 || h.x > 150) h.d *= -1;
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
  ctx.fillStyle = "rgba(4,3,8,.5)"; ctx.beginPath(); ctx.ellipse(VX, GROUND + 1, 13, 2.3, 0, 0, Math.PI * 2); ctx.fill();
  const cloak = ctx.createLinearGradient(VX - 10, 0, VX + 10, 0);
  cloak.addColorStop(0, "#17111f"); cloak.addColorStop(.55, "#30243c"); cloak.addColorStop(1, "#100d17");
  ctx.fillStyle = cloak; ctx.beginPath(); ctx.moveTo(VX - 4, vy - 18); ctx.quadraticCurveTo(VX - 8, vy - 13, VX - 10, vy); ctx.lineTo(VX + 9, vy); ctx.quadraticCurveTo(VX + 7, vy - 12, VX + 4, vy - 18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#21182c"; ctx.beginPath(); ctx.ellipse(VX, vy - 20, 5.3, 6.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0a0810"; ctx.beginPath(); ctx.moveTo(VX - 6, vy - 20); ctx.quadraticCurveTo(VX, vy - 31, VX + 7, vy - 19); ctx.lineTo(VX + 4, vy - 17); ctx.lineTo(VX - 4, vy - 17); ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.glow; ctx.shadowColor = pal.glow; ctx.shadowBlur = 5;
  ctx.fillRect(VX - 2, vy - 20, 1.2, 1); ctx.fillRect(VX + 1.5, vy - 20, 1.2, 1); ctx.shadowBlur = 0;
  ctx.strokeStyle = "#b9a7cb"; ctx.lineWidth = 1.15; ctx.beginPath(); ctx.moveTo(VX + 7, vy - 1); ctx.lineTo(VX + 8, vy - 29); ctx.stroke();
  ctx.strokeStyle = "#e1d5e9"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(VX + 8, vy - 29); ctx.quadraticCurveTo(VX + 18, vy - 33, VX + 15, vy - 24); ctx.stroke();
  if (swing > 0) { swing--; ctx.globalAlpha = .65; ctx.strokeStyle = pal.glow; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(VX + 7, vy - 23, 15, -.8, .7); ctx.stroke(); ctx.globalAlpha = 1; }

  // Souls drift from the graves toward the Warden.
  if (parts.length < 120 && Math.random() < Math.min(1, Math.log10(C.sps(S, now) + 1) * .1)) {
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
$("reap").addEventListener("pointerdown", e => { e.preventDefault(); reap(); });
$("reap").addEventListener("click", e => { if (e.detail === 0) reap(); });
function reap() { C.reap(S, Date.now()); swing = 5; sparkBurst(5); }
$("spirit").addEventListener("pointerdown", e => {
  e.preventDefault();
  const r = C.catchSpirit(S, Date.now());
  if (!r) return;
  toast(r.kind === "souls" ? `The spirit gifts you ${C.fmt(r.amount)} souls.` : r.kind === "frenzy" ? "The spirit's blessing: souls/sec x7 for 30s." : "The spirit whispers: reaping power x20 for 15s.");
  sparkBurst(20);
});
document.addEventListener("keydown", e => {
  if (e.code === "Space" && !modalOpen && !(e.target && /input|textarea/i.test(e.target.tagName))) { e.preventDefault(); if (!e.repeat) reap(); }
});

// ------------------------------------------------------------ main loops
let lastMs = Date.now();
setInterval(() => {
  const now = Date.now(); let gap = (now - lastMs) / 1000; lastMs = now;
  if (gap > 900) { S.lastSave = now - gap * 1000; const off = C.offline(S, now); announceOffline(off); gap = 0; }
  C.tick(S, gap, now);
  drain(); renderTop();
}, 100);
setInterval(() => renderTab(false), 250);
setInterval(save, 15000);
window.addEventListener("beforeunload", save);
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
(function frame(ts) { draw(ts); requestAnimationFrame(frame); })(0);

function announceOffline(off) {
  if (off && off.gained > 0) log(`You were gone ${C.fmtTime(off.away)}. Your servants gathered ${C.fmt(off.gained)} souls.`);
}

// ------------------------------------------------------------ boot
renderTop(); renderTab(true);
if (S._offline) announceOffline(S._offline);
if (!S.seen.c1) log("The grey waits. Begin the harvest.");

})();
