# creator-skills

Two free skills for Claude Code.

| Skill | What it does |
|---|---|
| `3d-materials` | Five three.js material recipes (soap film, kintsugi, ink in water, crystal with dispersion, paper lotus), the five-part prompt (material, rule, light, camera, timing) and the check loop: still frames, list what is wrong, fix one rule at a time. |
| `token-budget` | Counts the tokens and the API-price cost of a task from your local Claude Code logs. Start a task, mark steps, get a table per step. |

## Install

In Claude Code:

```
/plugin marketplace add deny-max/creator-skills
/plugin install creator-skills@creator-skills
```

Or from a terminal:

```
claude plugin marketplace add deny-max/creator-skills
claude plugin install creator-skills@creator-skills
```

The skills then show up as `/creator-skills:3d-materials` and `/creator-skills:token-budget`.

## Commands

| Command | What it does |
|---|---|
| `/creator-skills:new-material velvet ribbon` | writes the five-part prompt, builds one deterministic three.js page, runs the check loop |
| `/creator-skills:show crystal` | opens a material in the browser (`bubble`, `kintsugi`, `ink`, `crystal`, `lotus` or your own .html) |
| `/creator-skills:frames lotus 1,3,5` | takes still frames at those seconds and lists what looks wrong |
| `/creator-skills:render-video materials/velvet-ribbon.html 6` | renders the page to an MP4, frame by frame |
| `/creator-skills:budget start my-video` | token budget: `start`, `step <name>`, `stop`, `report` |

## token-budget in one minute

```
node <plugin>/skills/token-budget/scripts/token-budget.mjs start my-task
# ... work ...
node <plugin>/skills/token-budget/scripts/token-budget.mjs step render
node <plugin>/skills/token-budget/scripts/token-budget.mjs stop
node <plugin>/skills/token-budget/scripts/token-budget.mjs report my-task
```

Ask Claude "count the tokens for this task" and the skill runs these for you. Marks are stored in `<project>/.token-budget/marks.jsonl`.

Prices are Anthropic API list prices. On a subscription you are billed differently; the dollar figure is what the same work would cost through the API. Models without a published price are marked `*` as estimates.

## 3d-materials

Open `skills/3d-materials/references/viewer.html?m=bubble&t=2` in a browser to see a material at a given time (`m` = bubble, kintsugi, ink, crystal, lotus). Every frame is a function of time, so a renderer that records a web page frame by frame gives the same video every run.

The crystal's dispersion is exaggerated on purpose: the real value for diamond (about 0.044) reads as plain glass on screen.

## License

MIT
