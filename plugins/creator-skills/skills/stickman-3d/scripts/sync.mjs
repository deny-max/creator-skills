#!/usr/bin/env node
// Copies size, length, fps and sound from episode.js (and assets/words.js) into the tags of index.html.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function readEpisode(dir) {
  const ctx = { window: {} }; ctx.globalThis = ctx.window; vm.createContext(ctx);
  for (const f of ["assets/words.js", "episode.js"]) { const p = path.join(dir, f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, "utf8"), ctx, { filename: f }); }
  if (!ctx.window.EPISODE) throw new Error(`no window.EPISODE in ${path.join(dir, "episode.js")}`);
  return { ep: ctx.window.EPISODE, words: ctx.window.WORDS || null };
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

/** Start and end of every shot in seconds: the same word search that the engine does. */
export function shotTimes(ep, words) {
  const W = ((words && words.words) || []).map((w) => ({ w: norm(w.w), a: w.a, b: w.b })).filter((w) => w.w), dur = ep.duration || (words && words.duration) || 10; let prev = 0;
  const at = ep.shots.map((s, i) => {
    if (!i) return 0; if (typeof s.at === "number") return (prev = s.at);
    const m = String(s.at).match(/^(.*?)(>?)\s*([+-]\s*\d*\.?\d+)?$/), off = m[3] ? parseFloat(m[3].replace(/\s/g, "")) : 0, key = m[1].trim(); if (key[0] === "@") return (prev = parseFloat(key.slice(1)) + off);
    const p = key.split(/\s+/).map(norm).filter(Boolean), k = W.findIndex((w, j) => w.a >= prev - 0.06 && p.every((x, q) => W[j + q] && W[j + q].w === x)); if (k < 0) throw new Error(`shot ${i + 1}: the words "${key}" are not spoken after ${prev.toFixed(2)} s. Spoken there: ${((words && words.words) || []).filter((w) => w.a >= prev - 0.06).slice(0, 12).map((w) => w.w).join(" ") || "nothing"}`);
    return (prev = (m[2] ? W[k + p.length - 1].b : W[k].a) + off);
  });
  return at.map((a, i) => ({ a, b: i + 1 < at.length ? at[i + 1] : dur }));
}

/** HyperFrames finds the graphics card by itself; --no-gpu forces software drawing. */
export const gpuFlag = (args) => (args.includes("--no-gpu") ? ["--no-browser-gpu"] : []);

/** A mistake in episode.js is the user's to fix: print the message, not a stack trace. */
export function friendly() { process.on("uncaughtException", (e) => { console.error(`\n${process.env.DEBUG ? e.stack : e.message}`); process.exit(1); }); }

/** Runs the HyperFrames command line in a project folder. Set HYPERFRAMES to use another version. */
export function hyperframes(args, cwd) {
  const win = process.platform === "win32", q = (a) => (win && /[\s&()^]/.test(a) ? `"${a}"` : a), r = spawnSync("npx", ["--yes", process.env.HYPERFRAMES || "hyperframes@0.10.46", ...args].map(q), { cwd, stdio: "inherit", shell: win });
  if (r.error) throw r.error; return r.status ?? 1;
}

export function sync(dir) {
  const { ep, words } = readEpisode(dir), [w, h] = ep.size || [1920, 1080], dur = Math.round((ep.duration || (words && words.duration) || 10) * 1000) / 1000, fps = ep.fps || 30;
  const file = path.join(dir, "index.html"); let s = fs.readFileSync(file, "utf8");
  const tracks = (Array.isArray(ep.audio) ? ep.audio : ep.audio ? [ep.audio] : ep.voice ? [ep.voice] : []).map((a) => (typeof a === "string" ? { src: a } : a)).filter((a) => { const ok = fs.existsSync(path.join(dir, a.src)); if (!ok) console.warn(`sync: ${a.src} is missing, the film will have no sound from it`); return ok; });
  const tags = tracks.map((a, i) => `<audio id="a${i}" class="clip" data-start="0" data-duration="${dur}" data-track-index="${10 + i}"${a.volume != null ? ` data-volume="${a.volume}"` : ""} src="${a.src}"></audio>`).join("\n  ");
  s = s.replace(/data-resolution="\w+"/, `data-resolution="${w >= h ? "landscape" : "portrait"}"`).replace(/content="width=\d+, height=\d+"/, `content="width=${w}, height=${h}"`)
    .replace(/(#root|#cv) \{([^}]*)width: \d+px; height: \d+px;/g, `$1 {$2width: ${w}px; height: ${h}px;`)
    .replace(/data-duration="[\d.]+" data-width="\d+" data-height="\d+" data-fps="\d+"/, `data-duration="${dur}" data-width="${w}" data-height="${h}" data-fps="${fps}"`)
    .replace(/<canvas id="cv" width="\d+" height="\d+">/, `<canvas id="cv" width="${w}" height="${h}">`).replace(/<!-- audio:start -->[\s\S]*<!-- audio:end -->/, () => `<!-- audio:start -->${tags}<!-- audio:end -->`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${String(ep.title || "Stickman film").replace(/[<&]/g, "")}</title>`);
  fs.writeFileSync(file, s); return { w, h, dur, fps, shots: ep.shots.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) { const r = sync(path.resolve(process.argv[2] || ".")); console.log(`synced: ${r.w}x${r.h}, ${r.dur} s, ${r.fps} fps, ${r.shots} shots`); }
