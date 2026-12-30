// BEYOND THE VEIL - authoritative game server (Phase 3B). Zero dependencies: Node 18+.
// The server runs the same Core engine as the browser and owns every player's state. Clients send ACTIONS only
// ("buy 10 wisps"), never numbers, so editing localStorage or the console cannot change what a player owns.
//   PORT=8787 DATA_DIR=./data ALLOWED_ORIGIN=https://8mno.github.io node server/server.js
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const C = require("../src/core.js"), W = C.World, SaveStore = require("../src/savestore.js");

const MAX_CPS = 25;            // reaps per second a human can plausibly make (sustained)
const MAX_BATCH = 60;          // reaps accepted in one request
const MAX_ACTIONS_PER_SEC = 20;
const MAX_ACCOUNTS = parseInt(process.env.MAX_ACCOUNTS || "5000", 10);
const MAX_BODY = 2048;
const BACKUP_EVERY = 10 * 60e3;   // progress a restore can cost, at most
const isObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const accountError = code => Object.assign(new Error(code), { account:code });

function createServer(opts) {
  opts = opts || {};
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, "data");
  const origin = opts.allowedOrigin || process.env.ALLOWED_ORIGIN || "*";
  const adminKey = opts.adminKey || process.env.ADMIN_KEY || "";
  const clock = opts.clock || Date.now;
  fs.mkdirSync(dataDir, { recursive:true });

  const players = new Map();                                   // id -> { id, tokenHash, S, last, reapTokens, actTokens, bucketAt }
  const hash = t => crypto.createHash("sha256").update(t).digest("hex");
  const fileOf = id => path.join(dataDir, id + ".json");

  const backupOf = id => path.join(dataDir, id + ".bak");     // not .json: those are the accounts themselves
  function writeWhole(file, data) { fs.writeFileSync(file + ".tmp", data); fs.renameSync(file + ".tmp", file); }
  // A failed write must leave memory matching the disk, or the player is told "failed" about progress that later appears.
  function forget(p) {
    players.delete(p.id);
    let kept = false; try { kept = JSON.parse(fs.readFileSync(fileOf(p.id), "utf8")).username === p.username; } catch (e) { kept = fs.existsSync(fileOf(p.id)); }
    if (p.username && !kept && names.get(p.username) === p.id) names.delete(p.username);
  }
  function persist(p) {
    const data = JSON.stringify({ id:p.id, tokens:p.tokens, username:p.username || null, display:p.display || null, pw:p.pw || null, rec:p.rec || null, state:C.serialize(p.S), last:p.last });
    try { writeWhole(fileOf(p.id), data); } catch (e) { forget(p); throw e; }
    // The backup follows every change to sign-in details at once, so restoring it cannot revive a signed-out session or an old password.
    const key = JSON.stringify([p.tokens, p.username, p.pw, p.rec]);
    if (key === p.bakKey && clock() - p.bakAt < BACKUP_EVERY) return;
    try { writeWhole(backupOf(p.id), data); p.bakKey = key; p.bakAt = clock(); }
    catch (e) { console.error("backup failed for " + p.id + ": " + e.message); if (key !== p.bakKey) { try { fs.unlinkSync(backupOf(p.id)); } catch (x) { /* none */ } } }
  }
  function readAccount(file, id) {
    const d = JSON.parse(fs.readFileSync(file, "utf8"));
    const tokens = isObject(d) && (d.tokens || [d.tokenHash]);
    if (!tokens || d.id !== id || !Array.isArray(tokens) || !tokens.every(t => typeof t === "string") || typeof d.state !== "string" || !Number.isFinite(d.last)) throw new Error("wrong contents");
    const check = SaveStore.inspect(d.state, C.SAVE_VERSION);
    if (!check.ok) { if (check.reason === "newer") throw accountError("account_newer"); throw new Error("bad state"); }
    return { id, tokens, username:d.username || null, display:d.display || null, pw:d.pw || null, rec:d.rec || null, S:C.deserialize(d.state), last:d.last, reapTokens:MAX_BATCH, actTokens:MAX_ACTIONS_PER_SEC, bucketAt:clock() };
  }
  function load(id) {
    if (players.has(id)) return players.get(id);
    if (!/^[a-f0-9]{16}$/.test(id) || !fs.existsSync(fileOf(id))) return null;
    let p;
    try { p = readAccount(fileOf(id), id); }
    catch (e) {
      console.error("player file " + id + ": " + e.message);
      if (e.account) throw e;                                  // written by a newer build: never replace it with an older copy
      try { p = readAccount(backupOf(id), id); } catch (x) { throw accountError("account_damaged"); }
      fs.copyFileSync(fileOf(id), path.join(dataDir, id + ".corrupt-" + clock()));
      persist(p); console.error("player file " + id + ": restored from backup");
    }
    players.set(id, p); return p;
  }
  function countAccounts() { return fs.readdirSync(dataDir).filter(f => f.endsWith(".json")).length; }

  // ---- accounts: unique usernames, scrypt password hashes, up to 5 login sessions per account
  const names = new Map();   // lowercase username -> id
  for (const f of fs.readdirSync(dataDir).filter(f => f.endsWith(".json"))) {
    const id = f.slice(0, -5);
    for (const file of [fileOf(id), path.join(dataDir, id + ".bak")]) {   // a damaged account keeps its name through its backup
      try { const d = JSON.parse(fs.readFileSync(file, "utf8")); if (d.id !== id) continue; if (d.username) names.set(d.username, id); break; } catch (e) { /* try the backup */ }
    }
  }
  const RESERVED = new Set(["admin", "administrator", "moderator", "mod", "system", "server", "support", "warden", "vael", "null", "undefined", "root"]);
  // A short list on purpose: long ones catch innocent names. The owner can remove anything that slips through.
  const BLOCKED = ["fuck", "shit", "cunt", "nigger", "nigga", "faggot", "retard", "rapist", "hitler", "whore", "slut", "porn", "penis", "vagina", "kike", "chink"];
  const LEET = { 0:"o", 1:"i", 3:"e", 4:"a", 5:"s", 7:"t" };
  const offensive = name => { const n = name.toLowerCase().replace(/_/g, "").replace(/[013457]/g, c => LEET[c]); return BLOCKED.some(w => n.includes(w)); };
  function removeAccount(p) {
    for (const f of fs.readdirSync(dataDir).filter(f => f.startsWith(p.id + "."))) {   // the account, its backup and any set-aside copy
      try { fs.unlinkSync(path.join(dataDir, f)); } catch (e) { if (e.code !== "ENOENT") throw e; }
    }
    if (p.username) names.delete(p.username);
    players.delete(p.id); boardCache.at = 0;
  }
  const EVENTS = new Set(["load", "begin", "reap", "harvester", "min5", "min15", "rebirth", "grey", "greyfield", "greyrebirth", "return"]);
  const statsFile = path.join(dataDir, "stats.dat");          // not .json: those are player files
  const readStats = () => { try { return JSON.parse(fs.readFileSync(statsFile, "utf8")); } catch (e) { return {}; } };
  function checkCreds(username, password) {
    if (typeof username !== "string" || !/^[A-Za-z0-9_]{3,16}$/.test(username)) return "bad_username";
    if (RESERVED.has(username.toLowerCase())) return "reserved_username";
    if (typeof password !== "string" || password.length < 8 || password.length > 72) return "bad_password";
    if (password.toLowerCase() === username.toLowerCase()) return "bad_password";
    return null;
  }
  function hashPw(pw) { const salt = crypto.randomBytes(16); return salt.toString("hex") + ":" + crypto.scryptSync(pw, salt, 32).toString("hex"); }
  function checkPw(pw, stored) {
    const [salt, h] = String(stored || "").split(":"); if (!salt || !h) return false;
    const a = crypto.scryptSync(pw, Buffer.from(salt, "hex"), 32), b = Buffer.from(h, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  function newSession(p) { const secret = crypto.randomBytes(32).toString("hex"); p.tokens = p.tokens.concat(hash(secret)).slice(-5); return p.id + "." + secret; }
  function claimName(p, username, password) {
    const err = checkCreds(username, password) || (offensive(username) ? "reserved_username" : null); if (err) return err;
    const key = username.toLowerCase(); if (names.has(key)) return "username_taken";
    if (p.username) return "already_has_account";
    p.username = key; p.display = username; p.pw = hashPw(password); names.set(key, p.id); return null;
  }
  // Recovery codes stand in for email: shown once, stored only as a hash, replaced after every use.
  const CODE_ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";           // 32 letters, none that look alike
  const normCode = c => String(c).toUpperCase().replace(/[^A-Z0-9]/g, "");
  function newCode(p) {
    const raw = Array.from(crypto.randomBytes(20), b => CODE_ABC[b & 31]).join("");   // 100 bits
    p.rec = hash(raw); return raw.match(/.{5}/g).join("-");
  }
  const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const fails = new Map();   // login failure log: "u:name" and "ip:addr" -> timestamps
  function tooManyFails(key, now, max) { const l = (fails.get(key) || []).filter(t => now - t < 15 * 60e3); fails.set(key, l); return l.length >= max; }
  function addFail(key, now) { const l = fails.get(key) || []; l.push(now); fails.set(key, l); }

  // ---- leaderboard (public): only accounts that chose a username. Cached for 30 s.
  let boardCache = { at:0, rows:[] };
  function leaderboard(now) {
    if (now - boardCache.at < 30e3) return boardCache.rows;
    /** @type {any[]} */
    const rows = [];
    for (const f of fs.readdirSync(dataDir).filter(f => f.endsWith(".json"))) {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8")); if (!d.username) continue;
        const live = players.get(d.id); const S = live ? live.S : C.deserialize(d.state);
        rows.push({ id:d.id, name:(live && live.display) || d.display || d.username, lifetime:Math.floor(S.lifetime), cycle:S.cycle, endings:C.endingsSeen(S), ngPlus:S.ngPlus || 0, greyField:S.grey ? S.grey.field : 1, greyCleared:S.grey ? S.grey.cleared : 0, greyBest:S.grey ? S.grey.best : 1, greyRebirths:S.grey ? S.grey.rebirths : 0 });
      } catch (e) { /* skip */ }
    }
    rows.sort((a, b) => (b.ngPlus - a.ngPlus) || (b.endings - a.endings) || (b.cycle - a.cycle) || (b.lifetime - a.lifetime));
    rows.forEach((r, i) => { r.rank = i + 1; });
    boardCache = { at:now, rows };
    return rows;
  }

  // Bring a player's state up to the server's clock. The client's clock is never consulted.
  function advance(p, now) {
    const S = p.S, gap = (now - p.last) / 1000;
    if (gap <= 0) return;
    if (gap > 900) { S.lastSave = p.last; C.offline(S, now); }
    else for (let left = gap; left > 0; left -= 5) C.tick(S, Math.min(5, left), now);
    S.lastSave = now; p.last = now;
  }
  function refill(p, now) {
    const dt = Math.max(0, (now - p.bucketAt) / 1000); p.bucketAt = now;
    p.reapTokens = Math.min(MAX_BATCH, p.reapTokens + dt * MAX_CPS);
    p.actTokens = Math.min(MAX_ACTIONS_PER_SEC, p.actTokens + dt * MAX_ACTIONS_PER_SEC);
  }
  const num = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi) ? v : null;
  const idStr = v => (typeof v === "string" && /^[a-z0-9_]{1,40}$/.test(v)) ? v : null;

  // Every action the browser UI can take. Returns { ok, error? , extra? }.
  function perform(p, a, body, now) {
    const S = p.S;
    switch (a) {
      case "reap": {
        const n = num(body.n, 1, MAX_BATCH); if (n == null) return { ok:false, error:"bad_count" };
        const k = Math.min(n, Math.floor(p.reapTokens)); if (k < 1) return { ok:false, error:"too_fast" };
        p.reapTokens -= k; for (let i = 0; i < k; i++) C.reap(S, now); return { ok:true, extra:{ reaped:k } };
      }
      case "catch": { const r = C.catchSpirit(S, now); return r ? { ok:true, extra:{ caught:r } } : { ok:false, error:"no_spirit" }; }
      case "sweep": {
        const pts = body.pts;
        if (!Array.isArray(pts) || !pts.length || pts.length > C.GREY_MAX_PTS || !pts.every(i => num(i, 0, C.GREY_N - 1) != null)) return { ok:false, error:"bad_request" };
        // at most 40 strokes a second, so a script cannot empty fields faster than a fast hand
        p.strokes = Math.min(60, (p.strokes == null ? 60 : p.strokes) + Math.max(0, now - (p.strokeAt || now)) * 0.04); p.strokeAt = now;
        const k = Math.min(pts.length, Math.floor(p.strokes)); if (k < 1) return { ok:false, error:"too_fast" };
        p.strokes -= k; C.sweep(S, pts.slice(0, k), now); return { ok:true };
      }
      case "greyup": { const id = idStr(body.id); return id && C.greyBuy(S, id) ? { ok:true } : { ok:false, error:"cannot_afford" }; }
      case "greyperm": { const id = idStr(body.id); return id && C.greyPerm(S, id) ? { ok:true } : { ok:false, error:"cannot_afford" }; }
      case "greyrebirth": { const embers = C.greyRebirth(S); return embers ? { ok:true, extra:{ embers } } : { ok:false, error:"too_early" }; }
      case "strike": { const r = C.strikeHollow(S, now); return r ? { ok:true, extra:{ strike:r } } : { ok:false, error:"no_hollow" }; }
      case "gen": {
        const id = idStr(body.id), q = body.q === "max" ? "max" : num(body.q, 1, 100);
        if (!id || !C.GEN_BY_ID[id] || q == null) return { ok:false, error:"bad_request" };
        const before = S.owned[id] || 0; C.buyGenMany(S, id, q); return (S.owned[id] || 0) > before ? { ok:true } : { ok:false, error:"cannot_afford" };
      }
      case "click": return C.buyClick(S) ? { ok:true } : { ok:false, error:"cannot_afford" };
      case "relic": { const id = idStr(body.id); return id && C.buyRelic(S, id) ? { ok:true } : { ok:false, error:"cannot_buy" }; }
      case "mem": { const id = idStr(body.id); return id && C.buyMemory(S, id) ? { ok:true } : { ok:false, error:"cannot_buy" }; }
      case "ritual": { const id = idStr(body.id); return id && C.useRitual(S, id, now) ? { ok:true } : { ok:false, error:"not_ready" }; }
      case "room": { const id = idStr(body.id); return id && W.restoreRoom(S, id) ? { ok:true } : { ok:false, error:"cannot_buy" }; }
      case "boon": { const id = idStr(body.id); return id && W.buyBoon(S, id) ? { ok:true } : { ok:false, error:"cannot_buy" }; }
      case "send": { const id = idStr(body.id), sp = idStr(body.spirit); return id && sp && W.startExpedition(S, id, sp, now) ? { ok:true } : { ok:false, error:"cannot_send" }; }
      case "claim": { const sp = idStr(body.spirit); const r = sp && W.claimExpedition(S, sp, now); return r ? { ok:true, extra:{ claimed:{ success:r.success, gain:r.gain, exp:r.exp.id } } } : { ok:false, error:"not_ready" }; }
      case "quest": { const sp = idStr(body.spirit); const r = sp && W.completeQuest(S, sp); return r ? { ok:true, extra:{ quest:r.id } } : { ok:false, error:"not_ready" }; }
      case "auto": S.autoOn = !S.autoOn; return { ok:true };
      case "skip": S.skipStory = !S.skipStory; return { ok:true };
      case "edict": { const id = idStr(body.id); return id && C.chooseEdict(S, id) ? { ok:true } : { ok:false, error:"cannot_buy" }; }
      case "ascend": return C.canAscend(S) ? (C.ascend(S), { ok:true }) : { ok:false, error:"not_ready" };
      case "ending": { const id = idStr(body.id); return id && C.chooseEnding(S, id) ? { ok:true } : { ok:false, error:"not_ready" }; }
      case "ngplus": { if (C.endingsSeen(S) < 1) return { ok:false, error:"not_ready" }; p.S = C.newGamePlus(S); return { ok:true }; }
      default: return { ok:false, error:"unknown_action" };
    }
  }

  const snapshot = (p, extra) => Object.assign({ ok:true, state:C.serialize(p.S), events:p.S.queue.splice(0), serverTime:clock() }, extra || {});

  function readBody(req, cb) {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > MAX_BODY) { req.destroy(); } else chunks.push(c); });
    req.on("end", () => {
      let body, bad = null; try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}; } catch (e) { bad = e; }
      try { cb(bad, body); } catch (e) { fail(/** @type {any} */ (req).res, e); }
    });
  }
  function send(res, code, obj) {
    res.writeHead(code, { "Content-Type":"application/json", "Access-Control-Allow-Origin":origin, "Access-Control-Allow-Headers":"Authorization, Content-Type", "Access-Control-Allow-Methods":"GET, POST, OPTIONS", "Cache-Control":"no-store" });
    res.end(JSON.stringify(obj));
  }
  // One request's failure answers that request only.
  function fail(res, e) {
    const code = e.account || (e.code ? "storage_failed" : "server_error");
    console.error(code + ": " + e.message);
    if (!res.headersSent) send(res, 503, { ok:false, error:code });
  }
  function auth(req) {
    const m = /^Bearer ([a-f0-9]{16})\.([a-f0-9]{64})$/.exec(req.headers.authorization || ""); if (!m) return null;
    const p = load(m[1]); if (!p) return null;
    const a = Buffer.from(hash(m[2]));
    const hit = p.tokens.some(t => { const b = Buffer.from(t); return a.length === b.length && crypto.timingSafeEqual(a, b); });
    if (hit) req.secretHash = hash(m[2]);
    return hit ? p : null;
  }

  const registerLog = new Map();   // ip -> timestamps, to slow account farming
  // Behind Railway's proxy every socket looks the same, so take the address its edge reports. Elsewhere the header could be forged.
  const behindProxy = opts.trustProxy != null ? opts.trustProxy : !!process.env.RAILWAY_PROJECT_ID;
  const ipOf = req => (behindProxy && req.headers["x-real-ip"]) || req.socket.remoteAddress || "?";
  const server = http.createServer((req, res) => {
    /** @type {any} */ (req).res = res;
    try { handle(req, res); } catch (e) { fail(res, e); }
  });
  function handle(req, res) {
    if (req.method === "OPTIONS") return send(res, 204, {});
    const url = req.url.split("?")[0], now = clock();
    if (req.method === "GET" && url === "/api/health") return send(res, 200, { ok:true });
    if (req.method === "POST" && url === "/api/event") {             // anonymous totals per day, nothing about who
      return readBody(req, (err, body) => {
        const name = body && body.e, ip = "e:" + ipOf(req);
        if (err || !EVENTS.has(name)) return send(res, 400, { ok:false, error:"bad_event" });
        if (tooManyFails(ip, now, 60)) return send(res, 429, { ok:false, error:"rate_limited" });
        addFail(ip, now);
        const day = new Date(now).toISOString().slice(0, 10), stats = readStats();
        (stats[day] = stats[day] || {})[name] = (stats[day][name] || 0) + 1;
        for (const d of Object.keys(stats).sort().slice(0, -180)) delete stats[d];
        fs.writeFileSync(statsFile + ".tmp", JSON.stringify(stats)); fs.renameSync(statsFile + ".tmp", statsFile);
        send(res, 200, { ok:true });
      });
    }
    if (req.method === "GET" && url === "/api/stats") return send(res, 200, { ok:true, days:readStats() });
    if (req.method === "POST" && url === "/api/register") {
      const ip = ipOf(req), log = (registerLog.get(ip) || []).filter(t => now - t < 3600e3);
      if (log.length >= 10) return send(res, 429, { ok:false, error:"rate_limited" });
      if (countAccounts() >= MAX_ACCOUNTS) return send(res, 503, { ok:false, error:"server_full" });
      log.push(now); registerLog.set(ip, log);
      const id = crypto.randomBytes(8).toString("hex"), token = crypto.randomBytes(32).toString("hex");
      const S = C.newState(); S.lastSave = now;
      const p = { id, tokens:[hash(token)], username:null, pw:null, S, last:now, reapTokens:MAX_BATCH, actTokens:MAX_ACTIONS_PER_SEC, bucketAt:now };
      players.set(id, p); persist(p);
      return send(res, 200, { ok:true, id, token:id + "." + token, state:C.serialize(S), serverTime:now });
    }
    if (url === "/api/state" && req.method === "GET") {
      const p = auth(req); if (!p) return send(res, 401, { ok:false, error:"unauthorized" });
      advance(p, now); persist(p); return send(res, 200, snapshot(p));
    }
    if (url === "/api/action" && req.method === "POST") {
      const p = auth(req); if (!p) return send(res, 401, { ok:false, error:"unauthorized" });
      return readBody(req, (err, body) => {
        if (err || !body || typeof body !== "object") return send(res, 400, { ok:false, error:"bad_json" });
        refill(p, now);
        if (p.actTokens < 1) return send(res, 429, { ok:false, error:"too_fast" });
        p.actTokens -= 1;
        advance(p, now);
        const r = perform(p, body.a, body, now);
        persist(p);
        return send(res, 200, Object.assign(snapshot(p, r.extra), { ok:r.ok, error:r.error }));
      });
    }
    if (req.method === "POST" && url === "/api/signup") {
      return readBody(req, (err, body) => {
        if (err || !body) return send(res, 400, { ok:false, error:"bad_json" });
        const ip = ipOf(req), log = (registerLog.get(ip) || []).filter(t => now - t < 3600e3);
        if (log.length >= 10) return send(res, 429, { ok:false, error:"rate_limited" });
        if (countAccounts() >= MAX_ACCOUNTS) return send(res, 503, { ok:false, error:"server_full" });
        const id = crypto.randomBytes(8).toString("hex"), S = C.newState(); S.lastSave = now;
        const p = { id, tokens:[], username:null, display:null, pw:null, S, last:now, reapTokens:MAX_BATCH, actTokens:MAX_ACTIONS_PER_SEC, bucketAt:now };
        const e = claimName(p, body.username, body.password); if (e) return send(res, e === "username_taken" ? 409 : 400, { ok:false, error:e });
        log.push(now); registerLog.set(ip, log);
        const token = newSession(p), recovery = newCode(p); players.set(id, p); persist(p); boardCache.at = 0;
        send(res, 200, { ok:true, id, token, recovery, username:p.display, state:C.serialize(S), serverTime:now });
      });
    }
    if (req.method === "POST" && url === "/api/login") {
      return readBody(req, (err, body) => {
        if (err || !body || typeof body.username !== "string" || typeof body.password !== "string") return send(res, 400, { ok:false, error:"bad_json" });
        const key = body.username.toLowerCase(), ip = ipOf(req);
        if (tooManyFails("u:" + key, now, 5) || tooManyFails("ip:" + ip, now, 20)) return send(res, 429, { ok:false, error:"rate_limited" });
        const id = names.get(key), p = id ? load(id) : null;
        const good = checkPw(body.password.slice(0, 72), p ? p.pw : "00:00");   // always do the work, so timing does not reveal whether a name exists
        if (!p || !good) { addFail("u:" + key, now); addFail("ip:" + ip, now); return send(res, 401, { ok:false, error:"invalid_login" }); }
        fails.delete("u:" + key);
        const token = newSession(p); advance(p, now); persist(p);
        send(res, 200, Object.assign(snapshot(p), { token, id:p.id, username:p.display }));
      });
    }
    if (req.method === "POST" && url === "/api/recover") {          // forgotten password: name + recovery code + new password
      return readBody(req, (err, body) => {
        if (err || !body || typeof body.username !== "string" || typeof body.code !== "string") return send(res, 400, { ok:false, error:"bad_json" });
        const key = body.username.toLowerCase().slice(0, 16), ip = ipOf(req);
        if (tooManyFails("r:" + key, now, 5) || tooManyFails("ip:" + ip, now, 20)) return send(res, 429, { ok:false, error:"rate_limited" });
        const bad = checkCreds(body.username, body.password); if (bad) return send(res, 400, { ok:false, error:bad });
        const id = names.get(key), p = id ? load(id) : null;
        const good = sameHash(hash(normCode(body.code).slice(0, 40)), p && p.rec ? p.rec : hash("no such code"));
        if (!p || !p.rec || !good) { addFail("r:" + key, now); addFail("ip:" + ip, now); return send(res, 401, { ok:false, error:"invalid_code" }); }
        fails.delete("r:" + key); fails.delete("u:" + key);
        p.pw = hashPw(body.password); p.tokens = [];                 // every other device is signed out
        const token = newSession(p), recovery = newCode(p); advance(p, now); persist(p);
        send(res, 200, Object.assign(snapshot(p), { token, recovery, id:p.id, username:p.display }));
      });
    }
    if (req.method === "POST" && url === "/api/recovery-code") {     // signed in: get a fresh code (needs the password)
      const p = auth(req); if (!p) return send(res, 401, { ok:false, error:"unauthorized" });
      return readBody(req, (err, body) => {
        if (err || !body || typeof body.password !== "string") return send(res, 400, { ok:false, error:"bad_json" });
        if (!p.username) return send(res, 400, { ok:false, error:"no_account" });
        const key = "u:" + p.username;
        if (tooManyFails(key, now, 5)) return send(res, 429, { ok:false, error:"rate_limited" });
        if (!checkPw(body.password.slice(0, 72), p.pw)) { addFail(key, now); return send(res, 403, { ok:false, error:"invalid_login" }); }
        const recovery = newCode(p); persist(p); send(res, 200, { ok:true, recovery });
      });
    }
    if (req.method === "POST" && url === "/api/account") {
      const p = auth(req); if (!p) return send(res, 401, { ok:false, error:"unauthorized" });
      return readBody(req, (err, body) => {
        if (err || !body) return send(res, 400, { ok:false, error:"bad_json" });
        const e = claimName(p, body.username, body.password); if (e) return send(res, e === "username_taken" ? 409 : 400, { ok:false, error:e });
        const recovery = newCode(p); persist(p); boardCache.at = 0; send(res, 200, { ok:true, username:p.display, recovery });
      });
    }
    if (req.method === "POST" && url === "/api/delete-account") {     // signed in; named accounts confirm with their password
      const p = auth(req); if (!p) return send(res, 401, { ok:false, error:"unauthorized" });
      return readBody(req, (err, body) => {
        if (err || !body) return send(res, 400, { ok:false, error:"bad_json" });
        if (p.username) {
          const key = "u:" + p.username;
          if (tooManyFails(key, now, 5)) return send(res, 429, { ok:false, error:"rate_limited" });
          if (typeof body.password !== "string" || !checkPw(body.password.slice(0, 72), p.pw)) { addFail(key, now); return send(res, 403, { ok:false, error:"invalid_login" }); }
        }
        removeAccount(p); send(res, 200, { ok:true });
      });
    }
    if (req.method === "POST" && url === "/api/admin/remove") {       // off unless the owner sets a long ADMIN_KEY
      return readBody(req, (err, body) => {
        const ip = ipOf(req), key = adminKey;
        if (key.length < 24) return send(res, 404, { ok:false, error:"not_found" });
        if (tooManyFails("a:" + ip, now, 5)) return send(res, 429, { ok:false, error:"rate_limited" });
        if (err || !body || typeof body.key !== "string" || !sameHash(hash(body.key), hash(key))) { addFail("a:" + ip, now); return send(res, 403, { ok:false, error:"forbidden" }); }
        const id = names.get(String(body.username || "").toLowerCase()), p = id ? load(id) : null;
        if (!p) return send(res, 404, { ok:false, error:"no_account" });
        removeAccount(p); send(res, 200, { ok:true });
      });
    }
    if (req.method === "POST" && url === "/api/logout") {
      const p = auth(req); if (!p) return send(res, 401, { ok:false, error:"unauthorized" });
      p.tokens = p.tokens.filter(t => t !== req.secretHash); persist(p); return send(res, 200, { ok:true });
    }
    if (req.method === "GET" && url === "/api/me") {
      const p = auth(req); if (!p) return send(res, 401, { ok:false, error:"unauthorized" });
      return send(res, 200, { ok:true, id:p.id, username:p.display || null });
    }
    if (req.method === "GET" && url === "/api/leaderboard/grey") {          // Empty the Grey has its own table
      const me = auth(req);
      const rows = leaderboard(now).filter(r => r.greyCleared > 0).sort((a, b) => (b.greyBest - a.greyBest) || (b.greyRebirths - a.greyRebirths) || (b.greyCleared - a.greyCleared));
      return send(res, 200, { ok:true, top:rows.slice(0, 20).map((r, i) => ({ rank:i + 1, name:r.name, field:r.greyBest, rebirths:r.greyRebirths, cleared:r.greyCleared, you:!!(me && me.id === r.id) })) });
    }
    if (req.method === "GET" && url === "/api/leaderboard") {
      const rows = leaderboard(now), me = auth(req);
      const top = rows.slice(0, 50).map(r => ({ rank:r.rank, name:r.name, lifetime:r.lifetime, cycle:r.cycle, endings:r.endings, ngPlus:r.ngPlus, you:!!(me && me.id === r.id) }));
      const mine = me ? rows.find(r => r.id === me.id) : null;
      return send(res, 200, { ok:true, total:rows.length, top, me:mine ? { rank:mine.rank, name:mine.name, lifetime:mine.lifetime } : null });
    }
    send(res, 404, { ok:false, error:"not_found" });
  }
  server.players = players;
  return server;
}

if (require.main === module) {
  const port = parseInt(process.env.PORT || "8787", 10);
  createServer().listen(port, () => console.log("Beyond the Veil server on :" + port));
}
module.exports = { createServer };
