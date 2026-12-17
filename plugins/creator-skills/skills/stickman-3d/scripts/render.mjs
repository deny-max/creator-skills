#!/usr/bin/env node
// Renders the film.   node render.mjs <film> [out.mp4] [--draft] [--start 10 --end 14] [--workers 2] [--max] [--no-gpu]
// --max: bigger file, for a master. --no-gpu: draw in software (slow, works without a graphics card)
import path from "node:path";
import { sync, hyperframes, gpuFlag, friendly } from "./sync.mjs";

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf("--" + n); return i < 0 ? null : args[i + 1]; }, free = args.filter((a, i) => !a.startsWith("--") && !(args[i - 1] || "").match(/^--(start|end|workers)$/)), dir = path.resolve(free[0] || "."), out = path.resolve(free[1] || path.join(dir, "film.mp4"));
friendly();
const info = sync(dir), flags = ["render", "-o", out, "--fps", String(info.fps), "--quality", args.includes("--draft") ? "draft" : args.includes("--max") ? "delivery" : "looks", "--workers", opt("workers") || "2", ...gpuFlag(args)]; if (!args.includes("--max")) flags.push("--max-bitrate", "20M"); for (const k of ["start", "end"]) if (opt(k) != null) flags.push("--" + k, opt(k));
const len = Math.min(+(opt("end") ?? info.dur), info.dur) - +(opt("start") ?? 0), t0 = Date.now(), code = hyperframes(flags, dir); const s = (Date.now() - t0) / 1000; if (!code) console.log(`${out}\n${s.toFixed(0)} s to render ${+len.toFixed(2)} s of film (${Math.round(len * info.fps)} frames), waiting for other renders included`); process.exit(code);
