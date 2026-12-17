---
description: Make a narrated 3D stickman film from an idea, a script or a voice file, rendered with three.js and HyperFrames
argument-hint: <idea, script file or voice.wav> [--portrait] [--style classic|ink|neon|paper|clay|blueprint|chalk]
---
Use the `stickman-3d` skill to make this film: $ARGUMENTS

Follow its steps in order.
1. If I gave only an idea, write the script with scene beats first and show me the script and the list of facts that need a source. If I gave a script or a voice file, use it as it is.
2. Make the project with `scripts/new_episode.mjs`, get word times with `scripts/words.py` (use `--even` when there is no voice or no whisper), write the shots in `episode.js`.
3. Make stills, look at every contact sheet yourself, fix `episode.js`, look again. At least two rounds.
4. Render, run `scripts/check_episode.py`, and tell me the file, the length, the render time, and what is still weak.

Never ask for an API key. Never change `stick3d.js` for one film. Do not publish anything.
