#!/usr/bin/env node
// Stills and a contact sheet, so the film can be checked by eye before a render.
//   node stills.mjs <film>                 the middle of every shot
//   node stills.mjs <film> --per 3         three moments of every shot
//   node stills.mjs <film> --shots 4-7     only these shots
//   node stills.mjs <film> --at 1.2,3.5    exact seconds
// add --out other-folder to keep the last stills, --no-gpu without a graphics card
import fs from "node:fs";
import path from "node:path";
import { sync, readEpisode, shotTimes, hyperframes, gpuFlag, friendly } from "./sync.mjs";

friendly();
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf("--" + n); return i < 0 ? d : args[i + 1]; }, dir = path.resolve(args[0] && !args[0].startsWith("--") ? args[0] : "."), info = sync(dir), { ep, words } = readEpisode(dir), shots = shotTimes(ep, words);
let at = opt("at"); if (!at) { const per = +opt("per", 1), [x, y] = String(opt("shots", `1-${shots.length}`)).split("-").map(Number), pick = shots.slice(x - 1, y || x); at = pick.flatMap((s) => Array.from({ length: per }, (_, k) => (s.a + ((k + 0.5 + (per === 1 ? 0.15 : 0)) / per) * (s.b - s.a)).toFixed(2))).join(","); }
const out = opt("out", "stills"), list = at.split(","); console.log(`${info.shots} shots, ${list.length} stills`); let code = 0;
for (let i = 0, n = 0; i < list.length; i += 9, n++) { const o = list.length > 9 ? path.join(out, String(n + 1).padStart(2, "0")) : out; code ||= hyperframes(["snapshot", "--at", list.slice(i, i + 9).join(","), "--no-end", "-o", o, ...gpuFlag(args)], dir); const sheet = path.join(dir, o, "contact-sheet.jpg"); if (fs.existsSync(sheet)) console.log("LOOK AT: " + sheet); }
process.exit(code);
