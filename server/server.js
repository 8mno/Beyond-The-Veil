// BEYOND THE VEIL - authoritative game server (Phase 3B). Zero dependencies: Node 18+.
// The server runs the same Core engine as the browser and owns every player's state. Clients send ACTIONS only
// ("buy 10 wisps"), never numbers, so editing localStorage or the console cannot change what a player owns.
//   PORT=8787 DATA_DIR=./data ALLOWED_ORIGIN=https://8mno.github.io node server/server.js
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const C = require("../src/core.js"), W = C.World;

const MAX_CPS = 25;            // reaps per second a human can plausibly make (sustained)
const MAX_BATCH = 60;          // reaps accepted in one request
const MAX_ACTIONS_PER_SEC = 20;
const MAX_ACCOUNTS = parseInt(process.env.MAX_ACCOUNTS || "5000", 10);
const MAX_BODY = 2048;

function createServer(opts) {
  opts = opts || {};
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, "data");
  const origin = opts.allowedOrigin || process.env.ALLOWED_ORIGIN || "*";
  const clock = opts.clock || Date.now;
  fs.mkdirSync(dataDir, { recursive:true });

  const players = new Map();                                   // id -> { id, tokenHash, S, last, reapTokens, actTokens, bucketAt }
  const hash = t => crypto.createHash("sha256").update(t).digest("hex");
  const fileOf = id => path.join(dataDir, id + ".json");

  function persist(p) {
    const tmp = fileOf(p.id) + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify({ id:p.id, tokenHash:p.tokenHash, state:C.serialize(p.S), last:p.last }));
    fs.renameSync(tmp, fileOf(p.id));
  }
  function load(id) {
    if (players.has(id)) return players.get(id);
    if (!/^[a-f0-9]{16}$/.test(id) || !fs.existsSync(fileOf(id))) return null;
    const d = JSON.parse(fs.readFileSync(fileOf(id), "utf8"));
    const p = { id, tokenHash:d.tokenHash, S:C.deserialize(d.state), last:d.last, reapTokens:MAX_BATCH, actTokens:MAX_ACTIONS_PER_SEC, bucketAt:clock() };
    players.set(id, p); return p;
  }
  function countAccounts() { return fs.readdirSync(dataDir).filter(f => f.endsWith(".json")).length; }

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
    req.on("end", () => { try { cb(null, chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch (e) { cb(e); } });
  }
  function send(res, code, obj) {
    res.writeHead(code, { "Content-Type":"application/json", "Access-Control-Allow-Origin":origin, "Access-Control-Allow-Headers":"Authorization, Content-Type", "Access-Control-Allow-Methods":"GET, POST, OPTIONS", "Cache-Control":"no-store" });
    res.end(JSON.stringify(obj));
  }
  function auth(req) {
    const m = /^Bearer ([a-f0-9]{16})\.([a-f0-9]{64})$/.exec(req.headers.authorization || ""); if (!m) return null;
    const p = load(m[1]); if (!p) return null;
    const a = Buffer.from(hash(m[2])), b = Buffer.from(p.tokenHash);
    return a.length === b.length && crypto.timingSafeEqual(a, b) ? p : null;
  }

  const registerLog = new Map();   // ip -> timestamps, to slow account farming
  const server = http.createServer((req, res) => {
    if (req.method === "OPTIONS") return send(res, 204, {});
    const url = req.url.split("?")[0], now = clock();
    if (req.method === "GET" && url === "/api/health") return send(res, 200, { ok:true });
    if (req.method === "POST" && url === "/api/register") {
      const ip = req.socket.remoteAddress || "?", log = (registerLog.get(ip) || []).filter(t => now - t < 3600e3);
      if (log.length >= 10) return send(res, 429, { ok:false, error:"rate_limited" });
      if (countAccounts() >= MAX_ACCOUNTS) return send(res, 503, { ok:false, error:"server_full" });
      log.push(now); registerLog.set(ip, log);
      const id = crypto.randomBytes(8).toString("hex"), token = crypto.randomBytes(32).toString("hex");
      const S = C.newState(); S.lastSave = now;
      const p = { id, tokenHash:hash(token), S, last:now, reapTokens:MAX_BATCH, actTokens:MAX_ACTIONS_PER_SEC, bucketAt:now };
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
    send(res, 404, { ok:false, error:"not_found" });
  });
  server.players = players;
  return server;
}

if (require.main === module) {
  const port = parseInt(process.env.PORT || "8787", 10);
  createServer().listen(port, () => console.log("Beyond the Veil server on :" + port));
}
module.exports = { createServer };
