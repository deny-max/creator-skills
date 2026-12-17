#!/usr/bin/env node
// Makes a new film folder: template + engine.   node new_episode.mjs my-film [--portrait] [--style neon]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sync } from "./sync.mjs";

const args = process.argv.slice(2), dir = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--style"), skill = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
if (!dir) { console.error("usage: node new_episode.mjs <folder> [--portrait] [--style classic|ink|neon|paper|clay|blueprint|chalk]"); process.exit(2); }
const out = path.resolve(dir); if (fs.existsSync(path.join(out, "episode.js"))) { console.error(`${out} already holds a film (episode.js). Choose another folder.`); process.exit(1); }
fs.cpSync(path.join(skill, "template"), out, { recursive: true }); fs.copyFileSync(path.join(skill, "references", "stick3d.js"), path.join(out, "assets", "stick3d.js"));
const ep = path.join(out, "episode.js"); let s = fs.readFileSync(ep, "utf8"); if (args.includes("--portrait")) s = s.replace("size: [1920, 1080]", "size: [1080, 1920]"); const k = args.indexOf("--style"); if (k >= 0) s = s.replace(/style: "\w+"/, `style: "${args[k + 1]}"`); fs.writeFileSync(ep, s);
const r = sync(out); console.log(`film folder: ${out}\n  ${r.w}x${r.h}, ${r.dur} s, ${r.shots} shots, a running example\nnext:\n  1. put your voice in   ${path.join(out, "assets", "voice.wav")}\n  2. word times:         python "${path.join(skill, "scripts", "words.py")}" assets/voice.wav --script script.txt\n  3. write the shots in  episode.js\n  4. look:               node "${path.join(skill, "scripts", "stills.mjs")}" .\n  5. render:             node "${path.join(skill, "scripts", "render.mjs")}" . film.mp4`);
