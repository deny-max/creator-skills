---
name: cartoon-director
description: Make a 60-second vertical cartoon short in code (three.js + HyperFrames) in the flat-characters-in-a-lit-3D-world style, and check it with numbers instead of taste. Use when someone asks for a "Rick's Clips style" short, a cartoon history short, or wants to fix a generated cartoon that looks stiff, frozen or slow.
---

# cartoon-director

Four steps. Each one ends in a number you can check. Do them in order; do not render the whole short until step 4's checks pass on a test render.

## Step 1 · Story (before a single frame)

1. Pick a strange, true story with one clear turn ("they didn't buy it, they rented it").
2. Check it is not taken: `python scripts/story_check.py "<story in 3-5 words>" --n 30`, then run 2-3 other phrasings.
   Read the titles: count only videos that tell THIS story. Note the best long video and the best short separately.
   A story with long videos but no hit short is still free for a short. One search is not enough: our first check
   (one phrasing, 20 results) missed a 233K-view long video.
3. Every fact gets a source line in `research.md`. Invented characters are fine; invented facts are not.
4. Script: 150-210 words, one sentence per beat, `[style: ...]` lines for tone. Voice it, tighten pauses, get word
   timestamps (whisper). From here on, everything is placed on words, never on hand-typed seconds.

## Step 2 · World (all code, no 3D software)

Start from `references/toon.js` (the engine of our short "The Rented Pineapple"):
- textures are canvas functions with a fixed seed (`rng(seed)`), so every render is identical;
- 1 set per location; light does the work: warm practicals (candles, lamps, a stove), soft shadows
  (`PCFSoftShadowMap`), ACES filmic tone mapping, sRGB output;
- props that tell time (`pine.userData.set(rot, t)`: one number browns it, droops the leaves, brings flies);
- camera = eased keyframes per shot + a small handheld wobble (three mixed sines). Never a locked-off camera.

## Step 3 · Acting (the part most generated cartoons skip)

Characters are flat drawings on a canvas card, redrawn every frame (`drawChar`). Rules:
- nobody stands perfectly still: breathing bob, blinks every 2-4 s, a lean toward whoever talks;
- anticipation before a big move, follow-through after it, squash on each footstep;
- 5 moods (neutral, smile, sly, gasp, disgust) switched ON the word that causes them (word timestamps);
- mouths from the voice loudness: RMS envelope at 30 values a second -> `p.mouth`.

## Step 4 · Critic (run on every test render)

```
python scripts/motion_check.py renders/short.mp4 --freeze 1.0 --max-shot 3.2
```
- frozen stretches must be 0 (ffmpeg freezedetect, 1 s);
- seconds per shot: measured with `scripts/shot_length.py`, the same meter we ran on 12 Rick's Clips shorts
  (median 2.4 s, most between 2 and 3). Over 3.2 s fails. Fix with coverage cuts: split any shot longer than 3.2 s
  into ~2.4 s pieces, every other piece a closer angle from the side (`S.cover` in toon.js). Our short: 4.3 s -> 2.9 s;
- camera movement: `python scripts/camera_measure.py <dir> out.json` (Rick: moving in 35% of frames; ours 29%).

Lock what is approved: `node scripts/shot_lock.mjs lock references/toon.js shots.json`; before each new render,
`node scripts/shot_lock.mjs check ...` lists any approved shot whose code or timing changed.

## Numbers from our short (for scale)

1,665 frames, 1080x1920, rendered in about a minute on a normal PC (0.04 s per frame). Voice at -14 LUFS, 15 sound
effects each placed on the frame of its action, an EQ notch around 2.5 kHz so they never cover a word, no whooshes.
