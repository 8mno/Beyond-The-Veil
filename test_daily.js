// Daily Rites.
const C = require("./src/core.js");
let n = 0;
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exit(1); } n++; };
const DAY = 86400000, t = 20000 * DAY + 5000;
let S = C.newState();
C.tickDaily(S, t); ok(!S.daily, "not before 500 lifetime souls");
S.lifetime = S.run = 1000;
C.tickDaily(S, t);
ok(S.daily.day === 20000 && S.daily.list.length === 3, "three rites for the day");
ok(S.daily.list.every(e => C.DAILY_BY_ID[e.id].min <= 1), "only kinds available in cycle 1");
for (let i = 0; i < 300; i++) C.reap(S, t + i);
ok(S.daily.list.find(e => e.id === "d_reap").done, "reap rite completes");
ok(S.queue.filter(e => e.type === "daily").length === 1, "paid once");
S.souls = 1e12; for (let i = 0; i < 30; i++) C.buyGen(S, "wisp");
for (let i = 0; i < 3; i++) { S.hollow = { x:1, y:1, hp:1, max:1, until:t + 9000 }; C.strikeHollow(S, t); }
ok(S.daily.bonus && S.stats.rites === 1 && S.queue.filter(e => e.type === "dailyall").length === 1, "all three bonus once");
const list = JSON.stringify(S.daily);
C.tickDaily(S, t + 3600000); ok(JSON.stringify(S.daily) === list, "same day keeps progress");
C.tickDaily(S, t - 3 * DAY); ok(JSON.stringify(S.daily) === list, "clock rewind cannot reroll");
let R = C.deserialize(C.serialize(S)); ok(JSON.stringify(R.daily) === list, "survives save and load");
ok(JSON.stringify(C.newGamePlus(S).daily) === list, "New Game+ cannot farm them again");
C.tickDaily(S, t + DAY); ok(S.daily.day === 20001 && !S.daily.bonus && S.daily.list.every(e => !e.p), "new day, new rites");
const raw = JSON.parse(C.serialize(S)); raw.daily.list = [{ id:"zzz" }, { id:"d_buy", p:999 }];
R = C.deserialize(JSON.stringify(raw)); ok(R.daily.list.length === 1 && R.daily.list[0].p === 30, "sanitised");
const old = JSON.parse(C.serialize(S)); delete old.daily; ok(C.deserialize(JSON.stringify(old)).daily === null, "older saves load");
console.log(n + " daily checks passed");
