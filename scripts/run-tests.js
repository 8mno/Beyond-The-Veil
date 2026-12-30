// Runs every test_*.js in the project root and reports each one. A missing dependency or an empty test file is a failure.
const { spawnSync } = require("child_process"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const missing = [["jsdom", process.env.JSDOM_PATH], ["playwright", process.env.PLAYWRIGHT_PATH]].filter(([name, at]) => { try { require.resolve(at || name, { paths:[root] }); return false; } catch (e) { return true; } });
if (missing.length) { console.error("FAIL: missing " + missing.map(m => m[0]).join(" and ") + ". Run: npm install"); process.exit(1); }

const only = process.argv.slice(2);
const files = only.length ? only : fs.readdirSync(root).filter(f => /^test_\w+\.js$/.test(f)).sort();
const failed = []; let checks = 0;
for (const f of files) {
  const began = Date.now();
  const r = spawnSync(process.execPath, [f], { cwd:root, encoding:"utf8", timeout:300000, maxBuffer:1e7 });
  const out = (r.stdout || "") + (r.stderr || ""), lines = (out.match(/^ok - /gm) || []).length;
  // older files print only a total ("13 daily checks passed"), so fall back to that
  const count = lines || [...out.matchAll(/^(?:(\d+) [\w -]*checks? passed|[\w -]*checks? passed|(\d+) tests passed)/gm)].reduce((n, m) => n + Number(m[1] || m[2] || 1), 0);
  const good = r.status === 0 && count > 0;
  checks += count;
  console.log(`${good ? "PASS" : "FAIL"}  ${f.padEnd(28)} ${String(count).padStart(3)} checks  ${((Date.now() - began) / 1000).toFixed(1)}s`);
  if (!good) {
    failed.push(f);
    console.log(out.split("\n").slice(-20).map(l => "      " + l).join("\n"));
    if (r.status === 0) console.log("      exited cleanly but reported no checks");
  }
}
console.log(`\n${files.length - failed.length} of ${files.length} test files passed, ${checks} checks.` + (failed.length ? " Failed: " + failed.join(", ") : ""));
process.exit(failed.length ? 1 : 0);
