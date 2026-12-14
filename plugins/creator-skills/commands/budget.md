---
description: Count what a task costs in tokens and API dollars - start, mark a step, stop or report
argument-hint: <start <task> | step <name> | stop | report [task] | compare>
---

Use the `token-budget` skill. Run:

`node "${CLAUDE_PLUGIN_ROOT}/skills/token-budget/scripts/token-budget.mjs" $ARGUMENTS`

from the current project folder, then show the table it prints. With no arguments, run `report`.
Remind the user once that the dollar figure is the API list price; a subscription is billed differently.
