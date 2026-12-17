---
name: stickman-3d
description: Make a narrated 3D stickman film in code with three.js and HyperFrames - real 3D stick figures that walk, run, point, panic and talk in lit sets, cut on the spoken words. Use when someone asks for a "3D stickman video", a "stick figure explainer", a "what-if video", an "animated explainer with Claude Code", or wants to turn a script or a voice file into an animated film without an image or video generator.
---

# stickman-3d

The film is one data file, `episode.js`: who stands where, what they feel, where the camera is, and on which spoken word it changes. The engine (`references/stick3d.js`) does the rest: figures, faces, walking, sets, light, ink lines, lens blur. No paid generator, no key, no 3D program.

Needs: Node 22+, ffmpeg, Python 3.10+ (`python3` on macOS and Linux), a graphics card or patience. `SKILL` below = the folder of this file.

Do the steps in order. Look at pictures with your own eyes at steps 6 and 7; that is where the quality comes from.

## 1. Idea

Use part 1 of `references/master-prompt.md`: ten ideas for the niche. Each one is a question that passes three rules: it is about the viewer ("you" or "your"), you can see the first shot, and in the middle something the viewer believed stops being true. Pick one whose last line answers the question.

## 2. Script

Part 2 of `references/master-prompt.md`. 110 to 160 words a minute (20 seconds = about 47 words), short sentences, one picture in each sentence.
Make the NEEDS A SOURCE list. Check every number on a primary source before you draw it. A number without a source leaves the script.

## 3. Voice

Any wav works: the user's own voice, or any text-to-speech they already have. Never ask for a key. No voice yet? Go on with even timing and swap it later. Without a voice the film is silent: add one before you publish.

## 4. Project and word times

```
node SKILL/scripts/new_episode.mjs my-film            # --portrait for 1080x1920, --style neon for another look
cd my-film
python SKILL/scripts/words.py assets/voice.wav --script script.txt    # listens (faster-whisper, openai-whisper or whisper.cpp)
python SKILL/scripts/words.py assets/voice.wav --script script.txt --even   # no whisper: spreads the words over the speech
python SKILL/scripts/words.py --script script.txt --even --wpm 150 --tail 1.5    # no voice yet; --tail = seconds of film after the last word
```
Set `voice: "assets/voice.wav"` in `episode.js`. With music and effects mixed in: `audio: ["assets/mix.wav"]`.

## 5. Scene plan

Write the shots in `episode.js`. Read `references/scene-cookbook.md` first: it lists every set, prop, pose, mood, camera move with examples to copy.

- One shot per phrase, a new one every 2 to 3 seconds. Start each shot on its word: `at: "hands you"`.
- Act the sentence out literally, then add the joke. "It lends most of it out": notes fly out of the vault and the guard waves his arms.
- The face changes ON the word that causes it: `mood: [[0, "calm"], ["empty", "shock"]]`.
- One hero with `accent: true`. Everybody else in quiet colours.
- Change the size of the picture at every cut: wide, close, medium, over the shoulder. Change the set at least every third shot.
- Keep the camera moving a little. No fades between shots; cut.
- Numbers stand in the world as 3D letters and slam down on the word.
- Keep the strongest picture for the last sentence and hold it for two seconds.

## 6. Stills

```
node SKILL/scripts/stills.mjs . --per 2
node SKILL/scripts/stills.mjs . --shots 4-7 --per 3
```
Open each contact sheet and answer for every picture: Is the face in frame and visible? Can you tell the sentence from the picture alone? Is something in front of the camera, cut in half, or standing in the floor? Is it the same size as the shot before?

Check the cuts too: `--at` a tenth of a second before and after each one that matters.

## 7. Fix, then look again

Change only `episode.js`. Expect three to five rounds. The list of usual mistakes is at the end of the cookbook.
An error in `episode.js` (a word that is not spoken, an unknown pose) is printed with the shot number and the list of valid words.

## 8. Render

```
node SKILL/scripts/render.mjs . draft.mp4 --draft
node SKILL/scripts/render.mjs . film.mp4
node SKILL/scripts/render.mjs . piece.mp4 --start 12 --end 18
node SKILL/scripts/render.mjs . film.mp4 --no-gpu       # no graphics card: slow, but it works
```
HyperFrames renders one film at a time per user account; a second render waits in line and starts by itself. The time that `render.mjs` prints includes the wait.
Watch the draft for movement: feet that slide, people walking through furniture, a hand that arrives late.

## 9. Check

```
python SKILL/scripts/check_episode.py film.mp4 --episode .
```
PASS or FAIL for frozen pictures, black frames, seconds per shot and loudness (about -14 LUFS for YouTube). A raw voice file is often too quiet; the script then prints the ffmpeg line that fixes it without a new render. Fix, render again, then show the user the file and say what you could not check.

## Files

- `references/scene-cookbook.md`: the whole language of `episode.js`
- `references/styles.md`: seven looks with one word
- `references/master-prompt.md`: ideas, script, sources
- `references/stick3d.js`: the engine. Do not edit it for one film; if a prop or a set is missing, build it from the ones that exist
- `template/`: the running example that `new_episode.mjs` copies. three.js (MIT) and the font Bricolage Grotesque (OFL) are included, so a film renders offline
