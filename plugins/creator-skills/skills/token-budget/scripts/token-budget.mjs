#!/usr/bin/env node
/**
 * token-budget.mjs — how many Claude tokens (and API dollars) did a task cost?
 *
 * Reads the local Claude Code session logs (nothing is sent anywhere):
 *   ~/.claude/projects/<project-slug>/<session>.jsonl  and  <session>/subagents/*.jsonl
 * Each assistant message carries `usage`. One message id can appear on several log lines; it is counted once.
 * You set marks while you work; every message is billed to the latest mark before it, in the same session.
 *
 *   node token-budget.mjs start <task> [--step <name>]   start a task (and its first step)
 *   node token-budget.mjs step <name>                    start the next step of the current task
 *   node token-budget.mjs stop                           end the current task
 *   node token-budget.mjs report [<task>]                per-step table for one task (default: the last one)
 *   node token-budget.mjs compare                        one row per task
 *   node token-budget.mjs session                        show which log file is being read
 *
 * Options: --project <dir> (default: current directory), --session <id> (default: the session that was active
 * when the task started), --all-sessions (count every session of the project, e.g. parallel agents).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// USD per 1M tokens, Anthropic API list prices. "src": "docs" = checked against Anthropic docs (2026-11/12),
// "est" = cache-read price assumed at 10% of input. Cache writes cost 1.25x input (5-minute TTL) or 2x (1-hour TTL).
const PRICES = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, src: "docs" },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, src: "docs" },
  "claude-fable-5-2": { input: 8, output: 40, cacheRead: 0.2, src: "docs" },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, src: "est" },
  "claude-opus-5": { input: 5, output: 25, cacheRead: 0.5, src: "est" },
  "claude-opus-4-8": { input: 5, output: 25, cacheRead: 0.5, src: "est" },
  "claude-opus-4-7": { input: 5, output: 25, cacheRead: 0.5, src: "est" },
  "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2, src: "est" },
  "claude-sonnet-4-6": { input: 3, output: 15, cacheRead: 0.3, src: "est" },
  "claude-haiku-4-5": { input: 1, output: 5, cacheRead: 0.1, src: "est" },
};

const argv = process.argv.slice(2);
const VALUE_OPTS = ["--project", "--session", "--step"];
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const flag = (name) => argv.includes(name);
const positional = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && VALUE_OPTS.includes(argv[i - 1])));

const PROJECT = path.resolve(opt("--project") || process.cwd());
const STATE = path.join(PROJECT, ".token-budget");
const MARKS = path.join(STATE, "marks.jsonl");

function logDir() {
  const base = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
  const dir = path.join(base, "projects", PROJECT.replace(/[^A-Za-z0-9]/g, "-"));
  if (!fs.existsSync(dir)) throw new Error(`no Claude Code logs for this project at ${dir} (run from the folder you started Claude Code in, or pass --project)`);
  return dir;
}

// The active session is the log file written most recently.
function activeSession() {
  const dir = logDir();
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl")).map((f) => ({ f, m: fs.statSync(path.join(dir, f)).mtimeMs }));
  if (!files.length) throw new Error(`no session logs in ${dir}`);
  files.sort((a, b) => b.m - a.m);
  return files[0].f.replace(/\.jsonl$/, "");
}

function sessionFiles(session) {
  const dir = logDir();
  const ids = session ? [session] : fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl")).map((f) => f.replace(/\.jsonl$/, ""));
  const out = [];
  for (const id of ids) {
    const main = path.join(dir, id + ".jsonl");
    if (fs.existsSync(main)) out.push(main);
    const sub = path.join(dir, id, "subagents");
    if (fs.existsSync(sub)) for (const f of fs.readdirSync(sub)) if (f.endsWith(".jsonl")) out.push(path.join(sub, f));
  }
  return out;
}

function readMessages(session) {
  const byId = new Map();
  for (const f of sessionFiles(session)) {
    const sub = f.includes(`${path.sep}subagents${path.sep}`);
    for (const line of fs.readFileSync(f, "utf8").split("\n")) {
      if (!line.includes('"assistant"') || !line.includes('"usage"')) continue;
      let d;
      try { d = JSON.parse(line); } catch { continue; }
      if (d.type !== "assistant" || !d.message?.usage || !d.timestamp) continue;
      byId.set(d.message.id || d.uuid, { ts: d.timestamp, model: d.message.model, sub: sub || !!d.isSidechain, usage: d.message.usage });
    }
  }
  return [...byId.values()].sort((a, b) => a.ts.localeCompare(b.ts));
}

const bucket = () => ({ calls: 0, subagentCalls: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0, usd: 0, estimated: false, unknownModels: [] });
function add(b, m) {
  const u = m.usage, cc = u.cache_creation || {};
  const w1h = cc.ephemeral_1h_input_tokens ?? 0;
  const w5m = cc.ephemeral_5m_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens || 0) - w1h);
  let p = PRICES[m.model];
  if (!p) { p = PRICES["claude-opus-5-5"]; b.estimated = true; if (!b.unknownModels.includes(m.model)) b.unknownModels.push(m.model); }
  if (p.src === "est") b.estimated = true;
  b.calls++; if (m.sub) b.subagentCalls++;
  b.input += u.input_tokens || 0; b.cacheWrite += w5m + w1h; b.cacheRead += u.cache_read_input_tokens || 0; b.output += u.output_tokens || 0;
  b.usd += ((u.input_tokens || 0) * p.input + w5m * p.input * 1.25 + w1h * p.input * 2 + (u.cache_read_input_tokens || 0) * p.cacheRead + (u.output_tokens || 0) * p.output) / 1e6;
}
const tot = (b) => b.input + b.cacheWrite + b.cacheRead + b.output;
const fmt = (n) => Math.round(n).toLocaleString("en-US");

function marks() {
  if (!fs.existsSync(MARKS)) return [];
  return fs.readFileSync(MARKS, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).sort((a, b) => a.ts.localeCompare(b.ts));
}
function writeMark(rec) {
  fs.mkdirSync(STATE, { recursive: true });
  fs.appendFileSync(MARKS, JSON.stringify(rec) + "\n");
  console.log(`${rec.ts}  ${rec.task ?? "(stopped)"}${rec.step ? " · " + rec.step : ""}  session ${rec.session}`);
}
const current = () => { const m = marks(); return m.length ? m[m.length - 1] : null; };

// Messages of one task, split by step. A task runs from its first mark to the next mark of another task (or a stop).
function taskBuckets(task) {
  const M = marks();
  const spans = [];
  for (let i = 0; i < M.length; i++) {
    if (M[i].task !== task) continue;
    spans.push({ from: M[i].ts, to: M[i + 1]?.ts || "9999", step: M[i].step || "(main)", session: M[i].session });
  }
  if (!spans.length) throw new Error(`no task "${task}" in ${MARKS}`);
  const session = flag("--all-sessions") ? null : opt("--session") || spans[0].session;
  const msgs = readMessages(session);
  const steps = new Map(), all = bucket();
  for (const s of spans) {
    if (!steps.has(s.step)) steps.set(s.step, bucket());
    for (const m of msgs) if (m.ts >= s.from && m.ts < s.to) { add(steps.get(s.step), m); add(all, m); }
  }
  return { steps, all, session, from: spans[0].from, to: spans[spans.length - 1].to };
}

function row(name, b) {
  return `| ${name} | ${b.calls}${b.subagentCalls ? ` (${b.subagentCalls} sub)` : ""} | ${fmt(b.input)} | ${fmt(b.cacheWrite)} | ${fmt(b.cacheRead)} | ${fmt(b.output)} | ${fmt(tot(b))} | ${b.usd.toFixed(2)}${b.estimated ? "*" : ""} |`;
}
const HEAD = "| Step | Calls | Input | Cache write | Cache read | Output | Total tokens | API $ |\n|---|---:|---:|---:|---:|---:|---:|---:|";
const NOTES = (b) =>
  `\nAPI $ = what these tokens would cost at Anthropic API list prices. On a Claude subscription you pay a flat fee with usage limits instead.` +
  (b.estimated ? `\n* includes estimated prices${b.unknownModels.length ? ` (unknown models priced as Opus 5.5: ${b.unknownModels.join(", ")})` : ""}.` : "") +
  `\nOther APIs your task called (image, voice, video models) are not in Claude's logs: add them separately.\n`;

const cmds = {
  start() {
    const task = positional[1];
    if (!task) throw new Error("usage: start <task> [--step <name>]");
    writeMark({ ts: new Date().toISOString(), task, step: opt("--step") || null, session: opt("--session") || activeSession() });
  },
  step() {
    const c = current();
    if (!c || !c.task) throw new Error("no task running: use start <task> first");
    if (!positional[1]) throw new Error("usage: step <name>");
    writeMark({ ts: new Date().toISOString(), task: c.task, step: positional[1], session: c.session });
  },
  stop() {
    const c = current();
    writeMark({ ts: new Date().toISOString(), task: null, step: null, session: c?.session || activeSession() });
  },
  report() {
    const task = positional[1] || [...marks()].reverse().find((m) => m.task)?.task;
    if (!task) throw new Error("no tasks yet: use start <task> first");
    const r = taskBuckets(task);
    let md = `# Token budget — ${task}\n\n${r.from} -> ${r.to === "9999" ? "now" : r.to} · ${r.session ? "session " + r.session : "all sessions"}\n\n${HEAD}\n`;
    for (const [k, b] of r.steps) md += row(k, b) + "\n";
    md += row("**Total**", r.all) + "\n" + NOTES(r.all);
    fs.mkdirSync(STATE, { recursive: true });
    fs.writeFileSync(path.join(STATE, `report-${task.replace(/[^A-Za-z0-9_-]/g, "_")}.md`), md);
    console.log(md);
  },
  compare() {
    const tasks = [...new Set(marks().map((m) => m.task).filter(Boolean))];
    if (!tasks.length) throw new Error("no tasks yet");
    let md = `# Token budget — all tasks\n\n${HEAD.replace("Step", "Task")}\n`;
    const all = bucket();
    for (const task of tasks) { const r = taskBuckets(task); md += row(task, r.all) + "\n"; all.estimated ||= r.all.estimated; }
    console.log(md + NOTES(all));
  },
  session() {
    console.log(`project ${PROJECT}\nlogs    ${logDir()}\nactive  ${activeSession()}`);
  },
};

try {
  const c = cmds[positional[0]];
  if (!c) { console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("*/")[0]); process.exit(positional[0] ? 1 : 0); }
  c();
} catch (e) {
  console.error("token-budget: " + e.message);
  process.exit(1);
}
