// Lock approved shots: hash each SHOT.<name> function in the engine file plus its time range.
// `lock` writes shots.lock; `check` lists every locked shot whose code or timing changed since.
// Usage: node shot_lock.mjs lock|check <toon.js> <shots.json: [{id, a, b}]> [shots.lock]
import fs from "node:fs";
import crypto from "node:crypto";

const [cmd, engine, shotsFile, lockFile = "shots.lock"] = process.argv.slice(2);
const src = fs.readFileSync(engine, "utf8");
const shots = JSON.parse(fs.readFileSync(shotsFile, "utf8"));
function body(id) {
  const i = src.search(new RegExp(`\\b${id}\\s*\\(\\s*t\\b`));
  if (i < 0) return "";
  let depth = 0, j = src.indexOf("{", i);
  for (let k = j; k < src.length; k++) {
    if (src[k] === "{") depth++;
    if (src[k] === "}" && --depth === 0) return src.slice(i, k + 1);
  }
  return src.slice(i);
}
const hash = (s) => crypto.createHash("sha256").update(body(s.id) + `|${s.a}|${s.b}`).digest("hex").slice(0, 12);
if (cmd === "lock") {
  const lock = Object.fromEntries(shots.map((s) => [s.id, hash(s)]));
  fs.writeFileSync(lockFile, JSON.stringify(lock, null, 1));
  console.log(`locked ${shots.length} shots -> ${lockFile}`);
} else {
  const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));
  const changed = shots.filter((s) => lock[s.id] && lock[s.id] !== hash(s)).map((s) => s.id);
  console.log(changed.length ? `CHANGED locked shots: ${changed.join(", ")}` : "all locked shots unchanged");
  process.exit(changed.length ? 1 : 0);
}
