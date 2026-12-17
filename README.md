# creator-skills

Four free skills for Claude Code.

| Skill | What it does |
|---|---|
| `3d-materials` | Five three.js material recipes (soap film, kintsugi, ink in water, crystal with dispersion, paper lotus), the five-part prompt (material, rule, light, camera, timing) and the check loop: still frames, list what is wrong, fix one rule at a time. |
| `token-budget` | Counts the tokens and the API-price cost of a task from your local Claude Code logs. Start a task, mark steps, get a table per step. |
| `cartoon-director` | A 60-second vertical cartoon short in code: flat characters in a lit 3D world, checked with numbers (frozen frames, seconds per shot). |
| `stickman-3d` | A narrated 3D stickman film from an idea or a voice file: real 3D stick figures, ten lit sets, seven styles, cuts on the spoken word. No key, no paid generator. |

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

The skills then show up as `/creator-skills:3d-materials`, `/creator-skills:token-budget`, `/creator-skills:cartoon-director` and `/creator-skills:stickman-3d`.

## Commands

| Command | What it does |
|---|---|
| `/creator-skills:new-material velvet ribbon` | writes the five-part prompt, builds one deterministic three.js page, runs the check loop |
| `/creator-skills:show crystal` | opens a material in the browser (`bubble`, `kintsugi`, `ink`, `crystal`, `lotus` or your own .html) |
| `/creator-skills:frames lotus 1,3,5` | takes still frames at those seconds and lists what looks wrong |
| `/creator-skills:render-video materials/velvet-ribbon.html 6` | renders the page to an MP4, frame by frame |
| `/creator-skills:stickman What if the sun went out for one hour?` | writes the script, plans the shots, checks stills, renders the film (also takes a script file or a `voice.wav`) |
| `/creator-skills:budget start my-video` | token budget: `start`, `step <name>`, `stop`, `report` |

## stickman-3d in one minute

A film is one data file, `episode.js`: who stands where, what they feel, where the camera is, and on which spoken word it changes. The engine (three.js, included) does the figures, faces, walking, sets, light, ink lines and lens blur, and [HyperFrames](https://www.npmjs.com/package/hyperframes) records it frame by frame.

```
node <plugin>/skills/stickman-3d/scripts/new_episode.mjs my-film
cd my-film
python <plugin>/skills/stickman-3d/scripts/words.py assets/voice.wav --script script.txt
node <plugin>/skills/stickman-3d/scripts/stills.mjs . --per 2
node <plugin>/skills/stickman-3d/scripts/render.mjs . film.mp4
python <plugin>/skills/stickman-3d/scripts/check_episode.py film.mp4 --episode .
```

Needs Node 22+, `ffmpeg` and Python 3.10+. Any wav works as the voice. For word times it uses `faster-whisper`, `openai-whisper` or `whisper.cpp`; with none of them, `--even` spreads the words of your script over the speech. The first run downloads HyperFrames through `npx`. Styles: `classic`, `ink`, `neon`, `paper`, `clay`, `blueprint`, `chalk`. Vertical film: `--portrait`.

Included third-party files: three.js (MIT) and the font Bricolage Grotesque (SIL Open Font License).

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

## cartoon-director in one minute

A 60-second vertical cartoon short in code (three.js + HyperFrames): flat characters in a lit 3D world. Four steps,
each ending in a number: story check (is it taken?), world (canvas textures, light, camera path), acting (moods on
the word, mouths from the voice), critic (frozen stretches = 0, seconds per shot <= 3.2).

```
python <plugin>/skills/cartoon-director/scripts/story_check.py "rented pineapples" --n 30
python <plugin>/skills/cartoon-director/scripts/motion_check.py renders/short.mp4
python <plugin>/skills/cartoon-director/scripts/shot_length.py a.mp4 b.mp4 c.mp4
node <plugin>/skills/cartoon-director/scripts/shot_lock.mjs lock toon.js shots.json
```

Needs `ffmpeg`, `yt-dlp`, Python with `numpy`, Node 18+. The engine of our short is in `references/toon.js`.
