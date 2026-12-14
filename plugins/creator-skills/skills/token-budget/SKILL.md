---
name: token-budget
description: Count how many Claude tokens, and how many dollars at API prices, a specific task cost, step by step, from the local Claude Code logs. Use when the user asks what a task, a feature, a video or a fix cost; asks to "start the meter" or "track tokens"; wants to compare the cost of two tasks; or before quoting any token or dollar figure for work done in Claude Code.
---

# Token budget

Measures real usage from the session logs Claude Code already writes on this machine. Nothing is sent anywhere.
The script is `scripts/token-budget.mjs` (Node 18+, no dependencies).

## When a task starts

Run from the folder Claude Code was started in (the project root):

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/token-budget/scripts/token-budget.mjs" start "<task name>" --step research
```

The task is bound to the session that is active right now, so parallel agents in other sessions do not mix in.
At each new phase, mark the step, before doing the work of that step:

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/token-budget/scripts/token-budget.mjs" step build
node "${CLAUDE_PLUGIN_ROOT}/skills/token-budget/scripts/token-budget.mjs" step review
```

When the task is done: `... stop`. Every message is billed to the latest mark before it, so a late mark moves
work into the previous step. Mark first, then work.

## Reporting

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/token-budget/scripts/token-budget.mjs" report "<task name>"   # per-step table, also saved to .token-budget/
node "${CLAUDE_PLUGIN_ROOT}/skills/token-budget/scripts/token-budget.mjs" compare               # one row per task
```

Add `--all-sessions` when the task deliberately ran across several sessions or agents.

When you tell the user the result, always give:
1. Calls, total tokens, and the split: cache read / cache write / output / input. Cache reads are usually 90%+
   of the tokens and cost the least per token; output is the smallest share and costs the most per token.
2. The API-price dollars, called "at API list prices". On a Claude subscription the user pays a flat fee with
   usage limits, so never call the dollar figure "what you paid" for a subscription user.
3. Any `*` (estimated price) and what it means.
4. What is not included: other paid APIs the task used (voice, image, video models). Add them separately if known.

## How it counts (say this when asked "how do you know?")

- Source: `~/.claude/projects/<project-slug>/<session>.jsonl` plus `<session>/subagents/*.jsonl`.
- Each assistant message carries `usage`: input, cache write (5-minute or 1-hour), cache read, output.
- One message id appears on several log lines (one per content block); it is counted once.
- Price per 1M tokens comes from the table at the top of the script. Cache writes cost 1.25x input (5-minute)
  or 2x input (1-hour). Prices marked `est` assume cache reads at 10% of input: check the current Anthropic
  pricing page and update the table if a figure matters.

## Pitfalls

- Run from the project root: the log folder name is derived from the current directory.
- After a context compaction the logs keep their real timestamps, but long gaps can look odd; trust the marks.
- `session` shows which log file is "active": the one written most recently. If two sessions are writing at the
  same moment, pass `--session <id>` explicitly.
- A per-call cost is easy to misread: a typical agent call re-reads the whole conversation from cache, so cost
  grows with conversation length, not with the size of the edit.
